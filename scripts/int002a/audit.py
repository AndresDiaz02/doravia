"""Read-only tracked-source inventory; never opens local dotenv or hosting APIs."""
import subprocess,json,pathlib,re,yaml,hashlib
R=pathlib.Path(__file__).resolve().parents[2];O=pathlib.Path('/workspace/int-002a-evidence');BASE='7af90b4ba76d6648d098d3304f1308c3cc8088e3'
def git(*a):return subprocess.check_output(['git',*a],cwd=R,text=True).strip()
def write(n,x):(O/n).write_text(json.dumps(x,ensure_ascii=False,indent=2))
main=git('rev-parse','main');refs={'main_local':main,'origin_main_cached':git('rev-parse','origin/main'),'base':BASE,'remote_queried':False,'merge_base':git('merge-base','main',BASE),'commits_since_main':int(git('rev-list','--count','main..'+BASE))}
write('git-audit.json',refs)
(O/'history-main-base.txt').write_text(git('log','--format=%H %s','--reverse','main..'+BASE)+'\n')
(O/'changed-since-main.tsv').write_text(git('diff','--name-status','main',BASE)+'\n')
(O/'changed-since-main-stat.txt').write_text(git('diff','--stat','main',BASE)+'\n')
prs={1:'62b3409bb8202242d39bdd1881011262f1e7f6b8',3:'b37dc96eef8d178d5a2f1bc9c0f6f8f11e09c484',4:'6a13af90014ac39f7973b50af34793a46e0e3566',5:'6503341f46565c97c7fc8d44477e24aca7fd5aa4',6:'345bce4a475f2ae88a0d4a2a3a177b2e722345c3',7:'a476294f7ab9d600a086e322851eeae62481fa94'}
rows=[]
for n,sha in prs.items():
 anc=subprocess.run(['git','merge-base','--is-ancestor',sha,BASE],cwd=R).returncode==0
 rows.append({'pr':n,'cached_sha':sha,'ancestor_of_base':anc,'recommendation':'No reintegrar; ya incorporado' if anc else 'PR1 excluido; no integrar','current_remote_status':'No consultado'})
write('pr-cached-audit.json',rows)
# Patch-id detects exact non-merge duplicate patches, not semantic equivalence.
patches={}
for sha in git('rev-list','--no-merges','main..'+BASE).splitlines():
 p=subprocess.run(['git','show','--pretty=format:','--no-ext-diff',sha],cwd=R,stdout=subprocess.PIPE).stdout
 q=subprocess.run(['git','patch-id','--stable'],input=p,stdout=subprocess.PIPE).stdout.decode().split()
 if q:patches.setdefault(q[0],[]).append(sha)
write('duplicate-patches.json',{'method':'git patch-id --stable; non-merge commits since cached main','duplicates':[v for v in patches.values() if len(v)>1],'semantic_duplicates_not_proven':True})
files=git('ls-files').splitlines();env=[];automations=[]
for f in files:
 p=R/f
 if not p.is_file() or p.suffix.lower() in ['.png','.jpg','.woff','.pdf','.lock','.svg']:continue
 if (p.name.startswith('.env') and not p.name.endswith(('.example','.sample'))):continue
 try:lines=p.read_text().splitlines()
 except (UnicodeDecodeError,OSError):continue
 for i,line in enumerate(lines,1):
  names=set(re.findall(r'(?:process\.env\.|import\.meta\.env\.)([A-Z][A-Z0-9_]*)',line)+re.findall(r'secrets\.([A-Z][A-Z0-9_]*)',line))
  if p.name.endswith('.example') and p.name.startswith('.env'):
   names.update(re.findall(r'^\s*([A-Z][A-Z0-9_]*)\s*=',line))
  for name in sorted(names):env.append({'variable':name,'file':f,'line':i,'value':'OMITIDO'})
 if f.startswith('.github/workflows/') and p.suffix in ['.yml','.yaml']:
  doc=yaml.load(p.read_text(),Loader=yaml.BaseLoader)
  automations.append({'file':f,'triggers':doc.get('on'),'permissions':doc.get('permissions'),'jobs':[{'job':k,'environment':v.get('environment'),'runs_on':v.get('runs-on')}for k,v in doc.get('jobs',{}).items()]})
write('environment-source-inventory.json',{'values_included':False,'dynamic_access_may_require_manual_review':True,'occurrences':env})
write('workflow-inventory.json',automations)
old=yaml.load(git('show',BASE+':.github/workflows/ci.yml'),Loader=yaml.BaseLoader);new=yaml.load((R/'.github/workflows/ci.yml').read_text(),Loader=yaml.BaseLoader)
assert old['on']==new['on'] and old['permissions']==new['permissions']
assert all('environment' not in v for v in new['jobs'].values())
write('ci-safety-comparison.json',{'triggers_unchanged':True,'permissions_unchanged':True,'deployment_job_added':False,'changes':['21 Node contracts instead of 5','landing syntax and local assets offline','repeat versioned migration on ephemeral CI DB'],'remote_ci_executed':False})
# Source evidence emits relevant tracked configuration lines only; no secret values.
patterns=[('apps/api/src/index.ts',r'assertDianConfiguration|doraviasoft|ALLOWED_ORIGINS|/ready|/live'),('apps/api/src/services/dian/index.ts',r'production|plemsi|stub|DIAN_AMBIENTE'),('apps/api/src/services/fiscal/safety.ts',r'127\.0\.0\.1|doravia_test|SYNTHETIC|localhost'),('apps/api/src/services/ai/registry.ts',r'127\.0\.0\.1|doravia_test|SYNTHETIC|localhost'),('render.yaml',r'.'),('wrangler.jsonc',r'.'),('apps/landing/wrangler.jsonc',r'.'),('worker-entrypoint.js',r'.'),('apps/landing/worker-entrypoint.js',r'.'),('apps/web/netlify.toml',r'.'),('apps/pos/netlify.toml',r'.'),('apps/landing/netlify.toml',r'.'),('apps/web/src/lib/api.ts',r'onrender|VITE_API'),('apps/pos/src/lib/api.ts',r'onrender|VITE_API')]
result=[]
for f,pat in patterns:
 p=R/f
 if not p.exists():result.append({'file':f,'missing':True});continue
 result.extend({'file':f,'line':i,'source':s}for i,s in enumerate(p.read_text().splitlines(),1)if re.search(pat,s))
write('configuration-citations.json',result)
# Preserve all tracked inherited tests and protected production/business files byte-for-byte.
basefiles=git('ls-tree','-r','--name-only',BASE).splitlines();tests=[f for f in basefiles if re.search(r'(^|/)(__tests__/|[^/]+\.test\.)',f)]
changed=git('diff','--name-only',BASE).splitlines();lost=[f for f in tests if not (R/f).is_file() or subprocess.run(['git','diff','--quiet',BASE,'--',f],cwd=R).returncode]
assert not lost
protected=[f for f in changed if (f.startswith(('packages/db/','apps/api/src/services/','apps/api/src/routes/')) or f in ['render.yaml','wrangler.jsonc','apps/landing/wrangler.jsonc','apps/web/netlify.toml','apps/pos/netlify.toml','apps/landing/netlify.toml','worker-entrypoint.js','apps/landing/worker-entrypoint.js'] or f.startswith('.github/workflows/deploy'))]
assert not protected
write('preservation.json',{'base':BASE,'inherited_test_files':len(tests),'inherited_test_files_unchanged':True,'protected_business_schema_production_files_modified':protected,'new_test_file':'apps/api/src/__tests__/int002a-staging-safety.test.ts','prior_bundles':21})
print('Local audit written; no remote API or secret values read')
