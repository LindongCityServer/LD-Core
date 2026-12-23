'use strict';
function createMapArt(mc, conf) {
 const pool=new Map(), fixture=/^[a-z0-9_-]{1,48}$/, clean=s=>String(s??'').trim().toLowerCase().slice(0,100);
 const note='仅同一联试世界；选择加载模式并填入结构名。饰面与地图数据不会写进背包物品。';
 for(const w of conf.works||[]){
  if(!fixture.test(w.id)||pool.has(w.id)||!w.name||!Array.isArray(w.tags)||!Number.isSafeInteger(w.cols)||!Number.isSafeInteger(w.rows)||w.cols<1||w.rows<1||w.cols*w.rows>1024)throw Error('invalid map artwork record');
  if(w.icon&&!/^textures\/[a-zA-Z0-9_/.-]+$/.test(w.icon))throw Error('invalid icon path');
  pool.set(w.id,Object.freeze({...w,structure:'ldcore:mapart_'+w.id}));
 }
 const op=p=>typeof p?.isOP==='function'?p.isOP()===true:Number.isInteger(p?.permLevel)&&p.permLevel>=2;
 const visible=(p,w)=>w.public===true||op(p);

 const structures=new Map()
 const dbPath=conf.catalog||'mods/LDCore-MapArt/images16.json'
 const metaPath='mods/LDCore-MapArt/dates.json'
 const dates=typeof File!=='undefined'&&File.exists?.(metaPath)?JSON.parse(File.readFrom(metaPath)):{}
 let generation=''
 function refreshGallery(){
  if(typeof File==='undefined'||!File.exists?.(dbPath))return
  const stamp=dbPath+'.version'
  const next=File.exists(stamp)?File.readFrom(stamp):'initial'
  if(next===generation)return
  const fresh=new Map()
  for(const [id,structure,cols,rows,facing,total,hasImage,staticImage=true,missing=0] of JSON.parse(File.readFrom(dbPath))){
   const name=structure.slice(structure.indexOf(':')+1)
   const d=dates[structure]||(structure==='ldcore:mapart_btkms'?dates.btkms:null)||{}
   const key=[id,name,structure,cols+'x'+rows,d.fileCreated,d.fileDate,d.alias||''].join(' ').normalize('NFKC').toLowerCase()
   fresh.set(id,{id,structure,cols,rows,facing,total,name,staticImage,missing,ready:true,public:false,preview:!!hasImage&&previewOn,area:'',tags:[],key:key+' '+key.replace(/-/g,''),...d})
  }
  structures.clear()
  for(const [id,w] of fresh)structures.set(id,w)
  generation=next
  logger.info('[Gallery] saved='+structures.size)
 }
 refreshGallery()
 function browse(p,key){
  refreshGallery()

  const match=/^p(\d{1,6})_(0|(?:[0-9a-f]{4}){1,96})$/.exec(key||'p0_0')
  if(!match)throw Error('搜索条件无效。')
  const q=match[2]==='0'?'':match[2].replace(/..../g,v=>String.fromCharCode(parseInt(v,16)))
  const term=q.trim().normalize('NFKC').toLowerCase().replace(/(\d+)\s*[×*x]\s*(\d+)/g,'$1x$2'),terms=term.split(/\s+/)
  const found=[...structures.values()].filter(w=>terms.every(t=>w.key.includes(t)))
  const rank=w=>w.name.toLowerCase()===term?0:w.name.toLowerCase().startsWith(term)?1:2
  if(term)found.sort((a,b)=>rank(a)-rank(b)||a.name.length-b.name.length)
  const pages=Math.max(1,Math.ceil(found.length/3)),page=Math.min(+match[1],pages-1)
  const works=found.slice(page*3,page*3+3).map(({key,...w})=>w)
  logger.info('[Gallery] results='+found.length+' page='+page)
  if(!smartSend(p,'walls',{q,page,pages,total:found.length,creative:op(p)&&p.gameMode===1,works}))throw Error('目录发送失败。')
  return ''
 }
 const loreOf=item=>item?.getNbt()?.toObject()?.tag?.display?.Lore||[]
 const itemFor=w=>{
  const display=JSON.stringify({Name:w.name,Lore:[w.structure,'智慧临东 · 地图画']})
  const item=mc.newItem(NBT.parseSNBT('{Count:1b,Damage:0s,Name:"minecraft:structure_block",tag:{display:'+display+'},WasPickedUp:0b}'))
  if(!item||item.isNull()||loreOf(item)[0]!==w.structure)throw Error('结构名写入失败。')
  return item
 }
 function configure(pl,bl){
  if(bl?.type!=='minecraft:structure_block'||!op(pl)||pl.gameMode!==1)return
  const lore=loreOf(pl.getHand())
  if(lore?.[1]!=='智慧临东 · 地图画')return
  const w=[...structures.values()].find(w=>w.structure===lore[0])
  if(!w)return
  try{
   const blockTag=bl.getNbt()
   if(typeof bl.setNbt==='function'){
    const states=blockTag.getTag('states')
    states.setString('structure_block_type','load')
    blockTag.setTag('states',states)
    bl.setNbt(blockTag)
   }
   const entity=bl.getBlockEntity(),tag=entity.getNbt()
   tag.setString('structureName',w.structure)
   tag.setInt('data',2);tag.setByte('rotation',0);tag.setByte('mirror',0)
   tag.setInt('xStructureOffset',0);tag.setInt('yStructureOffset',1);tag.setInt('zStructureOffset',0)
   tag.setInt('xStructureSize',w.facing<=3?w.cols:1)
   tag.setInt('yStructureSize',w.rows);tag.setInt('zStructureSize',w.facing<=3?1:w.cols)
   tag.setByte('ignoreEntities',1);tag.setByte('showBoundingBox',1)
   entity.setNbt(tag)
   const check=entity.getNbt().toObject()
   if(check.structureName!==w.structure||check.data!==2)throw Error('readback')
   pl.tell('已设置加载模式　'+w.structure)
   const pos=bl.pos
   setTimeout(()=>syncPlaced(pl,pos,w.structure),100)
  }catch(e){logger.warn('[Gallery] configure '+String(e));pl.tell('请在加载模式填写 '+w.structure)}
 }
 function syncPlaced(player,pos,name){
  const current=mc.getBlock(pos)
  if(current?.type!=='minecraft:structure_block')return
  const tag=current.getBlockEntity()?.getNbt(),data=tag?.toObject()
  if(data?.structureName!==name||data.data!==2||current.getNbt().toObject().states.structure_block_type!=='load'){
   logger.warn('[Gallery] delayed block readback failed')
   return
  }
  try{
   const stream=new BinaryStream()
   if(!stream.writeBlockPos(pos)||!stream.writeCompoundTag(tag))throw Error('encode')
   const packet=stream.createPacket(56)
   if(!packet||!packet.getName().includes('BlockActorData')||stream.getReadPointer()!==stream.getData().byteLength)throw Error('packet '+packet?.getName())
   if(!player.sendPacket(packet))throw Error('send')
   logger.info('[Gallery] synchronized '+packet.getName()+' '+name+' mode='+data.data)
  }catch(e){
   logger.warn('[Gallery] block sync '+String(e))
   player.refreshChunks()
  }
 }
 if(typeof mc.listen==='function')mc.listen('afterPlaceBlock',configure)


 function find(p,kind,key) {
  const q=clean(key);
  refreshGallery();return [...Array.from(pool.values()).filter(w=>visible(p,w)),...structures.values()].filter(w=>(kind==='all'||(kind==='area'&&clean(w.area).includes(q))||(kind==='tag'&&w.tags.some(t=>clean(t).includes(q)))||(kind==='search'&&[w.id,w.name,w.area,w.structure||'',w.cols+'x'+w.rows,...w.tags,...(w.aliases||[])].some(x=>clean(x).includes(q)))));
 }
 const label=w=>w.name+' ['+w.id+'] '+w.cols+'×'+w.rows;
 const detail=w=>label(w)+'\n展区：'+(w.area||'未登记')+'\n标签：'+w.tags.join('、');
 function claim(p,w) {
  if(!op(p)||p.gameMode!==1)throw Error('只允许创造模式管理员领取。');
  if(!w||w.ready!==true)throw Error('未发布已验证的结构，不发放。');
  const inv=p.getInventory(), slot=inv.getAllItems().findIndex(i=>i.isNull());
  if(slot<0)throw Error('背包没有空位。');
  if(structures.has(w.id)){
   const item=itemFor(w)
   inv.setItem(slot,item)
   const saved=inv.getItem(slot)
   if(saved?.type!=='minecraft:structure_block'||loreOf(saved)[0]!==w.structure)throw Error('背包读回失败。')
   p.refreshItems()
   logger.info('[Gallery] granted '+w.id)
   return '已领取 '+w.structure
  }
  const item=mc.newItem('minecraft:structure_block',1);
  if(!item||item.isNull())throw Error('无法创建结构方块。');
  const a=w.source;
  if(!a||![a.x,a.y,a.z,a.facing].every(Number.isSafeInteger)||!Array.isArray(a.ids)||a.ids.length!==w.cols*w.rows||!a.ids.every(i=>/^-?\d+$/.test(i)))throw Error('缺少经过核对的画作来源。');
  const v={2:[-1,0],3:[1,0],4:[0,1],5:[0,-1]}[a.facing];
  if(!v||Math.abs(a.x)>29999000||Math.abs(a.z)>29999000||a.y>319||a.y-w.rows+1< -64)throw Error('画作来源越界。');
  const [dx,dz]=v;
  for(let i=0;i<a.ids.length;i++){
   const b=mc.getBlock(a.x+dx*(i%w.cols),a.y-Math.floor(i/w.cols),a.z+dz*(i%w.cols),0);
   const st=b?.getNbt()?.toObject()?.states;
   const be=b?.getBlockEntity()?.getNbt()?.toObject();
   if(!['minecraft:frame','minecraft:glow_frame'].includes(b?.type)||st?.facing_direction!==a.facing||!st.item_frame_map_bit||String(be?.Item?.tag?.map_uuid)!==a.ids[i]||Number(be?.ItemRotation||0)!==0)
    throw Error('源画未加载、被移动或缺格，未发放。');
  }
  const x2=a.x+dx*(w.cols-1),z2=a.z+dz*(w.cols-1);
  const cmd='execute in overworld run structure save '+w.structure+' '+[Math.min(a.x,x2),a.y-w.rows+1,Math.min(a.z,z2),Math.max(a.x,x2),a.y,Math.max(a.z,z2)].join(' ')+' false disk true';
  if(mc.runcmdEx(cmd)?.success!==true)throw Error('原版结构保存未成功。');
  inv.setItem(slot,item);
  if(inv.getItem(slot)?.type!=='minecraft:structure_block')throw Error('结构方块未成功发放。');
  p.refreshItems();
  return '已发结构方块。结构名：'+w.structure+'。'+note;
 }
 function run(p,action,key){
  if(!p)throw Error('仅供游戏内玩家使用。');
  refreshGallery()
  if(action==='walls')return browse(p,key);
  if(action==='info'||action==='claim'||action==='preview'){
   const w=pool.get(clean(key))||(op(p)&&structures.get(clean(key)));
   if(!w||!visible(p,w))throw Error('未找到作品。');
   return action==='preview'?preview(p,w):action==='claim'?claim(p,w):detail(w);
  }
  if(!['all','search','area','tag'].includes(action)||((action!=='all')&&!clean(key)))throw Error('请输入有效筛选值。');
  return find(p,action,key).slice(0,20).map(label).join('\n')||'没有符合条件的作品。';
 }
 function open(p){
  const send=(form,fn)=>p.sendForm(form,(p,id)=>{if(id!=null&&p){try{fn(id,p)}catch(e){p.tell(String(e.message||e))}}});
  const list=(p,items,n=0)=>{
   const f=mc.newSimpleForm().setTitle('地图画目录').setContent(items.length?'选择作品':'没有符合条件的作品。');
   const page=items.slice(n*8,n*8+8);
   for(const w of page){if(w.icon)f.addButton(label(w),w.icon);else f.addButton(label(w))}
   const choices=page.map(w=>p=>{
    const g=mc.newSimpleForm().setTitle(w.name).setContent(detail(w));
    const canClaim=op(p)&&w.ready===true;
    if(canClaim)g.addButton('领取画作结构');
    g.addButton('返回结果');
    send(g,(k,who)=>{if(canClaim&&k===0)who.tell(run(who,'claim',w.id));else list(who,items,n)});
   });
   if(n>0){f.addButton('上一页');choices.push(p=>list(p,items,n-1))}
   if((n+1)*8<items.length){f.addButton('下一页');choices.push(p=>list(p,items,n+1))}
   f.addButton('返回检索');choices.push(p=>open(p));
   send(f,(i,p)=>choices[i]?.(p));
  };
  const f=mc.newCustomForm().setTitle('检索地图画').addDropdown('方式',['关键词或 ID','展区','标签','浏览全部'],0).addInput('检索词','例如：站牌','');
  send(f,(values,p)=>{
   const k=['search','area','tag','all'][values[0]];
   if(!k)throw Error('无效检索方式。');
   list(p,find(p,k,values[1]));
  });
 }
 function ddui(p){
  refreshGallery();if(structures.size)return browse(p,'p0_0')
  let catalog={}
  try{catalog=JSON.parse(File.readFrom('mods/LDMapIndex/images.json'))||{}}catch{}
  const works=find(p,'all','').map(({id,name,area,tags,aliases,rows,cols,ready,createdAt,source})=>({
   id,name,area,tags,aliases:aliases||[],rows,cols,ready,date:typeof createdAt==='string'?createdAt.slice(0,10):dates[id]?.fileDate||'',...dates[id],x:source?.x,y:source?.y,z:source?.z,
   preview:previewOn&&op(p)&&p.gameMode===1&&File.exists('mods/LDCore-MapArt/previews/'+id+'.pal'),facing:source?.facing,width:catalog[id]?.width,height:catalog[id]?.height
  }));
  const creative=op(p)&&p.gameMode===1;
  logger.info('open visible='+works.length+' op='+op(p)+' creative='+creative);

  const payload=encodeURIComponent(JSON.stringify({name:ldPlayerName(p),creative,works,admin:op(p)}));
  if(payload.length<=1800){
   if(!mc.runcmdEx('scriptevent ldmapart:open '+payload)?.success)open(p)
  }else if(!smartSend(p,'art',{creative,works,admin:op(p)}))open(p);
 }
 return {find,run,open,ddui};
}
if(typeof module!=='undefined')module.exports=createMapArt;
if(typeof mc!=='undefined')mc.listen('onServerStarted',()=>{
 try{
  const path='config/LDCore/MapArt.json';
  const raw=File.readFrom(path); if(!raw)return;
  const cfg=JSON.parse(raw);if(cfg.enabled!==true)return;
  const app=createMapArt(mc,cfg);
  const c=mc.newCommand('mapart','检索地图画',PermType.Any);
  c.setEnum('LDMapArtAction',['search','area','tag','info','claim','preview','all','classic','walls']);
  c.mandatory('action',ParamType.Enum,'LDMapArtAction');
  c.mandatory('query',ParamType.RawText);
  c.overload([]);c.overload(['action']);c.overload(['action','query']);
  c.setCallback((_,o,out,a)=>{
   try{if(!a.action&&o.player){app.ddui(o.player);out.success('');return;}
    if(a.action==='classic'&&o.player){app.open(o.player);out.success('');return;}
    out.success(app.run(o.player,a.action,a.query));
   }catch(e){if(o.player)o.player.tell(String(e.message||e));out.error(String(e.message||e))}
  });
  if(c.setup()===false)throw Error('mapart command registration');
 }catch(e){logger.error('[LDCore-MapArt] disabled: '+String(e))}
});
