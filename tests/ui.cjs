const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),cp=require('node:child_process'),path=require('node:path')
process.chdir(path.resolve(__dirname,'..'))
const src=p=>fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')
const scripts='dist/behavior_packs/LDMapArtUI/scripts/'
const C=JSON.parse(src(scripts+'copy.js').split(' = ')[1].trim().slice(0,-1))
for(const file of fs.readdirSync('dist',{recursive:true}).filter(x=>x.endsWith('.js')))cp.execFileSync(process.execPath,['--check',path.join('dist',file)])
assert.deepStrictEqual(C,JSON.parse(src('src/copy.js').split(' = ')[1].trim().slice(0,-1)))
for(const file of ['smart.js','tpa.js','places.js','tp-ui.js'])for(const [,key] of src('src/'+file).matchAll(/\bC\.(\w+)/g))assert.ok(Object.hasOwn(C,key),file+':'+key)
console.log('PASS JS syntax, dictionary equality and static keys',Object.keys(C).length)
const {normalize,service}=require('../dist/mods/LDPublicData')
const original=('第一段\r\n\n第二段「测试」 §a <html> 🎨 /say hello \n').repeat(102)
const articles=normalize('news',{data:[{id:'old',publishedAt:'2026-01-01',title:'old',markdown:'a'},{id:'a1',publishedAt:'2026-02-02',title:'标题',markdown:original}]})
const [item]=articles
assert.equal(item.id,'a1');assert.equal(item.body,original)
assert.notEqual(item.token,normalize('news',{data:[{id:'a1',publishedAt:'2026-02-02',title:'标题',markdown:original+'x'}]})[0].token)
const markers=normalize('places',{data:{markers:[{id:'p',label:'隐私',categoryId:'player'},{id:'t',label:'临东站',address:'路',description:'站',geometry:{type:'Point',coordinates:[3,4]}}]}})
assert.equal(markers.length,1)
const cache='evidence/cache-test'
fs.mkdirSync(cache,{recursive:true})
async function dataTests(){
 let calls=0
 const svc=service(cache,async()=>{calls++;return {data:[]}})
 await Promise.all(Array.from({length:30},()=>svc.sync('news')))
 assert.equal(calls,1)
 const before=src(cache+'/news.json')
 const down=service(cache,async()=>{calls++;throw Error('timeout')},async()=>{})
 assert.equal(await down.sync('news'),false);assert.equal(calls,3)
 assert.equal(before,src(cache+'/news.json'));assert.equal(src(cache+'/news.json.stale'),'stale')
 console.log('PASS shared fetch x30, retry, cache fallback, date sort, content version, marker filtering')
}
const files=new Map([['mods/LDPublicData/settings.json',JSON.stringify({enabled:true})],['mods/LDPublicData/news.json',JSON.stringify({at:Date.now(),data:articles})]])
const bridge=[],hooks={},cmds={}
const ctx=vm.createContext({
 File:{readFrom:k=>files.get(k),exists:k=>files.has(k),writeTo(k,v){files.set(k,v);return true}},
 mc:{listen:(e,f)=>hooks[e]=f,runcmdEx:cmd=>{bridge.push(cmd);return {success:true}},newCommand(n){
  return {setAlias(){},optional(){},overload(){},setCallback(fn){cmds[n]=fn},setup(){return true}}
 }},
 ParamType:{String:1},PermType:{Any:0},setTimeout:f=>f(),logger:console
})
const exec=s=>vm.runInContext(s,ctx)
function user(n){return {realName:n,xuid:'123456'+n,isSimulatedPlayer:()=>false}}
ctx.alice=user('1');ctx.bob=user('2')
exec(src('src/core.js'));hooks.onServerStarted()
exec("smartInfo(alice,'join');smartInfo(alice,'join')")
const readPacket=()=>{
 const records=bridge.splice(0).map(x=>{assert.ok(x.length<1800);assert.ok(x.startsWith('scriptevent ldcore:view '));return x.split(' ')[2].split(':')})
 assert.equal(records.length,+records[0][2])
 return JSON.parse(decodeURIComponent(records.map(r=>r[3]).join('')))
}
const first=readPacket();assert.equal(first.kind,'join')
let body=''
for(let i=0;i<first.data.pages;i++){exec("smartInfo(alice,'detail','"+item.token+"',"+i+")");body+=readPacket().data.body}
assert.equal(body,original)
exec("smartMute(alice,true);smartSave(smartUser(alice),'"+item.token+"',{page:3,read:true});smartSessions.clear();smartInfo(alice,'join')")
assert.equal(bridge.length,0)
exec("smartInfo(bob,'join')");assert.equal(readPacket().name,'2')
exec("smartInfo(alice,'detail','"+item.token+"',-1)")
const d=readPacket().data;assert.ok(d.read&&d.muted);assert.equal(d.page,3)
console.log('PASS join once, per XUID persistence, independent mute, full roundtrip UTF-8',first.data.pages,'pages')
const shown=new Map(),events={},timers=[],commands=[]
const signal=k=>({subscribe:f=>events[k]=f})
class Obs{constructor(v){this.v=v}getData(){return this.v}setData(v){this.v=v;this.cb?.()}subscribe(fn){this.cb=fn}}
class Form{
 constructor(p,t){this.p=p;this.title=t;this.buttons=[];this.inputs=[];this.text=[];assert.ok(t)}
 spacer(){return this}closeButton(){throw Error('unexpected Close')}label(t){assert.notEqual(t,undefined);this.text.push(t);return this}
 header(v){return this.label(v)}divider(){return this}image(){return this}
 button(label,onClick,options){assert.ok(label);this.buttons.push({label,onClick,options});return this}
 multiButtonRow(v){assert.ok(v.length<=3);v.forEach(b=>this.button(b.label,b.onClick,b.options));return this}
 textField(label,v){this.inputs.push(v);return this}toggle(...x){return this.textField(...x)}dropdown(...x){return this.textField(...x)}
 show(){shown.set(this.p,this);return new Promise(resolve=>this.resolve=resolve)}
 close(){shown.delete(this.p);this.resolve?.()}
}
const player=name=>({id:name,name,location:{x:100,y:70,z:200},isValid:true,runCommand(c){commands.push(c);return {successCount:1}},sendMessage(x){throw Error(x)}})
const p=player('1'),q=player('2')
const ui=vm.createContext({CustomForm:Form,ObservableString:Obs,ObservableNumber:Obs,ObservableBoolean:Obs,console,
 world:{getAllPlayers:()=>[p,q],afterEvents:{entityDie:signal('die'),playerLeave:signal('left'),playerDimensionChange:signal('dim')}},
 system:{run:f=>f(),runTimeout:(f,t)=>{if(t<10)timers.push(f)},afterEvents:{scriptEventReceive:{subscribe:f=>(events.recv??=[]).push(f)}}},ScriptEventSource:{Server:1}})
const scans=[],reports=[]
let reads=0
ui.world.structureManager={getWorldStructureIds(){reads++;return ['z:b','minecraft:test','a:c','invalid']}}
const timeout=ui.system.runTimeout
ui.system.runTimeout=(f,t)=>t===160?scans.push(f):timeout(f,t)
ui.system.runInterval=()=>assert.fail('unexpected periodic scan')
ui.console={...console,warn:s=>reports.push(s)}
for(const name of ['copy','assets','main'])vm.runInContext(src(scripts+name+'.js').replace(/^import .+$/gm,'').replace(/^export /gm,''),ui)
assert.equal(reads,0)
assert.equal(scans.length,1)
scans.shift()()
assert.equal(reads,1)
assert.equal(scans.length,0)
const hash=[...'a:cz:b'].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,0)
assert.deepEqual(reports,['[GalleryIndex] 2_'+hash])
const saved=ui.world.structureManager
ui.world.structureManager={getWorldStructureIds:()=>Object.freeze(['minecraft:x','unqualified'])}
assert.equal(ui.galleryIndexStamp(),'0_0')
ui.world.structureManager={getWorldStructureIds:()=>['a:c',null]}
assert.throws(()=>ui.galleryIndexStamp(),{name:'TypeError'})
ui.world.structureManager=saved
ui.console=console
ui.system.runTimeout=timeout
vm.runInContext('const C=copy',ui)
const show=(k,a={},who=p)=>ui.openSmart(who,k,a)
const flush=()=>{while(timers.length)timers.shift()()}
const val=v=>v instanceof Obs?v.v:v
function click(key,twice=false){
 const form=shown.get(p)
 const b=form.buttons.find(b=>val(b.label)===(C[key]||key)&&val(b.options?.visible)!==false)
 assert.ok(b,form.title+':'+key);assert.ok(!val(b.options?.disabled))
 b.onClick();if(twice)b.onClick();flush()
}
function testUI(){
 show('main');show('main',{},q)
 assert.deepEqual(shown.get(p).buttons.map(x=>x.label),['yct','passHub','tp','art','profile','coreSettings'].map(k=>C[k]))
 click('coreSettings');click('about');click('changelog');click('back');click('back');click('back')
 assert.equal(shown.get(q).title,C.main)
 click('passHub');click('issue');click('take');click('take',true);click('back');click('pay');click('previewPay');click('confirm',true)
 assert.equal(ui.session(p).wallet.points,8);assert.equal(ui.session(q).wallet.points,10)
 show('main');click('yct');click('news');assert.equal(commands.pop(),'ldcore news')
 show('news',{available:true,items:[item]});click('history');assert.equal(commands.pop(),'ldcore history')
 show('detail',first.data);flush();assert(!shown.get(p).text.join('').includes('§'));click('next')
 assert.equal(commands.pop(),'ldcore detail_'+item.token+'_1')
 const m={id:'example',name:'示例',cols:13,rows:6,tags:[],aliases:[],area:'展区',date:'2026-02-02',facing:2,ready:true}
 for(let i=0;i<4;i++)assert.equal(ui.layout(m,i,[100,70,200]).art.end,i%2?'100, 76, 212':'112, 76, 200')
 show('walls',{works:[{...m,structure:'demo:example',staticImage:true}],creative:false,q:'',page:0,pages:1,total:1})
 shown.get(p).inputs[0].setData('2x1')
 click('find')
 assert.equal(commands.pop(),'mapart walls p0_003200780031')
 show('art',{works:[m],creative:true});shown.get(p).inputs[0].setData('示例 2026年02月')
 click('查看详情');click('assist');click('turnRight');click('placeGuide');click('back');click('back');click('block',true)
 assert.equal(commands.filter(x=>x==='mapart claim example').length,1)
 show('main');events.dim({player:p});assert(!shown.has(p));assert(shown.has(q))
 events.left({playerName:'2'});assert(!shown.has(q))
 console.log('PASS DDUI mock main, settings, changelog, wallet, news, map claim, rotations, duplicate click, two players and disposal')
}
function extraTests(){
 const info={maps:[{id:'test'}],textures:fs.readdirSync('dist/resource_packs/SmartLindong/textures/smart').map(name=>({name}))}
 const runtime=vm.createContext({BinaryStream:class{
  writeBytes(v){this.data=v;return true}
  getData(){return this.data}
  getReadPointer(){return this.data.byteLength}
  createPacket(id){return {getId:()=>id,getName:()=>'mock',write:b=>b.writeBytes(this.data)}}
 }})
 vm.runInContext(src('src/preview.js'),runtime)
 for(const art of info.maps.filter(m=>!m.public)){
  const raw=Buffer.from(Array.from({length:17152},(_,i)=>i%256)).toString('base64')
  const bytes=Buffer.from(raw,'base64'),colors=runtime.palette(raw)
  assert.equal(colors.length,16384)
  for(let i=0;i<colors.length;i++)assert.equal(colors[i],bytes.readUIntLE(3*bytes[768+i],3))
  assert.equal(vm.runInContext("make",runtime)(1773400099123456,colors).getId(),67)
  assert(!info.textures.some(t=>t.name==='map_'+art.id+'.png'))
 }
 assert.throws(()=>runtime.palette('bad'))
 assert.throws(()=>runtime.preview({},{ready:true}),/管理员/)
 console.log('PASS synthetic map data, palette decode, mock stream, default disabled')
 let f,reply,confirm,blocked=false,jumps=0,denied=0
 const pl={name:'tester',realName:'',pos:{dimid:0,x:100,z:100,y:65},blockPos:{dimid:0,x:100,z:100,y:65},gameMode:1,isFlying:true,tell(){denied++}}
 const cfg={enabled:true,landings:{t:{x:3,z:4,dimid:0,y:65,skyY:104}},floorBlocks:['stone']}
 const record={at:Date.now(),data:[{...markers[0]}]}
 const tp=vm.createContext({C,File:{readFrom:k=>JSON.stringify(k.endsWith('settings.json')?cfg:record),exists:k=>k.endsWith('places.json')},
 mc:{listen(){},getBlock(x,y){return {type:blocked?'blocked':y===64?'stone':'minecraft:air'}}},
 Config:{Warp:{Enable:true,GoWarp:0},PlayerSeting:{SecondaryConfirmation:true}},db:{get:()=>({})},
 TpDialog:class{addInput(){}},tpSend(p,form,cb){f=form;reply=cb},tpModal(...args){confirm=args.at(-1)},
 IntPos:class{constructor(x,y,z){this.y=y}},WarpCore:{GoWarp(p,r){assert.equal(r.y,104);jumps++}}})
 vm.runInContext(src('src/core.js').slice(src('src/core.js').indexOf('function ldPlayerName'))+'\n'+src('src/smart.js').split('\n')[2]+'\n'+src('src/places.js'),tp)
 tp.smartPlaces(pl,'placeSearch');reply(pl,['','0'])
 assert.ok(f.content.includes('104')&&f.content.includes('路'));reply(pl,2)
 blocked=true;confirm(pl,true);assert.equal(denied,1);assert.equal(jumps,0)
 blocked=false;tp.smartPlaces(pl,'placeSearch');reply(pl,['','0']);reply(pl,2);confirm(pl,true);assert.equal(jumps,1)
 pl.isFlying=false;tp.smartPlaces(pl,'placeSearch');reply(pl,['','0']);assert(!f.content.includes('104'))
 record.at=0;pl.isFlying=true;tp.smartPlaces(pl,'placeSearch');reply(pl,['','0']);assert.equal(f.buttons.length,4);reply(pl,2);confirm(pl,true);assert.equal(jumps,2)
 tp.smartPlaces(pl,'placeSearch');reply(pl,['','0']);reply(pl,2);record.data[0].point=[7,8];confirm(pl,true);assert.equal(jumps,2);assert.equal(denied,2)
 console.log('PASS address, sky, ground, obstruction recheck, cached travel and changed coordinate refusal')
}
async function moreUI(){
 const root=(k,data={})=>ui.root(ui.session(p),k,data)
 const check=k=>assert.equal(ui.session(p).stack.at(-1).k,k)
 const recv=(id,message,sourceType=1)=>events.recv.forEach(fn=>fn({id,message,sourceType}))
 const s=ui.session(p)
 root('profile',{role:'测试',hidden:false});click('myTitle');click('removeTitle');assert.equal(commands.pop(),'ldcore hide')
 root('myTitle',{role:'测试',hidden:true});click('wear');assert.equal(commands.pop(),'ldcore wear')
 root('coreSettings');click('tpPrefs');assert.equal(commands.pop(),'tps gui setting')
 root('coreSettings');click('noticePrefs');assert.equal(commands.pop(),'ldcore noticePrefs')
 show('noticePrefs',{items:[{...item}],available:true});click('mute');assert.equal(commands.pop(),'ldcore mute_'+item.token);click('unmute');assert.equal(commands.pop(),'ldcore unmute_'+item.token)
 root('yct')
 for(const k of ['traffic','navTo','lookup']){root('yct');click(k);assert.equal(commands.pop(),'ldplace '+k)}
 root('passHub');click('pay');click('previewPay');click('cancel');assert.equal(s.wallet.points,8)
 for(let i=0;i<4;i++){root('pay');click('previewPay');click('confirm',true)}
 assert.equal(s.wallet.points,0);root('pay');assert(shown.get(p).text.includes(C.poor))
 root('cardList');click('ticket');click('ledger');check('ledger')
 console.log('PASS profile, settings, title toggle, mute/restore, transit actions, payment cancel, insufficient funds')
 const news=Array.from({length:7},(_,i)=>({...item,title:'新闻'+i}))
 root('history',{available:true,items:news});click('next');click('prev');shown.get(p).inputs[0].setData('新闻6');click('新闻6');assert.equal(commands.pop(),'ldcore detail_'+item.token)
 show('news',{available:true,items:[]});assert(shown.get(p).text.includes(C.emptyNews))
 show('news',{available:false,items:[]});click('local');assert.equal(commands.pop(),'sa')
 root('news',{items:[item],available:true,stale:true,at:Date.now()});click('refresh');assert.equal(commands.pop(),'ldcore refresh')
 const payload=encodeURIComponent(JSON.stringify(first)),slices=payload.match(/.{1,500}/g)
 root('main')
 const send=(i,source)=>recv('ldcore:view','xy:'+i+':'+slices.length+':'+slices[i],source)
 send(0,2);for(let i=slices.length-1;i>=1;i--){send(i);send(i)}flush();check('main')
 ui.releaseSmart(p.name);send(0,1);flush();check('detail');assert.equal(shown.get(p).title,item.title)
 console.log('PASS history search/paging, empty, local, stale refresh command, out-of-order duplicate fragments and invalid source')
 const m={name:'样本',id:'sample',ready:true,cols:4,rows:3,facing:2,date:'2026-02-01',aliases:[],tags:[]}
 show('art',{works:[],creative:false});assert(shown.get(p).text.map(val).includes(C.noWorks))
 root('work',{m,order:[m],creative:false});assert(shown.get(p).buttons.find(x=>x.label===C.block).options.disabled)
 click('assist');click('setOrigin');shown.get(p).inputs[1].setData('319');click('coordSave');assert(shown.get(p).text.map(val).includes(C.coordError))
 shown.get(p).inputs[1].setData('123');click('coordSave');check('assist');assert.equal(s.stack.at(-1).base[1],123)
 click('turnLeft');click('placeGuide');click('back');check('assist')
 root('preview',{img:'homeBanner'});click('back');check('main')
 console.log('PASS map empty, permissions, invalid and valid origin, rotation, guide, preview shell')
 const worker=player('ldbuild_we');show('main',{},worker);recv('ldui:drain','');assert(!shown.has(worker))
 root('main');events.die({deadEntity:p});assert(!shown.has(p))
 recv('ldnotice:open',encodeURIComponent(JSON.stringify({manual:true,name:p.name,title:'本地',content:'内容',allow:true})));flush();click('本条公告不再弹出');assert.equal(commands.pop(),'sa mute');shown.get(p).close()
 console.log('PASS worker drain, player death, local announcement bridge')
 for(const key of ['home','warp','poi','prefs','placeSearch','traffic','lookup','navTo','request','new','rename']){
 const search=['placeSearch','traffic','lookup','navTo'].includes(key)
 const custom=search||['new','rename','prefs'].includes(key)
 const f={title:'菜单',kind:custom?'custom':'simple',smart:key,buttons:Array.from({length:key==='home'?6:key==='poi'?4:3},(_,i)=>'选项'+i),content:'内容',fields:[{type:'text',label:'名称',value:''}]}
 if(search){f.matches=['测试'];f.pages=1;f.page=0}
 const t=ui.tpOpen({id:'abc',name:p.name,f});assert(shown.get(p),key)
 shown.get(p).close();await t;flush();assert.equal(commands.pop(),'tps reply abc_006e0075006c006c',key)
 }
 console.log('PASS 11 TpSystem form variants, close and null callback')
}
async function testDelayedClose(){
 const old=Form.prototype.show,close=Form.prototype.close,set=ui.system.runTimeout,clear=ui.system.clearRun
 const warnings=[],timers=new Set(),replies=[],errors=[]
 const ghost=player('delayed')
 ghost.sendMessage=m=>errors.push(m)
 ui.console={...console,warn:s=>warnings.push(s)}
 ui.system.runTimeout=(fn,t)=>{if(t===6000){timers.add(fn);return fn}return set(fn,t)}
 ui.system.clearRun=id=>assert(timers.delete(id))
 Form.prototype.show=function(){shown.set(this.p,this);return new Promise((_,fail)=>replies.push(fail))}
 Form.prototype.close=function(){shown.delete(this.p)}
 try{
  show('main',{},ghost);const stale=shown.get(ghost).buttons[0]
  ui.resetSmart(ghost.name)
  assert.equal(timers.size,0)
  show('main',{},ghost);const active=shown.get(ghost)
  stale.onClick();flush()
  replies.shift()({name:'PlayerLeftError'});await Promise.resolve()
  assert.equal(errors.length,0);assert.equal(shown.get(ghost),active)
  assert.equal(timers.size,1);assert.match(warnings[0],/PlayerLeftError after close/)
  replies.shift()({name:'FormVisibilityError'});await Promise.resolve()
  assert.equal(errors.length,1);assert.equal(timers.size,0)
  assert.match(warnings[1],/show rejected FormVisibilityError/)
  show('main',{},ghost);replies.shift()({name:'PlayerLeftError'});await Promise.resolve()
  assert.match(warnings[2],/show rejected PlayerLeftError/)
  assert.equal(timers.size,0)
  console.log('PASS delayed close, stale buttons, timer disposal, active errors preserved',warnings)
 }finally{
  Form.prototype.show=old;Form.prototype.close=close;ui.console=console
  ui.system.runTimeout=set;ui.system.clearRun=clear
 }
}
async function tests(){
 extraTests()

 await dataTests();testUI();await moreUI();await testDelayedClose()
 const tp=ui.tpOpen({id:'d1',name:p.name,f:{title:'菜单',content:'',kind:'simple',smart:'tp',commands:['tps gui home','tps gui warp'],buttons:['家园传送','公共传送'],fields:[]}})
 click('warp',true);await tp;flush();assert.equal(commands.pop(),'tps reply d1_0031')
 const modal=ui.tpOpen({id:'d2',name:p.name,f:{title:'确认',content:'test',kind:'modal',buttons:['确认','取消'],fields:[]}})
 click('取消');await modal;flush();assert.equal(commands.pop(),'tps reply d2_0031')
 console.log('PASS TpSystem original callback indices, modal cancellation, duplicate click')
}
tests().catch(e=>{console.error(e);process.exitCode=1})
