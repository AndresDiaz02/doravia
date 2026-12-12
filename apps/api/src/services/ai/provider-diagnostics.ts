import{db}from'@workspace/db';import{sql}from'drizzle-orm';import{AI004_PROVIDERS,AI004_MODEL_REFERENCES,AI004_ROUTING}from'./external-contracts.js';
export async function aiProviderDiagnostics(){
 const models=await db.execute(sql`SELECT id,provider,name,version,definition FROM ai001_models ORDER BY provider,id`);
 const tariffs=await db.execute(sql`SELECT provider,model_id,version,valid_from,valid_to,simulated,definition FROM ai001_tariffs ORDER BY valid_from DESC LIMIT 100`);
 const credentials=await db.execute(sql`SELECT provider,count(*)::int revisions,count(*) FILTER(WHERE expires_at>clock_timestamp())::int nonexpired FROM ai004_provider_revisions GROUP BY provider`);
 const control=await db.execute(sql`SELECT enabled,config FROM ai001_control WHERE id=1`);
 return{source:'local_registry_not_external_connectivity_test',external_calls_performed:false,commercial_available:false,providers:Object.entries(AI004_PROVIDERS).map(([provider,p])=>({provider,source:p.source,adapter_present:true,external_verified:false})),documented_models:AI004_MODEL_REFERENCES,routing:AI004_ROUTING,models,tariffs,credential_counts:credentials,control,privacy_and_quality_review_required:true,images_cost_bound_pending:true,automatic_fallback:false};
}
