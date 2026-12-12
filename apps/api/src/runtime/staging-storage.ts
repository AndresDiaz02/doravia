import{existsSync,lstatSync,mkdirSync,realpathSync}from'node:fs';import{resolve,parse,sep}from'node:path';import{readStagingConfig,executionEnvironment}from'./config.js';
/** Only creates a private empty runtime directory; never repairs permissions or follows links. */
export function createPrivateStagingDirectory(path:string){
 if(!path.startsWith('/')||resolve(path)!==path||path==='/'||path.includes('-evidence')||path.startsWith('/workspace/doravia-audit'))throw Error('STAGING_STORAGE_UNSAFE');
 let current=parse(path).root;
 for(const part of path.slice(current.length).split(sep)){current=resolve(current,part);if(existsSync(current)||(()=>{try{lstatSync(current);return true}catch{return false}})()){const s=lstatSync(current);if(s.isSymbolicLink()||!s.isDirectory())throw Error('STAGING_STORAGE_UNSAFE');}else mkdirSync(current,{mode:0o700});}
 const s=lstatSync(path);if(realpathSync(path)!==path||(s.mode&0o022))throw Error('STAGING_STORAGE_UNSAFE');
}
export function prepareSignedStagingStorage(env:NodeJS.ProcessEnv=process.env){
 if(executionEnvironment(env)!=='staging')throw Error('STAGING_EXPLICIT_CONTEXT_REQUIRED');const config=readStagingConfig(env);createPrivateStagingDirectory(config.binding.storage);return config;
}
