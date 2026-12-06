from html.parser import HTMLParser
from pathlib import Path
import subprocess,json,tempfile
root=Path(__file__).resolve().parents[2];landing=root/'apps/landing';checks=[]
class Scripts(HTMLParser):
 def __init__(self):super().__init__();self.current=None;self.items=[]
 def handle_starttag(self,tag,attrs):
  if tag=='script':self.current=[dict(attrs),'']
 def handle_data(self,data):
  if self.current is not None:self.current[1]+=data
 def handle_endtag(self,tag):
  if tag=='script'and self.current is not None:self.items.append(self.current);self.current=None
for page in sorted(landing.glob('*.html')):
 parser=Scripts();parser.feed(page.read_text())
 for i,(attrs,code)in enumerate(parser.items):
  src=attrs.get('src')
  if src:
   if src.startswith(('http:','https:','//')):continue
   file=landing/src.split('?')[0].lstrip('/');assert file.is_file(),(page,src);code=file.read_text()
  if not code.strip():continue
  if attrs.get('type')=='application/ld+json':json.loads(code);checks.append(dict(page=page.name,index=i,type='JSON-LD',exit=0));continue
  with tempfile.NamedTemporaryFile(suffix='.mjs',dir='/dev/shm',mode='w')as tmp:
   tmp.write(code);tmp.flush();r=subprocess.run(['node','--check',tmp.name],capture_output=True,text=True)
  checks.append(dict(page=page.name,index=i,type='JS syntax',exit=r.returncode))
  if r.returncode:raise RuntimeError(r.stderr)
out=Path('/workspace/nom-003-evidence');(out/'landing-validation.json').write_text(json.dumps(dict(html_pages=len(list(landing.glob('*.html'))),checks=checks,all_passed=True,external_network_used=False,scope='Syntax/local assets plus separate browser smoke; not an external integration test'),indent=2));print(len(checks),'static JS/JSON checks passed')
