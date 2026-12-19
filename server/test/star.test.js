import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
import {openStore} from '../src/store.js'
import {importStar} from '../src/star.js'
import {currentTasks,memoryContext} from '../src/continuity.js'
import {dialogue} from '../src/turn-context.js'
import {cityForecast,evaluateRain} from '../src/rain.js'
import {tasks} from '../src/tasks.js'
import {botTools} from '../src/bot-tools.js'

function setup(t){
  const store=openStore(':memory:')
  t.after(()=>store.db.close())
  const now=Date.now()
  const data={star:{id:'bot',name:'示例助手',description:'test',instructions:'指令'},
    memories:[{memory_id:'one',importance:8,category:'preference',content:'喜好',description:'示例',previous:[
      {version:'rev-1',content:'以前的记录',created_at:now-1000}]}],
    history:[{event_id:'abc',content:'对话片段',role:'user',created_at:now-1000}],
    jobs:[{id:'job',title:'每日追踪',prompt:'每日核实',kind:'scheduled',state:'scheduled',run_count:2,max_runs:1000,
      next_run_at:now-15*60000,interval_ms:86400000,last_run_at:now-90000000,created_at:now-100000000,updated_at:now,profile:'recruit',checkpoint:'基线'}]}
  return {data,store}
}

test('预览完整回滚，保留已有手机对话，补齐旧快照，取消和遗忘后重复导入不复活',t=>{
  const {data,store}=setup(t)
  store.message('user','已有对话',null,'done')
  store.run("insert into settings values('starImported','123')")
  store.run("insert into memory(content,source) values('喜好','one')")
  store.run("insert into archive values('abc','user','对话片段',1)")
  const preview=importStar(store,data,true)
  assert.equal(preview.tasks[0].remaining,998)
  assert.ok(preview.tasks[0].due>Date.now())
  assert.deepEqual(store.all('select * from tasks'),[])
  assert.equal(store.get('select count(*) n from memory_history').n,0)
  const r=importStar(store,data)
  assert.deepEqual([r.history,r.previous,r.memories],[1,1,1])
  assert.equal(store.page().items[0].content,'已有对话')
  assert.match(currentTasks(store)[0],/每日追踪.*每天.*下次/)
  const prompt=memoryContext(store,{overview:true})
  for(const text of ['以前的记录','对话片段','喜好','每日追踪'])assert.ok(prompt.includes(text))
  assert.ok(!memoryContext(store).includes('以前的记录'))
  store.run('delete from memory')
  store.run("update tasks set state='cancelled'")
  const again=importStar(store,data)
  assert.equal(again.previous+again.memories,0)
  assert.equal(again.tasks[0].state,'cancelled')
  assert.deepEqual(currentTasks(store),[])
})

test('语音文字共用工具，是否闲聊由模型选择',async t=>{
 const {store}=setup(t)
 const {scripted}=await import('../support/model.mjs')
 const {run,requests}=scripted(t,'早安。','收到。')
 for(const content of ['早上好！','我就在杭州。']){
   const id=store.message('user',content,null,'running')
   await run({store,job:{id,content,voice:1},onChange(){},signal:AbortSignal.timeout(4000)})
 }
 for(const r of requests)assert.ok(r.tools.some(t=>t.function.name==='manage_bot_work'))
})

test('问候和身边实况不混入旧任务，纠正能接上前文，追问保留主模型工具',t=>{
  const {store,data}=setup(t)
  importStar(store,data)
  store.message('bot','你那边下雨吗？')
  const id=store.message('user','我现在在杭州',null,'done')
  store.message('bot','知道了',null,null,id)
  const job={id:id+2,voice:true,content:'我都说了，我这边晴天。'}
  const context=JSON.stringify(dialogue(store,job,{}))
  assert.match(context,/我现在在杭州/)
  assert.doesNotMatch(context,/你那边下雨/)
  assert.doesNotMatch(memoryContext(store),/每日追踪/)
})

test('降雨监控只在有雨时发布，同一场雨不重复，间隔数小时再次提醒',()=>{
  const now=Date.parse('2026-06-01T13:00:00+08:00')
  const data={current:{time:'2026-06-01T13:00',precipitation:0},minutely_15:{
    time:Array.from({length:16},(_,i)=>new Date(now+28800000+i*900000).toISOString().slice(0,16)),
    precipitation:Array(16).fill(0)}}
  assert.equal(evaluateRain(data,{},now).message,'')
  data.minutely_15.precipitation[3]=0.4
  const a=evaluateRain(data,{},now)
  assert.match(a.message,/13:45/)
  assert.equal(evaluateRain(data,a.checkpoint,now).message,'')
  assert.match(evaluateRain(data,{...a.checkpoint,rainEndEstimate:'2026-06-01T09:00:00+08:00'},now).message,/13:45/)
  data.minutely_15.precipitation[5]=null
  assert.throws(()=>evaluateRain(data,{},now))
})

test('按地名精准匹配，补试带市后缀，只发送必要参数',async()=>{
  const urls=[]
  const data=await cityForecast('青岛',new AbortController().signal,async url=>{
    urls.push(url)
    return {ok:true,json:async()=>urls.length===1?{}:urls.length===2?{results:[{name:'青岛市',latitude:24,longitude:118}]}:{
      current:{temperature_2m:20,time:new Date(Date.now()+28800000).toISOString().slice(0,16)},hourly:{time:[]}}}
  })
  assert.equal(data.city,'青岛市')
  assert.equal(urls.length,3)
  await assert.rejects(cityForecast('https://example.com',new AbortController().signal))
})

test('任务核对失败静默保留基线和下一轮，没有证据不能写入基线',async t=>{
  const {store,data}=setup(t)
  importStar(store,data)
  store.run('update tasks set due=1')
  const job={background:store.get('select * from tasks'),schedule:{}}
  const d=botTools({store,job,onChange(){},signal:new AbortController().signal})
  const tool=d.tools.find(x=>x.name==='save_task_baseline')
  await assert.rejects(tool.execute('id',{summary:'无变化'}),/取得公开/)
  await d.close()
  const scheduler=tasks(store,async()=>{throw Error('网络故障')},()=>{})
  scheduler.tick()
  await sleep(30)
  scheduler.close()
  const row=store.get('select * from tasks')
  assert.equal(row.state,'ready')
  assert.equal(row.checkpoint,'基线')
  assert.match(row.statusNote,/重试/)
  assert.ok(row.due>Date.now())
  assert.equal(store.page().items.length,0)
})
