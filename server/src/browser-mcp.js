import { randomUUID } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { z } from 'zod'
import { assertPublicUrl } from './public-url.js'

// The opaque session is scoped to one Pi run. It is never supplied by the LLM.
export async function browserMcp() {
  const session = randomUUID()
  const server = new McpServer({ name: 'bot-a-browser', version: '1.1.0' })
  async function request(action, args, signal) {
    if (args.url && !(await assertPublicUrl(args.url))) throw Error('仅允许公开网页')
    const res = await fetch('http://browser:9010/' + action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Bridge': process.env.BROWSER_TOKEN },
      body: JSON.stringify({ ...args, session }),
      signal,
      redirect: 'error',
    })
    const data = await res.json().catch(() => null)
    if (!res.ok || !data) throw Error(data?.error || '未能连接隔离的浏览器，不能推断站点原因')
    return data
  }
  const url = z.string().url().max(3000)
  const register = (name, description, inputSchema) =>
    server.registerTool('browser_' + name, { description, inputSchema }, async (args, extra) => {
      const data = await request(name, args, AbortSignal.any([extra.signal, AbortSignal.timeout(32500)]))
      // Keep references before large page bodies so Pi always has clickable controls.
      const { text, controls = [], ...info } = data
      const output = {
        ...info,
        controls: controls.map(({ url, ...control }) => ({ ...control, url: url?.slice(0, 170) })),
        text,
      }
      return { content: [{ type: 'text', text: JSON.stringify(output) }], structuredContent: output }
    })
  register('open', 'Read a public page in an isolated browser', {
    url,
    click: z.string().max(100).optional(),
  })
  register('action', 'Use a control from the current public page', {
    action: z.enum(['read', 'click', 'scroll', 'back', 'select', 'search', 'wait']),
    direction: z.enum(['up', 'down']).optional(),
    ref: z.string().max(16).optional(),
    value: z.string().max(160).optional(),
  })
  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 'bot-a', version: '1.0.0' })
  await Promise.all([server.connect(b), client.connect(a)])
  return {
    client,
    server,
    // Screenshot bytes only go to the authenticated conversation file store.
    capture: (args, signal) =>
      request('screenshot', args, AbortSignal.any([signal, AbortSignal.timeout(32000)])),
    close: () => request('close', {}, AbortSignal.timeout(1400)),
  }
}

export function screenshotFile(page) {
  const data = Buffer.from(page.bytes || '', 'base64')
  if (
    data.length < 4 ||
    data.length > 3145728 ||
    !data.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ||
    data.readUInt16BE(data.length - 2) !== 0xffd9
  )
    throw Error('浏览器没有返回有效截图')
  const url = new URL(page.url)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)
    throw Error('仅支持公开页面截图')
  const source = url.protocol === 'https:' ? url.origin + url.pathname : undefined
  return {
    file: { name: '网页截图 · ' + url.hostname.slice(0, 65) + '.jpg', mime: 'image/jpeg', data },
    source,
  }
}
