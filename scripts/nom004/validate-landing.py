"""Offline static landing validation; no provider, browser session or secrets."""
import pathlib,subprocess,json,os
from html.parser import HTMLParser
root=pathlib.Path(__file__).resolve().parents[2];out=pathlib.Path('/workspace/nom-004-evidence')
class Parser(HTMLParser):
 def __init__(self):super().__init__();self.inline=False;self.code='';self.scripts=[];self.assets=[]
 def handle_starttag(self,t,a):
  d=dict(a)
  if t=='script':self.inline='src'not in d and d.get('type','')not in ['application/ld+json','application/json'];self.code=''
  if t in ['script','img','link']:
   v=d.get('src')or d.get('href')
   if v and not v.startswith(('http:','https:','data:','//','#')):self.assets.append(v.split('?')[0].split('#')[0])
 def handle_data(self,d):
  if self.inline:self.code+=d
 def handle_endtag(self,t):
  if t=='script'and self.inline:self.scripts.append(self.code);self.inline=False
rows=[]
for f in sorted((root/'apps/landing').glob('*.html')):
 p=Parser();p.feed(f.read_text())
 for asset in p.assets:
  if asset:assert (f.parent/asset.lstrip('/')).exists(),(f.name,asset)
 for i,code in enumerate(p.scripts):
  r=subprocess.run(['node','--check','--input-type=module'],input=code,text=True,capture_output=True);assert r.returncode==0,(f.name,r.stderr)
 rows.append({'page':f.name,'local_assets_checked':len(p.assets),'inline_scripts_syntax_passed':len(p.scripts)})
(out/'landing-validation.json').write_text(json.dumps({'network_used':False,'pages':rows,'all_passed':True,'syntax_checker_runtime':subprocess.check_output(['node','--version'],text=True).strip(),'scope':'Supplementary static syntax/assets check on resume; Node22 build/runtime evidence is in original logs; no external flow tested'},indent=2));print('Landing:',len(rows),'pages passed')
