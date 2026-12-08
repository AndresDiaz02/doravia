from pathlib import Path
import subprocess,json,hashlib
root=Path('/workspace/doravia-audit');out=Path('/workspace/qa-001b-evidence');base='4e3632fdfe0345ee93a2fd763aa15f7e983559a4'
def git(*args):return subprocess.check_output(['git',*args],cwd=root)
files=git('ls-tree','-r','--name-only',base).decode().splitlines();tests=[f for f in files if f.endswith(('.test.ts','.test.mjs'))]
protected=[f for f in files if f=='pnpm-lock.yaml' or f=='packages/db/src/migrate.ts' or f.startswith(('packages/db/src/migrations/','packages/db/src/seed/','packages/shared/src/commercial-catalog','apps/api/src/services/fiscal/','apps/api/src/services/payroll/','apps/api/src/ops/')) and f!='apps/api/src/ops/http.ts' or f in['apps/landing/privacidad.html','apps/landing/terminos.html','apps/api/src/services/contabilidad.service.js','apps/api/src/services/contabilidad.service.ts','apps/api/src/services/financial-operation.service.ts','apps/api/src/services/valuation.service.ts','apps/api/src/services/subscription-lifecycle.service.ts','apps/api/src/services/bold-payment-integrity.service.ts','apps/api/src/services/auth.service.ts','apps/api/src/services/credential-envelope.ts']]
rows=[]
for f in sorted(set(tests+protected)):
 value=(root/f).read_bytes();assert git('show',base+':'+f)==value,f;rows.append({'path':f,'sha256':hashlib.sha256(value).hexdigest(),'unchanged':True})
before=git('show',base+':apps/api/src/ops/http.ts').decode();after=(root/'apps/api/src/ops/http.ts').read_text();assert before.replace("import{Router as makeRouter}from'express';","import{Router as makeRouter}from'../lib/safe-router.js';")==after
before=git('show',base+':apps/api/src/index.ts').decode();after=(root/'apps/api/src/index.ts').read_text();fatal=[line for line in before.splitlines()if "process.on('unhandledRejection'"in line or"process.on('uncaughtException'"in line];assert all(line in after for line in fatal)
bundles=json.loads((out/'prior-bundles.json').read_text());assert len(bundles)==20
for b in bundles:assert hashlib.sha256(Path(b['path']).read_bytes()).hexdigest()==b['sha256']
(out/'preservation.json').write_text(json.dumps({'base':base,'inherited_test_sources':len(tests),'all_inherited_tests_byte_identical':True,'protected_paths':len(protected),'legal_files_unchanged':True,'OPS_fatal_hooks_unchanged':True,'OPS_http_only_factory_import_changed':True,'previous_bundles_verified':20,'paths':rows},indent=2));print(len(tests),'test sources preserved;',len(protected),'protected files;20 bundles')
