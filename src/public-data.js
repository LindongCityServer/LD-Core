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
  const timer=setTimeout(()=>req.destroy(Error('timeout')),5000)
  req.on('close',()=>clearTimeout(timer)).on('error',reject)
 })
}
const str=v=>typeof v==='string'?v:''
function normalize(key,r){
 if(!r||r.error||['error','unavailable'].includes(r.meta?.sourceStatus))throw Error('source')
 const data=r.data
 if(key==='news'){
  if(!Array.isArray(data))throw Error('news')
  return data.filter(v=>!v.status||v.status==='published').map(v=>{
   if(!str(v.id)||!str(v.title)||typeof v.markdown!=='string'||!Number.isFinite(Date.parse(v.publishedAt)))throw Error('record')
   const token=crypto.createHash('sha256').update(JSON.stringify([v.id,v.title,v.markdown])).digest('hex')
   return {id:v.id,title:v.title,body:v.markdown,token,date:v.publishedAt.slice(0,10),time:Date.parse(v.publishedAt),expires:v.expiresAt?Date.parse(v.expiresAt):0}
  }).sort((a,b)=>b.time-a.time||a.id.localeCompare(b.id))
 }
 if(key==='lines')return data.lines.filter(l=>str(l.name)&&Array.isArray(l.stationStops)).map(l=>({name:l.name,stations:l.stationStops.map(s=>str(s.stationName)||str(s.name)).filter(Boolean)}))
 return data.markers.filter(m=>str(m.id)&&str(m.label)&&m.categoryId!=='player'&&!m.playerLocation&&m.transitOperationStatus!=='closed').map(m=>{
  const xy=m.geometry?.type==='Point'?m.geometry.coordinates:null
  const point=Array.isArray(xy)&&xy.length===2&&xy.every(Number.isFinite)?xy:null
  return {id:m.id,dest:m.label,aliases:Object.values(m.localizedLabels||{}).filter(str),category:str(m.categoryId),description:str(m.description),address:str(m.address),world:str(m.spatial?.worldId),point}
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
    let data
    for(let n=0;n<2;n++){
     try{data=normalize(key,await get(key));break}
     catch(e){if(n||/^(401|403|404|429)$/.test(e.message))throw e;await delay()}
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
module.exports={normalize,service}
if(typeof mc!=='undefined'){
 const dir='mods/LDPublicData',cfg=JSON.parse(fs.readFileSync(dir+'/settings.json','utf8'))
 if(cfg.enabled===true){
  const engine=service(dir)
  const run=()=>Promise.all(Object.keys(paths).map(k=>engine.sync(k))).catch(()=>{})
  run()
  const timer=setInterval(run,300000)
  const check=setInterval(async()=>{
   try{await fs.promises.unlink(dir+'/refresh');await engine.sync('news')}catch{}
  },1000)
  timer.unref?.();check.unref?.()
 }
}
