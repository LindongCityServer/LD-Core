// 1.26.60.6 protocol 2225 only. This is a held-map fallback, never a DDUI dynamic texture.
function palette(str){
 const dict='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
 if(!/^[A-Za-z0-9+/]{22870}==$/.test(str))throw Error('palette length')
 const bytes=[];let acc=0,bits=0
 for(const ch of str.slice(0,-2)){
  acc=(acc<<6)|dict.indexOf(ch);bits+=6
  if(bits>=8){bits-=8;bytes.push((acc>>>bits)&255)}
 }
 if(bytes.length!==17152)throw Error('palette data')
 return bytes.slice(768).map(i=>bytes[i*3]|bytes[i*3+1]<<8|bytes[i*3+2]<<16)
}
const log=()=>{};
const check=(x,m)=>{if(!x)throw Error(m)};
const make=(id,colors)=>{
 const bytes=[]
 function vu(n){while(n>=128){bytes.push((n%128)+128);n=Math.floor(n/128)}bytes.push(n)}
 vu(id*2);bytes.push(0,1,0,0,0,0,1,0,0,0)
 for(let v of [128,128,0,0]){bytes.push(1);vu(v*2)}
 bytes.push(1);vu(16384)
 for(const c of colors)bytes.push(c&255,(c>>>8)&255,(c>>>16)&255,255)
 const b=new BinaryStream()
 check(b.writeBytes(new Uint8Array(bytes).buffer),'bytes')
 const p=b.createPacket(67)
 log('native='+p.getName()+' id='+p.getId()+' consumed='+b.getReadPointer()+'/'+bytes.length)
 check(p.getId()===67 && b.getReadPointer()===bytes.length,'native read')
 const out=new BinaryStream()
 check(p.write(out),'write')
 const actual=new Uint8Array(out.getData())
 log('encoded='+actual.length+' head='+Array.from(actual.slice(0,28)))
 check(actual.length===bytes.length,'length')
 for(let i=0;i<bytes.length;i++)check(bytes[i]===actual[i],'diff '+i)
 log('roundtrip=PASS pixels=16384 map='+id)
 return p
}

const previews=new Map()
const mapUUID=item=>item?.type==='minecraft:filled_map'?String(item.getNbt().toObject()?.tag?.map_uuid):''
function releasePreview(p){
 const key=ldPlayerName(p),id=previews.get(key)
 if(!id)return
 const inv=p.getInventory()
 const slot=inv.getAllItems().findIndex(item=>mapUUID(item)===id)
 if(slot>=0&&mapUUID(inv.getItem(slot))===id){
  inv.removeItem(slot,1);p.refreshItems()
  if(mapUUID(inv.getItem(slot))===id)throw Error('preview cleanup')
 }
 previews.delete(key)
}
function preview(p,w){
 if(!w||!w.ready||!previewOn||p.isSimulatedPlayer()||p.gameMode!==1||!p.isOP())throw Error('仅创造模式管理员可使用即时预览。')
 const key=ldPlayerName(p)
 if(previews.has(key)||!p.getHand().isNull())throw Error('请先空出主手。')
 const id=String(Date.now()*1000+Math.floor(Math.random()*1000))
 const pixels=palette(File.readFrom('mods/LDCore-MapArt/previews/'+w.id+'.pal'))
 const packet=make(Number(id),pixels)
 const item=mc.newItem(NBT.parseSNBT('{Count:1b,Damage:6s,Name:"minecraft:filled_map",tag:{map_uuid:'+id+'L},WasPickedUp:0b}'))
 if(!item||mapUUID(item)!==id||!p.getHand().isNull())throw Error('无法预览。')
 previews.set(key,id)
 try{
  p.getHand().set(item);p.refreshItems()
  if(mapUUID(p.getHand())!==id||!p.sendPacket(packet))throw Error('无法预览。')
  for(const delay of [350,1200,3000])setTimeout(()=>{
   if(previews.get(key)===id&&mapUUID(p.getHand())===id)p.sendPacket(make(Number(id),pixels))
  },delay)
  setTimeout(()=>{
   if(previews.get(key)!==id)return
   const user=mc.getOnlinePlayers().find(t=>ldPlayerName(t)===key)
   if(user)try{releasePreview(user)}catch{logger.warn('preview cleanup failed')}
  },8000)
  return '临时地图将在 8 秒后收回。'
 }catch(e){releasePreview(p);throw e}
}
const previewOn=typeof File!=='undefined'&&File.exists?.('mods/LDCore-MapArt/preview.flag')&&File.readFrom('mods/LDCore-MapArt/preview.flag')?.trim()==='enabled'
if(typeof mc!=='undefined'&&previewOn){
 for(const event of ['onLeft','onPlayerDie','onChangeDim'])mc.listen(event,p=>{try{releasePreview(p)}catch{logger.warn('preview cleanup failed')}})
 for(const event of ['onDropItem','onUseItemOn','onUseItem','onOpenContainer'])mc.listen(event,p=>{if(previews.has(ldPlayerName(p)))return false})
}
