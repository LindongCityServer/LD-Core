// Smart Lindong. All file paths, actions and event identifiers are server-owned.
const smartDir='mods/LDPublicData/',readSmart=(path,def)=>{try{return JSON.parse(File.readFrom(path))??def}catch{return def}}
const smartConfig=readSmart(smartDir+'settings.json',{}),smartSessions=new Map(),smartCache={}
const publicOn=smartConfig.enabled===true
const smartStaleMs=(smartConfig.refreshHours===1?65:300)*60*1000
function smartStore(key){
 if(!publicOn)return null
 const file=smartDir+key+'.json',c=smartCache[key]
 if(c&&Date.now()-c.checked<2000)return c.value
 const stale=File.exists(file+'.stale')?File.readFrom(file+'.stale'):''
 const obj=stale==='denied'?null:readSmart(file,null)
 const value=obj&&Array.isArray(obj.data)?{...obj,stale:!!stale||Date.now()-obj.at>smartStaleMs}:null
 smartCache[key]={checked:Date.now(),value}
 return value
}
function smartUser(p){
 const key=ldPlayerName(p)
 let s=smartSessions.get(key)
 const x=String(p.xuid||'')
 if(!s||s.x!==x){
  const file=titleStateFile(p)
  s={x,file,data:file?readSmart(file,{}):{},last:0}
  smartSessions.set(key,s)
 }
 return s
}
function smartSave(s,token,patch){
 const data={...s.data,[token]:{...s.data[token],...patch}}
 if(s.file){
  const text=JSON.stringify(data)
  if(!File.writeTo(s.file,text)||File.readFrom(s.file)!==text)return false
 }
 s.data=data;return true
}
function smartSend(p,kind,data){
 const raw=encodeURIComponent(JSON.stringify({name:ldPlayerName(p),kind,data})),n=Math.ceil(raw.length/1040)
 if(n>256)return false
 const id=Date.now().toString(36)+'x'+(++smartSeq)
 for(let i=0;i<n;i++){
  if(!mc.runcmdEx('scriptevent ldcore:view '+id+':'+i+':'+n+':'+raw.slice(i*1040,i*1040+1040))?.success)return false
 }
 return true
}
let smartSeq=0
function smartNews(){
 const t=Date.now()
 return (smartStore('news')?.data||[]).filter(v=>v.time<=t&&(!v.expires||v.expires>t))
}
function articlePages(body){
 const pages=[]
 let page='',count=0
 function flush(){if(page){pages.push(page);page='';count=0}}
 for(const row of body.match(/[^\n]*\n|[^\n]+$/g)||[]){
  if(/^#{1,6}\s/.test(row)&&page.trim())flush()
  let pending=Array.from(row)
  while(pending.length){
   let size=Math.min(118,pending.length)
   if(pending.length>size){
    const last=pending.slice(0,size).join('').match(/^.*[。！？；.!?]\s*/u)
    if(last)size=Array.from(last[0]).length
   }
   if(count+size>118)flush()
   const piece=pending.splice(0,size).join('')
   page+=piece;count+=size
  }
 }
 flush()
 return pages.length?pages:['']
}

function smartInfo(p,kind,token='',page=0){
 const s=smartUser(p),c=smartStore('news'),news=smartNews(),v=news.find(n=>n.token===token)||(!token&&news[0])
 const meta=n=>({title:n.title,date:n.date,token:n.token,...s.data[n.token]})
 if(kind==='join'){
  if(s.pushed||p.isSimulatedPlayer()||!v||s.data[v.token]?.muted)return false
  s.pushed=true
 }
 if(kind==='join'||kind==='detail'){
  if(!v)return smartInfo(p,'news')
  const pages=articlePages(v.body)
  const index=Math.max(0,Math.min(pages.length-1,kind==='join'||page<0?s.data[v.token]?.page||0:page))
  return smartSend(p,kind,{...meta(v),body:pages[index],page:index,pages:pages.length,latest:v===news[0],stale:c?.stale,at:c?.at})
 }
 if(kind==='news'||kind==='noticePrefs'||kind==='history'){
  return smartSend(p,kind,{available:!!c,stale:c?.stale,at:c?.at,items:news.slice(0,kind==='history'?160:1).map(meta)})
 }
}
function smartMute(p,off,token){
 const v=smartNews().find(n=>n.token===token)||(!token&&smartNews()[0])
 return !!v&&smartSave(smartUser(p),v.token,{muted:off})
}
function smartJoin(p){
 const playerName=ldPlayerName(p)
 if(!publicOn)return false
 const state=smartUser(p)
 let tries=0
 function poll(){
  if(smartSessions.get(playerName)!==state)return
  try{
   if(smartNews().length){smartInfo(p,'join');return}
   if(++tries<6)setTimeout(poll,2500)
  }catch{}
 }
 setTimeout(poll,2500);return true
}
// Only ordinary public player chat. Commands and untitled messages stay native.
mc.listen('onChat',(p,message)=>{
 if(p.isSimulatedPlayer()||typeof message!=='string'||!message||message.startsWith('/'))return
 const s=smartUser(p)
 if(s.data.title?.hidden)return
 const roles=readSmart('mods/LDTitle/roles.json',{})
 const {name}=playerTitle(p,s.data.title,roles)
 if(name===ldPlayerName(p))return
 if(mc.broadcast('<'+name+'> '+message,0)!==false)return false
})
mc.listen('onLeft',p=>smartSessions.delete(ldPlayerName(p)))
mc.listen('onServerStarted',()=>{
 const cmd=mc.newCommand('ldcore','智慧临东',PermType.Any)
 cmd.setAlias('智慧临东')
 cmd.optional('action',ParamType.String);cmd.overload([]);cmd.overload(['action'])
 cmd.setCallback((_,o,out,args)=>{
  const p=o.player
  if(!p)return out.error('此命令仅限玩家执行！')
  try{
   const a=args.action||'main'
   if(!/^[a-zA-Z0-9_]{1,140}$/.test(a))return out.error('invalid')
   const [kind,token,n]=a.split('_'),s=smartUser(p)
   const ok=()=>out.success('')
   if(['main','wallet','yct'].includes(kind))return smartSend(p,kind,{})?ok():out.error('DDUI')
   if(['profile','hide','wear','title'].includes(kind)){
    const roles=readSmart('mods/LDTitle/roles.json',{})
    if(kind!=='profile'){
     const patch={hidden:kind==='hide'}
     if(kind==='title'){
      if(!/^title_[01]_(?:[0-9a-f]{4}){0,32}$/.test(a))return out.error('invalid')
      patch.hidden=token==='0'
      patch.custom=n.replace(/..../g,h=>String.fromCharCode(parseInt(h,16))).trim()
      if(patch.custom&&!allowedTitle(p,patch.custom,roles))return out.error(C.titleInvalid)
     }
     if(!s.file||!smartSave(s,'title',patch))return out.error(C.savingError)
    }
    const {base,custom,name}=playerTitle(p,s.data.title,roles)
    if(kind!=='profile'){
     p.rename(name)
     p.tell(C.saved+' '+name)
    }
    return smartSend(p,'profile',{base,custom,hidden:!!s.data.title?.hidden})?ok():out.error('DDUI')
   }
   if(kind==='refresh'){
    if(publicOn&&!File.exists(smartDir+'refresh'))File.writeTo(smartDir+'refresh','1')
    return ok()
   }
   if(['mute','unmute'].includes(kind))return smartMute(p,kind==='mute',token)?ok():out.error('未保存，请稍后重试。')
   if(kind==='read'){
    if(!smartNews().some(v=>v.token===token)||!/^\d{1,6}$/.test(n))return out.error('expired')
    return smartSave(s,token,{read:true,page:+n})?ok():out.error('未保存，请稍后重试。')
   }
   if(['news','noticePrefs','detail','history'].includes(kind)){
    if(n&&!/^\d{1,6}$/.test(n))return out.error('invalid')
    return smartInfo(p,kind,token,n===undefined?-1:+n)?ok():out.error('DDUI')
   }
   return out.error('invalid')
  }catch(e){return out.error('DDUI')}
 })
 cmd.setup()
})


// Offline BDS can return an empty realName. Never use this helper to grant privileges.
function ldPlayerName(p){
 const n=p.realName||p.name
 if(typeof n!=='string'||!n.trim()||Object.prototype.hasOwnProperty.call(Object.prototype,n))throw Error('LDCore unavailable player name')
 return n
}
