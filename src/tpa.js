function smartTpa(sender){
 const targets=new OnlinePlayers().real.filter(p=>p.realName!==sender.realName).map(p=>({realName:p.realName,xuid:String(p.xuid)}))
 const list=new TpDialog('simple')
 list.title=C.tpa
 targets.forEach(p=>list.addButton(p.realName))
 list.addButton(C.back)
 tpSend(sender,list,(pl,i)=>{
  if(i==null)return
  const target=targets[i]
  if(!target)return Main(pl,MainUI)
  const name=target.realName,id=String(target.xuid)
  function choose(player){
   const old=tpRequests.get(name)
   const pending=old&&old.senderName===player.realName&&!old.isOutdated
   const f=new TpDialog('simple');f.smart='tpa';f.title=C.tpa;f.content=T('target',{player:name})
   if(!pending){f.addButton(C.to);f.addButton(C.here)}else f.addButton(C.withdraw)
   f.addButton(C.back)
   tpSend(player,f,(p,index)=>{
    if(index==null)return
    if(index===f.buttons.length-1)return smartTpa(p)
    if(pending){
     if(tpRequests.get(name)!==old||old.isOutdated)return p.tell(C.expired)
     tpRequests.delete(name)
     if(tpDialogs.get(name)?.f.request===old.time.getTime()){
      tpDialogs.delete(name)
      mc.runcmdEx('scriptevent ldtps:close '+encodeURIComponent(name))
     }
     p.tell(C.cancelled);return
    }
    tpModal(p,C.request,T(index?'confirmHere':'confirmTo',{player:name}),C.send,C.cancel,(who,yes)=>{
     if(!yes)return choose(who)
     const receiver=new OnlinePlayers().real.find(t=>t.realName===name&&String(t.xuid)===id)
     if(!receiver)return who.tell(C.expired)
     const req=new TPARequest(who,receiver,index?'tpahere':'tpa',Config.TPA.CacheExpirationTime)
     const result=req.ask()
     TPARequestSendEvent.exec(req,result===Available.Available)
     if(result!==Available.Available)return who.tell(AvailDescription(result))
     who.tell(T('sent',{player:name}))
     choose(who)
    })
   })
  }
  choose(pl)
 })
}
