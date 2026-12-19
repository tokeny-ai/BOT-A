import { filePage } from './file-library.js'
import { photos } from './photo-search.js'
import { admin, showAdmin } from './admin.js'
import { startPortrait } from './portrait.js'
import { getSetting } from './bot-store.js'
import { attachRealtime } from './realtime.js'
import { createSpeech, SpeechError } from './speech.js'
import { createServer } from 'node:http'
import { z } from 'zod'
import { createAccount } from './account.js'
import { createAssistant, InputError } from './assistant.js'
import { openStore } from './store.js'
import { piRunner } from './pi.js'

async function body(req, limit) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    throw new InputError('请使用 JSON 请求')
  let size = 0
  const chunks = []
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > limit) {
      req.resume()
      throw new InputError('请求过大')
    }
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new InputError('无效请求')
  }
}

const login = z.object({ username: z.string().min(1).max(64), password: z.string().min(1).max(256) }).strict()
const cursor = z.coerce.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
export function createService({
  config,
  database,
  speechTransport,
  realtimeConnect,
  runner = piRunner(config),
}) {
  const store = openStore(database)
  const management = admin(store, config)
  const account = createAccount(store.db, config.ACCOUNT_NAME, config.PASSWORD_HASH)
  const assistant = createAssistant(store, runner, config.MODEL_VISION === 'true')
  const stopPortrait = startPortrait(store, config)
  const speech = createSpeech(config, store, speechTransport, realtimeConnect)
  const server = createServer({ requestTimeout: 30000, headersTimeout: 10000 }, async (req, res) => {
    const reply = (status, data) => {
      if (res.destroyed) return
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      res.end(JSON.stringify(data))
    }
    try {
      const url = new URL(req.url, 'http://localhost')
      const route = req.method + ' ' + url.pathname
      if (['GET /', 'GET /admin', 'GET /admin/'].includes(route)) return showAdmin(res)
      if (route === 'GET /healthz') return reply(200, { ok: true })
      if (route === 'POST /v1/login') {
        const credentials = login.parse(await body(req, 4096))
        const result = await account.login(credentials.username, credentials.password)
        if (result.error) return reply(result.status, { error: result.error })
        return reply(200, result)
      }
      const session = account.authenticate(req.headers.authorization)
      const unauthorized = () => reply(401, { error: '登录已失效，请重新登录' })
      if (!session) return unauthorized()
      switch (route) {
        case 'GET /v1/admin':
          return reply(200, await management.read())
        case 'POST /v1/admin': {
          const data = await body(req, 2048)
          if (!account.authenticate(req.headers.authorization)) return unauthorized()
          return reply(200, management.save(data))
        }
        case 'POST /v1/voice/transcribe':
        case 'POST /v1/voice/speak': {
          const action = url.pathname.split('/').at(-1)
          const input = await body(req, action === 'speak' ? 256 : 1620000)
          if (!account.authenticate(req.headers.authorization)) return unauthorized()
          const controller = new AbortController()
          res.once('close', () => controller.abort())
          const result = await speech.processAudio(action, input, controller.signal)
          if (!account.authenticate(req.headers.authorization)) return unauthorized()
          return reply(200, result)
        }
        case 'POST /v1/photos': {
          const { q } = z
            .object({ q: z.string().max(36) })
            .strict()
            .parse(await body(req, 512))
          const enabled = ['search', 'photos', 'canvas'].every((k) => getSetting(store, k, 'on') === 'on')
          const items = enabled ? await photos(q) : []
          if (!account.authenticate(req.headers.authorization)) return unauthorized()
          return reply(200, { items })
        }
        case 'POST /v1/logout':
          account.logout(session)
          return reply(200, { ok: true })
        case 'POST /v1/send': {
          const payload = await body(req, 4350000)
          if (!account.authenticate(req.headers.authorization)) return unauthorized()
          if (payload?.voice === true) {
            const args = z
              .object({
                voice: z.literal(true),
                parent: z.number().int().positive().optional(),
                interrupted: z.boolean().optional(),
                requestId: z.uuid(),
                content: z
                  .string()
                  .trim()
                  .min(1)
                  .max(12000)
                  .refine((s) => !s.startsWith('/')),
              })
              .strict()
              .parse(payload)
            const link =
              args.parent &&
              store.get(
                "SELECT id FROM messages WHERE role='user' AND id=? AND created>? AND state IN ('running','queued','done','draft')",
                args.parent,
                Date.now() - 1800000
              )
            return reply(
              202,
              assistant.send(
                { content: args.content, requestId: args.requestId },
                true,
                link ? { parent: link.id, interrupted: !!args.interrupted } : null
              )
            )
          }
          return reply(202, assistant.send(payload))
        }
        case 'POST /v1/work/seen': {
          const { id } = z
            .object({ id: z.number().int().positive() })
            .strict()
            .parse(await body(req, 256))
          if (!account.authenticate(req.headers.authorization)) return unauthorized()
          assistant.seen(id)
          return reply(200, { ok: true })
        }
        case 'POST /v1/stop':
          assistant.stop()
          return reply(200, { ok: true })
        case 'GET /v1/chat': {
          const {
            after = 0,
            before,
            generation,
            version,
          } = z
            .object({
              after: cursor.optional(),
              before: cursor.positive().optional(),
              generation: z.uuid().optional(),
              version: z.uuid().optional(),
            })
            .strict()
            .parse(Object.fromEntries(url.searchParams))
          if (before) return reply(200, store.page(before))
          if (version) await assistant.wait(version, res)
          if (res.destroyed) return
          if (!account.authenticate(req.headers.authorization)) return unauthorized()
          return reply(200, {
            ...assistant.snapshot(after, generation),
            voice: speech.enabled,
            realtime: live.enabled && getSetting(store, 'omni') !== 'off',
          })
        }
        case 'GET /v1/files': {
          const { before, q } = z
            .object({ before: cursor.positive().optional(), q: z.string().trim().max(100).optional() })
            .strict()
            .parse(Object.fromEntries(url.searchParams))
          return reply(200, filePage(store, before, q))
        }
        case 'GET /v1/file': {
          const id = z.uuid().parse(url.searchParams.get('id'))
          const file = store.get('SELECT data FROM files WHERE id=?', id)
          if (file) return reply(200, { data: Buffer.from(file.data).toString('base64') })
          break
        }
      }
      return reply(404, { error: '未找到请求的内容' })
    } catch (error) {
      if (error instanceof SpeechError) return reply(error.status, { error: error.message })
      if (error instanceof InputError) return reply(400, { error: error.message })
      if (error instanceof z.ZodError || (error instanceof TypeError && error.code === 'ERR_INVALID_URL'))
        return reply(400, { error: '请求参数无效' })
      console.error('请求失败', error.code || error.name)
      reply(500, { error: '暂时无法处理请求' })
    }
  })
  const live = attachRealtime({
    server,
    store,
    assistant,
    account,
    config,
    connect: realtimeConnect,
    output: speech.output,
  })
  server.maxConnections = 32
  return {
    server,
    async close() {
      stopPortrait()
      live.close()
      speech.close()
      assistant.close()
      const stopped = new Promise((resolve) => server.close(resolve))
      server.closeAllConnections()
      await stopped
      store.db.close()
    },
  }
}
