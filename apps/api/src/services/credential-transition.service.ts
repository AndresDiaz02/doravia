/** Operator-only building block, deliberately not exposed over HTTP or auto-migrate.
 * Explicit reviewed tenant + source + HMAC + approval identity are required. */
import{createHmac}from'node:crypto';import{queryClient}from'@workspace/db';
import{encryptionKey}from'./encryption.js';import{credentialFormat,transitionCredential,rotateCredential}from'./credential-envelope.js';
const version='ops002/credential-transition-v1';
export function credentialFingerprint(tenant:string,value:string){return createHmac('sha256',encryptionKey()).update(version+'\0'+tenant+'\0'+value).digest('hex');}
export type CredentialTransition={tenant_id:string;approval_id:string;source:'encrypted_column'|'legacy_pos_config';expected_fingerprint:string;mode:'encrypt_legacy'|'rotate';reviewed:true};
export async function transitionTenantCredential(input:CredentialTransition,previousKey?:Buffer){
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 if(!uuid.test(input.tenant_id)||!uuid.test(input.approval_id)||input.reviewed!==true||!['encrypted_column','legacy_pos_config'].includes(input.source)||!['encrypt_legacy','rotate'].includes(input.mode)||!/^[a-f0-9]{64}$/.test(input.expected_fingerprint))throw Error('CREDENTIAL_APPROVAL_REQUIRED');
 return queryClient.begin(async tx=>{await tx`SELECT pg_advisory_xact_lock(hashtext(${'ops002:credential:'+input.tenant_id}))`;const identity=version+'/'+input.tenant_id+'/'+input.approval_id;const checksum=createHmac('sha256',encryptionKey()).update(JSON.stringify(input)).digest('hex');const[old]=await tx`SELECT checksum FROM doravia_migrations.entries WHERE id=${identity}`;if(old){if(old.checksum!==checksum)throw Error('CREDENTIAL_APPROVAL_REUSED');return{outcome:'already_applied'};}
 const [row]=await tx`SELECT plemsi_api_key_encrypted,pos_config FROM tenants WHERE id=${input.tenant_id}::uuid FOR UPDATE`;if(!row)throw Error('CREDENTIAL_TENANT_NOT_FOUND');const value=input.source==='encrypted_column'?row.plemsi_api_key_encrypted:row.pos_config?.plemsi_api_key;
 if(typeof value!=='string'||credentialFingerprint(input.tenant_id,value)!==input.expected_fingerprint)throw Error('CREDENTIAL_SOURCE_CHANGED');
 if(input.source==='encrypted_column'&&row.pos_config?.plemsi_api_key)throw Error('CREDENTIAL_DUPLICATE_SOURCE_REVIEW_REQUIRED');
 if(input.source==='legacy_pos_config'&&row.plemsi_api_key_encrypted!==null)throw Error('CREDENTIAL_DESTINATION_CONFLICT');
 if(input.mode==='rotate'&&(input.source!=='encrypted_column'||!previousKey))throw Error('CREDENTIAL_ROTATION_REVIEW_REQUIRED');
 const encrypted=input.mode==='rotate'?rotateCredential(value,previousKey!):transitionCredential(value,true);
 await tx`UPDATE tenants SET plemsi_api_key_encrypted=${encrypted},pos_config=CASE WHEN ${input.source}='legacy_pos_config' THEN coalesce(pos_config,'{}'::jsonb)-'plemsi_api_key' ELSE pos_config END WHERE id=${input.tenant_id}::uuid`;
 // No environment, habilitation, plan, validity or subscription field is written.
 await tx`INSERT INTO doravia_migrations.entries(id,checksum,kind,state,evidence_hash) VALUES(${identity},${checksum},'credential_transition','applied',${input.approval_id})`;
 return{outcome:encrypted===value?'already_encrypted':'applied',format:credentialFormat(encrypted),provider_enabled_changed:false};
 });
}
