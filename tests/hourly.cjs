const test=require('./five-hours.cjs')
test({enabled:true,refreshHours:1},3600000,3900000).catch(e=>{console.error(e);process.exitCode=1})
