import assert from 'node:assert/strict'
import {test} from 'node:test'
import {EventEmitter,once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
import WebSocket from 'ws'
import {createService} from '../src/http.js'
import {openStore} from '../src/store.js'
import {tasks} from '../src/tasks.js'
import {hashPassword} from '../src/account.js'
import {botTools} from '../src/bot-tools.js'
import {nextBotScheduledRunAt} from '../src/desktop.js'

function privateTurn(t){
 const store=openStore(':memory:')
 const key=store.message('user','帮我测试',null,'running')
 const d=botTools({store,job:{id:key},services:{reviewer:{ complete: async () => ({ message: { content: '{"verdict":"unbacked","confidence":1}' } }) }},signal:new AbortController().signal,onChange(){}})
 t.after(async()=>{await d.close();store.db.close()})
 return {store,d,call:async(name,body)=> (await d.tools.find(x=>x.name===name).execute('case',body)).content[0].text}
}
test('公开投递去重、A2UI 选项及未执行任务的完成声明',async t=>{
 const {call,store,d}=privateTurn(t)
 await assert.rejects(call('send_message',{text:'我已经帮你设置提醒了。'}),/执行记录/)
 assert.equal(store.page().items.length,1)
 const options={question:'喜欢哪种？',options:[{label:'蓝色'},{label:'白色'}]}
 await call('ask_options',options);await call('ask_options',options)
 assert.equal(await d.finish('内部输出'),null)
 const item=store.page().items.at(-1)
 assert.equal(item.content,options.question)
 assert.equal(store.page().items.length,2)
 assert.equal(item.surface[0].createSurface.surfaceId,item.surface[1].updateComponents.surfaceId)
 assert.equal(item.surface[1].updateComponents.components.filter(n=>n.component==='Button').length,2)
})
test('私有记忆按版本更新，同一关键词可以检索迁入历史，百分号按字面量查找',async t=>{
 const {call,store}=privateTurn(t)
 await call('remember',{content:'喜欢蓝色'})
 await call('remember',{id:1,version:1,content:'喜欢绿色'})
 await assert.rejects(call('forget',{id:1,version:1}))
 assert.match(await call('recall',{query:'绿色'}),/喜欢绿色/)
 store.run("INSERT INTO archive VALUES ('an-event','user','预算提高 5%',1234)")
 assert.equal(JSON.parse(await call('search_conversation_history',{query:'%'})).length,1)
 await call('forget',{id:1,version:2})
 assert.equal(await call('recall',{}),'[]')
})
test('任务持久化调度，错过周期不补跑，取消后旧结果不得发布',async t=>{
 const store=openStore(':memory:')
 let finish
 const runner=()=>new Promise(resolve=>{finish=resolve})
 const s=tasks(store,runner,()=>{})
 t.after(()=>{s.close();store.db.close()})
 assert.equal(nextBotScheduledRunAt(100,60,225),280)
 const {id}=s.manage({action:'start',prompt:'写一段摘要'},true)
 s.tick()
 assert.equal(s.manage({action:'status',taskId:id},true).state,'running')
 s.manage({action:'cancel',taskId:id},true)
 finish('不应发布')
 await sleep(30)
 assert.equal(store.page().items.length,0)
 assert.equal(s.manage({action:'status',taskId:id},true).state,'cancelled')
})
test('模型管理和实时连接共用私有账号，懂得闲聊与任务的区别',async t=>{
 const password=randomUUID()
 const config={ACCOUNT_NAME:'owner',PASSWORD_HASH:await hashPassword(password),MODEL_ID:'test-model',DASHSCOPE_API_KEY:'do-not-return'}
 let n=0
 const remote=new EventEmitter()
 remote.readyState=1
 remote.close=()=>{remote.readyState=3}
 remote.send=()=>{}
 const synth=new EventEmitter()
 synth.readyState=1
 synth.close=()=>{synth.readyState=3}
 let utterance
 synth.send=raw=>{const e=JSON.parse(raw);if(e.type==='input_text_buffer.append')utterance=e.text}
 const app=createService({database:':memory:',config,realtimeConnect:model=>model.includes('-tts-')?synth:remote,runner:async({job})=>{n++;return job.content+' 收到'}})
 app.server.listen(0,'127.0.0.1')
 await once(app.server,'listening')
 t.after(()=>app.close())
 const host='127.0.0.1:'+app.server.address().port
 let token
 const api=async(path,body)=>fetch('http://'+host+'/v1/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:body?JSON.stringify(body):undefined})
 assert.equal((await api('admin')).status,401)
 token=(await (await api('login',{username:'owner',password})).json()).token
 const settings=await (await api('admin')).json()
 assert.doesNotMatch(JSON.stringify(settings),/do-not-return|PASSWORD_HASH/)
 assert.equal((await api('admin',{model:'invented',...settings.flags})).status,400)
 assert.equal(settings.flags.fastChat,false)
 assert.equal((await api('admin',{model:'test-model',...settings.flags,fastChat:true})).status,200)
 const socket=new WebSocket('ws://'+host+'/v1/voice/live',{headers:{Authorization:'Bearer '+token}})
 await once(socket,'open')
 const received=[]
 socket.on('message',raw=>received.push(JSON.parse(raw)))
 const fire=(type,more={})=>remote.emit('message',JSON.stringify({type,...more}))
 fire('session.updated')
 fire('input_audio_buffer.speech_stopped')
 fire('response.audio.delta',{delta:'UENNLQ=='})
 fire('conversation.item.input_audio_transcription.completed',{transcript:'请提醒我读书'})
 fire('response.done',{response:{output:[{type:'function_call',name:'delegate',call_id:'one',arguments:'{"request":"/clear"}'}]}})
 for(let i=0;i<50&&!received.some(x=>x.type==='reply');i++)await sleep(15)
 assert.equal(n,1)
 assert.equal(received.some(x=>x.type==='audio'),false)
 assert.equal(received.find(x=>x.type==='reply')?.text,'请提醒我读书 收到')
 synth.emit('message',JSON.stringify({type:'session.updated'}))
 assert.equal(received.find(x=>x.type==='reply')?.screen?.content,'请提醒我读书 收到')
 assert.equal(utterance,'请提醒我读书 收到')
 synth.emit('message',JSON.stringify({type:'response.audio.delta',delta:'UENNLQ=='}))
 synth.emit('message',JSON.stringify({type:'response.audio.done'}))
 await once(socket,'close')
 assert.equal(received.filter(x=>x.type==='audio').length,1)
 assert.equal((await (await api('chat')).json()).items.length,2)
})

test('默认每轮语音经主模型处理，阿里只识别和播报已投递的答复',async t=>{
 const password=randomUUID()
 const config={ACCOUNT_NAME:'owner',PASSWORD_HASH:await hashPassword(password),MODEL_ID:'test-model',DASHSCOPE_API_KEY:'mock'}
 const events=[],models=[],jobs=[]
 const connection=model=>{
   const ws=new EventEmitter()
   models.push(model)
   ws.readyState=1
   ws.close=()=>{ws.readyState=3;ws.emit('close')}
   const emit=(type,body={})=>ws.emit('message',JSON.stringify({type,...body}))
   ws.send=data=>{
     const event=JSON.parse(data)
     events.push(event)
     if(event.type==='session.update'){
       emit('session.updated')
       if(model.includes('-asr-')){
         emit('conversation.item.input_audio_transcription.text',{text:'我这边',stash:'晴'})
         emit('input_audio_buffer.speech_stopped')
         emit('conversation.item.input_audio_transcription.completed',{transcript:'我这边晴天。'})
       }
     }else if(event.type==='input_text_buffer.commit'){
       emit('response.audio.delta',{delta:'UENNLQ=='})
       emit('response.audio.done')
     }
   }
   setTimeout(()=>emit('session.created'),25)
   return ws
 }
 const app=createService({database:':memory:',config,realtimeConnect:connection,runner:async({job})=>{
   jobs.push(job);return '嗯，天晴了。'
 }})
 app.server.listen(0,'127.0.0.1')
 await once(app.server,'listening')
 t.after(()=>app.close())
 const host='127.0.0.1:'+app.server.address().port
 const login=await fetch('http://'+host+'/v1/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'owner',password})})
 const token=(await login.json()).token
 const socket=new WebSocket('ws://'+host+'/v1/voice/live',{headers:{Authorization:'Bearer '+token}})
 const received=[]
 socket.on('message',raw=>received.push(JSON.parse(raw)))
 await once(socket,'close',{signal:AbortSignal.timeout(5000)})
 assert.deepEqual(received.find(e=>e.type==='partial'),{type:'partial',stable:'我这边',draft:'晴'})
 assert.deepEqual(models,['qwen3-asr-flash-realtime','qwen3-tts-flash-realtime'])
 assert.equal(jobs.length,1)
 assert.equal(jobs[0].voice,1)
 assert.equal(jobs[0].content,'我这边晴天。')
 const transcript=received.find(e=>e.type==='transcript')
 assert.ok(transcript.requestId)
 const retried=await fetch('http://'+host+'/v1/send',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({requestId:transcript.requestId,content:transcript.text,voice:true})})
 assert.equal(retried.status,202)
 assert.equal((await retried.json()).id,received.find(e=>e.type==='delegated').id)
 assert.equal(jobs.length,1)
 assert.equal(events.find(e=>e.type==='input_text_buffer.append').text,'嗯，天晴了。')
 const reply=received.find(e=>e.type==='reply')
 assert.equal(reply.screen.replyTo,reply.id)
 assert.equal(reply.screen.content,'嗯，天晴了。')
 assert.equal(received.filter(e=>e.type==='audio').length,1)
 assert.ok(!received.some(e=>e.type==='read'))
 assert.equal(received.at(-1).type,'done')
})
