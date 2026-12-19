import {getSetting,putSetting} from './bot-store.js'
import {nextBotScheduledRunAt} from './desktop.js'

// Both databases stay independent. Reapplying the same snapshot must not undo
// local cancellations, changes to task checkpoints or an explicit /忘记.
export function importStar(store,{star,memories,history,jobs},preview=false){
  if(!star.name?.trim()||!star.id||!memories.length)throw Error('快照不完整')
  const {get,run,transaction}=store
  const summary=()=>({
    memories:get("SELECT count(*) n FROM memory WHERE source IS NOT NULL").n,
    previous:get('SELECT count(*) n FROM memory_history').n,
    history:get('SELECT count(*) n FROM archive').n,
    tasks:store.all('SELECT state,profile,runCount,remaining,due,length(checkpoint) bytes FROM tasks WHERE sourceKey IS NOT NULL')
  })
  const now=Date.now()
  const rollback=new Error('preview')
  let result
  try{
    transaction(()=>{
      if(getSetting(store,'starSnapshot')){
        if(getSetting(store,'starSnapshot')!==star.id)throw Error('迁移来源不一致')
        result={alreadyImported:true,...summary()}
        return
      }
      const initial=Number(getSetting(store,'starImported','0'))
      if(!initial){
        putSetting(store,'name','BOT-A')
        putSetting(store,'description',star.description.replaceAll(star.name,'BOT-A'))
        putSetting(store,'persona',star.instructions.replaceAll(star.name,'BOT-A'))
        putSetting(store,'starImported',now)
      }
      for(const m of memories){
        let row=get('SELECT * FROM memory WHERE source=?',m.memory_id)
        if(!row){
          if(initial && !(m.created_at>initial))continue
          run('INSERT OR IGNORE INTO memory(content,source,importance) VALUES(?,?,?)',m.content,m.memory_id,m.importance??3)
          row=get('SELECT * FROM memory WHERE source=?',m.memory_id)
        }
        if(!row||row.version!==1)continue
        run('UPDATE memory SET description=?,category=?,importance=?,content=? WHERE id=?',m.description||'',m.category||'',m.importance??3,m.content,row.id)
        for(const r of m.previous)run('INSERT OR IGNORE INTO memory_history VALUES(?,?,?,?)',row.id,r.version,r.content,r.created_at)
      }
      for(const h of history)run('INSERT OR IGNORE INTO archive VALUES(?,?,?,?)',h.event_id,h.role,h.content,h.created_at)
      for(const j of jobs){
        const left=Math.max(0,j.max_runs-j.run_count)
        let state=j.state==='completed'||!left?'done':j.state==='scheduled'?'ready':j.state==='waiting_user'?'waiting':'paused'
        const interval=j.interval_ms||0
        let due=j.next_run_at
        if(state==='ready'&&!(due>now)){
          if(due>0&&interval>=60000)due=nextBotScheduledRunAt(due,interval,now)
          else state='paused'
        }
        if(state==='ready'&&get("SELECT id FROM tasks WHERE prompt=? AND state IN ('ready','running','paused','waiting')",j.prompt))
          throw Error('存在同一活动任务，请核对')
        run('INSERT INTO tasks(kind,title,prompt,due,intervalMs,remaining,state,created,updated,sourceKey,profile,checkpoint,runCount,lastRun) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
          j.kind,j.title,j.prompt,due,interval,state==='done'?0:left,state,j.created_at,j.updated_at,j.id,j.profile||'',j.checkpoint||'',j.run_count,j.last_run_at)
        if(j.profile==='recruit'){
          const latest=j.checkpoint.split('\n').filter(s=>/^## \d{4}-\d\d-\d\d/.test(s)).at(-1)
          if(latest)run('UPDATE tasks SET statusNote=? WHERE sourceKey=?',latest.slice(3,180),j.id)
        }
      }
      putSetting(store,'starSnapshot',star.id)
      result=summary()
      if(preview)throw rollback
    })
  }catch(e){if(e!==rollback)throw e}
  return result
}
