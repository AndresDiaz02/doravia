import{launchScenario,type LaunchScenario}from'./commercial-launch.js';import{commercialMinor as minor,commercialCop as cop}from'./commercial-monetization.js';
export const AI004_FX_SCENARIOS=[3500,4000,4500,5000]as const;
export const AI004_CREDIT_CANDIDATES=[{task:'simple',weight:1},{task:'contextual',weight:2},{task:'financial',weight:3},{task:'complex',weight:8},{task:'image',weight:5},{task:'document',weight:6}].map(x=>({...x,approved:false,cop_per_credit:null,not_tokens:true}));
function rate(v:string|undefined|null){if(v==null)return null;if(!/^\d{1,8}(?:\.\d{1,6})?$/.test(v))throw Error('AI004_RATE_INVALID');const[a,b='']=v.split('.');return BigInt(a)*1000000n+BigInt(b.padEnd(6,'0'));}
const ceil=(a:bigint,b:bigint)=>(a+b-1n)/b;
export function aiTaskCost(i:{input_tokens:number;output_tokens:number;cache_tokens?:number;input_usd_million:string|null;output_usd_million:string|null;cache_usd_million?:string|null;fx_cop:number;tax_bps?:number;safety_bps?:number;extra_usd?:string|null}){
 if(!Number.isInteger(i.fx_cop)||i.fx_cop<=0||i.fx_cop>100000||[i.input_tokens,i.output_tokens,i.cache_tokens??0].some(n=>!Number.isSafeInteger(n)||n<0||n>10000000))throw Error('AI004_ESTIMATE_INVALID');
 const tax=i.tax_bps??0,safety=i.safety_bps??2000;if([tax,safety].some(n=>!Number.isInteger(n)||n<0||n>10000))throw Error('AI004_ESTIMATE_INVALID');
 const input=rate(i.input_usd_million),output=rate(i.output_usd_million),cache=rate(i.cache_usd_million),extra=rate(i.extra_usd);
 if(input===null||output===null||((i.cache_tokens??0)>0&&cache===null)||extra===null)return{cost_cop:null,status:'unknown',approved:false};
 const usdMillionthsTimesMillion=BigInt(i.input_tokens)*input+BigInt(i.output_tokens)*output+BigInt(i.cache_tokens??0)*(cache??0n)+extra*1000000n;
 const amount=ceil(usdMillionthsTimesMillion*BigInt(i.fx_cop)*100n*BigInt(10000+tax)*BigInt(10000+safety),100000000000000000000n);
 return{cost_cop:cop(amount),status:'hypothetical_documented_rate_not_observed_bill',approved:false};
}
export function aiPlanEnvelope(s:LaunchScenario,credit_cost_cop:string|null,documents:number|null){
 const scenario=launchScenario(s);const complete=documents!==null&&credit_cost_cop!==null&&scenario.unknown_costs.length===0&&scenario.net_contract_cop!==null;
 if(credit_cost_cop!==null&&minor(credit_cost_cop)<=0n)throw Error('AI004_CREDIT_PRICE_INVALID');
 const fiscal=documents===null?null:launchScenario({...s,documents});const net=fiscal?.net_contract_cop==null?null:minor(fiscal.net_contract_cop);const base=fiscal?.known_or_supplied_cost_estimate_cop==null?null:minor(fiscal.known_or_supplied_cost_estimate_cop);const commission=minor(fiscal?.commission_candidate_cop??'0');
 const budget=net===null||base===null?null:net*3000n/10000n-base-commission;
 const max=!complete||budget===null?null:budget<=0n?0n:budget/minor(credit_cost_cop!);
 const targetBudget=net===null||base===null?null:net*2000n/10000n-base-commission;const targetMax=!complete||targetBudget===null?null:targetBudget<=0n?0n:targetBudget/minor(credit_cost_cop!);
 return{...scenario,ai_credit_target_80_math:targetMax===null?null:targetMax.toString(),ai_budget_after_explicit_fiscal_cop:budget===null?null:cop(budget),ai_credit_max_math:max===null?null:max.toString(),ai_credit_recommended:max===null||targetMax===null?null:(targetMax<max*8n/10n?targetMax:max*8n/10n).toString(),ai_credit_approved:null,ai_credit_contracted:null,documents_reserved_in_scenario:documents,credit_cost_cop,credit_prices_approved:false,joint_viability:!complete?'unknown':max===0n?'no_capacity_under_hypothesis':'hypothetical_only',no_price_increase:true};
}
export function aiTopupCandidate(i:{units:number;max_credit_cost_cop:string|null;expiry_policy:string|null;indirect_tax_bps:number;gateway_bps:number;gateway_fixed_cop:string;gateway_tax_bps:number;margin_bps:7000|8000}){
 if(!Number.isSafeInteger(i.units)||i.units<=0||i.units>1000000||[i.indirect_tax_bps,i.gateway_bps,i.gateway_tax_bps].some(n=>!Number.isInteger(n)||n<0||n>10000))throw Error('AI004_TOPUP_INVALID');
 if(i.max_credit_cost_cop===null||i.expiry_policy===null)return{candidate_gross_cop:null,approved:false,purchasable:false,reason:'COST_OR_EXPIRY_UNKNOWN'};
 const cost=minor(i.max_credit_cost_cop)*BigInt(i.units),fixed=ceil(minor(i.gateway_fixed_cop)*BigInt(10000+i.gateway_tax_bps),10000n);
 // Search in cents: contribution uses net tax-exclusive revenue and actual gross gateway base.
 const viable=(gross:bigint)=>{const net=gross*10000n/BigInt(10000+i.indirect_tax_bps),fee=ceil(gross*BigInt(i.gateway_bps)*BigInt(10000+i.gateway_tax_bps),100000000n)+fixed;return net>0n&&(net-cost-fee)*10000n>=net*BigInt(i.margin_bps);};
 let hi=100n;while(!viable(hi)){hi*=2n;if(hi>100000000000n)throw Error('AI004_TOPUP_NO_FINITE_PRICE');}let lo=0n;while(lo<hi){const mid=(lo+hi)/2n;if(viable(mid))hi=mid;else lo=mid+1n;}
 return{candidate_gross_cop:cop(lo),approved:false,purchasable:false,hypothetical:true,expiry_candidate:i.expiry_policy,no_entitlement_override:true};
}
