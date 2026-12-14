"""Only private namespace mounts, never deletes or modifies host originals."""
import ctypes,os,subprocess
lib=ctypes.CDLL(None,use_errno=True)
def mount(source,target,kind,flags,data):
 if lib.mount(source,target,kind,flags,data)!=0:raise OSError(ctypes.get_errno(),'INT002_PRIVATE_MOUNT_FAILED')
mount(None,b'/',None,16384+(1<<18),None)
mount(b'tmpfs',b'/run',b'tmpfs',0,b'mode=755')
mount(b'tmpfs',b'/tmp',b'tmpfs',0,b'mode=1777')
subprocess.run(['ip','link','set','lo','up'],check=True)
mode=os.environ.get('INT002_MODE','validate')
if mode not in ['validate','restore','proof']:raise RuntimeError('INT002_MODE_INVALID')
identity=[]
if os.geteuid()==0:
 uid=int(os.environ.get('INT002_RUN_UID','0'));gid=int(os.environ.get('INT002_RUN_GID','0'))
 if uid<=0 or gid<=0:raise RuntimeError('INT002_NONROOT_APPLICATION_IDENTITY_REQUIRED')
 identity=['--reuid='+str(uid),'--regid='+str(gid),'--clear-groups']
script={'validate':'validate.py','restore':'restore.py','proof':'network-proof.py'}[mode]
os.execvp('setpriv',['setpriv',*identity,'--bounding-set=-all','--inh-caps=-all','--ambient-caps=-all','--no-new-privs','python3','scripts/int002/'+script])
