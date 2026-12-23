from pathlib import Path as P
import argparse, json, hashlib, os, zipfile, subprocess, sys
os.chdir(P(__file__).resolve().parent)
parser=argparse.ArgumentParser()
parser.add_argument('--wallet-bridge',action='store_true',help='Build read-only LDPassBridge instead of demo wallet')
parser.add_argument('--tp',type=P,help='Local TpSystem adapter baseline (index.js)')
args=parser.parse_args()
def read(p):return p.read_text('utf-8-sig')
def load(p):return json.loads(read(p))
written=set()
def put(p,s):
 p.parent.mkdir(parents=True,exist_ok=True)
 p.write_bytes(s.encode('utf8') if isinstance(s,str) else s)
 written.add(p)
def dump(p,obj):put(p,json.dumps(obj,ensure_ascii=False,indent=2))
def sha(data):return hashlib.sha256(data).hexdigest()
out=P('dist')
mods=out/'mods'
bp=out/'behavior_packs/LDMapArtUI'
rp=out/'resource_packs/SmartLindong'
def replace(s,old,new):
 if s.count(old)!=1:raise RuntimeError(old)
 return s.replace(old,new)
def src(k):return read(P('base-src/mods')/k/'index.js')
for mod in ['LDCore','LDTitle','LDCore-MapArt']:
 put(mods/mod/'manifest.json',read(P('base-src/mods')/mod/'manifest.json'))
version=load(mods/'LDCore/manifest.json')['version']
words=json.loads(read(P('src/copy.js')).split(' = ',1)[1].strip().rstrip(';'))
copy='const C='+json.dumps(words,ensure_ascii=False)+';\n'
fmt="const T=(k,v)=>C[k].replace(/\\{(\\w+)\\}/g,(_,key)=>String(v[key]??''));\n"
put(bp/'scripts/copy.js',read(P('src/copy.js')))
smart=read(P('src/core.js'))
if args.wallet_bridge:
 bridge=mods/'LDPassBridge'
 put(bridge/'index.js',read(P('src/ldpass.js')))
 dump(bridge/'manifest.json',dict(name='LDPassBridge',entry='index.js',version='0.1.0',type='lse-nodejs',platform='server',dependencies=[dict(name='legacy-script-engine-nodejs')]))
def adapt_names(s):
 import re
 return re.sub(r'([a-zA-Z_$][\w$]*(?:\.[a-zA-Z_$][\w$]*)*)\.realName\b',r'ldPlayerName(\1)',s)
helper=smart[smart.index('// Offline BDS'):]
s=src('LDCore')
s=replace(s,'inspect(m,2);show(m,p,false)','inspect(m,2);if(!m.c.LOADING_POP_UP_WINDOW||!smartJoin(p))show(m,p,false)')
s=replace(s,"if(args.action==='mute'||args.action==='unmute'){","""if(publicOn&&!args.action&&smartStore('news')&&smartInfo(origin.player,'news'))return out.success('')
                if(args.action==='mute'||args.action==='unmute'){
                    if(publicOn&&smartNews().length){
                      const off=args.action==='mute'
                      return smartMute(origin.player,off)?out.success(off?C.muted:C.resumed):out.error(C.savingError)
                    }""")
put(mods/'LDCore/index.js',copy+adapt_names(s)+'\n'+smart)
put(mods/'LDCore/state/.keep','')
s=replace(src('LDTitle'),'const r=roles[String(p.xuid)];',"""const r=roles[String(p.xuid)];
 if(r&&/^[1-9][0-9]{5,19}$/.test(String(p.xuid))){
  try{if(JSON.parse(File.readFrom('mods/LDCore/state/'+p.xuid+'.json'))?.title?.hidden)return}catch{}
 }""")
put(mods/'LDTitle/index.js',s)
s=src('LDCore-MapArt')
put(mods/'LDCore-MapArt/preview.flag','disabled')
put(mods/'LDCore-MapArt/index.js',read(P('src/preview.js'))+'\n'+s+'\nlet smartSeq=0\n'+smart[smart.index('function smartSend('):smart.index('let smartSeq=0')].replace("const id=Date","const id='a'+Date")+'\n'+helper)
if args.tp:
 s=read(args.tp)
 if sha(s.encode())!='260ffea761ed2c6a39522e1483192f05ddc9d27dc5ab1ee95a57d8f23179f58c':
  raise ValueError("TpSystem source mismatch. Review the adapter before building.")
 dump(mods/'TpSystem/manifest.json',dict(name='TpSystem',entry='index.js',version='0.7.0',type='lse-quickjs',platform='server',dependencies=[dict(name='legacy-script-engine-quickjs')]))
 def adapt_tp(s):
  # BDS owns OP membership. The legacy permission store was used only by
  # the manager and its parallel console commands. Keep the native check.
  start=s.index('  // tpbuild/src/PPOUI/TpSystem/lib/modules/PermissionGroup.js')
  end=s.index('  // tpbuild/src/PPOUI/TpSystem/lib/setting/SetingForm_Mgr.js',start)
  s=replace(s[:start]+s[end:],'if (!Perm.isOP(pl.xuid))','if (!pl.isOP())')
  s=replace(s,'    let plxuid;\n','')
  start=s.index('      case "op":')
  s=s[:start]+s[s.index('      case "db":',start):]
  start=s.index('      cmd.mandatory("name", ParamType.String);\n      cmd.setEnum("op"')
  s=s[:start]+s[s.index('      cmd.setCallback(',start):]
  for old,new in [
 ('if (Warp) {\n      fm.setContent','if (Warp) {\n      fm.smart="warp";fm.setContent'),
 ('fm.setContent(' + chr(96)+'· 选择一个操作'+chr(96)+');\n    Array2.forEach','fm.smart="tp";fm.commands=Array2.map(i=>i.open);\n    Array2.forEach'),
 ('if (!Config.Home.Enable) return pl.tell(Gm_Tell + '+chr(96)+'此功能已被管理员关闭！'+chr(96)+');\n      const fm = Other.SimpleForm();','if (!Config.Home.Enable) return pl.tell(Gm_Tell + "此功能已被管理员关闭！");\n      const fm = Other.SimpleForm();fm.smart="home";'),
 ('fm.addSwitch("接受传送请求",','fm.smart="prefs";fm.addSwitch("接受传送请求",'),
 ('fm.addSwitch("死亡后弹出返回死亡点弹窗",','fm.addSwitch(C.death,'),
 ('const tpDialogs=new Map()',copy+fmt+read(P('src/places.js'))+'\n  const tpDialogs=new Map()')
  ]:s=replace(s,old,new)
# Retain native TPARequest, permissions, money/events, and console /tps reply.
  s=replace(s,'let fm = new ChooseTPAForm(player);\n    fm.send(player);','smartTpa(player);')
  s=replace(s,'super(request.reciever, "tpa", tpaDescription);',"""super(request.reciever,C.request,T(request.type==='tpa'?'incoming':'invited',{player:request.sender.realName}));
      this.fm.smart='request';""")
  s=replace(s,'fm.addInput("输入家园名称", "String");','fm.smart="new";fm.addInput(C.homeName,"String");')
  s=replace(s,'fm.addInput("输入新名称", "String", Home[pl.realName][id].name);','fm.smart="rename";fm.addInput(C.homeName,"String",Home[pl.realName][id].name);')
  s=replace(s,'const f=new TpDialog(\'modal\');f.setTitle(title);',"""const f=new TpDialog('modal')
    if(yes==='确认删除'&&content.startsWith('名称： ')){
      title=C.del;yes=C.del;no=C.cancel;content=T('confirmDelete',{home:content.split('\\n')[0].slice(4)})+'\\n'+C.loss+'\\n'+content.split('\\n').slice(1).join('\\n')
    }
    f.setTitle(title);""")
  s=replace(s,'function TPAEntrance(player) {',read(P('src/tpa.js'))+'\n function TPAEntrance(player) {')
  s=replace(s,'const name=p.realName;tpDialogs.delete(name);tpRequests.delete(name);','const name=p.realName;tpDialogs.delete(name);tpRequests.delete(name);')
  s=replace(s,'let tpSequence=0;',"""let tpSequence=0;
  function expireSmart(p){
   const name=p.realName;tpDialogs.delete(name);tpRequests.delete(name)
   for(const [k,r] of tpRequests)if(r.senderName===name)tpRequests.delete(k)
  }
  mc.listen('onChangeDim',expireSmart)
  mc.listen('onPlayerDie',expireSmart)""")
# Charging is opt-in via a positive configured price. Zero must not touch an economy provider.
  s=replace(s,'Home[pl.realName].length <= Config.Home.MaxHome','Home[pl.realName].length < Config.Home.MaxHome')
  for signature,guard in [
 ('addMoney(pl, amoney)','if(!Config.Money.Enable||amoney===0)return true;'),
 ('getEconomyStr(pl, dmoney)','if(!Config.Money.Enable||dmoney===0)return C.cost;'),
 ('DeductEconomy(pl, delMoney)','if(!Config.Money.Enable||delMoney===0)return true;')]:
   head='static '+signature+' {'
   s=replace(s,head,head+'\n      '+guard)
  s=replace(s,'Money_Mod.getEconomy(this.sender) < Config.TPA.Player_Player && Config.TPA.Player_Player != 0','Config.Money.Enable && Config.TPA.Player_Player > 0 && Money_Mod.getEconomy(this.sender) < Config.TPA.Player_Player')
  start=s.index('      switch (this.type) {',s.index('    accept() {',s.index('var TPARequest = class')))
  end=s.index('      this.sender.tell(this.reciever.name',start)
  assert s[start:end].count('Money_Mod.DeductEconomy(')==1
  s=s[:start]+"""      const fee=Config.TPA.Player_Player;
      if(!Money_Mod.DeductEconomy(this.sender,fee))return;
      let moved=false;
      try{
        moved=this.type==='tpa'?this.sender.teleport(this.reciever.feetPos):
              this.type==='tpahere'&&this.reciever.teleport(this.sender.feetPos);
      }finally{
        if(!moved)Money_Mod.addMoney(this.sender,fee);
      }
      if(!moved)return this.sender.tell(Gm_Tell+"传送失败!");
"""+s[end:]
  s=replace(s,'Money_Mod.addMoney(Config.Death.GoDelath);','Money_Mod.addMoney(pl,Config.Death.GoDelath);')
  s=replace(s,'      player.teleport(InitialTargetCoordinates);','      if(!player.teleport(InitialTargetCoordinates))throw Error("TPR initial teleport failed");')
  s=replace(s,'        player.teleport(new FloatPos(InitialTargetCoordinates.x + 0.5, YY + 2, InitialTargetCoordinates.z + 0.5, InitialTargetCoordinates.dimid));','        if(!player.teleport(new FloatPos(InitialTargetCoordinates.x + 0.5, YY + 2, InitialTargetCoordinates.z + 0.5, InitialTargetCoordinates.dimid)))throw Error("TPR destination failed");')
  s=replace(s,'      if (player2.pos != null) {\n        e.AError();\n        player2.teleport(BackUpPos);','      if (player2.pos != null) {\n        logger.warn("TPR failed");\n        if(BackUpPos)try{player2.teleport(BackUpPos)}catch{}')
  s=replace(s,'let BackUpPos = null;','let BackUpPos = null, charged=false, settled=false;')
  s=replace(s,'if (!Money_Mod.DeductEconomy(player, Config.TPR.Money)) return;', 'if (!Money_Mod.DeductEconomy(player, Config.TPR.Money)) return;\n      charged=true;')
  s=replace(s,'throw Error("TPR destination failed");','throw Error("TPR destination failed");\n        settled=true;')
  s=replace(s,'function _fail(player2, e) {','function _fail(player2, e) {\n      if(settled)return;settled=true;')
  s=replace(s,'Money_Mod.addMoney(player2, Config.TPR.Money);','if(charged)Money_Mod.addMoney(player2, Config.TPR.Money);')
  put(mods/'TpSystem/index.js',helper+'\n'+adapt_names(s))

 adapt_tp(s)
node=mods/'LDPublicData'
put(node/'index.js',read(P('src/public-data.js')))
dump(node/'manifest.json',dict(name='LDPublicData',entry='index.js',version='0.1.0',type='lse-nodejs',platform='server',dependencies=[dict(name='legacy-script-engine-nodejs')]))
dump(node/'settings.json',dict(enabled=False,allowCityFlight=False,categories={'bus-stop': '公交站', 'road': '道路', 'transit-line': '交通线路', 'facility': '设施', 'metro-entrance': '地铁出入口', 'commerce': '商业', 'residence': '住宅', 'park': '公园', 'metro-station': '地铁站', 'ordinary-entrance': '出入口', 'scenery': '景点', 'dining': '餐饮', 'tram-station': '有轨电车站', 'education': '教育', 'museum': '博物馆', 'public-service': '公共服务', 'parking': '停车场', 'industry': '工业', 'railway-station': '火车站', 'sports': '体育', 'ferry-port': '码头', 'coach-station': '客运站'},landings={},floorBlocks=['minecraft:stone','minecraft:grass_block','minecraft:stonebrick']))
manifest=load(P('base-src/ui/manifest.json'))
manifest['header']['name']=words['main']+' DDUI'
manifest['header']['version']=[0,3,0]
manifest['modules'][0]['version']=[0,3,0]
manifest['dependencies'][1]['version']='2.4.0-beta'
dump(bp/'manifest.json',manifest)
pack='ba0a4e70-df94-4557-8be4-a4c6533ce3a4'
dump(rp/'manifest.json',dict(format_version=2,header=dict(name='智慧临东',description='LD Core',uuid=pack,version=[0,3,0],min_engine_version=[1,26,60]),modules=[dict(type='resources',uuid='bc50aa98-82ef-49e3-a4bf-ad39785be066',version=[0,3,0])]))
s=read(P('base-src/ui/scripts/main.js'))
ui=read(P('src/smart.js'))
if args.wallet_bridge:
 ui=ui[:ui.index('// The approved prototype')]+ui[ui.index('function listUI('):]
 ui=replace(ui,'wallet:{card:false,points:10,ledger:[]},','')
 ui=replace(ui,"if(key==='tp'){","if(key==='passHub'){run('ldpass wallet');return}\n   if(key==='tp'){")
 ui=replace(ui,"if(kind==='wallet')return root(s,'cardDetail')","if(kind==='wallet')return command(p,'ldpass wallet')")
put(bp/'scripts/main.js',s+'\n'+ui+'\n'+read(P('src/tp-ui.js')))
assets=[]
for img in sorted(P('textures').glob('*.png')):
 if img.stem.startswith('map_'):raise ValueError('No private artwork in public build')
 put(rp/'textures/smart'/img.name,img.read_bytes())
 assets.append(img.stem)
if sum(i.stat().st_size for i in written if i.suffix=='.png')>150*1024:raise ValueError('UI size budget exceeded')
put(bp/'scripts/assets.js',f'export const assets={json.dumps(assets)},version="{version}-fix18",packId="{pack}";\n')
print('Built',len(words),'strings',len(assets),'textures')

for i in sorted(P('examples').rglob('*.json')):put(out/i,read(i))
put(out/'tools/index_structures.py',read(P('tools/index_structures.py')))
for i in ['LICENSE','README.md','NOTICE.md']:put(out/i,read(P(i)))
extra=set(i for i in out.rglob('*') if i.is_file())-written
if extra:raise ValueError('Unexpected files in dist, move existing output aside: '+str(extra))
subprocess.run(['node','tests/ui.cjs'],check=True)
subprocess.run(['node','tests/plugins.cjs'],check=True)
if args.wallet_bridge:subprocess.run(['node','tests/ldpass.cjs'],check=True)
name='LD-Core-'+version+'-local-fix18'+('-local-tp' if args.tp else '')+('-wallet' if args.wallet_bridge else '')+'.zip'
with zipfile.ZipFile(name,'w') as z:
 for p in sorted(written,key=lambda p:p.as_posix()):
  info=zipfile.ZipInfo(p.relative_to(out).as_posix())
  info.create_system=3
  info.external_attr=0o100644<<16
  z.writestr(info,p.read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
with zipfile.ZipFile(name) as z:
 for f in z.namelist():
  if z.read(f)!=(out/f).read_bytes():raise ValueError(f)
digest=sha(P(name).read_bytes())+'  '+name
P(name+'.sha256').write_text(digest+'\n',encoding='ascii')
print(digest)
