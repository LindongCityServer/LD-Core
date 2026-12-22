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
  const timer=setTimeout(()=>req.destroy(Error('timeout')),12000)
  req.on('close',()=>clearTimeout(timer)).on('error',reject)
 })
}
const str=v=>typeof v==='string'?v:''
function anchor(g){
 const good=a=>Array.isArray(a)&&a.length===2&&a.every(Number.isFinite)
 const box=b=>b&&[(b.minX+b.maxX)/2,(b.minZ+b.maxZ)/2]
 const a=g?.coordinates
 let v
 switch(g?.type){
 case 'Point':v=a;break
 case 'Rectangle':v=box(g.bounds);break
 case 'MultiRectangle':v=box(g.rectangles?.[0]);break
 case 'LineString':case 'MultiPoint':v=a?.[0];break
 case 'Polygon':v=a?.[0]?.[0];break
 case 'MultiPolygon':v=a?.[0]?.[0]?.[0];break
 }
 return good(v)?v:null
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
 if(key==='lines')return data.lines.filter(l=>str(l.name)&&Array.isArray(l.stationStops)).map(l=>({name:l.name,stations:l.stationStops.map(s=>str(s.stationName)||str(s.name)).filter(Boolean)}))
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
  const run=()=>Promise.all(Object.keys(paths).map(async k=>{const ok=await engine.sync(k);logger.info('[YCT] '+k+' '+(ok?'updated':'cache'))})).catch(()=>logger.warn('[YCT] refresh failed'))
  run()
  const timers=require('node:timers')
  let next=Date.now()+45000,checking=false
  const check=timers.setInterval(async()=>{
   if(checking)return
   checking=true
   try{
    if(Date.now()>=next){
     next=Date.now()+300000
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
