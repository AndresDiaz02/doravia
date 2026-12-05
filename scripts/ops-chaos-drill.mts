/** Synthetic process-loss and bounded-resource drill. No provider calls. */
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {writeFileSync,existsSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {runSingletonJob,closeJobCoordinator} from '../apps/api/src/ops/jobs.js';
import {probeDatabase,queryClient,closeDatabase} from '../packages/db/src/client.js';
const postgres=createRequire(new URL('../packages/db/package.json',import.meta.url))('postgres');
const url=process.env.DATABASE_URL!;
if(new URL(url).hostname!=='127.0.0.1'||!new URL(url).pathname.startsWith('/doravia_test_'))throw Error('Synthetic only');
const out=process.env.OPS_DRILL_OUTPUT!;
const slot='2026-12-05T17:00';
const sql=postgres(url,{max:1,prepare:false,connection:{statement_timeout:100}});
if(process.argv.includes('--child')){
 await runSingletonJob('payments',slot,async()=>{await sql`INSERT INTO ops001_synthetic_effect(id) VALUES('one') ON CONFLICT DO NOTHING`;writeFileSync(out+'/child-ready','ready');await new Promise(()=>{});});
}else{
 await sql`CREATE TABLE ops001_synthetic_effect(id text PRIMARY KEY)`;
 const child=spawn(process.execPath,['--import','tsx',fileURLToPath(import.meta.url),'--child'],{env:process.env,stdio:'ignore'});
 const exit=new Promise(r=>child.once('exit',r));
 for(let i=0;i<100&&!existsSync(out+'/child-ready');i++)await new Promise(r=>setTimeout(r,50));
 if(!existsSync(out+'/child-ready')){child.kill('SIGKILL');throw Error('Child did not acquire lock');}
 child.kill('SIGKILL');await exit;
 const result=await runSingletonJob('payments',slot,async()=>{await sql`INSERT INTO ops001_synthetic_effect(id) VALUES('one') ON CONFLICT DO NOTHING`;});
 const[count]=await sql`SELECT count(*)::int n FROM ops001_synthetic_effect`;
 if(result.outcome!=='completed'||count.n!==1)throw Error('Recovery duplicated effect');
 let timeout=false;try{await sql`SELECT pg_sleep(1)`;}catch(e:any){timeout=e.code==='57014';}
 if(!timeout)throw Error('Statement deadline failed');
 const reserved=[];try{for(let i=0;i<10;i++)reserved.push(await queryClient.reserve());if(!await probeDatabase())throw Error('Probe blocked by business pool');}finally{for(const c of reserved)c.release();}
 await sql`DROP TABLE ops001_synthetic_effect`;
 const report={synthetic_only:true,abrupt_worker_SIGKILL:true,session_lock_recovered:true,domain_idempotency_preserved:true,effect_count:count.n,statement_timeout_verified:true,business_pool_connections_held:10,independent_readiness_passed:true,exactly_once_external_claim:false};
 writeFileSync(out+'/chaos-results.json',JSON.stringify(report,null,2));
 await closeJobCoordinator();await closeDatabase();await sql.end();
 console.log(JSON.stringify(report));
}
