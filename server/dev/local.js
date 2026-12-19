import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { randomBytes } from 'node:crypto'
import { hashPassword } from '../src/account.js'
import { createService } from '../src/http.js'
import { startFixture } from './provider.js'

const dir = './data/demo'
mkdirSync(dir,{recursive:true,mode:0o700})
const file = dir+'/account.json'
if(!existsSync(file) || process.argv.includes('--reset-password')) {
  const password = randomBytes(10).toString('hex')
  writeFileSync(file,JSON.stringify({ ACCOUNT_NAME:'owner',PASSWORD_HASH:await hashPassword(password) }),{mode:0o600})
  console.log('本地联调账号 owner，随机密码仅显示一次，请保存',password)
}
const fixture=await startFixture(true)
const config = {...JSON.parse(readFileSync(file,'utf8')),...fixture.config}
const settings = existsSync('../.env') ? parseEnv(readFileSync('../.env','utf8')) : {}
config.DASHSCOPE_API_KEY = process.env.DASHSCOPE_API_KEY || settings.DASHSCOPE_API_KEY
config.DASHSCOPE_HOST = settings.DASHSCOPE_HOST
config.TTS_VOICE = settings.TTS_VOICE
if (!config.DASHSCOPE_API_KEY && process.env.PERSONAL_VOICE_FILE) {
  const local = parseEnv(readFileSync(process.env.PERSONAL_VOICE_FILE,'utf8'))
  config.DASHSCOPE_API_KEY = local.DASHSCOPE_API_KEY || local.API_KEY
  config.DASHSCOPE_HOST = 'dashscope.aliyuncs.com'
}
console.log(config.DASHSCOPE_API_KEY ? '已接入阿里云语音，使用语音对话时会消耗语音额度。' : '语音未配置，文字可用。')
const service=createService({config,database:dir+'/chat.sqlite'})
service.server.listen(8787,'127.0.0.1',()=>console.log('本地联调服务已启动，对话使用模拟模型。'))
process.once('SIGINT', async()=>{fixture.close();await service.close()})
