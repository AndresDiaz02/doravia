"""Credentialless PostgreSQL SSLRequest only, fixed staging endpoint, no SQL/authentication."""
import socket,ssl,struct,json,os,datetime
from pathlib import Path
config=json.loads(Path('profiles/staging/deployment-targets.json').read_text());host=config['database_host']
if host!='ep-cool-morning-bdjee3z3.c-8.us-east-2.aws.neon.tech':raise RuntimeError('INT002_REVIEWED_STAGING_ENDPOINT_REQUIRED')
result={'host':host,'port':5432,'credentials_used':False,'SQL_executed':False,'utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'TLS_verified':False}
try:
 with socket.create_connection((host,5432),timeout=8) as s:
  s.sendall(struct.pack('!II',8,80877103))
  if s.recv(1)!=b'S':raise RuntimeError('POSTGRES_TLS_NOT_SUPPORTED')
  with ssl.create_default_context().wrap_socket(s,server_hostname=host) as connection:result.update({'TLS_verified':True,'hostname_verified':True,'TLS_version':connection.version()})
except Exception as e:result['error']=type(e).__name__+': '+str(e)
out=Path(os.environ['INT002_OUTPUT']);out.mkdir(parents=True,exist_ok=True);(out/'neon-direct-tls.json').write_text(json.dumps(result,indent=2))
