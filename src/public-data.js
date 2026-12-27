'use strict';
const fs=require('node:fs'),https=require('node:https'),crypto=require('node:crypto')
const paths={news:'operations',places:'map/markers',lines:'transit/overview'}
const host='yct.shangxiaoguan.top'
function request(key){
 return new Promise((resolve,reject)=>{
  const req=https.get({hostname:host,path:'/api/v1/public/'+paths[key],headers:{Accept:'application/json'}},res=>{
   if(res.statusCode!==200){res.resume();reject(Error(String(res.statusCode)));return}
   const chunks=[];let size=0
   res.on('error',reject).on('data',chunk=>{
    if((size+=chunk.length)>8388608)return res.destroy(Error('size'))
    chunks.push(chunk)
   }).on('end',()=>{
    try{resolve(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))))}catch{reject(Error('invalid'))}
   })
  })
  const timer=setTimeout(()=>req.destroy(Error('timeout')),60000)
  req.on('close',()=>clearTimeout(timer)).on('error',reject)
 })
}
const str=v=>typeof v==='string'?v:''
function anchor(g){
 const good=a=>Array.isArray(a)&&a.length===2&&a.every(Number.isFinite)
 const box=b=>b&&[(b.minX+b.maxX)/2,(b.minZ+b.maxZ)/2]
 const a=g?.coordinates
 const area=r=>r?(r.maxX-r.minX)*(r.maxZ-r.minZ):0
 function middle(points,line){
  const ps=(points||[]).filter(good)
  if(!ps.length)return null
  const distance=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])
  if(!line){
   const mean=[0,1].map(i=>ps.reduce((n,p)=>n+p[i],0)/ps.length)
   return ps.sort((p,q)=>distance(p,mean)-distance(q,mean))[0]
  }
  let d=ps.slice(1).reduce((n,p,i)=>n+distance(p,ps[i]),0)/2
  for(let i=1;i<ps.length;i++){
   const p=ps[i-1],q=ps[i],n=distance(p,q)
   if(n&&d<=n)return p.map((x,k)=>x+(q[k]-x)*d/n)
   d-=n
  }
  return ps[0]
 }
 function interior(rings){
  const outer=rings?.[0]?.filter(good)
  if(!outer?.length)return null
  const ys=outer.map(p=>p[1]),lo=Math.min(...ys),hi=Math.max(...ys)
  let best=null,width=0
  for(const f of [.5,.25,.75,.125,.875]){
   const y=lo+(hi-lo)*f,xs=[]
   for(const ring of rings)for(let i=0;i<ring.length;i++){
    const [x,z]=ring[i],[u,w]=ring[(i+1)%ring.length]
    if((z>y)!==(w>y))xs.push(x+(u-x)*(y-z)/(w-z))
   }
   xs.sort((a,b)=>a-b)
   for(let i=1;i<xs.length;i+=2)if(xs[i]-xs[i-1]>width){
    width=xs[i]-xs[i-1];best=[(xs[i]+xs[i-1])/2,y]
   }
  }
  return best
 }
 let v
 switch(g?.type){
 case 'Point':v=a;break
 case 'Rectangle':v=box(g.bounds);break
 case 'MultiRectangle':v=box(g.rectangles?.slice().sort((p,q)=>area(q)-area(p))[0]);break
 case 'LineString':v=middle(a,true);break
 case 'MultiPoint':v=middle(a,false);break
 case 'Polygon':v=interior(a);break
 case 'MultiPolygon':v=a?.map(interior).find(good);break
 }
 return good(v)?v:null
}


// Keep the published line-wide hours separate from directional departures.
function clockValue(v){
 const m=/^([01]?\d|2[0-3]):([0-5]\d)$/.exec(str(v).trim())
 return m?m[1].padStart(2,'0')+':'+m[2]:''
}
function serviceWindow(list){
 if(!Array.isArray(list))return ''
 const times=list.map(clockValue).filter(Boolean).sort()
 return times.length?times[0]+'-'+times[times.length-1]:''
}
function transitLine(l){
 const stations=l.stationStops.map(s=>str(s?.stationName)||str(s?.name)).filter(Boolean)
 const first=clockValue(l.firstLastBus?.first),last=clockValue(l.firstLastBus?.last)
 const fare=str(l.fare).trim()
 const down=serviceWindow(l.departureTimesByDirection?.down)||serviceWindow(l.departureTimes)
 const up=serviceWindow(l.departureTimesByDirection?.up)
 const times=up?[down||'—',up]:down?[down]:[]
 return {name:l.name,stations,firstLastBus:{first,last},fare,times}
}

function normalize(key,r){
 if(!r||r.error||['error','unavailable'].includes(r.meta?.sourceStatus))throw Error('source')
 const data=r.data
 if(key==='news'){
  if(!Array.isArray(data))throw Error('news')
  return data.filter(v=>!v.status||v.status==='published').map(v=>{
   if(!str(v.id)||!str(v.title)||typeof v.markdown!=='string')throw Error('record')
   const display=str(v.displayDate).trim().match(/^([0-9]{4}-[0-9]{2}-[0-9]{2})(?:[ T]([0-9]{1,2}):([0-9]{2}))?$/)
   const when=Number.isFinite(Date.parse(v.publishedAt))?v.publishedAt:display?display[1]+'T'+(display[2]||'00').padStart(2,'0')+':'+(display[3]||'00')+':00+08:00':''
   if(!Number.isFinite(Date.parse(when)))return null
   const token=crypto.createHash('sha256').update(JSON.stringify([v.id,v.title,v.markdown])).digest('hex')
   return {id:v.id,title:v.title,body:v.markdown,token,date:display?.[1]||when.slice(0,10),time:Date.parse(when),expires:v.expiresAt?Date.parse(v.expiresAt):0}
  }).filter(Boolean).sort((a,b)=>b.time-a.time||a.id.localeCompare(b.id))
 }
 if(key==='lines')return data.lines.filter(l=>str(l.name)&&Array.isArray(l.stationStops)).map(transitLine)
 return data.markers.filter(m=>str(m.id)&&str(m.label)&&m.categoryId!=='player'&&!m.playerLocation&&m.transitOperationStatus!=='closed').map(m=>{
  const point=anchor(m.geometry)
  return {id:m.id,dest:m.label,aliases:Object.values(m.localizedLabels||{}).filter(str),category:str(m.categoryId),description:str(m.description),address:str(m.address),world:str(m.spatial?.worldId),point,approx:m.geometry?.type!=='Point'}
 })
}
function service(dir,get=request,delay=()=>new Promise(r=>setTimeout(r,750))){
 const pending=new Map(),last=new Map()
 function sync(key,force=false){
  if(pending.has(key))return pending.get(key)
  if(!force&&Date.now()-(last.get(key)||0)<15000)return Promise.resolve(false)
  last.set(key,Date.now())
  const file=dir+'/'+key+'.json'
  let job=(async()=>{
   try{
    let data,partial=false
    for(let n=0;n<2;n++){
     try{const result=await get(key);partial=!!result.meta?.message?.includes('旧内容数据读取失败');data=normalize(key,result);break}
     catch(e){if(n||/^(401|403|404|429)$/.test(e.message))throw e;await delay()}
    }
    if(key!=='news'&&!data.length)throw Error('empty dataset')
    if(key==='news'&&fs.existsSync(file)){
     // The legacy archive can be temporarily unavailable even with HTTP 200.
     // Only retain it when the upstream explicitly reports partial results.
     if(partial){
      const prior=JSON.parse(await fs.promises.readFile(file,'utf8'))
      const ids=new Set(data.map(n=>n.id))
      data.push(...prior.data.filter(n=>!ids.has(n.id)))
      data.sort((a,b)=>b.time-a.time||a.id.localeCompare(b.id))
     }
    }
    await fs.promises.writeFile(file+'.tmp',JSON.stringify({at:Date.now(),data}))
    await fs.promises.rename(file+'.tmp',file)
    await fs.promises.unlink(file+'.stale').catch(()=>{})
    return true
   }catch(e){
    const value=['401','403'].includes(e.message)?'denied':'stale'
    if(value==='denied'||!fs.existsSync(file+'.stale'))await fs.promises.writeFile(file+'.stale',value).catch(()=>{})
    return false
   }finally{pending.delete(key)}
  })()
  pending.set(key,job);return job
 }
 return {sync}
}
function refreshInterval(cfg){
 return (cfg?.refreshHours===1?1:5)*60*60*1000
}
function refreshAt(dir,key,cfg){
 try{
  const file=dir+'/'+key+'.json'
  if(fs.existsSync(file+'.stale'))return 0
  const {at,data}=JSON.parse(fs.readFileSync(file,'utf8'))
  // Older snapshots only contain names and stops. Unpublished values are valid.
  if(key==='lines'&&(!Array.isArray(data)||!data.every(row=>
   typeof row?.fare==='string'&&Array.isArray(row.times)&&row.times.every(t=>typeof t==='string')&&
   typeof row.firstLastBus?.first==='string'&&typeof row.firstLastBus?.last==='string'
  )))return 0
  if(Number.isFinite(at)&&at>0&&at<=Date.now()&&Array.isArray(data)&&(key==='news'||data.length))return at+refreshInterval(cfg)
 }catch{}
 return 0
}
module.exports={normalize,service,refreshAt}
if(typeof mc!=='undefined'){
 const dir='mods/LDPublicData',cfg=JSON.parse(fs.readFileSync(dir+'/settings.json','utf8'))
 if(cfg.enabled===true){
  const engine=service(dir)
  const keys=Object.keys(paths)
  const refreshMs=refreshInterval(cfg)
  const next=new Map(keys.map(k=>[k,refreshAt(dir,k,cfg)]))
  const run=()=>Promise.all(keys.filter(k=>Date.now()>=next.get(k)).map(async k=>{
   next.set(k,Date.now()+refreshMs)
   const ok=await engine.sync(k)
   logger.info('[YCT] '+k+' '+(ok?'updated':'cache'))
  })).catch(()=>logger.warn('[YCT] refresh failed'))
  run()
  const timers=require('node:timers')
  let checking=false
  const check=timers.setInterval(async()=>{
   if(checking)return
   checking=true
   try{
    if(keys.some(k=>Date.now()>=next.get(k))){
     logger.info('[YCT] scheduled refresh')
     await run()
    }
    if(fs.existsSync(dir+'/refresh')){
     await fs.promises.unlink(dir+'/refresh')
     await engine.sync('news')
    }
   }catch{logger.warn('[YCT] refresh unavailable')}
   finally{checking=false}
  },2000)
 }
}
