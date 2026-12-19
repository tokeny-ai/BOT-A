import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { mkdtempSync,rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createService } from '../src/http.js'
import { hashPassword } from '../src/account.js'
import { openStore } from '../src/store.js'
import { startFixture } from '../dev/provider.js'
import { piRunner } from '../src/pi.js'

const password = 'dev-only-secret'
const account = { ACCOUNT_NAME:'owner',PASSWORD_HASH:await hashPassword(password) }
async function host(t, options={}) {
  const fixture = await startFixture()
  const service = createService({database:':memory:', ...options, config:{...account,...fixture.config,...options.config}})
  service.server.listen(0,'127.0.0.1')
  await once(service.server,'listening')
  let closed = false
  async function close() {
    if (closed) return
    closed = true
    fixture.close()
    await service.close()
  }
  t.after(close)
  let token
  async function call(path,data,expected=200) {
    const res = await fetch('http://127.0.0.1:'+service.server.address().port+'/v1/'+path,{
      method:data?'POST':'GET',
      headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
      body:data?JSON.stringify(data):undefined,
    })
    const result = await res.json()
    assert.equal(res.status,expected,JSON.stringify(result))
    return result
  }
  const login=async()=>token=(await call('login',{username:'owner',password})).token
  const send=(content,id=randomUUID(),extra={})=>call('send',{requestId:id,content,...extra},202)
  async function done() {
    for(let i=0;i<120;i++) {
      const chat=await call('chat')
      if (!chat.working) return chat.items
      await sleep(25)
    }
    assert.fail('模型未完成')
  }
  return {login,call,send,done,close,calls:fixture.calls,setToken(value){token=value}}
}
test('只有预设账号可登录，退出后令牌失效，错误尝试限流',async t=>{
  const {login,call}=await host(t)
  await call('chat',null,401)
  await call('login',{username:'someone',password},401)
  await call('login',{username:'owner',password:'wrong'},401)
  await login()
  await call('logout',{})
  await call('chat',null,401)
  for(let i=0;i<5;i++) await call('login',{username:'owner',password:'bad'},401)
  await call('login',{username:'owner',password},429)
})
test('生产格式请求只在系统上下文提供时钟，对话双方的内容不加时间前缀',async t=>{
  const {calls,config,close}=await startFixture()
  const store=openStore(':memory:')
  t.after(()=>{close();store.db.close()})
  const runner=piRunner({...config,MODEL_ID:'non-fixture-chat'})
  for (const text of ['我也挺好。','还好。']) {
    const id=store.message('user',text,null,'done')
    store.run("INSERT INTO messages(role,replyTo,created,content) VALUES('bot',?,?,?)",id,Date.now(),'[2026-12-19T13:43+08:00 周六（Asia/Shanghai）]\n那就好。')
  }
  const content='是的。'
  const id=store.message('user',content,null,'running')
  await runner({store,job:{id,content,voice:1},signal:AbortSignal.timeout(4000),onChange(){}})
  // The optional visual pass receives only the visible turn, never the transcript.
  const history=calls[0].messages
  for(const call of calls.slice(1)) assert.doesNotMatch(JSON.stringify(call.messages),/内部时钟|我也挺好|那就好/)
  assert.match(history[0].content,/内部时钟/)
  const body=m=>Array.isArray(m.content)?m.content.map(c=>c.text).join(''):m.content
  assert.deepEqual(history.filter(m=>m.role==='user').map(body),['我也挺好。','还好。','是的。'])
  assert.deepEqual(history.filter(m=>m.role==='assistant').map(body),['那就好。','那就好。'])
  assert.doesNotMatch(JSON.stringify(history.filter(m=>m.role!=='system')),/\d{4}-\d\d-\d\dT\d\d:\d\d/)
})
test('真实 Pi 客户端经过本地 SSE、去重、连续上下文、记忆、提醒、交付、清空',async t=>{
  const {login,send,call,done,calls}=await host(t)
  await login()
  const id=randomUUID()
  const first=await call('chat')
  const waiting=call('chat?after=0&generation='+first.generation+'&version='+first.version)
  await send('你好',id)
  assert.equal((await waiting).items[0].content,'你好')
  await send('你好',id)
  let items=await done()
  assert.equal(items.length,2)
  assert.match(items.at(-1).content,/已收到你的消息/)
  await send('记住叫我小林')
  assert.match((await done()).at(-1).content,/已保存/)
  assert.ok(calls[1].messages.some(m=>m.role==='user' && m.content==='你好'))
  await send('提醒我读书')
  assert.match((await done()).at(-1).content,/已设置提醒/)
  await send('发文件')
  const file=(await done()).find(m=>m.fileId)
  assert.equal(file.name,'notes.md')
  assert.match(Buffer.from((await call('file?id='+file.fileId)).data,'base64').toString(),/联调文件/)
  await send('/clear')
  assert.deepEqual(await done(),[])
  await send('再见')
  items=await done()
  assert.equal(items.length,2)
  assert.ok(calls.at(-1).messages[0].content.includes('叫我小林'))
  assert.ok(!calls.at(-1).messages.some(m=>m.content==='你好'))
  await send('/记忆')
  assert.match((await done()).at(-1).content,/叫我小林/)
  await send('/忘记 1')
  await send('/记忆')
  assert.match((await done()).at(-1).content,/还没有/)
  await send('/文件')
  assert.equal((await done()).at(-1).fileId,file.fileId)
})
test('附件校验、历史翻页和停止后的迟到结果',async t=>{
  let release
  const runner=()=>new Promise(resolve=>{release=resolve})
  const {login,call,send,done}=await host(t,{runner})
  await login()
  for (const name of ['../bad.txt','bad.exe','image.png']) {
    await call('send',{content:'test',requestId:randomUUID(),file:{name,data:'YQ=='}},400)
  }
  await send('看看',randomUUID(),{file:{name:'ok.txt',data:'YQ=='}})
  await send('追加')
  await call('stop',{})
  release('不应返回')
  assert.deepEqual((await done()).map(item=>item.role),['user','user','system'])
  for(let i=0;i<26;i++) await send('/记忆')
  const chat=await call('chat')
  assert.ok(chat.more)
  assert.equal(chat.items.length,50)
  assert.equal((await call('chat?before='+chat.items[0].id)).items.length,5)
})
test('重启保留登录和对话，不重放执行中的请求，换密吊销旧登录',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'personal-bot-'))
  const database=join(dir,'bot.sqlite')
  try {
    const first=await host(t,{database,runner:()=>new Promise(()=>{})})
    const token=await first.login()
    await first.send('一个任务')
    await first.close()
    const second=await host(t,{database})
    second.setToken(token)
    assert.match((await second.done()).at(-1).content,/中断/)
    assert.equal(second.calls.length,0)
    await second.close()
    const third=await host(t,{database,config:{PASSWORD_HASH:await hashPassword('different-password')}})
    third.setToken(token)
    await third.call('chat',null,401)
    await third.close()
  } finally {rmSync(dir,{recursive:true,force:true})}
})
test('到期提醒只投递一次，取消后不再出现',()=>{
  const store=openStore(':memory:')
  store.run("INSERT INTO reminders(content,due) VALUES('休息',50)")
  assert.equal(store.deliverDue(49),0)
  assert.equal(store.deliverDue(51),1)
  assert.equal(store.deliverDue(60),0)
  assert.equal(store.page().items.length,1)
  store.db.close()
})
test('语音与聊天共用登录态，未配置密钥时仍可用文字聊天',async t=>{
  const {call,login}=await host(t)
  await call('voice/transcribe',{audio:'xyz'},401)
  await call('voice/speak',{id:1},401)
  await login()
  assert.equal((await call('chat')).voice,false)
  await call('voice/speak',{id:1},503)
})
test('只转写 M4A，只朗读匹配的助手消息，拼合分块 WAV 并修复长度',async t=>{
  const requests=[]
  const speechTransport=async (url,options)=>{
    const body=JSON.parse(options.body)
    requests.push({url,body})
    if(body.model==='qwen3-asr-flash') return Response.json({choices:[{message:{content:'  今天的安排。 '}}]})
    const bytes=Buffer.alloc(96)
    bytes.write('RIFF',0)
    bytes.write('WAVEfmt ',8)
    bytes.writeUInt16LE(1,20)
    bytes.writeUInt16LE(1,22)
    bytes.writeUInt32LE(24000,24)
    bytes.writeUInt16LE(16,34)
    bytes.write('data',36)
    const lines=[bytes.subarray(0,22),bytes.subarray(22)].map(chunk=>
      'data: '+JSON.stringify({output:{audio:{data:chunk.toString('base64')}}})+'\r\n\r\n')
    return new Response(lines.join('')+'data: [DONE]')
  }
  const {login,send,call,done}=await host(t,{config:{DASHSCOPE_API_KEY:'unit-test-only'},speechTransport})
  await login()
  assert.equal((await call('chat')).voice,true)
  const bytes=Buffer.alloc(48)
  await call('voice/transcribe',{audio:bytes.toString('base64')},400)
  bytes.write('ftyp',4)
  const audio=bytes.toString('base64')
  const {text}=await call('voice/transcribe',{audio})
  assert.equal(text,'今天的安排。')
  assert.equal(requests[0].body.messages[0].content[0].input_audio.data,'data:audio/m4a;base64,'+audio)
  const {id}=await send(text)
  const items=await done()
  const bot=items.find(m=>m.replyTo===id)
  assert.equal(bot.role,'bot')
  await call('voice/speak',{id},400)
  await call('voice/speak',{id:bot.id,index:99},400)
  const result=await call('voice/speak',{id:bot.id})
  const wav=Buffer.from(result.audio,'base64')
  assert.equal(result.more,false)
  assert.equal(wav.readUInt32LE(4),wav.length-8)
  assert.equal(wav.readUInt32LE(40),wav.length-44)
  assert.equal(requests.length,2)
  assert.equal(requests[1].body.model,'qwen3-tts-flash')
  assert.match(requests[1].body.input.text,/已收到你的消息/)
  await send('/clear')
  await call('voice/speak',{id:bot.id},400)
})
