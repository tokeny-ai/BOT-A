// The desktop task uses Open-Meteo's local 15-minute readings and a small
// rain-event file. Store that state in the same transaction as the alert.
const forecast='https://api.open-meteo.com/v1/forecast?current=precipitation,rain&minutely_15=precipitation&timezone=Asia%2FShanghai&forecast_days=2'
const minute=60000
const localMs=text=>Date.parse(text+'+08:00')
const clock=ms=>new Date(ms+8*60*minute).toISOString().slice(11,16)
export function evaluateRain(data,last,now){
  const current=localMs(data.current?.time)
  const grid=data.minutely_15
  if(!Number.isFinite(current)||Math.abs(now-current)>30*minute||!Number.isFinite(data.current?.precipitation)||
     !Array.isArray(grid?.time)||!Array.isArray(grid.precipitation))throw Error('天气数据无效')
  const i=grid.time.indexOf(data.current.time)
  if(i<0)throw Error('缺少当前时段')
  const rain=grid.precipitation.slice(i,i+12)
  if(rain.length!==12||!rain.every((v,n)=>Number.isFinite(v)&&v>=0&&localMs(grid.time[i+n])===current+n*15*minute))throw Error('预报时段不完整')
  const updated={...last,lastCheckedAt:new Date(now).toISOString()}
  delete updated.note
  delete updated.pattern
  const first=rain.findIndex((v,index)=>v>0.1||(index===0&&data.current.precipitation>0))
  if(first<0){
    updated.drySince=last.drySince||now
    return {message:'',checkpoint:updated,status:'未来三小时未见明显降雨'}
  }
  const start=current+first*15*minute
  let end=start+15*minute
  for(let n=i+first+1;n<grid.time.length;n++){
    const t=localMs(grid.time[n])
    if(!Number.isFinite(t)||t-end>=2*60*minute)break
    if(grid.precipitation[n]>0.1)end=t+15*minute
  }
  const peak=Math.max(...rain)
  const previousEnd=Date.parse(last.rainEndEstimate)
  const same=!!last.lastAlertAt&&start<previousEnd+2*60*minute&&
    !(last.drySince&&start-last.drySince>=2*60*minute)
  delete updated.drySince
  updated.rainEndEstimate=new Date(same?Math.max(previousEnd,end):end).toISOString()
  if(same)return {message:'',checkpoint:updated,status:'同一场雨已提醒过'}
  updated.rainStart=new Date(start).toISOString()
  updated.lastAlertAt=new Date(now).toISOString()
  updated.peakMm15=peak
  const when=first===0?'现在':(clock(start)<clock(current)?'明天 ':'')+clock(start)+' 左右'
  const detail=peak>0?'，预报最密的 15 分钟约 '+peak+' 毫米':''
  return {message:(last.city || '')+when+'有雨'+detail+'，出门记得带伞。',checkpoint:updated,status:'已发降雨提醒'}
}
export async function runRain(t,schedule,signal,request=fetch){
  const previous=JSON.parse(t.checkpoint || '{}')
  const {latitude,longitude}=previous
  if (!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)
    throw Error('请在降雨任务中提供监控地点')
  const response=await request(forecast+'&latitude='+latitude+'&longitude='+longitude,{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])})
  if(!response.ok)throw Error('预报暂不可用')
  const result=evaluateRain(await response.json(),previous,Date.now())
  schedule.checkpoint=JSON.stringify(result.checkpoint)
  schedule.note=result.status
  return result.message
}

// Reuse a successful public forecast for immediate follow-ups. Never cache
// failures, test transports or a promise tied to another voice turn's signal.
const recentForecasts = new Map()
const forecastTTL = 2 * minute
// Look up only the requested public city, never a transcript or a device location.
export async function cityForecast(name,signal,request=fetch){
  const city=name.trim().replace(/市$/,'')
  if(!/^[\u3400-\u9fff]{2,10}$/.test(city))throw Error('请提供中文城市名称')
  signal.throwIfAborted()
  const cached = request === fetch && recentForecasts.get(city)
  if (cached && Date.now()-cached.at < forecastTTL && Math.abs(Date.now()-localMs(cached.value.current.time))<=30*minute) return cached.value
  const read=async url=>{
    const response=await request(url,{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(8500)])})
    if(!response.ok)throw Error('暂时无法读取天气')
    return response.json()
  }
  const match=async query=>{
    const places=await read('https://geocoding-api.open-meteo.com/v1/search?count=10&language=zh&format=json&countryCode=CN&name='+encodeURIComponent(query))
    return places.results?.filter(p=>p.name?.replace(/市$/,'')===city&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude))
      .sort((a,b)=>(b.population||0)-(a.population||0))[0]
  }
  const place=await match(city)??await match(city+'市')
  if(!place)throw Error('未准确匹配国内城市，请改用公开搜索')
  const url='https://api.open-meteo.com/v1/forecast?latitude='+place.latitude+'&longitude='+place.longitude+'&timezone=Asia%2FShanghai&forecast_days=3&current=temperature_2m,apparent_temperature,precipitation,wind_speed_10m,weather_code,is_day&hourly=precipitation_probability,precipitation&daily=temperature_2m_max,temperature_2m_min,precipitation_sum'
  const data=await read(url)
  if(!Number.isFinite(data.current?.temperature_2m)||!Number.isFinite(localMs(data.current.time))||Math.abs(Date.now()-localMs(data.current.time))>30*minute)throw Error('没有当前数据')
  const hourly=data.hourly
  const next=hourly.time.map((time,i)=>({time,probability:hourly.precipitation_probability[i],mm:hourly.precipitation[i]}))
    .filter(r=>r.time>=data.current.time).slice(0,10)
  const value = {source:'Open-Meteo',url,city:place.name,region:place.admin1,current:data.current,units:data.current_units,daily:data.daily,next}
  if(request===fetch){
    if(recentForecasts.size>=16)recentForecasts.delete(recentForecasts.keys().next().value)
    recentForecasts.set(city,{at:Date.now(),value})
  }
  return value
}
