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
 const places=(data?.data||[]).filter(m=>m.point||m.category!=='transit-line').map(m=>({...m,category:category(m),aliases:[...(m.aliases||[]),m.category||""]}))
 const all=isLine?transit.data.map(l=>({dest:l.name,category:C.traffic,line:l})):places
 if(view==='navTo'||view==='placeSearch')for(const l of transit?.data||[])all.push({dest:l.name,category:C.traffic,line:l})
 if(view==='lookup'){
  for(const l of transit?.data||[])all.push({dest:l.name,category:C.traffic,line:l})
  for(const n of cached('news')?.data||[])if(!n.expires||n.expires>Date.now())all.push({dest:n.title,category:C.news,news:n.token})
 }
 function route(pl,m,selected=null,reverse=false,page=0,at=null,choose=0){
  const norm=t=>t.trim().replace(/(地铁站|公交站|站)$/,'')
  const names=[m.dest,...(m.aliases||[])].map(norm).filter(Boolean)
  const routes=m.line?[m.line]:(transit?.data||[]).filter(l=>l.stations.some(t=>names.includes(norm(t))))
  const labels=[],actions=[]
  const add=(s,fn)=>{labels.push(s);actions.push(fn)}
  const send=(title,body)=>menu(pl,'route',body,labels,(q,i)=>{if(Number.isInteger(i))actions[i]?.(q)},{title})
  const back=q=>m.line?results(q,lastQuery,lastPage):detail(q,m,false)
  if(!routes.length){
   add('返回',q=>results(q,lastQuery,lastPage))
   if(m.point)add(C.jumpVia,q=>detail(q,m,false))
   add('查找线路',q=>show(q,'traffic'))
   return send('途经线路',m.dest+'\n'+(!transit?'公交数据暂不可用。':'没有匹配到同名站点。'))
  }
  if(!selected&&routes.length>1){
   for(const l of routes.slice(page*5,page*5+5))add(l.name+'　'+l.stations[0]+' 至 '+l.stations.slice(-1)[0],q=>route(q,m,l))
   if(page)add('上一页',q=>route(q,m,null,false,page-1))
   if((page+1)*5<routes.length)add('下一页',q=>route(q,m,null,false,page+1))
   add(C.back,back)
   return send('途经线路',m.dest+'　共 '+routes.length+' 条')
  }
  const l=selected||routes[0],stops=reverse?l.stations.slice().reverse():l.stations
  const hits=[]
  if(!m.line)l.stations.forEach((s,i)=>{if(names.includes(norm(s)))hits.push(i)})
  if(at===null&&hits.length>1){
   for(const i of hits.slice(choose,choose+5))add('第 '+(i+1)+' 站 · '+l.stations[i]+' · '+(l.stations[i+1]?'下一站 '+l.stations[i+1]:'终点'),q=>route(q,m,l,false,Math.floor(i/6),i))
   if(choose)add('上一页',q=>route(q,m,l,false,0,null,choose-5))
   if(choose+5<hits.length)add('下一页',q=>route(q,m,l,false,0,null,choose+5))
   add(C.back,routes.length>1?q=>route(q,m):back)
   return send(l.name,'请选择所在站次。')
  }
  if(at===null&&hits.length){at=hits[0];page=Math.floor(at/6)}
  const n=stops.length,pages=Math.max(1,Math.ceil(n/6)),start=page*6
  const info=reverse?['反向站序 · 仅供查阅，未核实返程路线']:['往 '+stops[n-1]]
  if(at!==null)info.unshift('当前站　'+l.stations[at]+(reverse?' · 原线路第 ':' · 第 ')+(at+1)+' 站')
  if(!reverse&&at!==null)info.push(at+1<n?'下一站　'+stops[at+1]:'本站为终点站。')
  const window=l.times?.[reverse?1:0]
  const {first,last}=l.firstLastBus||{}
  if(!reverse&&window&&window!=='—')info.push('始发站首末班　'+window)
  else if(!reverse&&(first||last))info.push('全线　'+[first&&'首班 '+first,last&&'末班 '+last].filter(Boolean).join('　'))
  if(l.fare)info.push('票价　'+l.fare)
  const body=n?[...info,'起点　'+stops[0],'终点　'+stops[n-1],'共 '+n+' 站　'+T('count',{page:page+1,pages}),...stops.slice(start,start+6).map((s,i)=>String(start+i+1).padStart(2,'0')+'　'+s)].join('\n'):'暂无站点信息。'
  if(page)add('上一页',q=>route(q,m,l,reverse,page-1,at))
  if(page+1<pages)add('下一页',q=>route(q,m,l,reverse,page+1,at))
  if(n>1)add(reverse?'恢复站序':'反向站序',q=>route(q,m,l,!reverse,at===null?0:Math.floor((reverse?at:n-1-at)/6),at))
  add(C.back,routes.length>1?q=>route(q,m,null,false,Math.floor(routes.indexOf(l)/5)):back)
  add(C.showPass,q=>q.runcmd('ldcore wallet'))
  if(!m.line)add(C.jumpVia,q=>detail(q,m,false))
  send(l.name,body)
 }
 let lastPage=0,lastQuery=''


 function resolve(pl,m,ground){
  if(pl.pos.dimid!==0)return {reason:C.wrongDim}
  const rule=cfg.landings?.[m.id]
  if(!Config.Warp.Enable)return {reason:'公共传送已关闭。'}
  if(!m.point)return {reason:'该地点没有可用坐标。'}
  if(!rule){
   const [x,z]=m.point.map(Math.round)
   if(![x,z].every(Number.isSafeInteger)||Math.max(Math.abs(x),Math.abs(z))>29999984)return {reason:'目的地超出世界范围。'}
   const d=Math.round(Math.hypot(pl.pos.x-x,pl.pos.z-z))
   if(d<=8&&pl.gameMode!==1)return {reason:C.nearbyHere}
   const read=y=>{try{return mc.getBlock(x,y,z,0)?.type}catch{return null}}
   const air=y=>read(y)==='minecraft:air'
   const target=(y,city)=>({x,y,z,city,fee:Config.Warp.GoWarp,coord:(city?C.sky:C.ground)+'　'+[x,y,z].join(', '),info:'相距约 '+d+' 格　'+(Config.Warp.GoWarp===0?'免费':Money_Mod.getEconomyStr(pl,Config.Warp.GoWarp))})
   if(cfg.allowCityFlight&&Config.Warp.GoWarp===0&&pl.gameMode===1&&!ground){
    return {...target(322,true),coord:'目标上空　'+x+' '+z}
   }
   if(!read(80))return {...target(null,false),pending:true,coord:'主世界　'+x+' '+z+'　到达前检查地面'}
   for(let y=180;y>=42;y--){
    const type=read(y)
    if(!type||type==='minecraft:air')continue
    if((cfg.floorBlocks?.includes(type)||/^minecraft:(?:[a-z_]+_concrete|[a-z_]+_planks|smooth_stone|cobblestone|stone_bricks|bricks|quartz_block|grass|dirt)$/.test(type))&&air(y+1)&&air(y+2))return target(y+1,false)
    break
   }
   return {reason:'地面有障碍或缺少可站立的方块。'}
  }


  if(!Config.Warp.Enable||!m.point||!rule||
   (rule.dimid??0)!==0||!Number.isSafeInteger(rule.y))return {reason:C.poiNo}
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
 function loadGround(u,m,r){
  const id=u.uniqueId,token='ldground'+Date.now()+'x'+(++flightId)
  flights.get(id)?.()
  const at=[r.x,70,r.z].join(' ')
  if(!mc.runcmdEx('tickingarea add '+at+' '+at+' '+token+' true')?.success)return u.tell('目的地暂时无法加载，请稍后再试。')
  function release(){
   if(flights.get(id)!==release)return
   flights.delete(id)
   mc.runcmdEx('tickingarea remove '+token)
  }
  flights.set(id,release)
  let tries=0
  function check(){
   if(flights.get(id)!==release)return
   try{
    const pos=resolve(u,m,true)
    if(pos.pending&&++tries<60)return setTimeout(check,150)
    if(pos.reason||pos.pending||pos.fee!==r.fee){release();return u.tell(pos.reason||'未找到可用落点。')}
    WarpCore.GoWarp(u,new IntPos(pos.x,pos.y,pos.z,0))
    setTimeout(release,2000)
   }catch(e){release();logger.warn('[YCT] ground '+String(e))}
  }
  setTimeout(check,150)
 }
 function detail(pl,m,ground){
  const r=resolve(pl,m,ground),pos=pl.blockPos
  const body=[T('placeTitle',m),m.address?.trim()&&T('poiAddress',m),m.description?.trim()&&T('poiDescription',m),!r.coord&&m.point&&(m.approx?'参考位置　':'目的地　')+m.point.map(Math.round).join(', '),'当前　'+[pos.x,pos.y,pos.z].join(' '),r.info,r.reason||r.coord].filter(Boolean).join('\n')
  const items=[C.back,C.poiRoute]
  if(!r.reason)items.push(C.placeJump)
  if(r.sky)items.push(ground?C.poiSky:C.poiGround)
  menu(pl,'poi',body,items,(q,i)=>{
   if(i===0)return results(q,lastQuery,lastPage)
   if(i===1)return route(q,m)
   if(i===3&&r.sky)return detail(q,m,!ground)
   if(i!==2||r.reason)return
   const execute=(u,yes)=>{
    if(!yes)return detail(u,m,ground)
    if(JSON.stringify(JSON.parse(File.readFrom(base+'settings.json')))!==JSON.stringify(cfg))return u.tell(C.poiNo)
    const now=cached('places'),fresh=now?.data.find(v=>v.id===m.id)
    if(!fresh||fresh.dest!==m.dest||JSON.stringify(fresh.point)!==JSON.stringify(m.point))return u.tell('地点已变更，请重新搜索。')
    const again=resolve(u,fresh,ground)
    if((again.coord!==r.coord&&!(r.pending&&!again.reason&&!again.city))||again.fee!==r.fee)return u.tell(C.poiNo)
    if(again.pending){
     return loadGround(u,fresh,again)
    }
    if(again.city){
     return flyToPlace(u,fresh,again)
    }
    WarpCore.GoWarp(u,new IntPos(again.x,again.y,again.z,0))
   }
   if(r.city)return execute(q,true)
   if((db.get('PlayerSeting')[ldPlayerName(q)]||Config.PlayerSeting).SecondaryConfirmation)
    tpModal(q,C.poiConfirm,T('poiAsk',{dest:m.dest,coord:r.coord,cost:r.fee===0?C.cost:r.info}),C.confirm,C.cancel,execute)
   else execute(q,true)
  })
 }
 // Each packet carries only one result page. Search text never becomes a command.
 function results(pl,q='',page=0){
  lastPage=page;lastQuery=q
  const fold=v=>v.normalize('NFKC').toLowerCase().replace(/[·•・]/g,'').replace(/(\d+)\s+(路|号线)/g,'$1$2')
  const terms=fold(q.trim()).split(/\s+/)
  const found=all.filter(m=>terms.every(t=>fold([m.dest,m.category,m.address,...(m.aliases||[]),...(m.line?.stations||[])].join(' ')).includes(t)))
  if(q.trim())found.sort((a,b)=>Number(fold(b.dest)===fold(q.trim()))-Number(fold(a.dest)===fold(q.trim())))
  const pages=Math.max(1,Math.ceil(found.length/3)),slice=found.slice(page*3,page*3+3)
  const f=new TpDialog('custom');f.total=found.length;f.smart=view;f.page=page;f.pages=pages
  f.addInput(view==='traffic'?'线路或站名':view==='lookup'?C.findCity:view==='navTo'?C.toCity:'地点名称或类别','',q)
  f.addInput('index','','')
  f.matches=slice.map((m,i)=>m.line?m.dest+'　'+(m.line.stations[0]||'')+' 至 '+(m.line.stations.slice(-1)[0]||'')+(transit.data.filter(l=>l.name===m.dest).length>1?'（'+(transit.data.filter(l=>l.name===m.dest).indexOf(m.line)+1)+'）':''):m.dest)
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
   if(m.line||view==='navTo'&&m.point)return route(u,m)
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

const flights=new Map()
let flightId=0
function flyToPlace(u,place,{x,z}){
 const id=u.uniqueId
 flights.get(id)?.()
 const started=Date.now()
 if(!u.teleport(x+.5,322,z+.5,0))return u.tell('传送失败，请重试。')
 const pos=u.blockPos
 logger.info('[YCT] sky '+place.dest+' '+JSON.stringify([pos.x,pos.y,pos.z])+' ms='+(Date.now()-started))
 const token='ldyct'+Date.now()+'x'+(++flightId)
 let tries=0,ticket=false
 function release(){
  if(flights.get(id)!==release)return
  flights.delete(id)
  if(ticket)mc.runcmdEx("tickingarea remove "+token)
 }
 flights.set(id,release)
 function land(){
  if(flights.get(id)!==release)return
  try{
   if(!u.pos||u.pos.dimid!==0||u.gameMode!==1)return release()
   if(Math.hypot(u.pos.x-x-.5,u.pos.z-z-.5)>2||u.pos.y>325)return release()
   let top
   for(let y=319;y>=-64;y--){
    const type=mc.getBlock(x,y,z,0)?.type
    if(!type)break
    if(type!=='minecraft:air'){top=y;break}
    if(y===-64)top=null
   }
   if(top===undefined&&++tries<60){
    if(tries===1){
     const xyz=[x,70,z].join(' ')
     ticket=mc.runcmdEx('tickingarea add '+xyz+' '+xyz+' '+token+' true')?.success
    }
    return setTimeout(land,150)
   }
   setTimeout(release,2000)
   if(top==null)return u.tell(top===null?'已到目标上空，下方为空。':'已传送，地形仍在加载。')
   if(!u.teleport(x+.5,top+5,z+.5,0))return u.tell('已传送，未能调整高度。')
   logger.info('[YCT] arrival '+place.dest+' '+JSON.stringify([u.blockPos.x,u.blockPos.y,u.blockPos.z])+' top='+top)
   u.tell('已到达「'+place.dest+'」上空')
  }catch(e){release();logger.warn('[YCT] travel '+String(e))}
 }
 setTimeout(land,150)
}
mc.listen('onLeft',p=>flights.get(p.uniqueId)?.())
