const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path')
process.chdir(path.resolve(__dirname,'..'))
const read=k=>fs.readFileSync(k,'utf8').replace(/^\uFEFF/,'')
let count=0,failed=0
function test(k,f){try{f();console.log("PASS",k);count++}catch(e){failed++;console.log("FAIL",k,String(e),e.stack?.split('\n').slice(1,4).join(' '));process.exitCode=1}}
const env=()=>{
 const events={},cmds={},aliases={},files={},players=[],messages=[],commands=[],errors=[],timers=[],db={Home:{},Warp:[],Death:{},PlayerSeting:{},MergeRequest:[]}
 const file={exists:k=>k in files,readFrom:k=>files[k],writeTo:(k,v)=>{files[k]=v;return true}}
 const mc={listen(k,f){(events[k]??=[]).push(f);return true},getOnlinePlayers:()=>players,getPlayer:k=>players.find(p=>p.realName===k||p.xuid===k),broadcast(){},setMotd(){return true},runcmdEx(c){commands.push(c);return {success:true}},newCommand(k){
 const cmd=new Proxy({setAlias:v=>aliases[v]=k,setCallback:f=>cmds[k]=f,setup:()=>true},{get:(t,x)=>t[x]||(()=>cmd)});return cmd},
 newCustomForm(){const f=new Proxy({},{get:()=>()=>f});return f}}
 const emit=(k,...a)=>(events[k]||[]).forEach(f=>f(...a))
 const run=(p,k,action)=>{let v;cmds[aliases[k]||k](null,{player:p,type:p?0:7},{success:()=>v=true,error:m=>v=false},{action});return v}
 const mock={mc,File:file,file,logger:new Proxy({error:s=>errors.push(s)},{get:(t,k)=>t[k]||(()=>{})}),ll:{listPlugins:()=>[],hasExported:()=>false,export(){},exports(){},registerPlugin(){}},PermType:{Any:0,GameMasters:1},ParamType:{Enum:1,String:2},JsonConfigFile:class{get(k){return k==="op"?[]:{}}},KVDatabase:class{get(k){return structuredClone(db[k])}set(k,v){db[k]=structuredClone(v);return true}listKey(){return Object.keys(db)}},IntPos:class{constructor(x,y,z,dimid){Object.assign(this,{x,y,z,dimid})}},setTimeout:f=>timers.push(f),setInterval:f=>timers.push(f),clearInterval(){},system:{getTimeStr:()=> '2026-12-22 00:00:00'},console}
 const player=n=>{const p={name:n,realName:n,xuid:'1234567'+players.length,isSimulatedPlayer:()=>false,isOP:()=>false,tell:s=>messages.push(s),rename(s){this.display=s},setTitle(){},sendToast(){},sendForm(){this.forms=(this.forms||0)+1},blockPos:{x:1,y:70,z:2,dimid:0},teleport(pos){this.dest=pos;return this.ok!==false},runcmd:c=>commands.push(c)};p.feetPos=p.pos=p.blockPos;players.push(p);return p}
 mock.FloatPos=mock.IntPos;mock.ll.versionString=mock.mc.getBDSVersion=()=>'';const ctx=vm.createContext(mock)
 return {events,cmds,aliases,files,players,messages,commands,errors,timers,db,mc,emit,run,player,ctx,eval:s=>vm.runInContext(s,ctx)}
}
test('LDCore join, duplicate, simulated, manual, mute/unmute, classic, reload permissions, alias, title persistence',()=>{
 const e=env(),p=e.player('one')
 for(const n of ['onJoin','Server_Announcements','infoMotd']){
 const f='config/LDCore/'+n+'.json',c=JSON.parse(read('dist/examples/'+f));c.enabled=true;e.files[f]=JSON.stringify(c)}
 e.eval(read('dist/mods/LDCore/index.js'));e.emit('onServerStarted');assert.deepEqual(e.errors,[])
 assert.equal(e.aliases['公告'],'sa');assert.equal(e.aliases['智慧临东'],'ldcore')
 e.emit('onJoin',p);e.emit('onJoin',p);e.emit('onJoin',{isSimulatedPlayer:()=>true})
 assert.equal(e.commands.length,1);assert.match(e.commands[0],/ldnotice:open/)
 for(const a of ['mute','unmute']){
 assert.equal(e.run(p,'公告',a),true);e.emit('onLeft',p);e.emit('onJoin',p);assert.equal(e.commands.length,a==='mute'?1:2)}
 assert(e.run(p,'sa'));assert(e.run(p,'sa','classic'));assert.equal(p.forms,1)
 assert.equal(e.run(p,'sa','reload'),false);assert(e.run(null,'sa','reload'))
 assert(e.run(p,'智慧临东'));assert.match(e.commands.at(-1),/ldcore:view/)
 e.files['mods/LDTitle/roles.json']=JSON.stringify({[p.xuid]:{title:'测试',opOnly:false}})
 assert(e.run(p,'ldcore','hide'));assert.equal(p.display,'one');e.emit('onLeft',p)
 assert(e.run(p,'ldcore','wear'));assert.equal(p.display,'[测试] one')
 const save=(text,on=1)=>e.run(p,'ldcore','title_'+on+'_'+Buffer.from(text,'utf16le').swap16().toString('hex'))
 const sent=[]
 e.mc.broadcast=(text,type)=>{sent.push([text,type]);return true}
 const chat=text=>e.events.onChat[0](p,text)
 assert(save('&b临东'));assert.equal(p.display,'[§b临东§r] one')
 assert.equal(e.messages.at(-1),'设置已保存。 '+p.display)
 assert.equal(chat('你好'),false)
 assert.deepEqual(sent,[['<[§b临东§r] one> 你好',0]])
 assert.equal(chat('/tell two test'),undefined)
 assert(save('§a临东',0));assert.equal(p.display,'one')
 assert.equal(chat('隐藏'),undefined);assert.equal(sent.length,1)
 e.emit('onLeft',p);assert(e.run(p,'ldcore','wear'));assert.equal(p.display,'[§a临东§r] one')
 for(const bad of ['§x','§a','&c管理员','a\nb','x'.repeat(33)])assert.equal(save(bad),false)
 assert(save(''));assert.equal(p.display,'[测试] one')
 delete e.files['mods/LDTitle/roles.json']
 assert(save('自定义'));assert.equal(p.display,'[自定义] one')
 assert.deepEqual(e.errors,[])
})
test('LDTitle join hidden, role and OP gate',()=>{
 const e=env(),p=e.player('one'),f='mods/LDCore/state/'+p.xuid+'.json'
 e.files['mods/LDTitle/roles.json']=JSON.stringify({[p.xuid]:{title:'测试',opOnly:true}})
 e.eval(read('dist/mods/LDTitle/index.js'));e.emit('onJoin',p);assert(!p.display)
 p.isOP=()=>true;e.files[f]='{"title":{"hidden":true}}';e.emit('onJoin',p);assert(!p.display)
 e.files[f]='{"title":{"custom":"§6旧称号"}}';e.emit('onJoin',p);assert.equal(p.display,'[§6旧称号§r] one')
 e.files[f]='{}';e.emit('onJoin',p);assert.equal(p.display,'[测试] one')
})
test('MapArt production module with 78 frames and classic callbacks',()=>{
 vm.runInNewContext(read('tests/mapart.cjs'),{require:k=>k==='./index.js'?require('../dist/mods/LDCore-MapArt/index.js'):require(k),console})
})
if(fs.existsSync('dist/mods/TpSystem/index.js')){
 const src=read('dist/mods/TpSystem/index.js')
 test('TpSystem uses only the native OP check',()=>{
  assert(!/Perm\.json|PermissionGroup|Perm\.isOP|Perm\.addOP|Perm\.deOP|setEnum\("(?:op|deop)"/.test(src))
  assert(/function SetingForm_Mgr\(pl\)\s*\{\s*if \(!pl\.isOP\(\)\)/.test(src))
 })
 test('City travel teleports before terrain reads and cancels stale adjustments',()=>{
  const calls=[],timers=[]
  let loaded=false
  const tickets=new Set()
  const ctx={mc:{listen(){},runcmdEx(cmd){
   const [,action,...args]=cmd.split(' ')
   if(action==='add')tickets.add(args.at(-2))
   else assert(tickets.delete(args[0]))
   return {success:true}
  },getBlock(x,y,z){calls.push('read');if(loaded)return {type:y>100?'minecraft:air':'minecraft:stone'}}},logger:{info(){},warn:assert.fail},setTimeout:f=>timers.push(f)}
  vm.runInNewContext(read('src/places.js'),ctx)
  const p={uniqueId:'1',gameMode:1,tell(){},teleport(x,y,z,dimid){calls.push([x,y,z]);this.blockPos=this.pos={x,y,z,dimid};return true}}
  const go=x=>ctx.flyToPlace(p,{dest:'test'},{x,z:5})
  go(9);assert.deepEqual(calls,[[9.5,322,5.5]]);assert.equal(tickets.size,0)
  timers.shift()();assert.equal(calls[1],'read')
  assert.equal(tickets.size,1);go(20);assert.equal(tickets.size,0);loaded=true;while(timers.length)timers.shift()()
  assert.deepEqual(calls.filter(Array.isArray).slice(1),[[20.5,322,5.5],[20.5,105,5.5]])
  go(30);p.pos.x+=10;timers.shift()();assert.equal(calls.at(-1)[1],322)
  loaded=false;go(40);while(timers.length)timers.shift()()
  assert.deepEqual(calls.filter(Array.isArray).at(-1),[40.5,322,5.5]);assert.equal(tickets.size,0)
  go(50);timers.shift()();loaded=true;while(timers.length)timers.shift()()
  assert.equal(tickets.size,0);assert.deepEqual(calls.filter(Array.isArray).at(-1),[50.5,105,5.5])
 })
function tp(real=false){
 const e=env(),p=e.player('one'),q=e.player('two')
 const code=src.replace(/  init\(\);\s*\}\)\(\);\s*$/,'  globalThis.runtime={Config,HomeCore,HomeForm,Main,MainUI:__init.MainUI,WarpCore,WarpForm,Money_Mod,DeathCore,TPRForm,PlayerSetingForm,smartTpa,tpRequests,tpDialogs,tpReply,RegEvent,MergeRequest_Core};})();')
 assert.notEqual(code,src);e.eval(code)
 const t=e.ctx.runtime
 t.RegEvent();e.emit('onJoin',p);e.emit('onJoin',q)
 let coins=50
 if(!real)Object.assign(t.Money_Mod,{DeductEconomy:(p,n)=>{if(coins<n)return false;coins-=n;return true},addMoney:(p,n)=>coins+=n,getEconomy:()=>coins,getEconomyStr:()=>''})
 function reply(who,v,id=t.tpDialogs.get(who.realName).id){
 let result
 t.tpReply(who,id+'_'+JSON.stringify(v).split('').map(c=>c.charCodeAt(0).toString(16).padStart(4,'0')).join(''),{success:()=>result=true,error:s=>{result=false;e.messages.push(s)}})
 return result}
 return {...e,t,p,q,reply,coins:()=>coins,form:(who=p)=>t.tpDialogs.get(who.realName)?.f}
}
test('TpSystem load and two joins',()=>{const e=tp();assert(e.db.PlayerSeting.one&&e.db.PlayerSeting.two);assert.deepEqual(e.errors,[])})
test('Home CRUD + GoHome',()=>{const {t,p,db}=tp(),h=t.HomeCore;h.CreateHome(p,'a');h.UpdateName(p,0,'b');h.UpdatePos(p,0,{x:2,y:80,z:4,dimid:0});assert.equal(db.Home.one[0].name,'b');h.GoHome(p,db.Home.one[0]);assert.equal(p.dest.y,80);h.DeleteHome(p,0);assert.equal(db.Home.one.length,0)})
test('Home exact capacity',()=>{const {t,p,db}=tp();t.Config.Home.MaxHome=1;t.HomeCore.CreateHome(p,'A');t.HomeCore.CreateHome(p,'B');assert.equal(db.Home.one.length,1)})
test('Warp rollback and payment',()=>{const {t,p,coins}=tp();t.Config.Warp.GoWarp=7;p.ok=false;t.WarpCore.GoWarp(p,p.pos);assert.equal(coins(),50);p.ok=true;t.WarpCore.GoWarp(p,p.pos);assert.equal(coins(),43)})
test('TPA send and withdraw',()=>{const {t,p,q,form,reply,errors,messages}=tp();t.smartTpa(p);reply(p,0);reply(p,0);reply(p,0);assert(t.tpRequests.has(q.realName),JSON.stringify({errors,messages}));assert(form(q));reply(p,0);assert(!t.tpRequests.has(q.realName))})

test('Merge request and revoke',()=>{const {t,p,db}=tp();t.HomeCore.CreateHome(p,'A');t.MergeRequest_Core.CerateRequest(p,0);assert.equal(db.MergeRequest[0].data.name,'A');t.MergeRequest_Core.RevokeRequest(p,0);assert.equal(db.MergeRequest.length,0)})
test('Death invalid dimension, y=-104, lava, safe',()=>{const {t,p,db,mc}=tp();const d={...p.pos,y:-104};db.Death.one=[d];t.DeathCore.GoDeath(p);assert(!p.dest);d.y=75;d.dimid=1;assert(!t.DeathCore.valid(d));d.dimid=0
 let type='minecraft:lava';mc.getBlock=(x,y)=>y===74?{type,isSolid:true}:{isAir:true};t.DeathCore.GoDeath(p);assert(!p.dest);type='minecraft:stone';t.DeathCore.GoDeath(p);assert.equal(p.dest.y,75)})
test('Preferences invalid, cross-player, expired, replay and save',()=>{const {t,p,q,db,reply}=tp();t.PlayerSetingForm(p);const id=t.tpDialogs.get('one').id
 assert.equal(reply(q,[false,false,false],id),false);assert.equal(reply(p,[0,0,0],id),false);reply(p,[false,false,false],id);assert.equal(db.PlayerSeting.one.AcceptTransmission,false);assert.equal(reply(p,[true,true,true],id),false);t.PlayerSetingForm(p);t.tpDialogs.get('one').until=0;assert.equal(reply(p,[true,true,true]),false)})
for(const state of ['to','here','deny','expire','leave','death','dim','busy','failed teleport'])test('TPA '+state,()=>{
 const {t,p,q,form,reply,emit,db,coins,errors}=tp();t.Config.TPA.Player_Player=4
 if(state==='busy')db.PlayerSeting.two.AcceptTransmission=false
 t.smartTpa(p);reply(p,0);reply(p,state==='here'?1:0);reply(p,0);assert.deepEqual(errors,[])
 if(state==='busy')return assert(!t.tpRequests.size)
 assert(form(q));if(state==='expire')t.tpRequests.get('two').lifespan=0
 if(state==='failed teleport')p.ok=false
 const event={death:'onPlayerDie',leave:'onLeft',dim:'onChangeDim'}[state]
 if(event)emit(event,p);else reply(q,state==='deny'?1:0)
 assert(!t.tpRequests.size);assert.deepEqual(errors,[])
 if(state==='to')assert.equal(p.dest,q.feetPos)
 if(state==='here')assert.equal(q.dest,p.feetPos)
 assert.equal(coins(),['to','here'].includes(state)?46:50)
})
test('TPR confirmation cancellation',()=>{const {t,p,form,reply}=tp();t.Config.TPR.Enable=true;t.TPRForm(p);assert.equal(form().kind,'modal');reply(p,1);assert(!p.dest)})
test('TP main, home, warp and paged callback',()=>{const {t,p,form,db,reply}=tp();t.Main(p,t.MainUI);assert.equal(form().smart,'tp');t.HomeForm.Panel(p);assert.equal(form().buttons.length,6);db.Warp=Array.from({length:12},(_,x)=>({name:'W'+x,x,y:72,z:0,dimid:0}));t.Config.Warp.Enable=true;t.WarpForm(p);assert.equal(form().buttons.length,13);reply(p,10);if(form()?.kind==='modal')reply(p,0);assert.equal(p.dest.x,10)})
for(const mode of ['missing','zero','score','disabled'])test('Free default ALL paths '+mode,()=>{
 const {t,p,q,ctx,reply,db,mc,timers,errors}=tp(true)
 const c=t.Config
 assert.deepEqual([c.Home.GoHome,c.Warp.GoWarp,c.TPA.Player_Player,c.TPR.Money,c.Death.GoDelath],[0,0,0,0,0])
 let touched=0
 if(mode!=='missing')ctx.money={get(){touched++;return 0},add(){touched++},reduce(){touched++}}
 if(mode==='score')c.Money.MoneyType='score'
 if(mode==='disabled'){c.Money.Enable=false;c.TPA.Player_Player=12}
 assert.equal(t.Money_Mod.getEconomyStr(p,0),'传送费用　免费')
 t.HomeCore.CreateHome(p,'A');t.HomeCore.GoHome(p,p.pos);assert(p.dest);delete p.dest
 t.WarpCore.GoWarp(p,p.pos);assert(p.dest);delete p.dest
 p.ok=false;t.WarpCore.GoWarp(p,p.pos);p.ok=true;delete p.dest
 t.smartTpa(p);reply(p,0);reply(p,0);reply(p,0);reply(q,0);assert.equal(p.dest,q.feetPos);delete p.dest
 db.Death.one=[p.pos];mc.getBlock=(x,y)=>y===69?{isSolid:true,type:'minecraft:stone'}:{isAir:true}
 t.DeathCore.GoDeath(p);assert.equal(p.dest.y,70);delete p.dest
 p.addEffect=()=>{};mc.getBlock=pos=>({type:pos.y===70?'minecraft:stone':'minecraft:air'})
 t.TPRForm(p);reply(p,0);timers.at(-1)();assert.equal(p.dest.y,71)
 assert.equal(touched,0);assert.deepEqual(errors,[])
})
test('Paid TPA explicitly enabled, failed teleport refund and insufficient funds',()=>{
 const {t,p,q,ctx,reply}=tp(true);let amount=5,ops=[]
 t.Config.TPA.Player_Player=3;ctx.money={get:()=>amount,reduce:(id,n)=>{ops.push(-n);amount-=n;return true},add:(id,n)=>{ops.push(n);amount+=n;return true}}
 p.ok=false;t.smartTpa(p);reply(p,0);reply(p,0);reply(p,0);reply(q,0);assert.deepEqual(ops,[-3,3]);assert.equal(amount,5)
 amount=0;t.smartTpa(p);reply(p,0);reply(p,0);reply(p,0);assert(!t.tpRequests.size)
})
for(const mode of ['free','paid'])test('Death, Home, Warp, TPR failures '+mode,()=>{
 const {t,p,ctx,mc,db,timers,reply,errors}=tp(true)
 const fee=mode==='paid'?3:0;let amount=20,ops=[]
 if(fee)ctx.money={get:()=>amount,reduce:(id,n)=>{ops.push(-n);amount-=n;return true},add:(id,n)=>{assert.equal(id,p.xuid);ops.push(n);amount+=n;return true}}
 const c=t.Config;c.Death.GoDelath=c.Home.GoHome=c.Warp.GoWarp=c.TPR.Money=fee
 p.ok=false;db.Death.one=[p.pos];mc.getBlock=(x,y)=>y===69?{isSolid:true,type:'minecraft:stone'}:{isAir:true}
 t.DeathCore.GoDeath(p);assert.equal(amount,20)
 t.HomeCore.GoHome(p,p.pos);t.WarpCore.GoWarp(p,p.pos);assert.equal(amount,20)
 p.addEffect=()=>{};mc.getBlock=pos=>({type:pos.y===70?'minecraft:stone':'minecraft:air'})
 const before=timers.length;t.TPRForm(p);reply(p,0);if(timers.length>before)timers.at(-1)()
 assert.equal(amount,20);assert.deepEqual(ops,fee?[-3,3,-3,3,-3,3,-3,3]:[])
})
}else console.log('SKIP local TpSystem integration (supply --tp)')
console.log('PLUGIN CASES',count,'passed',failed,'failed')
