const fs = require('node:fs')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const {EventEmitter} = require('node:events')
const read = p => fs.readFileSync(p,'utf8')
const now = Date.now(), xuid = '1'.repeat(17)
const valid = {issued:now, entries:[{account:'Example', xuid, until:now+120000}]}
let enabled = false, online = true, snapshot = valid
const player = {realName:'Example',xuid,isSimulatedPlayer:()=>false,kick(){this.denied=true}}
function load(){
    const hooks = {}
    vm.runInNewContext(read('src/xbox-join.js')+'\nmc.listen("onJoin",ldCheckJoin)', {
        mc:{listen:(k,f)=>hooks[k]=f},
        File:{exists:()=>enabled,readFrom:p=>p==='server.properties'?'online-mode='+online:JSON.stringify(snapshot)}
    })
    return hooks
}
assert.equal(load().onJoin({}),true)
enabled = true
const hooks = load()
for(const check of [hooks.onPreJoin,hooks.onJoin]){
    assert.equal(check(player),true)
    for(const patch of [{realName:'Other',name:'Example'},{xuid:'9'.repeat(17)},{xuid:123456789}]){
        const p={...player,...patch}
        assert.equal(check(p),false)
        assert.equal(p.denied,true)
    }
    online=false
    assert.equal(check(player),false)
    online=true
    for(snapshot of [null,{}, {...valid,issued:now-16000},{...valid,entries:[]},
        {...valid,entries:[{...valid.entries[0],until:now-1}]}])assert.equal(check(player),false)
    snapshot=valid
}
const main = read('dist/mods/LDCore/index.js')
assert.ok(main.includes('function join(p){\n    if(!ldCheckJoin(p))return false;'))
assert.ok(read('dist/mods/LDPublicData/index.js').includes('function ldSyncPermits()'))
let written, renamed, next
const fakeKey = 'X'.repeat(43)
const timers = {setTimeout:(fn,delay)=>{if(delay===3000)next=fn},clearTimeout(){}}
const context={
    mc:{},process:{env:{LINDONG_BDS_KEY:fakeKey}},Buffer,logger:console,require:()=>timers,
    fs:{existsSync:()=>true,promises:{writeFile:async(p,data)=>{written=JSON.parse(data)},rename:async(a,b)=>{renamed=b}}},
    https:{request(opts,callback){
        assert.equal(opts.headers.Authorization,'Bearer '+fakeKey)
        const req=new EventEmitter()
        req.end=()=>{
            const response = new EventEmitter()
            response.statusCode=200
            callback(response)
            response.emit('data', Buffer.from(JSON.stringify(valid)))
            response.emit('end')
            req.emit('close')
        }
        return req
    }}
}
vm.runInNewContext(read('src/xbox-sync.js'),context)
setImmediate(()=>{
    assert.deepEqual(written,valid)
    assert.equal(renamed,'mods/LDCore/state/permits.json')
    assert.equal(typeof next,'function')
    console.log('PASS Xbox admission and mocked permit sync')
})
