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
 function find(p,kind,key) {
  const q=clean(key);
  return [...pool.values()].filter(w=>visible(p,w)&&(kind==='all'||(kind==='area'&&clean(w.area).includes(q))||(kind==='tag'&&w.tags.some(t=>clean(t).includes(q)))||(kind==='search'&&[w.id,w.name,w.area,...w.tags,...(w.aliases||[])].some(x=>clean(x).includes(q)))));
 }
 const label=w=>w.name+' ['+w.id+'] '+w.cols+'×'+w.rows;
 const detail=w=>label(w)+'\n展区：'+(w.area||'未登记')+'\n标签：'+w.tags.join('、');
 function claim(p,w) {
  if(!op(p)||p.gameMode!==1)throw Error('只允许创造模式管理员领取。');
  if(!w||w.ready!==true)throw Error('未发布已验证的结构，不发放。');
  const inv=p.getInventory(), slot=inv.getAllItems().findIndex(i=>i.isNull());
  if(slot<0)throw Error('背包没有空位。');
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
  if(action==='info'||action==='claim'){
   const w=pool.get(clean(key));
   if(!w||!visible(p,w))throw Error('未找到作品。');
   return action==='claim'?claim(p,w):detail(w);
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
  const f=mc.newCustomForm().setTitle('检索地图画').addDropdown('方式',['关键词或 ID','展区','标签','浏览全部'],0).addInput('检索词','例如：临东、demo_map','');
  send(f,(values,p)=>{
   const k=['search','area','tag','all'][values[0]];
   if(!k)throw Error('无效检索方式。');
   list(p,find(p,k,values[1]));
  });
 }
 function ddui(p){
  const works=find(p,'all','').map(({id,name,area,tags,aliases,rows,cols,ready})=>({id,name,area,tags,aliases:aliases||[],rows,cols,ready}));
  const creative=op(p)&&p.gameMode===1;
  logger.info('open visible='+works.length+' op='+op(p)+' creative='+creative);
  if(!works.length){p.tell('当前账号没有可见作品，请检查作品可见范围或管理员权限。');return}
  const payload=encodeURIComponent(JSON.stringify({name:p.realName,creative,works}));
  if(payload.length>1800||!mc.runcmdEx('scriptevent ldmapart:open '+payload)?.success)open(p);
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
  c.setEnum('LDMapArtAction',['search','area','tag','info','claim','all','classic']);
  c.mandatory('action',ParamType.Enum,'LDMapArtAction');
  c.mandatory('query',ParamType.RawText);
  c.overload([]);c.overload(['action']);c.overload(['action','query']);
  c.setCallback((_,o,out,a)=>{
   try{if(!a.action&&o.player){app.ddui(o.player);out.success('');return;}
    if(a.action==='classic'&&o.player){app.open(o.player);out.success('');return;}
    out.success(app.run(o.player,a.action,a.query));
   }catch(e){out.error(String(e.message||e))}
  });
  if(c.setup()===false)throw Error('mapart command registration');
 }catch(e){logger.error('[LDCore-MapArt] disabled: '+String(e))}
});
