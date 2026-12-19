import {bridge} from './browser-bridge.js'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { createService } from './http.js'

const dir = resolve(process.env.DATA_DIR || './data')
mkdirSync(dir, { recursive: true, mode: 0o700 })
const service = createService({ config: process.env, database: resolve(dir, 'personal.sqlite') })
bridge()
const port = Number(process.env.PORT || 8787)
const host = process.env.HOST || '127.0.0.1'
service.server.listen(port, host, () => console.log('BOT-A 已启动 ' + host + ':' + port))
for (const event of ['SIGTERM','SIGINT']) {
  process.once(event, async () => {
    await service.close()
    process.exit(0)
  })
}
