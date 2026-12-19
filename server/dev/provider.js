import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'

// Local-only OpenAI wire fixture. Still exercises Pi's real HTTP client, tool loop and streaming.
export async function startFixture(slow = false) {
  const calls = []
  const server = createServer(async (req,res)=>{
    if (req.url !== '/v1/chat/completions' || req.headers.authorization !== 'Bearer test-only') {
      res.writeHead(403).end()
      return
    }
    let body = ''
    req.setEncoding('utf8')
    for await (const chunk of req) body += chunk
    const input = JSON.parse(body)
    const review = !input.tools?.length && input.messages[0]?.content.includes('not_a_claim')
    if (!review) calls.push(input)
    const last = input.messages.at(-1)
    const text = Array.isArray(last.content) ? last.content.map(c=>c.text||'').join('') : String(last.content)
    res.writeHead(200,{'Content-Type':'text/event-stream'})
    const id = randomUUID()
    const emit = (delta,finish_reason=null) => {
      const event = { id, object:'chat.completion.chunk', created:Math.floor(Date.now()/1000),
        model:input.model, choices:[{index:0,delta,finish_reason}] }
      res.write('data: '+JSON.stringify(event)+'\n\n')
    }
    function action(name,args) {
      emit({role:'assistant',tool_calls:[{index:0,id:'call_1',type:'function',function:{name,arguments:JSON.stringify(args)}}]})
      emit({},'tool_calls')
    }
    if (review) {
      emit({role:'assistant',content:'{"verdict":"not_a_claim","confidence":1}'},'stop')
    } else if (last.role==='user' && /^(记住|remember )/.test(text)) {
      action('remember',{content:text.replace(/^(记住|remember )/,'')})
    } else if (last.role==='user' && /^(提醒我|remind )/.test(text)) {
      action('remind',{time:new Date(Date.now()+3500).toISOString(),content:text.replace(/^(提醒我|remind )/,'')})
    } else if(last.role==='user' && /^(发文件|file )/.test(text)) {
      action('send_file',{name:'notes.md',content:'# Tokeny\n\n本地联调文件'})
    } else {
      const reply = last.role==='tool' ? '本地联调 · '+ text :
        '本地联调 · 已收到你的消息「'+text.slice(0,80)+'」。\n\nPi 已连通，当前使用模拟模型。'
      emit({role:'assistant',content:''})
      for(const piece of reply.match(/[\s\S]{1,5}/gu)) {
        if(slow) await sleep(110)
        if(res.destroyed) break
        emit({content:piece})
      }
      emit({},'stop')
    }
    res.end('data: [DONE]\n\n')
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  return {calls, config:{MODEL_BASE_URL:'http://127.0.0.1:'+server.address().port+'/v1',MODEL_ID:'fixture',MODEL_API_KEY:'test-only'},
    close(){server.close();server.closeAllConnections()} }
}
