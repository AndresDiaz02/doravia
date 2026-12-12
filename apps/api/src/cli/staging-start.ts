/** No migration/loader, no key generation, no provider enabling at application startup. */
import{prepareSignedStagingStorage}from'../runtime/staging-storage.js';
try{prepareSignedStagingStorage();await import('../index.js');}catch(e){const code=e instanceof Error&&/^STAGING_|^RUNTIME_/.test(e.message)?e.message:'STAGING_START_FAILED';console.error(JSON.stringify({code,secrets_omitted:true}));process.exitCode=1;}
