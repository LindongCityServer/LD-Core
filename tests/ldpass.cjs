const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const code=fs.readFileSync('dist/mods/LDPassBridge/index.js','utf8')
assert.equal(code,fs.readFileSync('src/ldpass.js','utf8'))
const hooks={}
let callback
const cmd={optional(){},overload(){},setCallback(cb){callback=cb},setup(){}}
const mc={listen:(name,fn)=>hooks[name]=fn,newCommand(name){assert.equal(name,'ldpass');return cmd}}
const mod={exports:{}}
vm.runInNewContext(code,{mc,module:mod,require:name=>name==='fs'?{readFileSync(){throw Error('disabled')}}:require(name),PermType:{Any:0},ParamType:{String:1}})
hooks.onServerStarted()
const out={error:t=>t,success(){throw Error()}}
assert.match(callback(null,{},out,{}),/仅限玩家/)
assert.match(callback(null,{player:{}},out,{action:'wallet'}),/未启用/)
assert.match(callback(null,{player:{}},out,{action:'1234'}),/仅限玩家/)
const {bridge}=mod.exports
async function run(){
 const xuid='9007199254740993'
 let form
 const p={xuid,sendSimpleForm(...args){form=args}}
 let bound=false,starts=0
 const ui=bridge({
  async wallet(x,id){
   assert.equal(x,xuid)
   if(!bound)throw Error('NOT_BOUND')
   assert.equal(id,'bound')
   return {passes:[]}
  },
  async start(x){assert.equal(x,xuid);starts++;return {challengeId:'a',confirmUrl:'https://wallet.example.invalid/game-link#demo',expiresAt:'soon'}},
  async read(x,id){assert.equal(x,xuid);assert.equal(id,'a');bound=true;return {status:'BOUND',bindingId:'bound'}}
 })
 await ui.open(p)
 const click=form[4]
 click(p,0);click(p,0)
 await new Promise(setImmediate)
 assert.equal(starts,1)
 assert.match(form[1],/game-link/)
 form[4](p,0)
 await new Promise(setImmediate)
 assert.match(form[1],/暂无已授权卡券/)
 console.log('PASS built bridge command, default-off, double-click and binding UI')
}
run().catch(e=>{console.error(e);process.exitCode=1})
