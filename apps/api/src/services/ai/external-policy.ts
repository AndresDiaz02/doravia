import{sql}from'drizzle-orm';import{db}from'@workspace/db';import{decryptEncrypted,encrypt}from'../encryption.js';import{executionEnvironment}from'../../runtime/config.js';import{requireSyntheticAI}from'./registry.js';import{DocumentedAIProvider}from'./external-adapters.js';import{AI004_PROVIDERS,type ExternalAIName}from'./external-contracts.js';import{minimizeAI}from'./privacy.js';
/** Deliberately supports only a separately authorized synthetic laboratory, never staging or production. */
export function validateExternalReview(review:any,provider:string,model:string,task:string,environment:string){
 if(!['development','test'].includes(environment)||!review||!Array.isArray(review.models)||!review.models.length||review.models.some((m:unknown)=>typeof m!=='string')||!Array.isArray(review.tasks)||review.tasks.some((t:unknown)=>typeof t!=='string')||!Array.isArray(review.allowed_data)||review.allowed_data.some((d:unknown)=>!['public','business','financial'].includes(String(d)))||review.synthetic_data_only!==true||review.privacy_reviewed!==true||review.paid_terms_reviewed!==true||review.quality_reviewed!==true||review.explicit_consumption_authorized!==true||!review.models?.includes(model)||!review.tasks?.includes(task)||!['public'].every(x=>review.allowed_data?.includes(x))||review.fallback_enabled!==false||!/^\d{1,12}$/.test(String(review.max_operation_minor))||BigInt(review.max_operation_minor)<=0n||! /^[a-f0-9]{64}$/.test(review.approval_evidence_hash??'')||!(provider in AI004_PROVIDERS))throw Error('AI004_EXTERNAL_AUTHORIZATION_REQUIRED');
}
export function minimizeExternalContext(input:unknown,context:unknown,allowed:string[]){
 if(!allowed.includes('financial')&&Array.isArray(context)&&context.some(c=>c?.data_classification==='financial'))throw Error('AI004_FINANCIAL_DATA_RESTRICTED');
 if(!allowed.includes('business'))throw Error('AI004_BUSINESS_DATA_REVIEW_REQUIRED');
 const clean=minimizeAI({input,context});const text=JSON.stringify(clean);
 // Fail closed on unstructured personal data; this is a conservative detector, not anonymization.
 if(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|\b\d{7,}\b|(?:salario|salary|cuenta bancaria|contraseña|iban|api[_ -]?key)\s*[:=]/i.test(text))throw Error('AI004_PERSONAL_DATA_REVIEW_REQUIRED');
 return clean as{input:unknown;context:unknown};
}
export async function externalRevision(tx:any,tenant:string,provider:string,model:string,task:string,revision:string){
 const environment=executionEnvironment();if(environment==='staging'||environment==='production')throw Error('AI004_EXTERNAL_ENVIRONMENT_BLOCKED');requireSyntheticAI();
 const[r]=await tx.execute(sql`SELECT r.*,e.state FROM ai004_provider_revisions r LEFT JOIN LATERAL(SELECT state FROM ai004_provider_events WHERE tenant_id=r.tenant_id AND revision_id=r.id ORDER BY id DESC LIMIT 1)e ON true WHERE r.tenant_id=${tenant}::uuid AND r.id=${revision}::uuid AND r.provider=${provider} AND r.environment='authorized_synthetic_lab' AND r.expires_at>clock_timestamp() FOR SHARE OF r`);
 if(!r||r.state!=='approved_lab')throw Error('AI004_PROVIDER_DISABLED');validateExternalReview(r.review,provider,model,task,environment);const[failures]=await tx.execute(sql`SELECT count(*)::int n FROM ai001_operations WHERE provider=${provider} AND state='unknown' AND created_at>clock_timestamp()-interval '60 seconds'`);if(Number(failures.n)>=5)throw Error('AI004_CIRCUIT_OPEN');if(['financial_analysis','accounting_reasoning','report'].includes(task)&&!r.review.allowed_data?.includes('financial'))throw Error('AI004_FINANCIAL_DATA_RESTRICTED');return r;
}
export async function externalProviderFor(o:any){
 const revision=String(o.policy?.external_revision??'');const authorize=async()=>{await db.transaction(async tx=>{const r=await externalRevision(tx,String(o.tenant_id),String(o.provider),String(o.model_name),String(o.task),revision);if(BigInt(String(o.max_cost_minor))>BigInt(String(r.review.max_operation_minor)))throw Error('AI004_EXTERNAL_BUDGET_EXCEEDED');});};
 return new DocumentedAIProvider(o.provider as ExternalAIName,async()=>db.transaction(async tx=>{const r=await externalRevision(tx,String(o.tenant_id),String(o.provider),String(o.model_name),String(o.task),revision);return decryptEncrypted(String(r.credential_encrypted));}),authorize);
}
/** Only disabled revisions may be created through application management; approval is a separate human operation. */
export async function prepareDisabledExternalRevision(tx:any,tenant:string,provider:ExternalAIName,key:string,review:any,expires:string){
 if(!review||typeof review!=='object'||Array.isArray(review)||Object.keys(review).some(k=>!['synthetic_data_only','privacy_reviewed','paid_terms_reviewed','quality_reviewed','explicit_consumption_authorized','models','tasks','allowed_data','fallback_enabled','max_operation_minor','approval_evidence_hash'].includes(k)))throw Error('AI004_REVIEW_SCHEMA_INVALID');
 if(!(provider in AI004_PROVIDERS)||/^[a-f0-9]{24}:[a-f0-9]{32}:/i.test(key)||!key||key.length>500||/[\r\n]/.test(key)||!Number.isFinite(Date.parse(expires)))throw Error('AI004_CREDENTIAL_INVALID');
 await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'ai004:credential:'+tenant+':'+provider}))`);
 const[v]=await tx.execute(sql`SELECT coalesce(max(version),0)+1 AS next FROM ai004_provider_revisions WHERE tenant_id=${tenant}::uuid AND provider=${provider}`);
 const[r]=await tx.execute(sql`INSERT INTO ai004_provider_revisions(tenant_id,provider,version,environment,credential_encrypted,review,expires_at) VALUES(${tenant}::uuid,${provider},${Number(v.next)},'authorized_synthetic_lab',${encrypt(key)},${JSON.stringify(review)}::jsonb,${expires}) RETURNING id,version`);
 await tx.execute(sql`INSERT INTO ai004_provider_events(tenant_id,revision_id,state,evidence_hash) VALUES(${tenant}::uuid,${r.id}::uuid,'disabled',${'0'.repeat(64)})`);return r;
}
