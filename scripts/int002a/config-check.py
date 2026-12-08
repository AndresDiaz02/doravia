import pathlib,ast,json,subprocess,yaml
R=pathlib.Path(__file__).resolve().parents[2];O=pathlib.Path('/workspace/int-002a-evidence');checks=[]
for p in sorted((R/'scripts/staging').glob('*'))+sorted((R/'scripts/int002a').glob('*.mjs')):
 if p.suffix in ['.mjs','.cjs']:
  r=subprocess.run(['node','--check',str(p)],capture_output=True,text=True);assert r.returncode==0,p.name;checks.append(str(p.relative_to(R)))
for p in sorted((R/'scripts/int002a').glob('*.py'))+[R/'scripts/ci/validate-landing.py']:ast.parse(p.read_text());checks.append(str(p.relative_to(R)))
for p in (R/'profiles/staging').glob('*.json*'):json.loads(p.read_text());checks.append(str(p.relative_to(R)))
p=R/'profiles/staging/render.staging.yaml.example';d=yaml.load(p.read_text(),Loader=yaml.BaseLoader);s=d['services'][0];assert s['autoDeploy']=='false'and s['branch']=='integration/staging-launch-readiness'
assert all('remote-design.json'in s[k]for k in ['buildCommand','preDeployCommand','startCommand']);checks.append(str(p.relative_to(R)))
# No actual request is made: all three are rejected synchronously/by promise before transport.
code="""const http=require('node:http'),https=require('node:https');let n=0;for(const m of [http,https]){try{m.get('https://provider.example.invalid/');}catch(e){if(e.message==='STAGING_EXTERNAL_HTTP_BLOCKED')n++;else throw e;}}fetch('https://provider.example.invalid/').catch(e=>{if(e.message!=='STAGING_EXTERNAL_HTTP_BLOCKED')throw e;n++;if(n!==3)throw Error('HTTP_BOUNDARY_FAILED');console.log('3 external transports blocked before network');});"""
r=subprocess.run(['node','--require',str(R/'scripts/staging/deny-external.cjs'),'-e',code],capture_output=True,text=True);assert r.returncode==0
(O/'config-check.json').write_text(json.dumps({'syntax_and_templates_passed':checks,'child_http_transports_rejected':3,'actual_external_requests':0,'safety_scope':'supplemental child HTTP guard; not a firewall'},indent=2));print(r.stdout.strip())
