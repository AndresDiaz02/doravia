"""Local syntax/assets only; never execute marketing JavaScript or fetch providers."""
from html.parser import HTMLParser
from pathlib import Path
import subprocess,tempfile,json
root=Path(__file__).resolve().parents[2];landing=root/'apps/landing';checks=[]
class Scripts(HTMLParser):
 def __init__(self):super().__init__();self.current=None;self.items=[]
 def handle_starttag(self,tag,attrs):
  if tag=='script':self.current=[dict(attrs),'']
 def handle_data(self,text):
  if self.current is not None:self.current[1]+=text
 def handle_endtag(self,tag):
  if tag=='script'and self.current is not None:self.items.append(self.current);self.current=None
for page in sorted(landing.glob('*.html')):
 parser=Scripts();parser.feed(page.read_text())
 for i,(attrs,code)in enumerate(parser.items):
  src=attrs.get('src')
  if src:
   if src.startswith(('http:','https:','//')):checks.append({'page':page.name,'index':i,'external_script_not_fetched':True});continue
   file=(landing/src.split('?')[0].lstrip('/')).resolve()
   if not file.is_relative_to(landing.resolve())or not file.is_file():raise SystemExit('LANDING_LOCAL_ASSET_INVALID')
   code=file.read_text()
  if not code.strip():continue
  if attrs.get('type')=='application/ld+json':json.loads(code);checks.append({'page':page.name,'index':i,'type':'JSON-LD','exit':0});continue
  with tempfile.NamedTemporaryFile(suffix='.mjs',mode='w')as temp:
   temp.write(code);temp.flush();r=subprocess.run(['node','--check',temp.name],capture_output=True,text=True)
  if r.returncode:raise SystemExit('LANDING_JAVASCRIPT_SYNTAX_INVALID')
  checks.append({'page':page.name,'index':i,'type':'JS syntax','exit':0})
print(json.dumps({'html_pages':len(list(landing.glob('*.html'))),'checks':checks,'all_passed':True,'network_used':False,'scope':'Syntax/local assets, not end-to-end or external service verification'},indent=2))
