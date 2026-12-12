import{it,expect}from'vitest';import{mkdtempSync,mkdirSync,chmodSync,statSync,symlinkSync,writeFileSync,existsSync}from'node:fs';import{tmpdir}from'node:os';import{join}from'node:path';import{createPrivateStagingDirectory,prepareSignedStagingStorage}from'../runtime/staging-storage.js';
const fixture=()=>mkdtempSync(join(tmpdir(),'int002-final-'));
it('recreates ephemeral private storage without changing signed configuration',()=>{const p=join(fixture(),'storage');createPrivateStagingDirectory(p);expect(statSync(p).mode&0o777).toBe(0o700);createPrivateStagingDirectory(p);expect(statSync(p).mode&0o777).toBe(0o700)});
it('rejects symlinked parents before creating descendants',()=>{const d=fixture(),target=fixture();symlinkSync(target,join(d,'link'));expect(()=>createPrivateStagingDirectory(join(d,'link','storage'))).toThrow('STAGING_STORAGE_UNSAFE');expect(existsSync(join(target,'storage'))).toBe(false)});
it('does not silently repair writable storage permissions',()=>{const p=join(fixture(),'storage');mkdirSync(p,{mode:0o777});chmodSync(p,0o777);expect(()=>createPrivateStagingDirectory(p)).toThrow('STAGING_STORAGE_UNSAFE')});
it('does not overwrite an existing file',()=>{const p=join(fixture(),'storage');writeFileSync(p,'preserved');expect(()=>createPrivateStagingDirectory(p)).toThrow('STAGING_STORAGE_UNSAFE')});
it('unsigned configuration cannot create a storage directory',()=>{const p=join(fixture(),'storage');expect(()=>prepareSignedStagingStorage({DORAVIA_ENV:'staging',NODE_ENV:'production',OPS_STORAGE_PATH:p})).toThrow();expect(existsSync(p)).toBe(false)});

import{stagingBuildPolicy}from'../../../../scripts/staging/build-policy.mjs';
for(const key of ['DEEPSEEK_API_KEY','MISTRAL_API_KEY','GOOGLE_API_KEY'])it('staging builds reject '+key,()=>expect(()=>stagingBuildPolicy('staging',{DORAVIA_ENV:'staging',[key]:'synthetic-placeholder'},process.cwd())).toThrow('STAGING_BUILD_SECRET_OR_PROVIDER_FORBIDDEN'));
