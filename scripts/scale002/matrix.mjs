import fs from'node:fs';import{spawnSync}from'node:child_process';import{stageConfig,localDatabase,storageBudget}from'./guard.mjs';
const out=process.env.SCALE002_OUTPUT;localDatabase(process.env.DATABASE_URL);const rows=[];
function run(label,args,extra={}){const fd=fs.openSync(out+'/'+label+'.log','w');const r=spawnSync(args[0],args.slice(1),{cwd:process.cwd(),env:{...process.env,...extra},stdio:['ignore',fd,fd]});fs.closeSync(fd);return r.status;}
for(const n of[50,100,500,1000,5000,10000]){
 if(!storageBudget('/workspace',100*1024*1024).ok||!storageBudget('/dev/shm',256*1024*1024).ok){rows.push({companies:n,state:'not_executed',reason:'storage budget'});break;}
 const code=run('matrix-generator-'+n,['pnpm','--filter','@workspace/api','exec','tsx','../../scripts/scale002/fixture.mts',String(n)]);
 if(code!==0){rows.push({companies:n,state:'not_executed',reason:'generator failed; partial retained',generator_exit:code});break;}
 for(const activity of[.02,.1,.2]){const c=stageConfig(n,activity,100),label='matrix-'+n+'-'+Math.round(activity*100);const code=run(label,['node','scripts/scale002/load.mjs'],{SCALE002_LABEL:label,SCALE002_VUS:String(c.executed_VUs),SCALE002_SECONDS:'12',SCALE002_SEED:'20261206'});const file=out+'/'+label+'-summary.json';const result=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;rows.push({...c,state:code===0&&!result?.stopped_for_resource_budget?'measured':'incomplete',summary_file:label+'-summary.json',exit:code});fs.writeFileSync(out+'/capacity-progress.json',JSON.stringify(rows,null,2));if(code!==0||result?.stopped_for_resource_budget)break;}
 fs.writeFileSync(out+'/capacity-progress.json',JSON.stringify(rows,null,2));
}
fs.writeFileSync(out+'/capacity-matrix-raw.json',JSON.stringify(rows,null,2));console.log(JSON.stringify(rows));
