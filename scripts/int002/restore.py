"""Reuse the exclusively synthetic stopped cluster, under a fresh zero-egress namespace."""
import os,json,subprocess,importlib.util
from pathlib import Path
root=Path.cwd();out=Path(os.environ['INT002_OUTPUT']);out.mkdir(parents=True,exist_ok=True)
s=importlib.util.spec_from_file_location('proof',root/'scripts/int002/network-proof.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);(out/'network-proof.json').write_text(json.dumps(m.proof(),indent=2))
work=Path(os.environ['INT002_WORK_DIR']);pg=Path(os.environ['PG_BIN']);env={**os.environ,'DATABASE_URL':'postgresql://postgres:int002_synthetic_only@127.0.0.1:55440/doravia_test_int002_final','PGPASSWORD':'int002_synthetic_only','FE001_ALLOW_SYNTHETIC':'true','AI001_ALLOW_SYNTHETIC':'true','NOM001_ALLOW_SYNTHETIC':'true','OPS_CRONS_ENABLED':'false'}
if str(work)!='/dev/shm/int002-work-final':raise RuntimeError('INT002_REVIEWED_SYNTHETIC_CLUSTER_REQUIRED')
def run(n,args):
 with (out/(n+'.log')).open('x') as f:r=subprocess.run(args,env=env,stdout=f,stderr=subprocess.STDOUT)
 if r.returncode:raise RuntimeError(n+'_FAILED')
for d in ['history','current-restore-final']:Path('/workspace/int-002-evidence',d).mkdir(exist_ok=True)
try:
 run('pg-start',[str(pg/'pg_ctl'),'-D',str(work/'pg'),'-l',str(out/'postgres-server.log'),'-o','-p 55440 -h 127.0.0.1 -c unix_socket_directories='+str(work),'start'])
 if os.environ.get('INT002_RESTORE_SCOPE','all')=='all':run('history',['node','scripts/int002/history-proof.mjs'])
 run('current-restore',['node','scripts/int002/current-restore.mjs'])
finally:
 with (out/'pg-stop.log').open('x') as f:subprocess.run([str(pg/'pg_ctl'),'-D',str(work/'pg'),'-m','fast','stop'],stdout=f,stderr=subprocess.STDOUT)
