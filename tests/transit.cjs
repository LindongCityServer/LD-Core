'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm'),os=require('node:os'),path=require('node:path')
const {normalize,service,refreshAt}=require(process.argv.includes('--dist')?'../dist/mods/LDPublicData/index.js':'../src/public-data')
const line={name:'146路',stationStops:[{stationName:'甲'},{name:'乙'}],fare:'1.5元',
 firstLastBus:{first:'5:30',last:'22:45'},
 departureTimesByDirection:{down:['22:30','05:30','invalid'],up:['05:45','22:45']}}
const source={data:{lines:[line,{...line,name:'104路',departureTimesByDirection:null},
 {name:'未公布',stationStops:line.stationStops}]}}
const rows=normalize('lines',source)
assert.equal(rows[0].fare,'1.5元')
assert.deepEqual(rows[0].firstLastBus,{first:'05:30',last:'22:45'})
assert.deepEqual(rows[0].times,['05:30-22:30','05:45-22:45'])
assert.deepEqual(rows[1].times,[])
assert.equal(rows[1].firstLastBus.first,'05:30')
assert.equal(rows[2].fare,'')
function open(row){
 let screen,click
 const ctx={mc:{listen(){}},File:{exists:k=>k.endsWith('lines.json'),readFrom:k=>JSON.stringify(k.endsWith('settings.json')?{enabled:true}:{at:1,data:[row]})},
  TpDialog:class{addInput(){}},C:{},T:()=>'',tpSend:(p,f,fn)=>{screen=f;click=fn}}
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/places.js'),'utf8'),ctx)
 ctx.smartPlaces({},'traffic')
 click({},['','0'])
 const front=screen.content
 click({},screen.buttons.indexOf('反向站序'))
 return [front,screen.content]
}
const [front,back]=open(rows[0])
assert.match(front,/05:30-22:30/)
assert.match(back,/未核实返程路线/)
assert.doesNotMatch(back,/05:45-22:45|始发站首末班/)
assert.match(back,/票价　1\.5元/)
assert.match(open(rows[1])[0],/全线　首班 05:30　末班 22:45/)
assert.doesNotMatch(open({name:'旧数据',stations:['甲','乙']})[0],/undefined|票价|首班/)
async function check(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lc-transit-'))
 try{
  const file=path.join(dir,'lines.json')
  const at=Date.now()-1000
  const write=data=>fs.writeFileSync(file,JSON.stringify({at,data}))
  write([{name:'旧数据',stations:['甲','乙']}])
  assert.equal(refreshAt(dir,'lines'),0)
  for(const key of ['fare','firstLastBus','times']){
   const partial={...rows[0]}
   delete partial[key]
   write([rows[1],partial])
   assert.equal(refreshAt(dir,'lines'),0)
  }
  write([{...rows[0],times:[null]}])
  assert.equal(refreshAt(dir,'lines'),0)
  write([rows[2]])
  assert.equal(refreshAt(dir,'lines'),at+18000000)
  assert.equal(refreshAt(dir,'lines',{refreshHours:1}),at+3600000)
  assert.equal(refreshAt(dir,'lines',{refreshHours:0}),at+18000000)
  const cache=service(dir,async()=>source)
  assert.equal(await cache.sync('lines',true),true)
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,'lines.json'))).data,rows)
  console.log('transit cache and route menus OK')
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
check().catch(e=>{console.error(e);process.exitCode=1})
