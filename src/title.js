// Shared by LDCore and LDTitle. Colour never spills into a player name.
function titleColour(s){
 return s.replace(/[&§]([0-9a-gi-v])/gi,(_,c)=>'§'+c.toLowerCase())
}
function titlePlain(s){return titleColour(s).replace(/§[0-9a-gi-v]/g,'').trim()}
function validTitle(s){
 return typeof s==='string'&&s.length<=32&&!/[\ud800-\udfff]/u.test(s)&&!!titlePlain(s)&&!/[§\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/.test(titlePlain(s))
}
function allowedTitle(p,s,roles){
 if(!validTitle(s)||/[\[\]<>]/.test(s))return false
 if(p.isOP())return true
 const plain=titlePlain(s).normalize('NFKC').replace(/\s/g,'').toLowerCase()
 return !/^(管理员|服主|系统|admin|op|server)$/.test(plain)&&!Object.values(roles).some(r=>r.opOnly&&titlePlain(r.title).normalize('NFKC').replace(/\s/g,'').toLowerCase()===plain)
}
function playerTitle(p,state,roles){
 const r=roles[String(p.xuid)]
 const base=r&&(!r.opOnly||p.isOP())?r.title:''
 const custom=allowedTitle(p,state?.custom,roles)?state.custom:''
 const shown=state?.hidden?'':titleColour(custom||base)
 return {base,custom,name:(shown?'['+shown+(shown.includes('§')?'§r':'')+'] ':'')+ldPlayerName(p)}
}
function titleStateFile(p){
 const x=String(p.xuid||'')
 if(x)return /^[1-9]\d{5,19}$/.test(x)?'mods/LDCore/state/'+x+'.json':null
 return 'mods/LDCore/state/offline-'+Array.from(ldPlayerName(p),c=>c.codePointAt(0).toString(16)).join('-')+'.json'
}
