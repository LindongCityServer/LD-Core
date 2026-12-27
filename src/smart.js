import {copy as C} from './copy.js'
import {assets,version,packId} from './assets.js'
const T=(k,data={})=>C[k].replace(/\{(\w+)\}/g,(_,v)=>String(data[v]??''))
const safe=v=>String(v??'').replace(/§/g,'\\u00a7')
const sessionsUI=new Map(),opened=new Map(),parts=new Map(),pending=new Map(),pagesUI=new Map()
export function registerPage(key,builder){
 if(pagesUI.has(key))throw Error('duplicate page '+key)
 pagesUI.set(key,builder)
}
function session(p){
 let s=sessionsUI.get(p.id)
 if(!s){s={p,id:p.id,name:p.name,stack:[],claimed:new Set(),seq:0};sessionsUI.set(p.id,s)}
 return s
}
// Native show() may finish much later than close(). Keep only the ticket in its
// continuation, never the form, its buttons, the player or the navigation stack.
let ticketSerial=0
function detachSmart(slot){
 if(opened.get(slot.ticket.name)!==slot)return
 opened.delete(slot.ticket.name)
 if(slot.timer!==undefined)system.clearRun(slot.timer)
 slot.timer=undefined
}
function releaseSmart(name,reason='replace'){
 const slot=opened.get(name)
 if(!slot)return
 detachSmart(slot)
 try{
  slot.form.close()
  slot.ticket.closed=reason
 }catch(e){
  console.warn('[LDUI] close failed '+slot.ticket.id+' '+e.name)
 }
}
function watchSmart(ticket,promise){
 function settle(error){
  const slot=opened.get(ticket.name)
  const current=slot?.ticket===ticket
  if(current){
   detachSmart(slot)
   slot.session.stack=[]
  }
  if(!error)return
  if(!current&&ticket.closed&&error.name==='PlayerLeftError'){
   console.warn('[LDUI] native PlayerLeftError after close id='+ticket.id+' reason='+ticket.closed)
   return
  }
  console.warn('[LDUI] show rejected '+error.name+' id='+ticket.id)
  if(current&&slot.session.p.isValid)slot.session.p.sendMessage(C.savingError)
 }
 promise.then(()=>settle(),settle)
}
function resetSmart(name,leaving=false){
 releaseSmart(name,leaving?'leave':'reset');tpClose(name);pending.delete(name)
 const obsolete=ldDialogs.get(name)
 ldDialogs.delete(name)
 for(const f of obsolete||[])try{f.close()}catch(e){console.warn('[LDUI] notice close failed '+e.name)}
 for(const s of sessionsUI.values())if(s.name===name){
  s.stack=[];s.seq++
  if(leaving)sessionsUI.delete(s.id)
 }
 for(const [key,part] of parts)part.players.delete(name)
}
world.afterEvents.playerLeave.subscribe(e=>resetSmart(e.playerName,true))
world.afterEvents.playerDimensionChange.subscribe(e=>resetSmart(e.player.name))
world.afterEvents.entityDie.subscribe(e=>{const s=sessionsUI.get(e.deadEntity.id);if(s)resetSmart(s.name)})
function command(p,cmd){
 try{return p.isValid&&p.runCommand(cmd).successCount>0}catch{return false}
}
const imagePath=k=>'textures/smart/'+k+'.png'
function button(label,onClick,icon,disabled=false){
 const options={disabled}
 if(icon&&assets.includes(icon))options.imageDetails={imagePackId:packId,imageSrc:imagePath(icon)}
 return {label,onClick,options}
}
function rowUI(form,...buttons){
 if(form.multiButtonRow&&buttons.length>1&&buttons.every(v=>typeof v.label!=='string'||v.label.length<=(buttons.length===2?4:3)))form.multiButtonRow(buttons)
 else buttons.forEach((b,i)=>{if(i)form.spacer();form.button(b.label,b.onClick,b.options)})
}
function drawImage(form,key,width=1,onClick){
 if(!form.image||!assets.includes(key))return
 form.image(imagePath(key),packId,onClick?{width,onClick}:{width})
}
function root(s,k,d={}){s.stack=[];push(s,k,d)}
function push(s,k,d={}){s.stack.push({k,...d});renderSmart(s)}
function renderSmart(s){
 const p=s.p,name=s.name,a=s.stack.at(-1)
 if(!a||!p.isValid||sessionsUI.get(p.id)!==s)return
 releaseSmart(name)
 const form=new CustomForm(p,a.title??C[a.k]??C.main)
 const slot={form,session:s,ticket:{name,id:++ticketSerial,closed:null},seq:++s.seq},seq=s.seq
 opened.set(name,slot)
 function once(fn){return ()=>{
  if(opened.get(name)!==slot||!p.isValid)return
  releaseSmart(name,'action')
  system.runTimeout(()=>{if(p.isValid&&s.seq===seq&&sessionsUI.get(p.id)===s)fn()},3)
 }}
 let afterText=false
 const text=x=>{form.label(x);afterText=true},line=()=>{form.divider();afterText=false},row=(...b)=>{if(afterText)form.spacer();afterText=true;rowUI(form,...b)}
 const b=(key,fn,icon,disabled=false)=>button(C[key]??key,once(fn),icon,disabled)
 const go=(key,data)=>push(s,key,data),again=()=>renderSmart(s)
 const back=()=>{s.stack.pop();if(!s.stack.length)root(s,'main');else again()}
 const ret=b('back',back)
 function run(cmd){
  if(command(p,cmd))return
  if(cmd.startsWith('ldpass ')){
   if(a.k==='passHub')s.stack.pop()
   return push(s,'passHub',{message:'临东通未连接，请稍后刷新。'})
  }
  p.sendMessage(C.savingError);again()
 }
 const api={s,p,a,form,b,go,again,back,ret,text,line,row,once,run}
 try{
  const builder=pagesUI.get(a.k)
  if(!builder)throw Error('page')
  builder(api)
  watchSmart(slot.ticket,form.show())
  slot.timer=system.runTimeout(()=>{if(opened.get(name)===slot){releaseSmart(name,'timeout');s.stack=[]}},6000)
 }catch(e){releaseSmart(name);console.warn('[Smart] render '+a.k+' '+e.name);p.sendMessage(C.savingError)}
}
const shortcuts={passHub:'ldpass wallet',news:'ldcore news',profile:'ldcore profile',art:'mapart',noticePrefs:'ldcore noticePrefs',tpPrefs:'tps gui setting',placeSearch:'ldplace placeSearch',traffic:'ldplace traffic',lookup:'ldplace lookup',navTo:'ldplace navTo'}
for(const [k,groups] of Object.entries({
 main:[['yct','passHub'],['tp','art'],['profile'],['coreSettings']],
 yct:[['news'],['placeSearch'],['traffic'],['navTo'],['lookup']],
 coreSettings:[['noticePrefs','tpPrefs'],['about']]
})){
 registerPage(k,({form,b,row,go,ret,run,s})=>{
  if(k==='main')drawImage(form,'homeBanner')
  for(const keys of groups)row(...keys.map(key=>b(key,()=>{
   if(key==='tp'){s.tpParent='main';run('tps gui');return}
   if(key==='tpPrefs')s.tpParent='coreSettings'
   shortcuts[key]?run(shortcuts[key]):go(key)
  },key==='coreSettings'?'prefs':key)))
  if(k!=='main')row(ret)
 })
}
registerPage('about',({form,text,line,row,b,ret,go})=>{
 drawImage(form,'brand',0.52)
 form.header(T('projectVersion',{version}));line();text(C.developer);text(C.developerName)
 row(ret,b('changelog',()=>go('changelog')))
})
registerPage('changelog',({form,line,text,row,ret})=>{
 form.header(T('currentTitle',{version}));text(C.currentChanges)
 for(const key of ['tested','first']){
  line()
  form.header(C[key+'Title']);text(C[key+'Changes'])
 }
 row(ret)
})
registerPage('profile',({p,a,form,text,row,b,ret,again})=>{
 const visible=new ObservableBoolean(!a.hidden,{clientWritable:true})
 const input=new ObservableString(a.custom||'',{clientWritable:true})
 text(p.name)
 form.toggle(C.titleVisible,visible)
 form.textField(C.titleCustom,input)
 text(a.base?T('titleFallback',{role:a.base}):C.titleEmpty)
 text(C.titleHint)
 if(a.error)text(a.error)
 row(ret,b('ok',()=>{
  const value=input.getData().trim()
  a.hidden=!visible.getData();a.custom=value
  let hex=''
  for(let i=0;i<value.length&&i<32;i++)hex+=value.charCodeAt(i).toString(16).padStart(4,'0')
  if(value.length>32||!command(p,'ldcore title_'+(a.hidden?'0':'1')+'_'+hex)){
   a.error=C.titleInvalid;again()
  }
 }))
})
registerPage('passHub',({a,form,text,line,row,ret,b,run,once})=>{
 const {cards=[],current=0,history:h,token}=a
 const request=(op,i)=>run('ldpass '+op+'_'+token+(i===undefined?'':'_'+i))
 if(a.message)text(a.message)
 if(a.unbound||a.check){
  row(ret,b(a.check?'检查绑定':'绑定账号',()=>request(a.check?'check':'bind')))
  return
 }
 const c=cards[current]
 if(c){
  const units={times:'次',points:'点',amount:'额度'}
  const status={Issued:'已签发',Added:'已添加',Active:'可用',Frozen:'已冻结',Expired:'已过期',UsedUp:'已用完',Archived:'已归档'}
  const unit=units[c.benefitType]
  if(cards.length>1){
   const selected=new ObservableNumber(current,{clientWritable:true})
   form.dropdown('我的卡包',selected,cards.map((card,value)=>({label:(value+1)+' · '+card.title,value})))
   selected.subscribe(()=>{const i=selected.getData();if(i!==current&&cards[i])once(()=>request('card',i))()})
  }else form.header(c.title)
  form.header('余额　'+c.balanceValue+' '+unit)
  text([status[c.status],Number(c.frozenValue)?'冻结 '+c.frozenValue+' '+unit:'',c.expiresAt?'到期 '+c.expiresAt.slice(0,10)+' UTC':''].filter(Boolean).join('　'))
  line()
  form.header('交易记录'+(h?.page?' · 第 '+(h.page+1)+' 页':''))
  if(!h||h.error)text('暂时无法读取交易记录，请刷新重试。')
  else if(!h.entries.length)text('暂无交易记录。')
  else{
   const reasons={issue:'领卡',grant:'发放',use:'消费',top_up:'充值',adjustment:'调整',refund:'退款',sync:'同步'}
   const amounts=new ObservableBoolean(false,{clientWritable:true})
   form.toggle('显示每笔交易后的余额',amounts)
   for(const e of h.entries){
    const when=new Date(Date.parse(e.at)+28800000).toISOString().slice(0,16).replace('T',' ')
    form.label(when+'　'+reasons[e.reason]+'　'+(Number(e.change)>0?'+':'')+e.change+' '+unit)
    form.label('交易后余额　'+e.after+' '+unit,{visible:amounts})
   }
   text('以上为北京时间')
  }
  if(h?.page||h?.more)row(...[h.page?b('prev',()=>request('page',h.page-1)):null,h.more?b('next',()=>request('page',h.page+1)):null].filter(Boolean))
 }else if(a.cards)text('卡包里还没有交通卡。')
 row(ret,b('刷新',()=>run('ldpass wallet')),...(a.claim?[b('领卡',()=>request('claim'))]:[]))
})
function listUI({form,row,b,ret,once,a},items,label,keyOf,caption,choose,empty,sort=false){
 const input=new ObservableString(a.query||'',{clientWritable:true})
 form.textField(C[label],input)
 if(sort){form.spacer();form.button(C.find,()=>update())}
 let order
 if(sort){
  order=new ObservableNumber(a.sort||0,{clientWritable:true})
  form.dropdown(C.artDate,order,[C.newestSort,C.oldestSort].map((label,value)=>({label,value})))
 }
 const hits=new ObservableString(''),nothing=new ObservableBoolean(false)
 const controls=[0,1,2].map(()=>({title:new ObservableString(''),full:new ObservableString(''),long:new ObservableBoolean(false),visible:new ObservableBoolean(false)}))
 let result=[]
 form.label(hits);form.spacer()
 for(const v of controls){
  form.label(v.full,{visible:v.long})
  form.spacer({visible:v.long});form.button(v.title,once(()=>{if(v.item)choose(v.item,result)}),{visible:v.visible})
 }
 form.button(C.clear,()=>input.setData(''),{visible:nothing})
 const prev=new ObservableBoolean(false),next=new ObservableBoolean(false)
 const nav=(k,delta,visible)=>({label:C[k],onClick:()=>{a.page+=delta;fill()},options:{visible}})
 row(nav('prev',-1,prev),ret,nav('next',1,next))
 function fill(){
  const terms=(a.query=input.getData().trim().toLowerCase()).split(/\s+/).map(x=>x.replace(/[年月./]/g,'-').replace(/日$|-$/,''))
  result=items.filter(x=>{const v=keyOf(x).toLowerCase();return terms.every(t=>v.includes(t))})
  if(sort){
   a.sort=order.getData()
   result.sort((x,y)=>!x.date?(!y.date?0:1):!y.date?-1:x.date.localeCompare(y.date)*(a.sort?1:-1))
  }
  const pages=Math.ceil(result.length/3);a.page=Math.max(0,Math.min(a.page||0,pages-1))
  prev.setData(a.page>0);next.setData(a.page+1<pages);nothing.setData(!result.length)
  hits.setData(!result.length?C[empty]:sort?T('artCount',{n:result.length}):pages>1?T('count',{page:a.page+1,pages}):'')
  controls.forEach((v,i)=>{v.item=result[a.page*3+i];v.visible.setData(!!v.item);const cap=v.item?caption(v.item):''
   v.long.setData(cap.length>14);v.full.setData(cap.length>14?cap:'')
   v.title.setData(cap.length>14?'查看详情':cap)})
 }
 const update=()=>{a.page=0;fill()}
 input.subscribe(update);if(order)order.subscribe(update);fill()
}

registerPage('walls',({form,a,go,row,ret,text,once,run})=>{
 const input=new ObservableString(a.q,{clientWritable:true})
 form.textField('作品名、关键词、ID 或尺寸',input)
 let term=input.getData()
 input.subscribe(()=>{term=input.getData()})
 function query(page){
  const value=Array.from(term.trim()).slice(0,48).join('')
  const hex=value.split('').map(c=>c.charCodeAt(0).toString(16).padStart(4,'0')).join('')||'0'
  run('mapart walls p'+(value===a.q?page:0)+'_'+hex)
 }
 form.spacer();form.button(C.find,()=>{term=input.getData();once(()=>query(0))()})
 if(a.q){form.spacer();form.button(C.clear,once(()=>{term='';query(0)}))}
 form.divider()
 form.label(a.total?'共 '+a.total+' 组　'+T('count',{page:a.page+1,pages:a.pages}):C.empty)
 form.spacer()
 for(const m of a.works){
  form.spacer()
  const size=m.cols+'×'+m.rows
  const label=m.name+'　'+size
  const long=Array.from(label).reduce((n,c)=>n+(c.charCodeAt(0)>127?2:1),0)>27
  if(long){form.label(safe(m.name));form.spacer()}
  const thumb='map_'+m.id
  const entry=button(long?size+'　查看详情':safe(label),once(()=>go('work',{m,title:'地图画详情',order:a.works,creative:a.creative})),m.staticImage&&assets.includes(thumb)?thumb:undefined)
  form.button(entry.label,entry.onClick,entry.options)
 }
 form.spacer()
 const nav=[]
 if(a.page)nav.push(button(C.prev,once(()=>query(a.page-1))))
 nav.push(ret)
 if(a.page+1<a.pages)nav.push(button(C.next,once(()=>query(a.page+1))))
 row(...nav)
})


registerPage('art',api=>{

 const {a,go}=api
 listUI(api,a.works,'artHint',m=>[m.name,m.id,m.area,m.fileCreated,m.fileCreated?.replaceAll('-',''),...m.tags,...m.aliases,m.date,m.date.replaceAll('-',''),m.cols+'x'+m.rows].join(' '),
 m=>T('artResult',{...m,date:m.date||C.age}),(m,order)=>go('work',{title:m.name,m,order,creative:a.creative}),a.works.length?'empty':'noWorks',true)
})
registerPage('work',({s,a,form,p,go,row,b,ret,text,again,once})=>{
 const m=a.m
 if(m.structure){text(safe(m.name));form.spacer();text(safe(m.structure));form.divider()}
 text(T('artSize',{...m,total:m.total??m.cols*m.rows}))
 if(m.fileDate||m.fileCreated){
  if(m.fileDate)text('原图修改日期　'+m.fileDate)
  if(m.fileCreated)text('文件创建日期　'+m.fileCreated)
 }else if(!m.structure)text(C.artDate+'　'+(m.date||C.unknown))
 if(Number.isInteger(m.x))text('主世界　X '+m.x+'　Y '+m.y+'　Z '+m.z)
 if(m.missing)text('原图缺少 '+m.missing+' 张地图，仅显示已保存部分。')
 const img=m.staticImage===false?'':'map_'+m.id
 if(assets.includes(img))drawImage(form,img,0.65,once(()=>go('preview',{title:m.name,img})))
 else text(m.structure?'原图像素不完整，暂无缩略图。':C.previewMissing)
 if(m.width&&m.height)text(T('artPixels',m))
 if(!a.creative)text(C.artNote)
 if(a.msg)text(a.msg)
 row(b('assist',()=>go('assist',{m})),b(m.ready?'block':'artLocked',()=>{
  if(!/^[a-z0-9_-]{1,48}$/.test(m.id)||!a.creative||!m.ready)return
  if(command(p,'mapart claim '+m.id))go('block',{m})
  else {a.msg=C.claimError;again()}
 },null,!a.creative||!m.ready))
 function move(d){
  const list=s.stack[s.stack.length-2],idx=a.order.indexOf(m)+d
  if(list?.k==='walls'&&list.pages>1&&(idx<0||idx>=a.order.length)){
   const page=(list.page+list.pages+d)%list.pages
   const hex=list.q.split('').map(c=>c.charCodeAt(0).toString(16).padStart(4,'0')).join('')||'0'
   s.turn=d
   if(!command(p,'mapart walls p'+page+'_'+hex)){s.turn=0;again()}
   return
  }
  a.m=a.order[(a.order.indexOf(m)+a.order.length+d)%a.order.length]
  a.title=a.m.structure?'地图画详情':a.m.name;a.msg='';again()
 }
 if(a.order.length>1||s.stack[s.stack.length-2]?.total>1)row(b('newer',()=>move(-1)),ret,b('older',()=>move(1)))
 else row(ret)
})
registerPage('preview',({form,a,row,ret})=>{drawImage(form,a.img);row(ret)})
registerPage('block',({a,row,b,ret,text,go})=>{
 if(!a.m.structure)text(C.claimed);text(T('artCode',{structure:a.m.structure||'ldcore:mapart_'+a.m.id}));text(a.m.structure?'放置刚领取的结构方块，核对加载名称和方向后再加载。':C.blockHelp)
 row(ret,b('assist',()=>go('assist',{m:a.m})))
})
export function layout(m,rot,base){
 const [x,y,z]=base,dir=({2:0,3:2,4:3,5:1}[m.facing]+rot)%4
 if(!Number.isInteger(dir))return null
 const [nx,nz]=[[0,-1],[1,0],[0,1],[-1,0]][dir]
 const dx=Math.abs(nz)*(m.cols-1),dz=Math.abs(nx)*(m.cols-1)
 const range=(a,b)=>({xyz:[a,y+1,b].join(', '),end:[a+dx,y+m.rows,b+dz].join(', ')})
 return {dir,face:T('face',{dir:C[['north','east','south','west'][dir]],angle:90*rot}),art:range(x,z),wall:range(x-nx,z-nz)}
}
for(const key of ['assist','placeGuide','originTitle'])registerPage(key,({a,p,form,go,b,ret,row,back,again,text,once})=>{
 const ctx=key==='assist'?a:a.parent,m=ctx.m
 if(!ctx.base){const {x,y,z}=p.location;ctx.base=[x,y,z].map(Math.floor)}
 const base=ctx.base,rot=ctx.rot||0,l=layout(m,rot,base)
 if(!l){text(C.later);row(ret);return}
 if(key==='originTitle'){
  text(C.coordInfo)
  const v=base.map((n,i)=>{const t=new ObservableString(String(n),{clientWritable:true});form.textField('XYZ'[i],t);return t})
  const err=new ObservableString(''),apiBack=once(back);text(err)
  row(b('cancel',back),{label:C.coordSave,onClick:()=>{
   const coords=v.map(x=>x.getData().trim())
   if(!coords.every(x=>/^[+-]?\d{1,8}$/.test(x)&&Math.abs(+x)<30000000)||+coords[1]<-64||+coords[1]+m.rows>319)return err.setData(C.coordError)
   ctx.base=coords.map(Number);apiBack()
  }});return
 }
 if(key==='placeGuide'){
  text(l.face);text(T('artCode',{structure:m.structure||'ldcore:mapart_'+m.id}))
  text(T('wallGuide',m)+' '+T('loadGuide',{angle:rot*90}))
  text(T('baseCoord',{xyz:base.join(', ')}));text('画面范围\n'+l.art.xyz+'\n至 '+l.art.end);text('墙面范围\n'+l.wall.xyz+'\n至 '+l.wall.end)
  text(C.noteGuide+' '+C.warnGuide);row(ret);return
 }
 text(l.face+'　·　'+m.cols+' × '+m.rows+' 格')
 drawImage(form,'plan_'+m.cols+'_'+l.dir)
 text(T('baseCoord',{xyz:base.join(', ')}));text(T('pointInfo',{side:l.dir<2?C.sideR:C.sideL}))
 const turn=n=>{ctx.rot=(rot+n+4)%4;again()}
 row(b('turnLeft',()=>turn(-1)),b('setOrigin',()=>go('originTitle',{parent:ctx})),b('turnRight',()=>turn(1)))
 row(ret,b('placeGuide',()=>go('placeGuide',{parent:ctx})))
})
function articleLink(run,m){run('ldcore detail_'+m.token)}
for(const k of ['news','history','noticePrefs'])registerPage(k,api=>{
 const {a,row,b,ret,text,line,run,p,s}=api,m=a.items[0]
 function refresh(){
  command(p,'ldcore refresh')
  const id=s.seq
  system.runTimeout(()=>{if(p.isValid&&s.seq===id)command(p,'ldcore news')},65)
 }
 if(a.msg)text(a.msg)
 if(!a.available){text(C.reason);row(ret,b('local',()=>run('sa')),b('retry',refresh));return}
 if(a.stale)text(T('cache',{sync:new Date(a.at).toISOString().slice(11,16)+' UTC'}))
 if(k==='history'){
  listUI(api,a.items,'searchNews',x=>x.title,x=>safe(x.title),x=>articleLink(run,x),'noResults');return
 }
 if(!m)text(C.emptyNews)
 else if(k==='noticePrefs'){
  text(safe(m.title));text(m.muted?C.prefsOff:C.prefsOn)
  row(ret,muteButton(api,m));return
 }else{
  api.form.header(C.latest);if(m.title.length>10)text(safe(m.title));row(button(T(m.read?'current':'unread',{headline:m.title.length>10?'阅读全文':safe(m.title)}),api.once(()=>articleLink(run,m)),'news'))
  line();row(b('history',()=>run('ldcore history')),b('local',()=>run('sa classic')))
 }
 row(ret,b('refresh',refresh))
})
function muteButton({b,p,again,a,s},m){
 return b(m.muted?'unmute':'mute',()=>{
  if(command(p,'ldcore '+(m.muted?'unmute':'mute')+'_'+m.token)){
   m.muted=!m.muted;a.msg=''
   for(const page of s.stack)for(const x of page.items||[])if(x.token===m.token)x.muted=m.muted
  }
  else a.msg=C.savingError
  again()
 })
}
registerPage('detail',api=>{
 const {p,a,row,b,text,line,run,back,s}=api
 text(a.date)
 if(a.stale)text(T('cache',{sync:new Date(a.at).toISOString().slice(11,16)+' UTC'}))
 line()
 if(!a.body)text('雨城通未提供本条正文。')
 else for(const part of safe(a.body).split(/\r?\n/)){
  const heading=part.match(/^\s{0,3}#{1,6}\s+(.+)$/)
  if(heading){api.form.spacer();if(heading[1].length>12)text(heading[1]);else api.form.header(heading[1]);api.form.spacer()}
  else if(part.trim())text(part)
  else api.form.spacer()
 }
 api.form.spacer()
 const turn=n=>run('ldcore detail_'+a.token+'_'+(a.page+n))
 if(a.pages>1){
  text(T('count',{page:a.page+1,pages:a.pages}))
  row(b('prev',()=>turn(-1),null,!a.page),b('next',()=>turn(1),null,a.page+1===a.pages))
 }
 line()
 if(a.msg)text(a.msg)
 const list=b(a.join?'news':'list',()=>s.stack.length>1?back():run('ldcore news'))
 if(a.latest)row(list,muteButton(api,a));else row(list)
})
function openSmart(p,kind,data){
 const s=session(p),top=s.stack.at(-1)
 if(kind==='walls'&&s.turn&&top?.k==='work'){
  const d=s.turn;s.turn=0;s.stack.splice(-2)
  s.stack.push({k:'walls',...data,title:'地图画检索'})
  if(!data.works.length)return renderSmart(s)
  return push(s,'work',{m:data.works.at(d>0?0:-1),title:'地图画详情',order:data.works,creative:data.creative})
 }
 if(kind==='walls'){s.turn=0;if(top?.k==='walls')s.stack.pop();else if(top?.k!=='main')s.stack=[];return push(s,'walls',{...data,title:'地图画检索'})}
 if(kind==='main')return root(s,'main')
 if(kind==='wallet'||kind==='passHub'){
  if(top?.k==='passHub')s.stack.pop()
  if(kind==='wallet'&&command(p,'ldpass wallet'))return
  return push(s,'passHub',kind==='wallet'?{message:'临东通未连接，请稍后刷新。'}:data)
 }
 if(kind==='yct')return root(s,'yct')
 if(kind==='art'){data.title=C.artTitle;if(s.stack.at(-1)?.k!=='main')s.stack=[];return push(s,'art',data)}
 if(kind==='profile'){
  if(top?.k==='profile')s.stack.pop()
  push(s,'profile',{base:data.base,custom:data.custom,hidden:data.hidden});return
 }
 if(kind==='join'||kind==='detail'){
  if(kind==='join')s.stack=[]
  if(top?.k==='detail'&&top.token===data.token){data.join=top.join;s.stack.pop()}
  data.join=kind==='join'||data.join
  for(const page of s.stack)for(const m of page.items||[])if(m.token===data.token)m.read=true
  push(s,'detail',{...data,title:safe(data.title)})
  const slot=opened.get(p.name)
  system.runTimeout(()=>{if(slot&&opened.get(p.name)===slot)command(p,'ldcore read_'+data.token+'_'+data.page)},3)
  return
 }
 if(['news','noticePrefs','history'].includes(kind)){
  if(top?.k===kind)s.stack.pop()
  if(!data.available)data.title=C.offline
  push(s,kind,data)
 }
}
function openDeferred(p,kind,data,delay=5){
 const name=p.name
 const token={}
 if(kind==='join')pending.set(name,token)
 const expires=Date.now()+300000
 const attempt=()=>{
  if(!p.isValid)return
  if(kind==='join'){
   if(pending.get(name)!==token)return
   if(Date.now()>expires){pending.delete(name);return}
   if(opened.has(name)||tpActive.has(name)||ldDialogs.get(name)?.size){system.runTimeout(attempt,20);return}
   pending.delete(name)
  }
  openSmart(p,kind,data)
 }
 system.runTimeout(attempt,delay)
}
system.afterEvents.scriptEventReceive.subscribe(ev=>{
 if(ev.id!=='ldcore:view'||ev.sourceType!==ScriptEventSource.Server)return
 const [id,x,y,part]=ev.message.split(':'),i=Number(x),n=Number(y)
 if(!/^[a-z0-9]+$/.test(id)||!Number.isInteger(n)||n<1||n>256||!Number.isInteger(i)||i<0||i>=n||!part||part.length>1040)return
 let group=parts.get(id)
 if(!group){
  if(parts.size>=64)return
  group={n,q:new Map(),players:new Map(world.getAllPlayers().map(p=>[p.name,p]))}
  parts.set(id,group);system.runTimeout(()=>parts.delete(id),200)
 }
 if(n!==group.n||group.q.has(i))return
 group.q.set(i,part)
 if(group.q.size!==n)return
 parts.delete(id)
 try{
  const data=JSON.parse(decodeURIComponent(Array.from({length:n},(_,i)=>group.q.get(i)).join('')))
  const p=group.players.get(data.name)
  if(p?.isValid)openDeferred(p,data.kind,data.data)
 }catch{console.warn('[Smart] invalid payload')}
})
