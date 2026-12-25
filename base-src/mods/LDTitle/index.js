const path='mods/LDTitle/roles.json';
const roles=JSON.parse(File.readFrom(path));
function good(xuid,title){
 return /^[1-9][0-9]{5,19}$/.test(xuid)&&validTitle(title);
}
for(const [id,r] of Object.entries(roles)){
 if(!good(id,r.title)||typeof r.opOnly!=='boolean')throw Error('invalid title record');
}
function decorate(p){
 if(p.isSimulatedPlayer())return;
 let state
 const file=titleStateFile(p)
 if(file)try{state=JSON.parse(File.readFrom(file))?.title}catch{}
 const {name}=playerTitle(p,state,roles)
 if(name!==ldPlayerName(p))p.rename(name)
}
mc.listen('onJoin',decorate);
mc.listen('onServerStarted',()=>{
 const c=mc.newCommand('ldtitle','本地称号管理',PermType.GameMasters);
 for(const k of ['action','account'])c.mandatory(k,ParamType.String);
 c.optional('title',ParamType.String);
 c.overload(['action','account']);c.overload(['action','account','title']);
 c.setCallback((_,o,out,a)=>{
  if(o.type!==7)return out.error('console only');
  const k=a.account.replace(/^x/,'');
  if(!/^[1-9][0-9]{5,19}$/.test(k))return out.error('XUID');
  if(a.action==='get')return out.success('ldtitle '+JSON.stringify(roles[k]||null));
  const copy=Object.assign({},roles);
  if(a.action==='remove')delete copy[k];
  else if(['set','op'].includes(a.action)&&good(k,a.title))copy[k]={title:a.title,opOnly:a.action==='op'};
  else return out.error('ldtitle get|set|op|remove XUID [title]');
  const text=JSON.stringify(copy);
  if(!File.writeTo(path+'.bak',JSON.stringify(roles))||!File.writeTo(path,text)||File.readFrom(path)!==text)return out.error('title file error');
  if(copy[k])roles[k]=copy[k];else delete roles[k];
  for(const p of mc.getOnlinePlayers())if(!p.isSimulatedPlayer()&&String(p.xuid)===k){p.rename(p.realName);decorate(p)}
  out.success('ldtitle saved count='+Object.keys(roles).length);
 });
 if(!c.setup())throw Error('ldtitle command');
});
logger.info('roles loaded '+Object.keys(roles).length);
