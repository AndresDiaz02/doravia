/** Explicit operator loader. Never invoked by API startup or migration. */
import{randomBytes,randomUUID,generateKeyPairSync,createPrivateKey,sign,createPublicKey}from'node:crypto';
import{mkdirSync,writeFileSync,readFileSync,lstatSync}from'node:fs';import{resolve}from'node:path';
import{fingerprint,databaseIdentity,type Binding}from'./config.js';
import{readProvisioningPermit,validateProvisioningPermit}from'./provisioning.js';
type Sql=typeof import('@workspace/db').queryClient;
const kinds=['nova','orbita','satelite','nomina','ai','contador','fundador']as const;
export async function loadSyntheticStaging(db:Sql,options:{url:string;directory:string;origins:Binding['origins'];authorization?:{file:string;trustedPublicKeyFile:string}}){
 const directory=resolve(options.directory);if(directory==='/'||directory.startsWith('/workspace/doravia-audit')||directory.includes('-evidence'))throw Error('STAGING_PRIVATE_DIRECTORY_REQUIRED');
 const identity=databaseIdentity(options.url);const rows=await db`SELECT current_database() name,host(inet_server_addr()) address`;
 const localServer=['127.0.0.1','::1'].includes(rows[0].address)||process.env.CI==='true'&&process.env.DORAVIA_QA_ALLOW_CONTAINER_SERVER==='true'&&/^172\.(?:1[6-9]|2\d|3[01])\./.test(rows[0].address);
 const local=identity.host==='127.0.0.1'&&localServer&&identity.name.startsWith('doravia_stage_int002b_');
 if(options.authorization){const[a]=await db`SELECT oid::text oid,pg_get_userbyid(datdba) owner FROM pg_database WHERE datname=current_database()`;validateProvisioningPermit(readProvisioningPermit(options.authorization.file,options.authorization.trustedPublicKeyFile),{url:options.url,oid:a.oid,owner:a.owner,directory,origins:options.origins});}
 else if(!local)throw Error('STAGING_EXPLICIT_SIGNED_PROVISIONING_AUTHORIZATION_REQUIRED');
 const existing=await db`SELECT * FROM doravia_runtime.binding WHERE singleton=true`;
 if(existing.length){if(!existing[0].seeded)throw Error('STAGING_PROVISION_INCOMPLETE_REVIEW_REQUIRED');const old=JSON.parse(readFileSync(resolve(directory,'binding.json'),'utf8'));if(fingerprint(JSON.stringify(old.binding))!==existing[0].manifest_hash)throw Error('STAGING_PROVISION_EXISTING_BINDING_MISMATCH');return{already_loaded:true,tenant_count:7,simulated:true};}
 const role='stg_'+randomBytes(8).toString('hex');const password=randomBytes(32).toString('hex');const userPassword=randomBytes(24).toString('base64url');const jwt=randomBytes(48).toString('base64url'),encryption=randomBytes(32).toString('base64');const instance=randomUUID();
 const{publicKey,privateKey}=generateKeyPairSync('ed25519');const publicPEM=publicKey.export({type:'spki',format:'pem'}).toString();
 const[actual]=await db`SELECT oid::text oid,pg_get_userbyid(datdba) owner FROM pg_database WHERE datname=current_database()`;
 const binding:Binding={version:1,environment:'staging',instance,database:{...identity,role,oid:actual.oid,nonce:randomUUID(),owner:actual.owner},origins:options.origins,keys:{jwt:fingerprint(jwt),encryption:fingerprint(encryption)},storage:resolve(directory,'storage'),workers:[]};
 const bindingHash=fingerprint(JSON.stringify(binding)),signature=sign(null,Buffer.from(JSON.stringify(binding)),privateKey).toString('base64');const bcrypt=(await import('bcryptjs')).default;const hash=await bcrypt.hash(userPassword,10);const tenants:any[]=[];
 await db.begin(async tx=>{
  await tx`SELECT pg_advisory_xact_lock(hashtext('int002b:provision'))`;
  if((await tx`SELECT id FROM tenants LIMIT 1`).length||(await tx`SELECT singleton FROM doravia_runtime.binding`).length)throw Error('STAGING_EMPTY_BUSINESS_DATABASE_REQUIRED');
  const{PLAN_SEEDS}=await import('../../../../packages/db/src/seed/plans.js');
  if((await tx`SELECT id FROM plans LIMIT 1`).length)throw Error('STAGING_EMPTY_CATALOG_OR_EXISTING_BINDING_REQUIRED');
  for(const seed of PLAN_SEEDS){const fields=Object.entries(seed).filter(([,v])=>v!==undefined);await tx.unsafe('INSERT INTO public.plans('+fields.map(([k])=>'"'+k+'"').join(',')+') VALUES('+fields.map((_,i)=>'$'+(i+1)).join(',')+')',fields.map(([,v])=>typeof v==='object'&&v!==null?JSON.stringify(v):v)as any[]);}
  for(const plan of await tx`SELECT id,features FROM plans`)for(const[key,value]of Object.entries(plan.features))await tx`INSERT INTO plan_features(plan_id,feature_key,enabled) VALUES(${plan.id},${key},${value as boolean})`;
  await tx.unsafe('CREATE ROLE "'+role+'" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD \''+password+'\'');
  await tx`INSERT INTO doravia_runtime.binding(singleton,instance_id,database_nonce,database_oid,app_role,manifest_hash,public_key_hash) VALUES(true,${instance},${binding.database.nonce},${binding.database.oid},${role},${bindingHash},${fingerprint(publicKey.export({type:'spki',format:'der'}) as Buffer)})`;
  for(const kind of kinds){const slug=kind==='nova'?'origen_24':kind==='satelite'?'punto':kind==='nomina'?'nomina_semilla':'semilla';const[plan]=await tx`SELECT id FROM plans WHERE slug=${slug}`;if(!plan)throw Error('STAGING_EXISTING_CATALOG_PLAN_REQUIRED');const id=randomUUID(),uid=randomUUID(),email=kind+'@doravia-staging.invalid';const product=kind==='nova'?'facturacion':kind==='satelite'?'pos':kind==='nomina'?'nomina':'erp';
   await tx`INSERT INTO tenants(id,nombre,nit,plan_id,plan_starts_at,plan_ends_at,subscription_model_version,onboarding_completado) VALUES(${id},${'[SINTETICO] '+kind},${'STG-'+kind+'-'+id.slice(0,6)},${plan.id},now(),now()+interval '1 month',2,true)`;
   await tx`INSERT INTO doravia_runtime.synthetic_tenants(tenant_id,fixture_kind) VALUES(${id},${kind})`;

   await tx`INSERT INTO product_subscriptions(tenant_id,product,plan_id,status,starts_at,ends_at,billing_cycle,origin,metadata) VALUES(${id},${product},${plan.id},'active',now(),now()+interval '1 month','monthly','manual','{"synthetic":true,"commercial_authorized":false,"fixture":"int002b"}'::jsonb)`;
   await tx`INSERT INTO users(id,tenant_id,email,nombre,password_hash,role,permisos_contables,usuario_pos) VALUES(${uid},${id},${email},${'Usuario sintético '+kind},${hash},${kind==='contador'?'contador':'admin'},true,${kind==='satelite'?'cajero_staging':null})`;
   const[c]=await tx`INSERT INTO clientes(tenant_id,tipo_persona,tipo_documento,numero_documento,nombre,correo) VALUES(${id},'natural','CC',${'FICTICIO-'+kind},'Cliente ficticio',${'cliente-'+kind+'@example.invalid'}) RETURNING id`;
   const[p]=await tx`INSERT INTO productos(tenant_id,codigo,nombre,tipo,precio_base,precio_venta,iva_pct,stock_actual) VALUES(${id},'SYN-SERV','Servicio sintético','servicio',1000,1000,0,0) RETURNING id`;
   const b=['nova','nomina'].includes(kind)?null:(await tx`INSERT INTO bodegas(tenant_id,nombre) VALUES(${id},'Bodega sintética') RETURNING id`)[0];
   if(kind==='satelite')await tx`INSERT INTO cajas_pos(tenant_id,nombre) VALUES(${id},'Caja sintética')`;
   // Only the synthetic payroll tenant has both an active subscription and its allocation.
   if (kind === 'nomina') {
    await tx`INSERT INTO pool_documentos_nomina_tenant
      (tenant_id, plan_slug, documentos_incluidos, fecha_renovacion, limite_acumulacion)
      SELECT ${id}, slug, document_limit, (current_date + interval '1 month')::date, 2 * document_limit
      FROM plans WHERE id = ${plan.id}`;
   }
   if(kind==='nomina')await tx`INSERT INTO empleados(tenant_id,cedula,nombres,apellidos,fecha_ingreso,salario_base,tipo_contrato) VALUES(${id},'FICTICIO-NOM','Empleado','Sintético',current_date,1000000,'indefinido')`;
   tenants.push({kind,id,user_id:uid,email,product,client_id:c.id,product_id:p.id,bodega_id:b?.id??null});
  }
  const accountant=tenants.find(t=>t.kind==='contador');for(const t of tenants.filter(t=>['nova','orbita','satelite'].includes(t.kind)))await tx`INSERT INTO user_accesos(user_id,tenant_id,role,activo,permisos_contables) VALUES(${accountant.user_id},${t.id},'contador',true,true)`;
  // Runtime has no DDL, no binding writes, and no provider-credential INSERT/UPDATE privileges.
  await tx.unsafe('GRANT CONNECT ON DATABASE "'+identity.name+'" TO "'+role+'";GRANT USAGE ON SCHEMA public,doravia_runtime TO "'+role+'";GRANT SELECT ON ALL TABLES IN SCHEMA public,doravia_runtime TO "'+role+'";GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO "'+role+'";REVOKE CREATE ON SCHEMA public FROM PUBLIC;');
  const tables=await tx`SELECT tablename FROM pg_tables WHERE schemaname='public'`;
  for(const t of tables){const table=String(t.tablename);if(!/^[a-z0-9_]+$/.test(table))throw Error('STAGING_IDENTIFIER_INVALID');const cols=await tx`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=${table} ORDER BY ordinal_position`;const allowed=cols.map(c=>String(c.column_name)).filter(c=>!/(api_key|secret_key|webhook_secret|credentials?)/.test(c)&&!(table==='tenants'&&['plemsi_habilitado','facturacion_electronica'].includes(c))&&!(table==='nomina_plemsi_config'&&c==='habilitado'));
   if(allowed.length)await tx.unsafe('GRANT INSERT('+allowed.map(c=>'"'+c+'"').join(',')+'),UPDATE('+allowed.map(c=>'"'+c+'"').join(',')+') ON public."'+table+'" TO "'+role+'"');
   await tx.unsafe('GRANT DELETE ON public."'+table+'" TO "'+role+'"');
  }
  // Tenant identity set is sealed; minimal onboarding UPDATE permits SEC003 SELECT FOR SHARE locks; public registration is independently blocked by middleware.
  const tc=await tx`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='tenants'`;const names=tc.map(c=>'"'+String(c.column_name)+'"').join(',');await tx.unsafe('REVOKE INSERT('+names+'),UPDATE('+names+') ON public.tenants FROM "'+role+'";REVOKE ALL PRIVILEGES ON TABLE public.tenants FROM "'+role+'";GRANT SELECT,UPDATE(onboarding_completado) ON public.tenants TO "'+role+'"');
  await tx`UPDATE doravia_runtime.binding SET seeded=true WHERE singleton=true`;
 });
 mkdirSync(directory,{recursive:true,mode:0o700});mkdirSync(binding.storage,{mode:0o700});
 function save(name:string,value:string){writeFileSync(resolve(directory,name),value,{mode:0o600,flag:'wx'});}
 save('binding.json',JSON.stringify({binding,signature}));save('trusted-public.pem',publicPEM);save('operator-private.pem',privateKey.export({type:'pkcs8',format:'pem'}).toString());
 const url=new URL(options.url);url.username=role;url.password=password;
 const env={DORAVIA_ENV:'staging',NODE_ENV:'production',DATABASE_URL:url.toString(),DATABASE_COORDINATION_URL:url.toString(),JOB_COORDINATION_CONNECTION_MODE:'direct',STAGING_BINDING_FILE:resolve(directory,'binding.json'),STAGING_TRUSTED_PUBLIC_KEY_FILE:resolve(directory,'trusted-public.pem'),STAGING_PROVIDER_MODE:'simulated',JWT_SECRET:jwt,ENCRYPTION_KEY:encryption,OPS_CRONS_ENABLED:'false',NOTIFICATION_EMAIL_DISPATCH_ENABLED:'false',SEED_DEMO:'false',DIAN_PROVEEDOR:'stub',DIAN_AMBIENTE:'2',NOMINA_MODO:'pruebas',STAGING_API_URL:binding.origins.api,APP_URL:binding.origins.erp,STAGING_POS_URL:binding.origins.pos,STAGING_LANDING_URL:binding.origins.landing,ALLOWED_ORIGINS:[binding.origins.erp,binding.origins.pos,binding.origins.landing].join(','),OPS_STORAGE_PATH:binding.storage,FUNDADOR_EMAILS:'fundador@doravia-staging.invalid',FUNDADOR_PIN:randomBytes(4).readUInt32BE().toString().slice(0,6)};
 save('runtime-env.json',JSON.stringify(env));save('synthetic-users.json',JSON.stringify({password:userPassword,users:tenants}));return{already_loaded:false,tenant_count:7,simulated:true,instance,binding_hash:bindingHash,private_directory:directory};
}
export async function authorizeLocalSimulatedWorkers(db:Sql,directory:string,workers:Binding['workers']){if(workers.some(k=>!['ai','fiscal'].includes(k))||new Set(workers).size!==workers.length)throw Error('STAGING_WORKER_SCOPE_INVALID');const path=resolve(directory,'binding.json');const envelope=JSON.parse(readFileSync(path,'utf8'));const oldHash=fingerprint(JSON.stringify(envelope.binding));envelope.binding.workers=workers;const key=createPrivateKey(readFileSync(resolve(directory,'operator-private.pem')));envelope.signature=sign(null,Buffer.from(JSON.stringify(envelope.binding)),key).toString('base64');await db.begin(async tx=>{const[r]=await tx`SELECT * FROM doravia_runtime.binding FOR UPDATE`;if(!r||r.manifest_hash!==oldHash)throw Error('STAGING_WORKER_APPROVAL_STALE');await tx`UPDATE doravia_runtime.binding SET manifest_hash=${fingerprint(JSON.stringify(envelope.binding))} WHERE singleton=true`;});writeFileSync(path,JSON.stringify(envelope),{mode:0o600});return{restart_required:true,workers,simulated:true};}
