// Format display strings only. Keep field values, commands and callback indices intact.
function tpColour(value){
 const text=ldColour(String(value??''))
 return text.split('\n').map(line=>/§[0-9a-gi-v]/.test(line)&&!line.endsWith('§r')?line+'§r':line).join('\n')
}
function tpPlain(value){return ldColour(value).replace(/§[0-9a-gi-v]/g,'')}
function tpSearch(form,f,finish){
 const q=new ObservableString(f.fields[0].value,{clientWritable:true})
 form.textField(tpColour(f.fields[0].label),q)
 const submit=i=>finish([q.getData(),i])
 form.spacer();form.button(C.find,()=>submit('find'))
 form.divider()
 if(f.total)form.label('共 '+f.total+' 项')
 if(!f.matches.length)form.label(f.smart==='traffic'?'未找到匹配的线路。':'没有匹配结果。')
 f.matches.forEach((x,i)=>{form.spacer();if(tpPlain(x).length>14){form.label(tpColour(x));form.spacer()}form.button(tpPlain(x).length>14?'查看详情':tpColour(x),()=>submit(String(i)))})
 form.spacer()
 if(f.pages>1)form.label(T('count',{page:f.page+1,pages:f.pages}))
 rowUI(form,...[f.page?button(C.prev,()=>submit('prev')):null,button(C.back,()=>submit('back')),f.page+1<f.pages?button(C.next,()=>submit('next')):null].filter(Boolean))
}
function tpButtons(form,f,finish,p,s){
 const spaced=(...items)=>{form.spacer();rowUI(form,...items)}
 const click=(i,k,icon)=>button(tpColour(k||f.buttons[i]),()=>finish(i),icon)
 if(f.smart==='warp'){
  listUI({form,row:(...v)=>rowUI(form,...v),ret:click(f.buttons.length-1,C.back),once:x=>x,a:{}},
   f.buttons.slice(0,-1).map((v,i)=>({v,i})),'placeLabel',m=>tpPlain(m.v),m=>tpColour(m.v.split('\n')[0]),m=>finish(m.i),'noPlace')
  return true
 }
 if(f.smart==='home'){
  rowUI(form,click(0,C.new),click(1,C.go));spaced(click(2,C.edit),click(3,C.del))
  spaced(click(4,C.merge));spaced(click(5,C.back));return true
 }
 if(f.smart==='tp'){
  form.button(C.placeSearch,()=>finish(null,0,'ldplace placeSearch'),{imageDetails:{imagePackId:packId,imageSrc:imagePath('yct')}})
  const known={'tps gui home':'home','tps gui warp':'warp','tps gui tpa':'tpa','tps gui death':'dead','tps gui tpr':'random','tps gui setting':'prefs'}
  const rows=f.buttons.map((v,i)=>{
   const key=known[f.commands[i]]
   return click(i,key?C[key]:v,key)
  })
  while(rows.length)spaced(...rows.splice(0,2))
  form.spacer()
  form.button(C.back,()=>finish(null,0,'main'))
  return true
 }
 if(f.smart==='route'){
  const nav=[]
  f.buttons.forEach((label,i)=>{
   const item=click(i,label)
   if(['上一页','下一页'].includes(label))nav.push(item)
   else if(['返回','反向站序','恢复站序'].includes(label)){if(nav[0]?.label?.endsWith('页'))spaced(...nav.splice(0));nav.push(item)}
   else {if(nav.length)spaced(...nav.splice(0));spaced(item)}
  })
  if(nav.length)spaced(...nav)
  return true
 }
 if(f.smart==='poi'){
  if(f.buttons.length>3){form.spacer();rowUI(form,click(3))}
  if(f.buttons.length>=3)rowUI(form,click(2))
  spaced(click(0),click(1));return true
 }
 if(f.kind==='modal'&&f.buttons.length===2){
  rowUI(form,click(1),click(0));return true
 }
 if(f.smart&&f.buttons.length<=3){rowUI(form,...f.buttons.map((_,i)=>click(i)));return true}
 return false
}
