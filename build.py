from pathlib import Path as P
import argparse, json, hashlib, os, zipfile, subprocess, sys
os.chdir(P(__file__).resolve().parent)
parser=argparse.ArgumentParser()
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
smart=read(P('src/core.js')).replace("if(kind==='main')return smartSend(p,'main',{})","if(['main','wallet','yct'].includes(kind))return smartSend(p,kind,{})")
smart=smart.replace('function smartJoin(p){','function smartJoin(p){\n const playerName=p.realName').replace('smartSessions.get(p.realName)!==state','smartSessions.get(playerName)!==state')
s=src('LDCore')
s=replace(s,'inspect(m,2);show(m,p,false)','inspect(m,2);if(!m.c.LOADING_POP_UP_WINDOW||!smartJoin(p))show(m,p,false)')
s=replace(s,"if(args.action==='mute'||args.action==='unmute'){","""if(publicOn&&!args.action&&smartStore('news')&&smartInfo(origin.player,'news'))return out.success('')
                if(args.action==='mute'||args.action==='unmute'){
                    if(publicOn&&smartNews().length){
                      const off=args.action==='mute'
                      return smartMute(origin.player,off)?out.success(off?C.muted:C.resumed):out.error(C.savingError)
                    }""")
put(mods/'LDCore/index.js',copy+s+'\n'+smart)
put(mods/'LDCore/state/.keep','')
s=replace(src('LDTitle'),'const r=roles[String(p.xuid)];',"""const r=roles[String(p.xuid)];
 if(r&&/^[1-9][0-9]{5,19}$/.test(String(p.xuid))){
  try{if(JSON.parse(File.readFrom('mods/LDCore/state/'+p.xuid+'.json'))?.title?.hidden)return}catch{}
 }""")
put(mods/'LDTitle/index.js',s)
s=src('LDCore-MapArt')
s=replace(s,"const works=find(p,'all','').map(({id,name,area,tags,aliases,rows,cols,ready})=>({id,name,area,tags,aliases:aliases||[],rows,cols,ready}));","""let catalog={}
  try{catalog=JSON.parse(File.readFrom('mods/LDMapIndex/images.json'))||{}}catch{}
  const works=find(p,'all','').map(({id,name,area,tags,aliases,rows,cols,ready,createdAt,source})=>({
   id,name,area,tags,aliases:aliases||[],rows,cols,ready,date:typeof createdAt==='string'?createdAt.slice(0,10):'',
   facing:source?.facing,width:catalog[id]?.width,height:catalog[id]?.height
  }));""")
s=replace(s,"if(!works.length){p.tell('当前账号没有可见作品，请检查作品可见范围或管理员权限。');return}","")
s=replace(s,"if(payload.length>1800||!mc.runcmdEx('scriptevent ldmapart:open '+payload)?.success)open(p);","""if(payload.length<=1800){
   if(!mc.runcmdEx('scriptevent ldmapart:open '+payload)?.success)open(p)
  }else if(!smartSend(p,'art',{creative,works}))open(p);""")
s=replace(s,"if(action==='info'||action==='claim'){","if(action==='info'||action==='claim'||action==='preview'){")
s=replace(s,"return action==='claim'?claim(p,w):detail(w);","return action==='preview'?preview(p,w):action==='claim'?claim(p,w):detail(w);")
s=replace(s,"'info','claim','all'","'info','claim','preview','all'")
s=replace(s,"facing:source?.facing,width:","preview:previewOn&&op(p)&&p.gameMode===1&&File.exists('mods/LDCore-MapArt/previews/'+id+'.pal'),facing:source?.facing,width:")
put(mods/'LDCore-MapArt/preview.flag','disabled')
put(mods/'LDCore-MapArt/index.js',read(P('src/preview.js'))+'\n'+s+'\nlet smartSeq=0\n'+smart[smart.index('function smartSend('):smart.index('let smartSeq=0')].replace("const id=Date","const id='a'+Date"))
if args.tp:
 s=read(args.tp)
 if sha(s.encode())!='260ffea761ed2c6a39522e1483192f05ddc9d27dc5ab1ee95a57d8f23179f58c':
  raise ValueError("TpSystem source mismatch. Review the adapter before building.")
 dump(mods/'TpSystem/manifest.json',dict(name='TpSystem',entry='index.js',version='0.7.0',type='lse-quickjs',platform='server',dependencies=[dict(name='legacy-script-engine-quickjs')]))
 def adapt_tp(s):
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
  put(mods/'TpSystem/index.js',s)

 adapt_tp(s)
node=mods/'LDPublicData'
put(node/'index.js',read(P('src/public-data.js')))
dump(node/'manifest.json',dict(name='LDPublicData',entry='index.js',version='0.1.0',type='lse-nodejs',platform='server',dependencies=[dict(name='legacy-script-engine-nodejs')]))
dump(node/'settings.json',dict(enabled=False,categories={},landings={},floorBlocks=['minecraft:stone','minecraft:grass_block','minecraft:stonebrick']))
manifest=load(P('base-src/ui/manifest.json'))
manifest['header']['name']=words['main']+' DDUI'
manifest['header']['version']=[0,3,0]
manifest['modules'][0]['version']=[0,3,0]
manifest['dependencies'][1]['version']='2.4.0-beta'
dump(bp/'manifest.json',manifest)
pack='ba0a4e70-df94-4557-8be4-a4c6533ce3a4'
dump(rp/'manifest.json',dict(format_version=2,header=dict(name='智慧临东',description='LD Core',uuid=pack,version=[0,3,0],min_engine_version=[1,26,60]),modules=[dict(type='resources',uuid='bc50aa98-82ef-49e3-a4bf-ad39785be066',version=[0,3,0])]))
s=read(P('base-src/ui/scripts/main.js'))
s=replace(s,"open(player,data.works,data.creative).catch(fail)","openDeferred(player,'art',data,1)")
s=replace(s," const name='ldbuild_we';"," const name='ldbuild_we';resetSmart(name);")
s=replace(s,' tpClose(name);\n let page=0;',""" tpClose(name);releaseSmart(name)
 const s=session(p);s.seq++
 let page=0;""")
s=replace(s,"f.title.trim()||'临东传送'","C[f.smart]||f.title.trim()||'临东传送'")
s=replace(s,"function finish(value,step=0){","let follow='';function finish(value,step=0,after=''){")
s=replace(s,'done=true;result=value;move=step;form.close()','done=true;result=value;move=step;follow=after;form.close()')
s=replace(s,"if(f.content.trim())form.label(f.content);","if(f.content.trim()&&!['home','warp','tp'].includes(f.smart))form.label(safe(f.content));")
s=replace(s,"if(f.kind==='custom'){","if(f.matches)tpSearch(form,f,finish);else if(f.kind==='custom'){")
s=replace(s,"form.button('提交',()=>finish(vals.map(v=>v?v.getData():null)));","""const submit=()=>finish(vals.map(v=>v?v.getData():null))
   if(f.smart==='prefs')rowUI(form,button(C.back,()=>finish(null,0,s.tpParent==='coreSettings'?'settings':'tps gui')),button(C.ok,submit))
   else if(f.smart==='new'||f.smart==='rename')rowUI(form,button(C.cancel,()=>finish(null,0,'tps gui home')),button(C[f.smart],submit))
   else form.button('提交',submit);""")
s=replace(s,'}else{\n   const count=Math.ceil(f.buttons.length/limit);','}else if(!tpButtons(form,f,finish,p,s)){\n   const count=Math.ceil(f.buttons.length/limit);')
s=replace(s,'system.runTimeout(()=>tpAnswer(p,id,result),3);return;',"""system.runTimeout(()=>{
    if(!p.isValid)return
    tpAnswer(p,id,result)
    if(follow==='main')root(s,'main')
    else if(follow==='settings')root(s,'coreSettings')
    else if(follow)command(p,follow)
   },3);return;""")
s=replace(s,'tpActive.set(name,form);',"""tpActive.set(name,form);
  system.runTimeout(()=>{if(tpActive.get(name)===form)tpClose(name)},6000)""")
put(bp/'scripts/main.js',s+'\n'+read(P('src/smart.js'))+'\n'+read(P('src/tp-ui.js')))
assets=[]
for img in sorted(P('textures').glob('*.png')):
 if img.stem.startswith('map_'):raise ValueError('No private artwork in public build')
 put(rp/'textures/smart'/img.name,img.read_bytes())
 assets.append(img.stem)
if sum(i.stat().st_size for i in written if i.suffix=='.png')>150*1024:raise ValueError('UI size budget exceeded')
put(bp/'scripts/assets.js',f'export const assets={json.dumps(assets)},version="{version}",packId="{pack}";\n')
print('Built',len(words),'strings',len(assets),'textures')

for i in sorted(P('examples').rglob('*.json')):put(out/i,read(i))
for i in ['LICENSE','README.md','NOTICE.md']:put(out/i,read(P(i)))
extra=set(i for i in out.rglob('*') if i.is_file())-written
if extra:raise ValueError('Unexpected files in dist, move existing output aside: '+str(extra))
subprocess.run(['node','tests/ui.cjs'],check=True)
subprocess.run(['node','tests/plugins.cjs'],check=True)
name='LD-Core-'+version+'-rc.1'+('-local-tp' if args.tp else '')+'.zip'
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
