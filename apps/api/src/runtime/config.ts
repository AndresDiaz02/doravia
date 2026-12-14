/** INT002B: deployment purpose is independent from Node optimizations. */
import {readFileSync,lstatSync}from'node:fs';
import{createHash,createPublicKey,verify}from'node:crypto';
export type Environment='development'|'test'|'staging'|'production';
export const fingerprint=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex');
export function fail(code:string):never{throw Error(code);}
export function executionEnvironment(env:NodeJS.ProcessEnv=process.env):Environment{
 const value=env.DORAVIA_ENV??(env.NODE_ENV==='production'?'production':env.NODE_ENV==='test'?'test':'development');
 if(!['development','test','staging','production'].includes(value))fail('RUNTIME_ENVIRONMENT_UNKNOWN');
 if(value==='staging'&&env.NODE_ENV!=='production'||value==='production'&&env.NODE_ENV!=='production'||['development','test'].includes(value)&&env.NODE_ENV==='production')fail('RUNTIME_ENVIRONMENT_CONTRADICTORY');
 return value as Environment;
}
export type Binding={version:1;environment:'staging';instance:string;database:{host:string;port:number;name:string;role:string;oid:string;nonce:string;owner:string};origins:{api:string;erp:string;pos:string;landing:string};keys:{jwt:string;encryption:string};storage:string;workers:('fiscal'|'ai')[]};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function exact(o:any,keys:string[]){if(!o||Array.isArray(o)||typeof o!=='object'||Object.keys(o).sort().join('|')!==keys.sort().join('|'))fail('STAGING_BINDING_SCHEMA_INVALID');}
export function origin(raw:string,apiContext=false){let u:URL;try{u=new URL(raw);}catch{return fail('STAGING_ORIGIN_INVALID');}if(u.hostname.endsWith('.')||!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||u.pathname!=='/'||u.origin!==raw||(/^(?:.*\.)?doraviasoft\.com$|^doravia-api\.onrender\.com$/i.test(u.hostname)&&!(apiContext&&raw==='https://api-staging.doraviasoft.com')))fail('STAGING_ORIGIN_INVALID');if(u.protocol!=='https:'&&!['127.0.0.1','[::1]'].includes(u.hostname))fail('STAGING_ORIGIN_TLS_REQUIRED');return u.origin;}
export function databaseIdentity(raw:string){let u:URL;try{u=new URL(raw);}catch{return fail('STAGING_DATABASE_URL_INVALID');}if(!['postgres:','postgresql:'].includes(u.protocol)||!u.username||!u.password||u.hash||!u.hostname||[...u.searchParams].some(([k,v])=>k!=='sslmode'||v!=='verify-full'))fail('STAGING_DATABASE_URL_INVALID');if(!['127.0.0.1','[::1]'].includes(u.hostname)&&u.searchParams.get('sslmode')!=='verify-full')fail('STAGING_DATABASE_TLS_REQUIRED');return{host:u.hostname,port:Number(u.port||5432),name:decodeURIComponent(u.pathname.slice(1)),role:decodeURIComponent(u.username)};}
const external=/^(?:PLEMSI|MATIAS|ALIADDO|BOLD|WOMPI|ANTHROPIC|OPENAI|GEMINI|DEEPSEEK|MISTRAL|GOOGLE_API_KEY|RESEND|SMTP|SENDGRID|MAILGUN|STRIPE|PAYPAL|SENTRY_DSN|OTEL_|NEW_RELIC|DIAN_SOFTWARE_|DIAN_NIT_PT)/;
export function validateBinding(b:any,env:NodeJS.ProcessEnv){
 if(env.NODE_TLS_REJECT_UNAUTHORIZED||env.NODE_EXTRA_CA_CERTS)fail('STAGING_TLS_OVERRIDE_FORBIDDEN');
 if(env.NODE_OPTIONS)fail('STAGING_NODE_OPTIONS_FORBIDDEN');
 if(executionEnvironment(env)!=='staging')fail('STAGING_CONTEXT_REQUIRED');
 exact(b,['version','environment','instance','database','origins','keys','storage','workers']);exact(b.database,['host','port','name','role','oid','nonce','owner']);exact(b.origins,['api','erp','pos','landing']);exact(b.keys,['jwt','encryption']);
 if(b.version!==1||b.environment!=='staging'||!uuid.test(b.instance)||!uuid.test(b.database.nonce)||!/^\d+$/.test(b.database.oid)||!Number.isInteger(b.database.port)||b.database.port<1||b.database.port>65535||!['name','role','owner'].every(k=>/^[a-z][a-z0-9_]{2,62}$/.test(b.database[k]))||!Array.isArray(b.workers)||b.workers.some((v:string)=>!['ai','fiscal'].includes(v))||new Set(b.workers).size!==b.workers.length)fail('STAGING_BINDING_SCHEMA_INVALID');
 for(const key of Object.keys(env))if(env[key]){
  if(external.test(key)&&!(['BOLD_WEBHOOK_ENABLED','BOLD_WEBHOOK_CONTRACT_VALIDATED','BOLD_PAYMENT_POLLING_ENABLED'].includes(key)&&env[key]==='false'))fail('STAGING_EXTERNAL_CONFIGURATION_FORBIDDEN');
  if(key.startsWith('VITE_')&&!['VITE_API_URL','VITE_ERP_URL','VITE_POS_URL'].includes(key))fail('STAGING_FRONTEND_SECRET_FORBIDDEN');
 }
 for(const k of ['OPS_CRONS_ENABLED','NOTIFICATION_EMAIL_DISPATCH_ENABLED','SEED_DEMO'])if(env[k]!=='false')fail('STAGING_SIDE_EFFECT_FLAG_REQUIRED_FALSE');
 if(env.DIAN_PROVEEDOR!=='stub'||env.DIAN_AMBIENTE!=='2'||env.NOMINA_MODO!=='pruebas'||env.STAGING_PROVIDER_MODE!=='simulated'||env.DIAN_HABILITATION_COMPLETE&&env.DIAN_HABILITATION_COMPLETE!=='false'||env.DATABASE_MIGRATION_URL||env.STAGING_OPERATOR_DATABASE_URL)fail('STAGING_PROVIDER_OR_PRIVILEGED_CONFIG_FORBIDDEN');
 for(const k of ['DATABASE_URL','DATABASE_COORDINATION_URL']){const x=databaseIdentity(env[k]??'');if(Object.entries(x).some(([key,v])=>v!==b.database[key]))fail('STAGING_DATABASE_BINDING_MISMATCH');}
 if(env.JOB_COORDINATION_CONNECTION_MODE!=='direct')fail('STAGING_DIRECT_COORDINATION_REQUIRED');
 if(!env.JWT_SECRET||env.JWT_SECRET.length<32||!env.ENCRYPTION_KEY||Buffer.from(env.ENCRYPTION_KEY,'base64').length!==32||fingerprint(env.JWT_SECRET)!==b.keys.jwt||fingerprint(env.ENCRYPTION_KEY)!==b.keys.encryption||b.keys.jwt===b.keys.encryption)fail('STAGING_ENVIRONMENT_KEYS_MISMATCH');
 const urls=Object.entries(b.origins).map(([key,v])=>origin(String(v),key==='api'));if(new Set(urls).size!==4)fail('STAGING_DISTINCT_ORIGINS_REQUIRED');
 if(env.STAGING_API_URL!==b.origins.api||env.APP_URL!==b.origins.erp||env.STAGING_POS_URL!==b.origins.pos||env.STAGING_LANDING_URL!==b.origins.landing)fail('STAGING_ORIGIN_BINDING_MISMATCH');
 if(String(env.ALLOWED_ORIGINS??'').split(',').sort().join('|')!==[b.origins.erp,b.origins.pos,b.origins.landing].sort().join('|'))fail('STAGING_CORS_BINDING_MISMATCH');
 if(typeof b.storage!=='string'||!b.storage.startsWith('/')||b.storage==='/'||b.storage.includes('..')||/\/workspace\/(?:[^/]*-evidence|doravia-audit)(?:\/|$)/.test(b.storage)||env.OPS_STORAGE_PATH!==b.storage)fail('STAGING_STORAGE_BINDING_MISMATCH');
 return b as Binding;
}
function readSafeFile(path:string|undefined){if(!path)fail('STAGING_BINDING_FILES_REQUIRED');const s=lstatSync(path);if(!s.isFile()||s.isSymbolicLink()||s.size>65536||(s.mode&0o022))fail('STAGING_BINDING_FILE_UNSAFE');return readFileSync(path);}
export function readStagingConfig(env:NodeJS.ProcessEnv=process.env){try{const raw=readSafeFile(env.STAGING_BINDING_FILE);const envelope=JSON.parse(raw.toString());exact(envelope,['binding','signature']);const b=validateBinding(envelope.binding,env);const publicBytes=readSafeFile(env.STAGING_TRUSTED_PUBLIC_KEY_FILE);const key=createPublicKey(publicBytes);if(key.asymmetricKeyType!=='ed25519'||typeof envelope.signature!=='string'||!verify(null,Buffer.from(JSON.stringify(b)),key,Buffer.from(envelope.signature,'base64')))fail('STAGING_BINDING_SIGNATURE_INVALID');return{binding:b,digest:fingerprint(JSON.stringify(b)),publicKeyHash:fingerprint(key.export({type:'spki',format:'der'}) as Buffer)};}catch(e){if(e instanceof Error&&/^STAGING_|^RUNTIME_/.test(e.message))throw e;return fail('STAGING_BINDING_UNREADABLE');}}
let verified:ReturnType<typeof readStagingConfig>|null=null;
export function acceptVerifiedStaging(value:ReturnType<typeof readStagingConfig>){verified=value;}
export function requireVerifiedStaging(){const now=readStagingConfig();if(!verified||now.digest!==verified.digest||now.publicKeyHash!==verified.publicKeyHash)fail('STAGING_DATABASE_VERIFICATION_REQUIRED');return now.binding;}
export function boundStaging(){return executionEnvironment()==='staging'?(requireVerifiedStaging(),true):false;}
