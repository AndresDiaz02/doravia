"""Full stack and regressions in a kernel-isolated local synthetic environment."""
import os,sys,json,subprocess,importlib.util,re
from pathlib import Path
root=Path.cwd();out=Path(os.environ['INT002_OUTPUT']);out.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('proof',root/'scripts/int002/network-proof.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
(out/'network-proof.json').write_text(json.dumps(module.proof(),indent=2))
work=Path(os.environ.get('INT002_WORK_DIR','/dev/shm/int002-work'));work.mkdir(mode=0o700,parents=True,exist_ok=False)
pg=Path(os.environ.get('PG_BIN',os.environ.get('INT002_PG_BIN','/usr/lib/postgresql/16/bin')))
env={**os.environ,'DATABASE_URL':'postgresql://postgres:int002_synthetic_only@127.0.0.1:55440/doravia_test_int002_final','DATABASE_URL_TEST':'postgresql://postgres:int002_synthetic_only@127.0.0.1:55440/doravia_test_int002_final','DORAVIA_QA_ALLOW_SCHEMA_RESET':'true','FE001_ALLOW_SYNTHETIC':'true','AI001_ALLOW_SYNTHETIC':'true','NOM001_ALLOW_SYNTHETIC':'true','OPS_CRONS_ENABLED':'false','JWT_SECRET':'int002-synthetic-local-key-not-production-only','ENCRYPTION_KEY':'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=','PGPASSWORD':'int002_synthetic_only','PG_BIN':str(pg)}
import shutil
env['INT002_BROWSER']=os.environ.get('INT002_BROWSER') or shutil.which('chromium') or shutil.which('google-chrome') or '/usr/bin/chromium'
results=[]
def run(name,args,custom=None):
 with (out/(name+'.log')).open('x') as f:result=subprocess.run(args,cwd=root,env=custom or env,stdout=f,stderr=subprocess.STDOUT)
 results.append({'name':name,'exit_code':result.returncode});(out/'COMMAND-RESULTS.json').write_text(json.dumps(results,indent=2))
 print(json.dumps({'command':name,'exit_code':result.returncode}),flush=True)
 if name in ('unit','postgres','contracts'):
  text=re.sub(r'\x1b\[[0-9;]*m','',(out/(name+'.log')).read_text())
  counts=json.loads((out/'test-counts.json').read_text()) if (out/'test-counts.json').exists() else {}
  counts[name]=[line.strip() for line in text.splitlines() if re.match(r'^\s*(Tests\s|Test Files\s|# (tests|pass|fail|cancelled|skipped|todo)\s)',line)]
  (out/'test-counts.json').write_text(json.dumps(counts,indent=2))
 if result.returncode:
  # Only synthetic subprocess diagnostics; redact credentials/identifiers before logs.
  text=re.sub(r'\x1b\[[0-9;]*m','',(out/(name+'.log')).read_text())
  text=re.sub(r'(?i)(postgres(?:ql)?://)[^\s]+',r'\1[REDACTED]',text)
  text=re.sub(r'[A-Za-z0-9_.+-]+@[A-Za-z0-9.-]+','[EMAIL_REDACTED]',text)
  text=re.sub(r'(?i)((?:token|password|secret|api_key|authorization)[\s\"\x27:=]+)[^\s,}]+',r'\1[REDACTED]',text)
  print('Synthetic subprocess diagnostic (last 60 lines, bounded):',flush=True)
  print('\n'.join(text.splitlines()[-60:])[-12000:],flush=True)
  raise RuntimeError(name+'_FAILED')
version=subprocess.check_output([str(pg/'postgres'),'--version'],text=True)
if '16.16' not in version:raise RuntimeError('INT002_POSTGRES_16_16_REQUIRED')
password=work/'password';password.write_text('int002_synthetic_only\n');password.chmod(0o600)
run('initdb',[str(pg/'initdb'),'-D',str(work/'pg'),'-U','postgres','-A','scram-sha-256','--pwfile='+str(password)])
try:
 run('pg-start',[str(pg/'pg_ctl'),'-D',str(work/'pg'),'-l',str(out/'postgres-server.log'),'-o','-p 55440 -h 127.0.0.1 -c unix_socket_directories='+str(work)+' -c shared_buffers=128MB -c max_connections=100','start'])
 run('create-db',[str(pg/'createdb'),'-w','-h127.0.0.1','-p55440','-Upostgres','doravia_test_int002_final'])
 run('frozen',['pnpm','install','--offline','--frozen-lockfile','--store-dir',os.environ.get('INT002_STORE','/dev/shm/fe002-store'),'--virtual-store-dir',os.environ.get('INT002_VIRTUAL_STORE','/dev/shm/fe002-virtual-store')])
 run('typecheck-api',['pnpm','--filter','@workspace/api','build'])
 run('typecheck-erp',['pnpm','--filter','@workspace/web','exec','tsc','--noEmit'])
 run('typecheck-pos',['pnpm','--filter','@workspace/pos','exec','tsc','--noEmit'])
 run('typecheck-migrations',['pnpm','exec','tsc','--noEmit','--skipLibCheck','--target','es2022','--module','nodenext','--moduleResolution','nodenext','--allowImportingTsExtensions','--esModuleInterop','--types','node','--typeRoots','packages/db/node_modules/@types','packages/db/src/migrate.ts'])
 run('unit',['pnpm','--filter','@workspace/api','test'])
 run('postgres',['pnpm','--filter','@workspace/api','test:integration'])
 run('contracts',['node','--test','scripts/ops-backup-safety.test.mjs','scripts/ops002-command-safety.test.mjs','scripts/scale002/contracts.test.mjs'])
 for n in [1,2]:run('migration-repeat-'+str(n),['pnpm','--filter','@workspace/db','migrate'])
 run('build-staging',['node','scripts/int002/build-staging.mjs'])
 run('stage-create',[str(pg/'createdb'),'-w','-h127.0.0.1','-p55440','-Upostgres','doravia_stage_int002b_final'])
 stage={**env,'DATABASE_URL':'postgresql://postgres:int002_synthetic_only@127.0.0.1:55440/doravia_stage_int002b_final'}
 run('stage-migrate',['pnpm','--filter','@workspace/db','migrate'],stage)
 run('stage-provision',['node','--import',str(root/'apps/api/node_modules/tsx/dist/loader.mjs'),'scripts/int002/provision-browser.mts'],stage)
 private=Path(env.get('INT002_PRIVATE_DIR','/dev/shm/int002-private'));(private/'storage').rmdir() # Newly created empty synthetic directory only; verifies cold-start recreation.
 run('browser',['node','scripts/int002/browser.mjs'])
 run('stage-provision-repeat',['node','--import',str(root/'apps/api/node_modules/tsx/dist/loader.mjs'),'scripts/int002/provision-browser.mts'],stage)
 (out/'network-proof-final.json').write_text(json.dumps(module.proof(),indent=2))
finally:
 (out/'network-proof-final.json').write_text(json.dumps(module.proof(),indent=2))
 with (out/'pg-stop.log').open('x') as f:subprocess.run([str(pg/'pg_ctl'),'-D',str(work/'pg'),'-m','fast','stop'],stdout=f,stderr=subprocess.STDOUT)
