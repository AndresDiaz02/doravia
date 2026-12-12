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
if mode not in ['validate','restore']:raise RuntimeError('INT002_MODE_INVALID')
os.execvp('setpriv',['setpriv','--bounding-set=-all','--inh-caps=-all','--ambient-caps=-all','--no-new-privs','python3','scripts/int002/'+('restore.py' if mode=='restore' else 'validate.py')])
