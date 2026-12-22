
// These menus run inside TpSystem. No coordinates or prices come from a player command.
function smartPlaces(p,view){
 const base='mods/LDPublicData/'
 const cfg=JSON.parse(File.readFrom(base+'settings.json'))
 function cached(key){
  const file=base+key+'.json'
  if(!cfg.enabled||!File.exists(file)||File.exists(file+'.stale')&&File.readFrom(file+'.stale')==='denied')return null
  let result
  try{result=JSON.parse(File.readFrom(file))}catch{return null}
  if(!Array.isArray(result?.data)||!Number.isFinite(result.at))return null
  result.live=!File.exists(file+'.stale')&&Date.now()-result.at<360000
  return result
 }
 const data=cached('places'),transit=cached('lines')
 function menu(pl,key,body,buttons,callback,items){
  const f=new TpDialog('simple');f.smart=key;f.content=body;f.buttons=buttons;f.records=items
  tpSend(pl,f,callback)
 }
 const show=(pl,key)=>smartPlaces(pl,key)
 function offline(pl){
  menu(pl,'poiOffline',C.poiDown,[C.back,C.warp,C.retry],(q,i)=>{
   if(i===2)show(q,view)
   if(i===1)WarpForm(q)
   if(i===0)q.runcmd('ldcore')
  })
 }
 if(!data&&view!=='traffic'||view==='traffic'&&!transit)return offline(p)
 const labels=cfg.categories||{}
 const category=m=>labels[m.category]||m.category
 const isLine=view==='traffic'
 const places=(data?.data||[]).map(m=>({...m,category:category(m)}))
 const all=isLine?transit.data.map(l=>({dest:l.name,category:C.traffic,line:l})):places
 if(view==='lookup'){
  for(const l of transit?.data||[])all.push({dest:l.name,category:C.traffic,line:l})
  for(const n of cached('news')?.data||[])if(!n.expires||n.expires>Date.now())all.push({dest:n.title,category:C.news,news:n.token})
 }
 function route(pl,m){
  const names=[m.dest,...(m.aliases||[])]
  const routes=m.line?[m.line]:(transit?.data||[]).filter(l=>l.stations.some(t=>names.includes(t)))
  const body=routes.slice(0,5).map(l=>l.name+'\n'+l.stations.join(' → ')).join('\n\n')||C.noPlace
  const options=[C.back,C.showPass]
  if(!m.line)options.push(C.jumpVia)
  menu(pl,'route',body,options,(q,i)=>{
   if(i===0)show(q,view)
   if(i===1)q.runcmd('ldcore wallet')
   if(i===2&&!m.line)detail(q,m,false)
  })
 }
 function resolve(pl,m,ground){
  if(pl.pos.dimid!==0)return {reason:C.wrongDim}
  const rule=cfg.landings?.[m.id]
  if(!data?.live||Date.now()-data.at>360000||!Config.Warp.Enable||!m.point||!rule||
   !m.world||rule.world!==(m.world||'')||rule.dimid!==0||!Number.isSafeInteger(rule.y))return {reason:C.poiNo}
  const [x,z]=m.point.map(Math.round)
  if(x!==rule.x||z!==rule.z||Math.abs(x)>29999984||Math.abs(z)>29999984)return {reason:C.poiNo}
  const block=y=>{try{return mc.getBlock(x,y,z,0)?.type}catch{return ''}}
  const air=y=>block(y)==='minecraft:air'
  const safe=y=>Number.isInteger(y)&&y>=-63&&y<=318&&air(y)&&air(y+1)
  const flying=pl.gameMode===1&&pl.isFlying===true
  const sky=flying&&rule.skyY>rule.y&&safe(rule.skyY)
  const y=sky&&!ground?rule.skyY:rule.y
  if(!safe(y)||y===rule.y&&(!Array.isArray(cfg.floorBlocks)||!cfg.floorBlocks.includes(block(y-1))))return {reason:C.poiNo}
  const distance=Math.hypot(pl.pos.x-x,pl.pos.z-z)
  if(distance<=8&&Math.abs(pl.pos.y-y)<=5)return {reason:C.nearbyHere}
  const coord=T('landing',{kind:y===rule.y?C.ground:C.sky,coord:T('safePoint',{x,y,z})})
  return {x,y,z,coord,sky,fee:Config.Warp.GoWarp,info:Config.Warp.GoWarp===0?T('posLine',{mode:flying?C.flight:C.walking,distance:T('distance',{distance:Math.round(distance)})}):Money_Mod.getEconomyStr(pl,Config.Warp.GoWarp)}
 }
 function detail(pl,m,ground){
  const r=resolve(pl,m,ground),pos=pl.blockPos
  const body=[T('placeTitle',m),m.address&&T('poiAddress',m),m.description&&T('poiDescription',m),'',T('where',{loc:pos.dimid===0?T('safePoint',{x:pos.x,y:pos.y,z:pos.z}):Other.DimidToDimension(pos.dimid)}),r.info,r.reason||r.coord].filter(v=>v!=null).join('\n')
  const items=[C.back,C.poiRoute]
  if(!r.reason)items.push(C.placeJump)
  if(r.sky)items.push(ground?C.poiSky:C.poiGround)
  menu(pl,'poi',body,items,(q,i)=>{
   if(i===0)return show(q,view)
   if(i===1)return route(q,m)
   if(i===3&&r.sky)return detail(q,m,!ground)
   if(i!==2||r.reason)return
   const execute=(u,yes)=>{
    if(!yes)return detail(u,m,ground)
    if(JSON.stringify(JSON.parse(File.readFrom(base+'settings.json')))!==JSON.stringify(cfg))return u.tell(C.poiNo)
    const now=cached('places'),fresh=now?.data.find(v=>v.id===m.id)
    if(!now?.live||!fresh||fresh.dest!==m.dest||JSON.stringify(fresh.point)!==JSON.stringify(m.point))return u.tell(C.poiNo)
    const again=resolve(u,fresh,ground)
    if(again.coord!==r.coord||again.fee!==r.fee)return u.tell(C.poiNo)
    WarpCore.GoWarp(u,new IntPos(r.x,r.y,r.z,0))
   }
   if((db.get('PlayerSeting')[q.realName]||Config.PlayerSeting).SecondaryConfirmation)
    tpModal(q,C.poiConfirm,T('poiAsk',{dest:m.dest,coord:r.coord,cost:r.fee===0?C.cost:r.info}),C.confirm,C.cancel,execute)
   else execute(q,true)
  })
 }
 // Each packet carries only one result page. Search text never becomes a command.
 function results(pl,q='',page=0){
  const terms=q.trim().toLowerCase().split(/\s+/)
  const found=all.filter(m=>terms.every(t=>[m.dest,m.category,m.address,...(m.aliases||[])].join(' ').toLowerCase().includes(t)))
  const pages=Math.max(1,Math.ceil(found.length/3)),slice=found.slice(page*3,page*3+3)
  const f=new TpDialog('custom');f.smart=view;f.page=page;f.pages=pages
  f.addInput(C[view==='lookup'?'findCity':view==='navTo'?'toCity':'placeQuery'],'',q)
  f.addInput('index','','')
  f.matches=slice.map(m=>m.dest+(m.category?' · '+m.category:'')+(view==='placeSearch'?'　'+(!resolve(pl,m,false).reason?C.poiAble:C.poiBlock):''))
  tpSend(pl,f,(u,v)=>{
   if(!v)return
   const [text,action]=v
   if(action==='back')return u.runcmd(view==='placeSearch'?'tps gui':'ldcore yct')
   if(text!==q||action==='find')return results(u,text)
   if(action==='next'&&page+1<pages)return results(u,q,page+1)
   if(action==='prev'&&page>0)return results(u,q,page-1)
   if(!/^[012]$/.test(action)||!slice[+action])return
   const m=slice[+action]
   if(m.news)return u.runcmd('ldcore detail_'+m.news)
   if(m.line||view==='navTo')return route(u,m)
   detail(u,m,false)
  })
 }
 results(p)
}
mc.listen('onServerStarted',()=>{
 const cmd=mc.newCommand('ldplace','雨城通地点传送',PermType.Any)
 cmd.mandatory('view',ParamType.String);cmd.overload(['view'])
 cmd.setCallback((_,o,out,a)=>{
  if(!o.player||!['traffic','lookup','navTo','placeSearch'].includes(a.view))return out.error(C.poiDown)
  try{smartPlaces(o.player,a.view);out.success('')}catch{out.error(C.poiDown)}
 })
 cmd.setup()
})
