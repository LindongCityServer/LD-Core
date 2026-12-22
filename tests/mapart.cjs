const assert=require('node:assert/strict'),make=require('./index.js');
const ids=Array.from({length:78},(_,i)=>String(90000+i));
const pos=new Map(ids.map((id,i)=>[`${112-i%13},${85-Math.floor(i/13)},20`,id]));
let calls=0,wrong=false,occupied=false;
const item={type:'minecraft:structure_block',isNull:()=>false};
const p={permLevel:2,gameMode:1,getInventory:()=>({getAllItems:()=>[{isNull:()=>!occupied}],setItem:()=>{},getItem:()=>item}),refreshItems:()=>{}};
const mc={newItem:()=>item,getBlock:(x,y,z)=>({type:'minecraft:frame',getNbt:()=>({toObject:()=>({states:{facing_direction:2,item_frame_map_bit:true}})}),getBlockEntity:()=>({getNbt:()=>({toObject:()=>({Item:{tag:{map_uuid:wrong?'bad':pos.get([x,y,z].join(','))}}})})})}),runcmdEx(cmd){calls++;assert.equal(cmd,'execute in overworld run structure save ldcore:mapart_demo_map 100 80 20 112 85 20 false disk true');return {success:true}}};
const work={id:'demo_map',name:'示例作品',tags:['教育'],cols:13,rows:6,public:true,ready:true,source:{x:112,y:85,z:20,facing:2,ids}};
const app=make(mc,{works:[work]});
assert.match(app.run(p,'search','示例'),/demo_map/);
assert.match(app.run(p,'tag','教育'),/demo_map/);
assert.throws(()=>app.run({...p,permLevel:0},'claim','demo_map'));
assert.throws(()=>app.run(p,'claim','demo_map; stop'));
wrong=true;assert.throws(()=>app.run(p,'claim','demo_map'));assert.equal(calls,0);
wrong=false;occupied=true;assert.throws(()=>app.run(p,'claim','demo_map'));assert.equal(calls,0);
occupied=false;assert.match(app.run(p,'claim','demo_map'),/ldcore:mapart_demo_map/);assert.equal(calls,1);
console.log('PASS: 78-cell mocked capture, structure command, inventory and negative checks');

let pending, messages=[];
function form(){return {buttons:[],setTitle(title){this.title=title;return this},setContent(){return this},addDropdown(){return this},addInput(){return this},addButton(t){this.buttons.push(t);return this}}}
const guest={permLevel:0,sendForm(f,fn){pending={f,fn}},tell:x=>messages.push(x)};
const catalog=make({...mc,newSimpleForm:form,newCustomForm:form},{works:[work,{...work,id:'private',public:false}]});
catalog.open(guest);assert.equal(pending.f.title,'检索地图画');pending.fn(guest,[0,'示例']);
assert.equal(pending.f.buttons.length,2);assert.match(pending.f.buttons[0],/demo_map/);
pending.fn(guest,0);assert.deepEqual(pending.f.buttons,['返回结果']);
assert.equal(messages.length,0);
console.log('PASS: GUI entry, search, result, private filtering, claim permission');
