import type{FiscalDocument,FiscalProvider,FiscalResult}from'./contracts.js';import{fiscalProviderProfile,FISCAL_KINDS}from'@workspace/shared';
/** Pure local guard: no HTTP/configuration lookup is permitted here. */
export function assertProviderOperation(p:FiscalProvider,d:FiscalDocument,action:'send'|'lookup'|'evidence'){
 const profile=fiscalProviderProfile(p.name);if(p.name!==d.provider||p.simulated!==d.simulated||!p.capabilities.verifiedContract||!profile.simulated||!d.simulated||!(FISCAL_KINDS as readonly string[]).includes(d.kind)||!p.capabilities[action])throw Error('FISCAL_PROVIDER_CAPABILITY_UNVERIFIED');
}
/** Discard provider extras; never persist arbitrary bodies, secrets or evidence URLs. */
export function safeFiscalResult(result:unknown):FiscalResult{
 if(!result||typeof result!=='object'||Array.isArray(result))throw Error('FISCAL_RESULT_INVALID');const r=result as Record<string,any>;const outcomes=['accepted','rejected','pending','unknown','transport_error','authentication_error','configuration_error','validation_error'];
 if(!outcomes.includes(r.outcome)||!['provider','identity','payload_hash'].every(k=>typeof r[k]==='string'&&r[k].length>0&&r[k].length<=256)||r.reference!==undefined&&(typeof r.reference!=='string'||r.reference.length>250))throw Error('FISCAL_RESULT_INVALID');
 const clean:FiscalResult={outcome:r.outcome,provider:r.provider,identity:r.identity,payload_hash:r.payload_hash};if(r.reference!==undefined)clean.reference=r.reference;
 if(r.identifiers!==undefined){if(!r.identifiers||typeof r.identifiers!=='object'||Array.isArray(r.identifiers)||Object.entries(r.identifiers).some(([k,v])=>!['CUFE','CUDE','CUDS','CUNE'].includes(k)||typeof v!=='string'||v.length>256))throw Error('FISCAL_IDENTIFIERS_INVALID');clean.identifiers={...r.identifiers};}
 if(r.proof!==undefined){const p=r.proof;if(!p||typeof p!=='object'||typeof p.verified!=='boolean'||typeof p.simulated!=='boolean'||typeof p.receipt!=='string'||p.receipt.length>250)throw Error('FISCAL_PROOF_INVALID');clean.proof={verified:p.verified,simulated:p.simulated,receipt:p.receipt};}return clean;
}
