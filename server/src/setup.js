import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { hashPassword } from './account.js'

// Pipe a password on stdin, or generate a fresh one without putting it in shell history.
const password = process.argv.includes('--stdin')
  ? readFileSync(0, 'utf8').replace(/\r?\n$/, '') : randomBytes(18).toString('base64url')
if (!process.argv.includes('--stdin')) console.error('请保存你的登录密码（仅显示这一次） ' + password)
console.log('PASSWORD_HASH=' + await hashPassword(password))
