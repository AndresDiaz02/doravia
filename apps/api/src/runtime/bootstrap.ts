import './preload.js';
import{lstatSync,realpathSync}from'node:fs';
import{executionEnvironment,readStagingConfig,acceptVerifiedStaging,requireVerifiedStaging,fail}from'./config.js';
let starting:Promise<void>|null=null;
export function bootstrapRuntime():Promise<void>{if(executionEnvironment()!=='staging')return Promise.resolve();return starting??=verifyDatabase();}
async function verifyDatabase(){const config=readStagingConfig(),b=config.binding;try{const storage=lstatSync(b.storage);if(!storage.isDirectory()||storage.isSymbolicLink()||realpathSync(b.storage)!==b.storage||(storage.mode&0o022))fail('STAGING_STORAGE_UNSAFE');}catch{fail('STAGING_STORAGE_UNSAFE');}const{queryClient:db}=await import('@workspace/db');try{
 await db.begin('read only',async tx=>{
  const[r]=await tx`SELECT d.oid::text oid,current_database() name,current_user role,pg_get_userbyid(d.datdba) owner,has_database_privilege(current_user,current_database(),'CREATE') can_create_database_objects,has_schema_privilege(current_user,'public','CREATE') can_create_public FROM pg_database d WHERE d.datname=current_database()`;
  if(!r||r.oid!==b.database.oid||r.name!==b.database.name||r.role!==b.database.role||r.owner!==b.database.owner||r.can_create_database_objects||r.can_create_public)fail('STAGING_DATABASE_IDENTITY_OR_PRIVILEGES_INVALID');
  const dangerous=await tx`WITH RECURSIVE inherited AS(SELECT oid,rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls FROM pg_roles WHERE rolname=current_user UNION SELECT r.oid,r.rolsuper,r.rolcreatedb,r.rolcreaterole,r.rolreplication,r.rolbypassrls FROM pg_roles r JOIN pg_auth_members m ON m.roleid=r.oid JOIN inherited i ON i.oid=m.member) SELECT oid FROM inherited WHERE rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls`;
  if(dangerous.length)fail('STAGING_RUNTIME_ROLE_OVERPRIVILEGED');
  const[m]=await tx`SELECT * FROM doravia_runtime.binding WHERE singleton=true`;
  if(!m||m.instance_id!==b.instance||m.database_nonce!==b.database.nonce||String(m.database_oid)!==b.database.oid||m.manifest_hash!==config.digest||m.public_key_hash!==config.publicKeyHash||m.app_role!==b.database.role||!m.seeded)fail('STAGING_DATABASE_ATTESTATION_MISMATCH');
  if((await tx`SELECT has_table_privilege(current_user,'doravia_runtime.binding','INSERT,UPDATE,DELETE') writable`)[0].writable)fail('STAGING_BINDING_WRITABLE_BY_RUNTIME');
  const credentials=await credentialInventory(tx);if(credentials.some(c=>c.present||c.writable))fail('STAGING_STORED_PROVIDER_CREDENTIALS_OR_PRIVILEGES_FORBIDDEN');
  const[t]=await tx`SELECT count(*)::integer count FROM tenants`;
  const[s]=await tx`SELECT count(*)::integer count FROM doravia_runtime.synthetic_tenants`;
  if(!t.count||t.count!==s.count||(await tx`SELECT t.id FROM tenants t LEFT JOIN doravia_runtime.synthetic_tenants s ON s.tenant_id=t.id WHERE s.tenant_id IS NULL`).length)fail('STAGING_SYNTHETIC_DATASET_NOT_VERIFIED');
 });acceptVerifiedStaging(config);
 }catch(e){if(e instanceof Error&&/^STAGING_/.test(e.message))throw e;fail('STAGING_DATABASE_VERIFICATION_FAILED');}}
/** Values are never selected or logged. Field discovery includes legacy fiscal keys. */
export async function credentialInventory(tx:any):Promise<{table:string;column:string;present:boolean;writable:boolean}[]>{const cols=await tx`SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public' AND (column_name~'(api_key|secret_key|webhook_secret|credentials?)' OR table_name='tenants' AND column_name IN('plemsi_habilitado','facturacion_electronica') OR table_name='nomina_plemsi_config' AND column_name='habilitado') ORDER BY table_name,column_name`;const result=[];
 for(const c of cols){const table=String(c.table_name),column=String(c.column_name);if(!/^[a-z0-9_]+$/.test(table+column))fail('STAGING_CREDENTIAL_INVENTORY_INVALID');const boolean=['plemsi_habilitado','facturacion_electronica','habilitado'].includes(column);const[r]=await tx.unsafe('SELECT EXISTS(SELECT 1 FROM public."'+table+'" WHERE '+(boolean?'"'+column+'"=true':'coalesce("'+column+'"::text,\'\')<>\'\'')+') present,has_column_privilege(current_user,$1,$2,\'UPDATE\') OR has_column_privilege(current_user,$1,$2,\'INSERT\') writable',[table,column]);result.push({table,column,present:!!r.present,writable:!!r.writable});}return result;}
export function requireSimulatedWorker(kind:'ai'|'fiscal'){if(executionEnvironment()==='staging'&&!requireVerifiedStaging().workers.includes(kind))fail('STAGING_WORKER_NOT_AUTHORIZED');}
