import {world,system,ScriptEventSource} from '@minecraft/server';
import {uiManager,CustomForm,ObservableString,ObservableBoolean,ObservableNumber} from '@minecraft/server-ui';
const clean=s=>String(s??'').trim().toLowerCase().slice(0,100);
function open(player,works,creative){
 const input=new ObservableString('',{clientWritable:true});
 const status=new ObservableString('');
 let rows=works,index=0;
 function render(){
  const w=rows[index];
  status.setData(w?[(index+1)+' / '+rows.length+'   '+w.name+'  ['+w.id+']',
   w.area+'  ·  '+w.cols+' × '+w.rows+' 格',w.tags.join('、'),
   !w.ready?'暂未开放领取':creative?'可领取结构方块，加载时需填写结构名。':'仅创造模式管理员可领取。'].join('\n'):
   works.length?'没有匹配的作品。清空搜索框可查看全部。':'当前账号没有可见作品。');
 }
 function filter(q){
  q=clean(q);rows=works.filter(w=>[w.id,w.name,w.area,...w.aliases,...w.tags].some(x=>clean(x).includes(q)));
  index=0;render();
 }
 input.subscribe(filter);render();
 const f=new CustomForm(player,'临东地图画')
  .textField('作品名、别名、展区、标签或 ID',input)
  .button('搜索',()=>filter(input.getData())).divider().label(status);
 if(works.length>1)for(const [label,d] of [['上一幅',-1],['下一幅',1]])
  f.button(label,()=>{if(rows.length){index=(index+d+rows.length)%rows.length;render()}});
 if(creative&&works.some(w=>w.ready))f.button('领取当前画作',()=>{
  const w=rows[index];if(!w?.ready||!/^[a-z0-9_-]{1,48}$/.test(w.id))return;
  system.run(()=>{try{
   const result=player.runCommand('mapart claim '+w.id);
   status.setData(result.successCount?'请查看聊天栏中的结构名和加载说明。':'未发放，请查看聊天提示。');
  }catch(e){status.setData('未确认发放。可用 /mapart claim '+w.id+' 查看结果。')}});
 });
 return trackDialog(player,f);
}
system.afterEvents.scriptEventReceive.subscribe(ev=>{
 if(ev.id!=='ldmapart:open'||ev.sourceType!==ScriptEventSource.Server)return;
 try{
  const data=JSON.parse(decodeURIComponent(ev.message));
  const player=world.getAllPlayers().find(p=>p.name===data.name);
  if(!player)return;
  system.runTimeout(()=>{
   const fail=e=>{console.warn('[MapArt] DDUI '+String(e));if(player.isValid)player.sendMessage('未打开界面，请关闭聊天后再试或输入 /mapart classic。')};
   try{console.log('[MapArt] DDUI visible='+data.works.length);openDeferred(player,'art',data,1)}catch(e){fail(e)}
  },5);
 }catch(e){console.warn('[MapArt] '+String(e))}
});
console.log('[MapArt] DDUI ready');

system.afterEvents.scriptEventReceive.subscribe(ev=>{
 if(['ldnotice:open','ldcore:view','ldui:drain'].includes(ev.id))console.warn('[LDUI] event '+ev.id+' server='+(ev.sourceType===ScriptEventSource.Server)+' length='+ev.message.length)
 if(ev.id!=='ldnotice:open'||ev.sourceType!==ScriptEventSource.Server)return;
 try{
  const a=JSON.parse(decodeURIComponent(ev.message));
  const p=world.getAllPlayers().find(x=>x.name===a.name);
  if(!p)return;
  system.runTimeout(()=>{
   if(!p.isValid)return;
   const fail=e=>{console.warn('[Notice] '+String(e));if(p.isValid)p.sendMessage('公告未打开，可输入 /sa classic 查看。')};
   try{
    const state=new ObservableString(a.closed?'这条公告已设为不再弹出。':'每次进服最多提示一次。');
    const f=new CustomForm(p,a.title).label(a.content).divider().label(state).spacer();
    if(a.allow)f.button(a.closed?'恢复进服提示':'本条公告不再弹出',()=>system.run(()=>{
     try{
      const result=p.runCommand(a.closed?'sa unmute':'sa mute');
      state.setData(result.successCount?(a.closed?'已恢复进服提示。':'本条公告不再弹出。'):'未保存，请稍后重试。');
     }catch(e){state.setData('未保存，可输入 /sa classic 设置。')}
    }));
    console.log('[Notice] DDUI '+(a.manual?'manual':'join'));
    trackDialog(p,f).catch(fail);
   }catch(e){fail(e)}
  },a.manual?6:45);
 }catch(e){console.warn('[Notice] '+String(e))}
});
console.log('[Notice] DDUI ready');

const ldDialogs=new Map();
function trackDialog(p,f){
 const name=p.name;
 if(!ldDialogs.has(name))ldDialogs.set(name,new Set());
 const forms=ldDialogs.get(name);forms.add(f);
 const release=()=>{forms.delete(f);if(!forms.size&&ldDialogs.get(name)===forms)ldDialogs.delete(name)};
 try{return f.show().then(release,e=>{release();if(p.isValid&&!String(e).includes('PlayerLeftError'))console.warn('[LDUI] '+String(e))})}
 catch(e){release();throw e}
}
system.afterEvents.scriptEventReceive.subscribe(ev=>{
 if(ev.id!=='ldui:drain'||ev.sourceType!==ScriptEventSource.Server)return;
 const name='ldbuild_we';resetSmart(name);
 const worker=world.getAllPlayers().find(p=>p.name===name)
 if(worker?.isValid&&typeof uiManager!=='undefined')uiManager.closeAllForms(worker)
 const remaining=Number(opened.has(name))+Number(tpActive.has(name))+Number(pending.has(name))+(ldDialogs.get(name)?.size||0)
 if(remaining)throw Error('LDUI drain failed remaining='+remaining)
 console.log('[LDUI] worker dialogs closed remaining='+remaining)
});
const tpParts=new Map(),tpActive=new Map();
function tpClose(name){
 const old=tpActive.get(name);
 if(old){tpActive.delete(name);try{old.close()}catch{}}
}
function tpAnswer(p,id,value){
 if(!p.isValid)return;
 const s=JSON.stringify(value);let encoded='';
 for(let i=0;i<s.length;i++)encoded+=s.charCodeAt(i).toString(16).padStart(4,'0');
 if(s.length>400){p.sendMessage('输入过长，请重新打开菜单。');return}
 try{p.runCommand('tps reply '+id+'_'+encoded)}catch(e){p.sendMessage('传送菜单已失效，请重新打开。')}
}
async function tpOpen({id,name,f}){
 const p=world.getAllPlayers().find(x=>x.name===name);
 if(!p?.isValid)return;
 tpClose(name);releaseSmart(name)
 const s=session(p);s.seq++
 let page=0;
 const limit=10;
 while(p.isValid){
  const form=new CustomForm(p,f.smart==='route'?tpColour(f.records?.title||'线路详情'):C[f.smart]||tpColour(f.title.trim())||'临东传送');
  tpActive.set(name,form);
  system.runTimeout(()=>{if(tpActive.get(name)===form)tpClose(name)},6000)
  let result=null,move=0,done=false;
  let follow='';function finish(value,step=0,after=''){
   if(done||tpActive.get(name)!==form)return;
   done=true;result=value;move=step;follow=after;form.close()
  }
  if(f.content.trim()&&!['home','warp','tp'].includes(f.smart)){
   const lines=tpColour(f.content).split('\n').filter(Boolean)
   if(f.smart==='route'&&lines.length>=3&&lines[0].startsWith('起点')){
    form.label(lines.slice(0,3).join('\n'));form.divider()
    form.label(lines.slice(3).join('\n'))
   }else if(f.smart==='poi'){
    form.label(lines.shift());form.divider();for(const line of lines)form.label(line);form.spacer()
   }else form.label(lines.join('\n'))
   if(f.smart!=='poi')form.divider()
  }
  if(f.matches)tpSearch(form,f,finish);else if(f.kind==='custom'){
   const vals=f.fields.map(x=>{
    const label=tpColour(x.label)
    if(x.type==='label'){form.label(label);return null}
    const opt={clientWritable:true};
    if(x.type==='text'){const v=new ObservableString(x.value,opt);form.textField(label,v);return v}
    if(x.type==='bool'){const v=new ObservableBoolean(x.value,opt);form.toggle(label,v);return v}
    const v=new ObservableNumber(x.value,opt);
    form.dropdown(label,v,x.items.map((item,value)=>({label:tpColour(item),value})));return v
   });
   const submit=()=>finish(vals.map(v=>v?v.getData():null))
   if(f.smart==='prefs')rowUI(form,button(C.back,()=>finish(null,0,s.tpParent==='coreSettings'?'settings':'tps gui')),button(C.ok,submit))
   else if(f.smart==='new'||f.smart==='rename')rowUI(form,button(C.cancel,()=>finish(null,0,'tps gui home')),button(C[f.smart],submit))
   else form.button('提交',submit);
  }else if(!tpButtons(form,f,finish,p,s)){
   const count=Math.ceil(f.buttons.length/limit);
   if(count>1)form.label('第 '+(page+1)+' / '+count+' 页');
   f.buttons.slice(page*limit,(page+1)*limit).forEach((s,i)=>{if(i)form.spacer();form.button(tpColour(s),()=>finish(page*limit+i))});
   if(page>0)form.button('上一页',()=>finish(null,-1));
   if(page+1<count)form.button('下一页',()=>finish(null,1))
  }
  console.log('[TpSystem] DDUI '+f.kind+' buttons='+f.buttons.length+' fields='+f.fields.length+' page='+page);
  try{await form.show()}catch(e){
   if(tpActive.get(name)===form)tpActive.delete(name);
   if(p.isValid)throw e;
   return
  }
  if(tpActive.get(name)!==form)return;
  tpActive.delete(name);
  if(move){page+=move;continue}
  system.runTimeout(()=>{
    if(!p.isValid)return
    tpAnswer(p,id,result)
    if(follow==='main')root(s,'main')
    else if(follow==='settings')root(s,'coreSettings')
    else if(follow)command(p,follow)
   },3);return;
 }
}
system.afterEvents.scriptEventReceive.subscribe(ev=>{
 if(ev.sourceType!==ScriptEventSource.Server)return;
 if(ev.id==='ldtps:close'){tpClose(decodeURIComponent(ev.message));return}
 if(ev.id!=='ldtps:form')return;
 try{
  const [id,idx,count,part]=ev.message.split(':'),i=+idx,n=+count;
  if(!Number.isInteger(n)||n<1||n>256||!Number.isInteger(i)||i<0||i>=n)return;
  if(!tpParts.has(id)){tpParts.set(id,new Map());system.runTimeout(()=>tpParts.delete(id),200)}
  const q=tpParts.get(id);q.set(i,part);
  if(q.size!==n)return;
  tpParts.delete(id);
  const data=JSON.parse(decodeURIComponent(Array.from({length:n},(_,j)=>q.get(j)).join('')));
  if(data.id!==id)return;
  system.runTimeout(()=>tpOpen(data).catch(e=>console.warn('[TpSystem] '+String(e))),5)
 }catch(e){console.warn('[TpSystem] '+String(e))}
});
console.log('[TpSystem] DDUI ready');
