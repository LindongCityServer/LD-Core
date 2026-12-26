// Run with node tests/five-hours.cjs. No network or BDS process is needed.
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const source=k=>fs.readFileSync(path.join(__dirname,'../src',k+'.js'),'utf8')
async function test(){
 let time=0, manual=false, tick
 const calls=[]
 const fakeFs={readFileSync:()=> '{"enabled":true}',existsSync:k=>manual&&k.endsWith('/refresh'),promises:{unlink:async()=>{manual=false}}}
 const timers={setInterval:(fn,ms)=>{assert.equal(ms,2000);tick=fn}}
 const ctx=vm.createContext({mc:{},module:{},logger:{info(){},warn(m){throw Error(m)}},Date:{now:()=>time},calls,
  require:name=>name==='node:fs'?fakeFs:name==='node:timers'?timers:require(name)})
 const code=source('public-data').replace('const engine=service(dir)','const engine={sync:async k=>{calls.push(k);return true}}')
 vm.runInContext(code,ctx)
 const batch=['news','places','lines']
 assert.deepEqual(calls,batch)
 for(time=2000;time<18000000;time+=2000)await tick()
 assert.equal(calls.length,3)
 await tick()
 assert.deepEqual(calls,[...batch,...batch])
 time+=60000;manual=true;await tick()
 assert.equal(manual,false)
 assert.deepEqual(calls.slice(6),['news'])
 time=36000000;await tick()
 assert.deepEqual(calls.slice(7),batch)
 let stale=false
 const ui=vm.createContext({Date:{now:()=>time},File:{exists:()=>stale,readFrom:f=>f.endsWith('settings.json')?'{"enabled":true}':f.endsWith('.stale')?'stale':'{"at":0,"data":[]}'}})
 const core=source('core')
 vm.runInContext(core.slice(0,core.indexOf('function smartUser')),ui)
 const isStale=()=>vm.runInContext("smartStore('news').stale",ui)
 time=18000000;assert.equal(isStale(),false)
 time=18002001;assert.equal(isStale(),true)
 time=3000;stale=true;vm.runInContext('delete smartCache.news',ui);assert.equal(isStale(),true)
 console.log('PASS startup, no early refresh, 5h/10h, manual news, expiry and failure flags')
}
test().catch(e=>{console.error(e);process.exitCode=1})
