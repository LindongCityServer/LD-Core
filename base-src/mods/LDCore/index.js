const names=['onJoin','Server_Announcements','infoMotd'];
const base='config/LDCore/', live={}, sessions=new Set();
function check(ok,key){if(!ok)throw Error('invalid '+key)}
function log(name,s){logger.info(name+' '+s)}
function disable(name,error){
    const m=live[name];
    if(m && m.timer!=null)clearInterval(m.timer);
    delete live[name];
    if(error)logger.error(name+' disabled: '+error);
}
function guard(name,fn){
    const m=live[name];
    if(m)try{return fn(m)}catch(e){disable(name,e)}
}
function welcome(m,p){
    const msg=m.c.message.replace('{name}',()=>p.name);
    p.tell(msg);
    mc.broadcast(msg,3);
    p.setTitle(msg,3);
    p.sendToast(m.c.toast,msg);
    log('onJoin',msg);
}
const sa=names[1], motd=names[2];
function save(m){
    check(File.writeTo(base+sa+'.json',JSON.stringify(m.c,null,2)),'save');
}
function inspect(m,mode){
    const c=m.c;
    if(c.INSPECTION_MODE && c.INSPECTION_MODE!==mode)return;
    if(c.CONTENT!==c.BACKUP){
        if(c.BACKUP)c.CLOSED_PLAYERS=[];
        c.BACKUP=c.CONTENT;
        save(m);
    }
}
function show(m,p,manual,classic=false){
    const cfg=m.c, ignored=cfg.CLOSED_PLAYERS.includes(p.realName);
    if(!manual&&(!cfg.LOADING_POP_UP_WINDOW||ignored))return;
    if(!classic){
        const body=encodeURIComponent(JSON.stringify({name:p.realName,title:cfg.FORM_TITLE,content:cfg.CONTENT,allow:cfg.NO_PROMPT_SWITCH,closed:ignored,manual}));
        if(body.length<=1800&&mc.runcmdEx('scriptevent ldnotice:open '+body)?.success){
            log(sa,'DDUI '+(manual?'manual':'join'));return;
        }
    }
    const c=m.c, closed=c.CLOSED_PLAYERS.includes(p.realName);
    if(!manual && (!c.LOADING_POP_UP_WINDOW||closed))return;
    const f=mc.newCustomForm().setTitle(c.FORM_TITLE).addLabel(c.CONTENT);
    if(c.NO_PROMPT_SWITCH)f.addSwitch('不再弹出',manual?closed:c.SWITCH_DEFAULT_STATE);
    p.sendForm(f,(pl,data)=>guard(sa,current=>{
        if(current!==m||!pl)return;
        if(data==null)return pl.tell('§l§6[§eServer_Announcements§6] §d'+c.PROMPT_CONTENT);
        if(!c.NO_PROMPT_SWITCH)return;
        const off=data[data.length-1];
        check(typeof off==='boolean','form response');
        c.CLOSED_PLAYERS=c.CLOSED_PLAYERS.filter(x=>x!==pl.realName);
        if(off)c.CLOSED_PLAYERS.push(pl.realName);
        save(m);
    }));
    log(sa,'form '+(manual?'command':'join'));
}
function join(p){
    if(p.isSimulatedPlayer())return;
    const key=p.realName;
    if(sessions.has(key))return;
    sessions.add(key);
    guard(names[0],m=>welcome(m,p));
    guard(sa,m=>{inspect(m,2);show(m,p,false)});
}
mc.listen('onJoin',join);
mc.listen('onLeft',p=>{sessions.delete(p.realName)});
function render(c,i){
    return c.motd.map(part=>{
        const s=part.contents;
        if(part.type==='static')return s+'§r';
        if(part.type==='alt')return s[part.random?Math.floor(Math.random()*s.length):i%s.length]+'§r';
        check(part.type==='roll'&&Number.isInteger(part.length)&&part.length>0,'roll');
        const chars=s.match(/§.|[^§]/gu)||[];
        const n=chars.filter(x=>!x.startsWith('§')).length;
        if(part.length===n+1)return '§r'+(s.match(/^(?:§.)+/u)||[''])[0]+'§r'; // legacy zero divisor: no visible glyphs
        const start=i%Math.max(1,n-part.length+1);
        let pos=0,result='§r';
        for(const x of chars){
            if(pos>=start+part.length)break;
            if(x.startsWith('§')||pos>=start)result+=x;
            if(!x.startsWith('§'))pos++;
        }
        return result+'§r';
    }).join('');
}
function start(name){
    disable(name);
    try{
        const c=JSON.parse(File.readFrom(base+name+'.json'));
        check(typeof c.enabled==='boolean','enabled');
        if(!c.enabled)return log(name,'off');
        check(!File.exists('plugins/'+name+'.js')&&!File.exists('plugins/'+name+'/manifest.json')&&!ll.listPlugins().includes(name),'legacy conflict');
        const m=live[name]={c};
        const str=x=>typeof x==='string'&&x.length>0;
        if(name===names[0]){
            check(str(c.message)&&c.message.includes('{name}')&&str(c.toast),'welcome');
        }else if(name===sa){
            check(c.Command.name==='sa'&&c.Command.alias==='公告','command');
            check([c.CONTENT,c.FORM_TITLE,c.PROMPT_CONTENT].every(str)&&typeof c.BACKUP==='string','form');
            check([0,1,2].includes(c.INSPECTION_MODE)&&Array.isArray(c.CLOSED_PLAYERS)&&c.CLOSED_PLAYERS.every(str),'state');
            check([c.NO_PROMPT_SWITCH,c.LOADING_POP_UP_WINDOW,c.SWITCH_DEFAULT_STATE].every(x=>typeof x==='boolean'),'switch');
            check(Number.isInteger(c.intervalMs)&&(c.intervalMs===0||c.intervalMs>=1000)&&c.intervalMs<=2147483647,'intervalMs');
            inspect(m,1);
        }else{
            check(typeof mc.setMotd==='function','mc.setMotd');
            check(Number.isInteger(c.frequency)&&c.frequency>=500&&c.frequency<2147483597,'frequency');
            check(Array.isArray(c.motd)&&c.motd.length,'motd');
            for(const a of c.motd)check(a.type==='alt'?Array.isArray(a.contents)&&a.contents.length&&a.contents.every(str)&&typeof a.random==='boolean':str(a.contents),'contents');
            let i=0;
            const update=()=>check(mc.setMotd(render(c,i++))!==false,'setMotd');
            update();
            m.timer=setInterval(()=>guard(name,x=>{if(x===m)update()}),c.frequency+50);
        }
        log(name,'on');
    }catch(e){disable(name,e)}
}
function startBehaviorLog(){
    try{
        const raw=File.readFrom(base+'BehaviorLog.json');
        if(!raw)return log('BehaviorLog','off (no config)');
        const c=JSON.parse(raw);
        check(typeof c.enabled==='boolean','BehaviorLog enabled');
        log('BehaviorLog',c.enabled?'enabled in config; see LDCore-BehaviorLog runtime log':'off');
    }catch(e){logger.error('BehaviorLog disabled: '+e)}
}
let started=false;
mc.listen('onServerStarted',()=>{
    if(started)return;
    started=true;
    names.forEach(start);
    startBehaviorLog();
    if(!live[sa])return;
    guard(sa,()=>{
        const cmd=mc.newCommand('sa','打开公告',PermType.Any);
        cmd.setAlias('公告');
        cmd.setEnum('LDAction',['reload','mute','unmute','classic']);
        cmd.optional('action',ParamType.Enum,'LDAction');
        cmd.overload([]);
        cmd.overload(['action']);
        cmd.setCallback((_,origin,out,args)=>{
            if(args.action==='reload'){
                if(origin.type!==7)return out.error('此命令仅限控制台执行!');
                start(sa);
                return live[sa]?out.success('操作完成'):out.error('公告已停用');
            }
            if(!origin.player)return out.error('此命令仅限玩家执行！');
            guard(sa,m=>{
                if(args.action==='mute'||args.action==='unmute'){
                    if(!m.c.NO_PROMPT_SWITCH)return out.error('未开启个人提醒设置');
                    const k=origin.player.realName, before=m.c.CLOSED_PLAYERS;
                    m.c.CLOSED_PLAYERS=before.filter(x=>x!==k);
                    if(args.action==='mute')m.c.CLOSED_PLAYERS.push(k);
                    try{save(m)}catch(e){m.c.CLOSED_PLAYERS=before;return out.error('未能保存设置')}
                    return out.success(args.action==='mute'?'本条公告不再弹出。':'已恢复进服提示。');
                }
                show(m,origin.player,true,args.action==='classic');out.success('');
            });
        });
        check(cmd.setup()!==false,'sa command');
    });
});
