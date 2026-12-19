import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = (password, salt) => promisify(scrypt)(password, salt, 64, {
  N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2,
})
const digest = value => createHash('sha256').update(value).digest('hex')

export async function hashPassword(password) {
  if (password.length < 12 || password.length > 256) throw new Error('密码需要 12 到 256 个字符')
  const salt = randomBytes(16).toString('hex')
  return salt + ':' + (await derive(password, salt)).toString('hex')
}

export function createAccount(db, name, encoded) {
  if (!name?.trim() || name.length > 64 || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(encoded)) {
    throw new Error('请先配置 ACCOUNT_NAME 和 PASSWORD_HASH')
  }
  const [salt, key] = encoded.split(':')
  const owner = digest(JSON.stringify([name, key]))
  db.exec('CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, owner TEXT, expires INTEGER)')
  db.prepare('DELETE FROM sessions WHERE owner != ? OR expires <= ?').run(owner, Date.now())
  // A private instance has exactly one account. Cap all attempts, even with changing IPs.
  let attempts = []
  let busy = 0
  return {
    async login(username, password) {
      const now = Date.now()
      attempts = attempts.filter(t => t > now - 60_000)
      if (attempts.length >= 8 || busy >= 2) return { status: 429, error: '尝试次数过多，请稍后再试' }
      attempts.push(now)
      busy++
      try {
        const valid = timingSafeEqual(await derive(password, salt), Buffer.from(key, 'hex'))
        if (!valid || username !== name) return { status: 401, error: '账号或密码错误' }
        const token = randomBytes(32).toString('base64url')
        const expires = now + 30 * 86400_000
        db.prepare('DELETE FROM sessions WHERE expires <= ?').run(now)
        db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(digest(token), owner, expires)
        return { token, expires }
      } finally {
        busy--
      }
    },
    authenticate(header) {
      const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(header || '')
      if (!match) return
      const id = digest(match[1])
      if (db.prepare('SELECT 1 FROM sessions WHERE id=? AND owner=? AND expires>?').get(id, owner, Date.now())) return id
    },
    logout(id) { db.prepare('DELETE FROM sessions WHERE id=?').run(id) },
  }
}
