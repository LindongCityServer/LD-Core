const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
process.chdir(path.resolve(process.argv[2]))
const db='mods/LDCore-MapArt/images16.json'
const rows=JSON.parse(fs.readFileSync(db,'utf8'))
let reads=0,saved
global.File={exists:fs.existsSync,readFrom(p){
 if(p===db)reads++
 return fs.readFileSync(p,'utf8')
}}
global.logger={info(){},warn:console.warn}
global.NBT={parseSNBT:s=>JSON.parse(s.match(/display:(\{.*\})\},WasPickedUp/)[1])}
const create=require(path.resolve('mods/LDCore-MapArt/index.js'))
const app=create({newItem:display=>({
 type:'minecraft:structure_block',isNull:()=>false,
 getNbt:()=>({toObject:()=>({tag:{display}})})
})},{works:[]})
assert.equal(reads,1)
const op={permLevel:2,gameMode:1,refreshItems(){},getInventory:()=>({
 getAllItems:()=>[{isNull:()=>true}],setItem:(_,v)=>saved=v,getItem:()=>saved
})}
const works=app.find(op,'all','')
assert.equal(works.length,rows.length)
for(const [i,[id,structure,cols,height,,total,,image,missing]] of rows.entries()){
 const w=works[i]
 assert.deepEqual([w.id,w.structure,w.cols,w.rows,w.total,w.staticImage,w.missing],
                  [id,structure,cols,height,total,image,missing])
}
for(const w of [works[0],works.at(-1)]){
 assert.ok(app.find(op,'search',w.id).some(x=>x.structure===w.structure))
 assert.throws(()=>app.run({...op,permLevel:0},'claim',w.id))
 assert.throws(()=>app.run({...op,gameMode:0},'claim',w.id))
 assert.equal(app.run(op,'claim',w.id),'已领取 '+w.structure)
}
assert.equal(reads,1)
console.log('PASS offline startup, search, permissions and claim',works.length)
