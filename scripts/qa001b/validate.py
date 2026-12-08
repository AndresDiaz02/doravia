import pathlib,subprocess,time,json,os,fcntl,re
from urllib.parse import urlsplit
u=urlsplit(os.environ.get("DATABASE_URL",""))
if u.hostname!="127.0.0.1" or u.path!="/doravia_test_qa001b_regression" or os.environ.get("DATABASE_URL_TEST")!=os.environ.get("DATABASE_URL") or os.environ.get("DORAVIA_QA_ALLOW_SCHEMA_RESET")!="true":raise SystemExit("EXCLUSIVE_SYNTHETIC_VALIDATION_REQUIRED")
label=os.environ.get("QA001B_VALIDATION_LABEL","verified")
if not re.fullmatch(r"[a-z0-9_]{1,40}",label):raise SystemExit("SAFE_LOG_LABEL_REQUIRED")
root=pathlib.Path(__file__).resolve().parents[2];out=pathlib.Path('/workspace/qa-001b-evidence');lock=(out/'exclusive-validation.lock').open('a');fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
os.environ['VITE_API_URL']=''
commands=[('typecheck-api-verified',['pnpm','--filter','@workspace/api','typecheck']),('typecheck-erp-verified',['pnpm','--filter','@workspace/web','exec','tsc','--noEmit']),('typecheck-pos-verified',['pnpm','--filter','@workspace/pos','exec','tsc','--noEmit']),('typecheck-migrations-verified',['pnpm','exec','tsc','--noEmit','--skipLibCheck','--target','es2022','--module','nodenext','--moduleResolution','nodenext','--allowImportingTsExtensions','--esModuleInterop','--types','node','--typeRoots','packages/db/node_modules/@types','packages/db/src/migrate.ts']),('unit-verified',['pnpm','--filter','@workspace/api','test']),('postgres-verified',['pnpm','--filter','@workspace/api','test:integration']),('contracts-verified',['node','--test','scripts/ops-backup-safety.test.mjs','scripts/ops002-command-safety.test.mjs','scripts/scale002/contracts.test.mjs']),('build-erp-verified',['pnpm','--filter','@workspace/web','build']),('build-pos-verified',['pnpm','--filter','@workspace/pos','build']),('migration-repeat-verified1',['pnpm','--filter','@workspace/db','migrate']),('migration-repeat-verified2',['pnpm','--filter','@workspace/db','migrate'])]
rows=[]
for name,cmd in commands:
 label_name=name.replace("verified",label)
 os.environ['VITE_API_URL']='http://127.0.0.1:8988' if name.startswith('build-pos') else '';start=time.monotonic()
 with(out/(label_name+'.log')).open('x')as f:r=subprocess.run(cmd,cwd=root,stdout=f,stderr=subprocess.STDOUT)
 rows.append(dict(check=label_name,command=cmd,exit=r.returncode,seconds=round(time.monotonic()-start,3),exclusive=True));(out/('validation-'+label+'.json')).write_text(json.dumps(rows,indent=2));print(label_name,r.returncode,flush=True)
 if r.returncode:raise SystemExit(r.returncode)
