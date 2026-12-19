const { chromium } = require('playwright-core')
const http = require('node:http')
const { randomUUID } = require('node:crypto')

// Chromium only sees the isolated Docker network. Every public request, including
// redirects, is fetched by the authenticated broker with DNS and IP checks.
const sessions = new Map()
const token = process.env.BROWSER_TOKEN
let engine
const error = (message) => Object.assign(new Error(message), { publicMessage: message })
const publicUrl = (value) => {
  let url
  try {
    url = new URL(value)
  } catch {
    throw error('网址格式无效')
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port ||
    !url.hostname.includes('.')
  )
    throw error('仅支持公开的 HTTP 或 HTTPS 页面')
  return url.href
}
async function fetchPublic(url) {
  const response = await fetch('http://bot:9091/?url=' + encodeURIComponent(publicUrl(url)), {
    headers: { 'X-Bridge': token },
    redirect: 'manual',
    signal: AbortSignal.timeout(12000),
  })
  if (response.headers.has('x-bridge-error')) throw error('公开页面请求失败，未获得网页内容')
  const body = Buffer.from(await response.arrayBuffer())
  const headers = { 'content-type': response.headers.get('content-type') || 'text/plain' }
  for (const name of ['access-control-allow-origin', 'content-security-policy', 'x-content-type-options']) {
    if (response.headers.has(name)) headers[name] = response.headers.get(name)
  }
  const location = response.headers.get('x-location')
  if (location && [301, 302, 303, 307, 308].includes(response.status))
    return { redirect: publicUrl(location) }
  return { status: response.status, headers, body }
}

async function intercept(s, route) {
  const r = route.request()
  let main = false
  try {
    main = r.isNavigationRequest() && r.frame() === s.page.mainFrame()
    const type = r.resourceType()
    if (
      r.method() !== 'GET' ||
      !['document', 'script', 'stylesheet', 'xhr', 'fetch', 'image', 'font'].includes(type)
    ) {
      if (main) s.failure = '仅支持公开网页的只读浏览，不能提交此请求'
      return await route.abort()
    }
    if (!main && (++s.requests > 125 || s.bytes > 18000000)) return await route.abort()
    let url = r.url()
    for (let hop = 0; hop < 7; hop++) {
      const result = await fetchPublic(url)
      if (result.redirect) {
        // Playwright does not re-route every server redirect. Start a fresh
        // navigation so the document and all relative URLs use the final origin.
        if (main) {
          s.redirect = result.redirect
          // Aborting here races Chromium's internal error navigation.
          return await route.fulfill({
            status: 200,
            contentType: 'text/html',
            body: '<!doctype html><title></title>',
          })
        }
        url = result.redirect
        continue
      }
      if (main) {
        s.status = result.status
        s.failure = null
      }
      s.bytes += result.body.length
      return await route.fulfill(result)
    }
    throw error('跳转次数过多')
  } catch (e) {
    if (main) s.failure = e.publicMessage || '页面请求超时或未连接'
    await route.abort().catch(() => {})
  }
}
async function create(id) {
  if (sessions.size >= 3) throw error('浏览器正在使用，请稍后重试')
  const s = { id, trail: [], refs: new Map(), serial: 0, bytes: 0, requests: 0, status: 0, busy: true }
  sessions.set(id, s)
  try {
    if (!engine)
      engine = chromium
        .launch({
          headless: true,
          executablePath: '/usr/bin/chromium',
          args: [
            '--disable-dev-shm-usage',
            '--disable-background-networking',
            '--disable-extensions',
            '--disable-sync',
            '--disable-webrtc',
          ],
        })
        .then(
          (b) => {
            b.once('disconnected', () => {
              engine = null
              sessions.clear()
            })
            return b
          },
          (e) => {
            engine = null
            throw e
          }
        )
    const browser = await engine
    const ctx = await browser.newContext({
      acceptDownloads: false,
      serviceWorkers: 'block',
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai',
      viewport: { width: 1280, height: 900 },
      permissions: [],
    })
    s.ctx = ctx
    s.page = await ctx.newPage()
    ctx.on('page', (other) => {
      if (other !== s.page) other.close().catch(() => {})
    })
    s.page.setDefaultTimeout(4800)
    await ctx.routeWebSocket('**/*', (socket) => socket.close())
    await ctx.route('**/*', (r) => intercept(s, r))
    return s
  } catch (e) {
    await dispose(s)
    throw e
  }
}
async function dispose(s) {
  clearTimeout(s.timer)
  if (sessions.get(s.id) === s) sessions.delete(s.id)
  await s.ctx?.close().catch(() => {})
}
async function settle(s, first) {
  const deadline = Date.now() + 19200
  for (let i = 0; i < 8; i++) {
    s.redirect = null
    s.failure = null
    try {
      if (first) await first()
      if (!s.redirect && !s.failure) {
        await s.page.waitForLoadState('domcontentloaded', { timeout: 5500 })
        await s.page.waitForLoadState('networkidle', { timeout: 1400 }).catch(() => {})
        await s.page.waitForTimeout(180)
      }
    } catch (e) {
      if (!s.redirect) throw s.failure ? error(s.failure) : e
    }
    if (s.failure) throw error(s.failure)
    if (!s.redirect) return
    const url = s.redirect
    if (Date.now() > deadline) break
    first = () =>
      s.page.goto(url, {
        waitUntil: 'domcontentloaded',
        timeout: Math.min(12500, Math.max(300, deadline - Date.now())),
      })
  }
  throw error('跳转过多或网页等待超时')
}
const navigate = (s, url) =>
  settle(s, () => s.page.goto(publicUrl(url), { waitUntil: 'domcontentloaded', timeout: 12500 }))

async function inspect(s) {
  const { page } = s
  publicUrl(page.url())
  const snapshot = await page.evaluate(() => {
    const nodes = [
      ...document.querySelectorAll(
        'a[href],button,[role="button"],input[type="search"],input[type="text"],input:not([type]),select'
      ),
    ].slice(0, 500)
    const controls = []
    for (const [index, el] of nodes.entries()) {
      const bounds = el.getBoundingClientRect()
      if (!bounds.width || !bounds.height || el.disabled || getComputedStyle(el).visibility === 'hidden')
        continue
      const kind = el.tagName.toLowerCase()
      const name = (
        el.innerText ||
        el.getAttribute('aria-label') ||
        el.placeholder ||
        el.title ||
        el.querySelector('img')?.alt ||
        ''
      )
        .trim()
        .slice(0, 80)
      if (!name && kind !== 'input') continue
      const visible = bounds.bottom >= 0 && bounds.top <= innerHeight
      const role =
        kind === 'a' ? 'link' : kind === 'input' ? 'input' : kind === 'select' ? 'select' : 'button'
      controls.push({
        index,
        role,
        name,
        visible,
        url: role === 'link' && /^https?:/.test(el.href) ? el.href.slice(0, 800) : undefined,
        options:
          role === 'select' ? [...el.options].slice(0, 12).map((o) => o.label.slice(0, 50)) : undefined,
      })
    }
    return {
      title: document.title.slice(0, 180),
      text: (document.body?.innerText || '').trim().slice(0, 7500),
      controls: controls.sort((a, b) => Number(b.visible) - Number(a.visible)).slice(0, 32),
    }
  })
  s.refs.clear()
  const controls = snapshot.controls.map(({ index, ...control }) => {
    const ref = 'r' + ++s.serial
    s.refs.set(ref, { ...control, index, urlAtRead: page.url() })
    return { ...control, ref }
  })
  return {
    url: page.url().slice(0, 1600),
    status: s.status,
    title: snapshot.title,
    text: snapshot.text,
    controls,
  }
}
async function act(s, a) {
  const { page } = s
  const value = String(a.value || '')
    .trim()
    .slice(0, 160)
  if (a.action === 'scroll') {
    await page.mouse.wheel(0, a.direction === 'up' ? -715 : 715)
    await page.waitForTimeout(500)
  } else if (a.action === 'wait') {
    await page.waitForTimeout(1200)
  } else if (a.action === 'back') {
    if (s.trail.length < 2) throw error('本轮还没有上一页')
    s.trail.pop()
    await navigate(s, s.trail.at(-1))
  } else if (a.action !== 'read') {
    const c = s.refs.get(a.ref)
    if (!c || c.urlAtRead !== page.url()) throw error('请先重新读取页面并使用最新的控件编号')
    const el = page
      .locator(
        'a[href],button,[role="button"],input[type="search"],input[type="text"],input:not([type]),select'
      )
      .nth(c.index)
    const info = await el.evaluate((node) => ({
      tag: node.tagName.toLowerCase(),
      name: (
        node.innerText ||
        node.getAttribute('aria-label') ||
        node.placeholder ||
        node.title ||
        node.querySelector('img')?.alt ||
        ''
      )
        .trim()
        .slice(0, 80),
      url: node.href,
      blocked: !!node.form && node.type === 'submit' && node.form.method !== 'get',
      input: node.tagName === 'INPUT' && ['text', 'search'].includes(node.type) && !node.readOnly,
    }))
    if (c.name !== info.name) throw error('页面已更新，请重新读取控件')
    if (a.action === 'click' && c.role === 'link' && info.url && info.url.slice(0, 800) === c.url) {
      await navigate(s, info.url)
    } else if (a.action === 'click' && c.role === 'button' && info.tag !== 'a' && !info.blocked) {
      await settle(s, () => el.click())
    } else if (a.action === 'select' && c.role === 'select' && info.tag === 'select' && value) {
      await settle(s, () => el.selectOption({ label: value }))
    } else if (a.action === 'search' && info.input && c.role === 'input' && value) {
      await el.fill(value)
      await settle(s, () => el.press('Enter'))
    } else throw error('该控件不支持所选操作。只能查看公开页面和搜索公开关键词')
  }
  if (s.redirect) {
    const url = s.redirect
    await navigate(s, url)
  }
  if (s.failure) throw error(s.failure)
}
async function capture(s, fullPage) {
  const page = s.page
  publicUrl(page.url())
  const dim = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    width: document.documentElement.scrollWidth,
  }))
  const full = !!fullPage && dim.height <= 4600 && dim.width <= 1700
  const bytes = await page.screenshot({
    type: 'jpeg',
    quality: 84,
    fullPage: full,
    animations: 'disabled',
    timeout: 8000,
  })
  if (bytes.length > 3145728) throw error('截图过大，请改为截取当前可见部分')
  return {
    url: page.url().slice(0, 1600),
    title: (await page.title()).slice(0, 140),
    status: s.status,
    full,
    bytes: bytes.toString('base64'),
  }
}

async function dispatch(op, a) {
  const temporary = !a.session
  const id = a.session || randomUUID()
  if (!/^[\da-f-]{36}$/.test(id)) throw error('无效会话')
  let s = sessions.get(id)
  if (s?.busy) throw error('页面还在加载，请稍后再试')
  if (op === 'close') {
    if (s) await dispose(s)
    return { closed: true }
  }
  if (!s && !a.url) throw error('该网页已关闭，请重新打开')
  if (!s) s = await create(id)
  s.busy = true
  clearTimeout(s.timer)
  s.requests = 0
  s.bytes = 0
  const watchdog = setTimeout(() => dispose(s), 30000)
  try {
    if (a.url) await navigate(s, a.url)
    if (op === 'open' && a.click)
      await settle(s, () => s.page.getByRole('link', { name: a.click, exact: true }).first().click())
    if (op === 'action') await act(s, a)
    if (s.redirect) await navigate(s, s.redirect)
    if (s.failure) throw error(s.failure)
    const current = publicUrl(s.page.url())
    if (current !== s.trail.at(-1)) s.trail.push(current)
    if (op === 'screenshot') return await capture(s, a.fullPage)
    return await inspect(s)
  } finally {
    clearTimeout(watchdog)
    s.busy = false
    if (temporary) await dispose(s)
    else s.timer = setTimeout(() => dispose(s), 75000)
  }
}
http
  .createServer({ requestTimeout: 12000 }, async (req, res) => {
    const op = req.url.slice(1)
    if (
      !['open', 'action', 'screenshot', 'close'].includes(op) ||
      req.method !== 'POST' ||
      !token ||
      req.headers['x-bridge'] !== token
    ) {
      res.writeHead(403)
      res.end()
      return
    }
    res.setHeader('content-type', 'application/json')
    try {
      let raw = ''
      for await (const part of req) {
        raw += part
        if (raw.length > 16000) throw error('请求过长')
      }
      const data = await dispatch(op, JSON.parse(raw))
      res.end(JSON.stringify(data))
    } catch (e) {
      const message =
        e.publicMessage || (e.name === 'TimeoutError' ? '网页或控件等待超时' : '未能打开页面或操作控件')
      console.warn('Browser', op, e.name, message)
      res.writeHead(502)
      res.end(JSON.stringify({ error: message }))
    }
  })
  .listen(9010)
