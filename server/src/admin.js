import {readFileSync} from 'node:fs'
import {z} from 'zod'
import {getSetting,putSetting} from './bot-store.js'

const html=readFileSync(new URL('admin.html',import.meta.url))
const switches=['omni','fastChat','search','browser','skills','automation','canvas','photos','narration']
const limits=z.object({model:z.string().regex(/^[a-zA-Z0-9_./-]{1,100}$/),...Object.fromEntries(switches.map(k=>[k,['canvas','photos','narration'].includes(k)?z.boolean().optional():z.boolean()]))}).strict()
export function showAdmin(res){
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"})
 res.end(html)
}
export function admin(store,config){
 let models=[config.MODEL_ID],expires=0
 async function read(){
   if(config.MODEL_BASE_URL==='https://api.deepseek.com'&&Date.now()>expires){
     expires=Date.now()+300000
     try{
       const res=await fetch('https://api.deepseek.com/models',{headers:{Authorization:'Bearer '+config.MODEL_API_KEY},signal:AbortSignal.timeout(5500),redirect:'error'})
       const list=(await res.json()).data.map(x=>x.id).filter(x=>/^deepseek-[a-z0-9.-]+$/.test(x))
       models=[...new Set([config.MODEL_ID,...list])]
     }catch{}
   }
   const model=getSetting(store,'model',config.MODEL_ID)
   return {models:[...new Set([...models,model])],model,assistant:'BOT-A',
     flags:Object.fromEntries(switches.map(k=>[k,getSetting(store,k,k==='fastChat'?'off':'on')==='on'])),
     voice:!!config.DASHSCOPE_API_KEY,browser:!!config.BROWSER_TOKEN,
     memories:store.get('select count(*) n from memory').n,archive:store.get('select count(*) n from archive').n,
     jobs:store.get("select count(*) n from tasks where state in ('running','ready')").n}
 }
 function save(body){
   const values=limits.parse(body)
   z.enum([...models,getSetting(store,'model',config.MODEL_ID)]).parse(values.model)
   store.transaction(()=>{
     for(const key of switches)if(values[key]!==undefined)putSetting(store,key,values[key]?'on':'off')
     putSetting(store,'model',values.model)
   })
   return {ok:true}
 }
 return {read,save}
}
