from pathlib import Path
import subprocess,hashlib,json
root=Path('/workspace/doravia-audit');out=Path('/workspace/qa-001a-evidence');base='c15de6507de42bcef3a4faacbd1f3f735ce78088'
def git(*a):return subprocess.check_output(['git',*a],cwd=root)
assert subprocess.run(['git','merge-base','--is-ancestor',base,'HEAD'],cwd=root).returncode==0
tracked=git('ls-tree','-r','--name-only',base).decode().splitlines();tests=[p for p in tracked if p.endswith(('.test.ts','.test.mjs'))];protected=[p for p in tracked if p=='pnpm-lock.yaml'or p.startswith(('packages/db/src/migrations/','packages/db/src/seed','packages/shared/src/commercial-catalog'))or p=='packages/db/src/migrate.ts'];rows=[]
for p in sorted(set(tests+protected)):
 before=git('show',base+':'+p);after=(root/p).read_bytes();assert before==after,p;rows.append({'path':p,'sha256':hashlib.sha256(after).hexdigest(),'unchanged':True})
bundles=json.loads((out/'prior-bundles.json').read_text())
for b in bundles:assert hashlib.sha256(Path(b['path']).read_bytes()).hexdigest()==b['sha256'],b['path']
assert len(bundles)==19
(out/'preservation.json').write_text(json.dumps({'base':base,'inherited_test_sources':len(tests),'protected_paths':len(protected),'all_byte_identical':True,'previous_bundles_verified':19,'paths':rows},indent=2));print(len(tests),'inherited test sources; protected paths',len(protected),'unchanged; bundles19 verified')
