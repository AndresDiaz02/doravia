/** Pure server-policy selector. Never a retry or fallback after an ambiguous request. */
export function selectAuthorizedAIRoute(candidates:{model_id:string;provider:string;max_cost_minor:string|null;quality_level:number;privacy_classes:string[];approved:boolean}[],requirements:{max_cost_minor:string;quality_floor:number;data_classes:string[];allowed_model_ids:string[];kill_providers:string[];kill_models:string[]}){
 if(candidates.length>5||!/^\d+$/.test(requirements.max_cost_minor))throw Error('AI004_ROUTE_POLICY_INVALID');
 const usable=candidates.filter(c=>c.approved&&c.max_cost_minor!==null&&/^\d+$/.test(c.max_cost_minor)&&BigInt(c.max_cost_minor)>0n&&BigInt(c.max_cost_minor)<=BigInt(requirements.max_cost_minor)&&Number.isFinite(c.quality_level)&&c.quality_level>=requirements.quality_floor&&requirements.allowed_model_ids.includes(c.model_id)&&requirements.data_classes.every(x=>c.privacy_classes.includes(x))&&!requirements.kill_providers.includes(c.provider)&&!requirements.kill_models.includes(c.model_id));
 usable.sort((a,b)=>BigInt(a.max_cost_minor!)<BigInt(b.max_cost_minor!)?-1:BigInt(a.max_cost_minor!)>BigInt(b.max_cost_minor!)?1:requirements.allowed_model_ids.indexOf(a.model_id)-requirements.allowed_model_ids.indexOf(b.model_id));
 if(!usable.length)throw Error('AI004_NO_AUTHORIZED_ROUTE');return usable[0];
}
