import{db}from'@workspace/db';import{payrollAccess,payrollSynthetic}from'../service.js';import{settlementPreview}from'../reviewed-calculation.js';import{indefiniteIndemnity}from'./rules.js';import{exactObject}from'../../ai/contracts.js';
/** A transparent calculator with reviewed synthetic inputs, never a registered termination or payable. */
export async function reviewedSettlementPreview(t:string,u:string,body:{components:Parameters<typeof settlementPreview>[0];indemnity:Parameters<typeof indefiniteIndemnity>[0]|null}){
 exactObject(body,['components','indemnity']);await db.transaction(tx=>payrollAccess(tx,t,u));payrollSynthetic();const r=settlementPreview(body.components);
 if(body.indemnity!==null)exactObject(body.indemnity,['salary','minimum','service_days','contract_start','termination_date','cause','special_protection_review','review']);
 return{...r,indemnity:body.indemnity===null?null:indefiniteIndemnity(body.indemnity),net_payable:null,approval_enabled:false,source:'Explicit reviewed synthetic calculator inputs; not an employee contract determination',limitations:[...r.limitations,'Indemnity candidate is separate from the known-component subtotal; no tax/deduction/net or protected-status inference.']};
}
