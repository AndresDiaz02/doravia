"""Native socket proof, independent of fetch/Node guards; never touches production."""
import os,socket,threading,json,errno,subprocess
from pathlib import Path

def proof():
 if os.path.exists('/var/run/docker.sock') or os.path.exists('/run/docker.sock') or os.getpid()!=1:raise RuntimeError('INT002_HOST_SOCKET_OR_PID_NAMESPACE_EXPOSED')
 outer=os.environ['INT002_PARENT_NETNS'];inner=os.readlink('/proc/self/ns/net')
 if inner==outer:raise RuntimeError('INT002_NAMESPACE_NOT_SEPARATED')
 links=json.loads(subprocess.check_output(['ip','-j','link'],text=True))
 if os.getuid()==0 or os.geteuid()==0 or os.getgid()==0:raise RuntimeError('INT002_APPLICATION_MUST_BE_NONROOT')
 routes6=json.loads(subprocess.check_output(['ip','-6','-j','route'],text=True))
 routes=json.loads(subprocess.check_output(['ip','-j','route'],text=True))
 if [x['ifname'] for x in links]!=['lo'] or routes or routes6:raise RuntimeError('INT002_EXTERNAL_ROUTE_OR_INTERFACE_PRESENT')
 server=socket.socket();server.bind(('127.0.0.1',0));server.listen();port=server.getsockname()[1]
 def accept():
  c,_=server.accept();c.sendall(b'isolated-loopback-ok');c.close();server.close()
 t=threading.Thread(target=accept);t.start()
 with socket.create_connection(('127.0.0.1',port),timeout=1) as c:
  if c.recv(64)!=b'isolated-loopback-ok':raise RuntimeError('INT002_LOOPBACK_FAILED')
 t.join();blocked=[]
 for family,address in [(socket.AF_INET,('1.1.1.1',443)),(socket.AF_INET6,('2606:4700:4700::1111',443,0,0))]:
  with socket.socket(family,socket.SOCK_STREAM) as c:
   c.settimeout(1);code=c.connect_ex(address)
   if code not in [errno.ENETUNREACH,errno.EHOSTUNREACH,errno.EACCES,errno.EPERM]:raise RuntimeError('INT002_NATIVE_EXTERNAL_NETWORK_NOT_BLOCKED')
   blocked.append({'family':int(family),'errno':code})
 caps=[l.strip() for l in Path('/proc/self/status').read_text().splitlines() if l.startswith(('CapEff:','CapPrm:','CapBnd:','CapAmb:','NoNewPrivs:'))]
 if any(not l.endswith('0000000000000000') for l in caps if l.startswith('Cap')) or not any(l.split() == ['NoNewPrivs:', '1'] for l in caps):raise RuntimeError('INT002_APPLICATION_CAPABILITIES_NOT_DROPPED')
 return {'uid':os.getuid(),'gid':os.getgid(),'no_IPv4_routes':not routes,'no_IPv6_routes':not routes6,'namespace_separate':True,'host_runtime_sockets_hidden':True,'private_pid_namespace':True,'interfaces':['lo'],'no_default_route':True,'native_loopback_success':True,'native_external_tcp_blocked':blocked,'process_controls':caps,'independent_of_Node':True,'scope':'temporary local kernel namespace, not permanent Render isolation'}
if __name__=='__main__':print(json.dumps(proof(),indent=2))
