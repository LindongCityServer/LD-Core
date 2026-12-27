'use strict'
// One-shot refresh for vanilla BDS launchers without the LDPublicData Node host.
const fs=require('node:fs'),path=require('node:path')
const {service,refreshAt}=require('./public-data.js')
async function main(){
 const dir=process.argv[2]
 if(!dir)throw Error('Expected LDPublicData cache directory')
 fs.mkdirSync(dir,{recursive:true})
 const settings=path.join(dir,'settings.json')
 const cfg=fs.existsSync(settings)?JSON.parse(fs.readFileSync(settings,'utf8')):{}
 if(cfg.enabled===false)throw Error('disabled')
 const file=path.join(dir,'lines.json')
 if(Date.now()>=refreshAt(dir,'lines',cfg)&&!await service(dir).sync('lines',true)){
  if(!fs.existsSync(file)||fs.readFileSync(file+'.stale','utf8').trim()==='denied')throw Error('lines unavailable')
  console.warn('Using last known transit cache')
 }
 if(Date.now()>=refreshAt(dir,'places',cfg)&&!await service(dir).sync('places',true))console.warn('No fresh place index')
 const rows=JSON.parse(fs.readFileSync(file,'utf8')).data
 console.log('lines',rows.length,'hours',rows.filter(r=>r.firstLastBus?.first).length,'fares',rows.filter(r=>r.fare).length)
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
