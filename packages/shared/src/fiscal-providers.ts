/** FE002 contract catalogue. Unknown is not supported, free, or commercially available. */
import {FISCAL_KINDS} from './fiscal.js';
export const FISCAL_PROVIDER_IDS=['simulated','plemsi','dataico','yabi','matias','aliaddo'] as const;
export type FiscalProviderId=typeof FISCAL_PROVIDER_IDS[number];
export const PROVIDER_DOCUMENT_KINDS=[...FISCAL_KINDS,'ajuste_documento_soporte','ajuste_equivalente_pos']as const;
export type ProviderDocumentKind=typeof PROVIDER_DOCUMENT_KINDS[number];
export type CapabilityEvidence='verified_simulated'|'unverified'|'unsupported';
export const providerRequirements=['versioned_official_contract','sandbox_credentials','per_document_acceptance_evidence','unambiguous_lookup_identity','idempotency_and_numbering','authenticated_webhook_contract','XML_PDF_retrieval_contract','document_costs_and_setup_costs','tenant_credential_rotation','commercial_and_fiscal_approval']as const;
export function fiscalProviderProfile(id:string){
 if(!(FISCAL_PROVIDER_IDS as readonly string[]).includes(id))throw Error('FISCAL_PROVIDER_UNKNOWN');
 const simulated=id==='simulated';return{id:id as FiscalProviderId,version:'fe002-contracts-v1',simulated,commercial_available:false,real_emission_enabled:false,selected_primary:id==='plemsi',signature_preference:id==='plemsi'?'mandate_contract_required':null,configuration_environments:['test','production']as const,contract_status:simulated?'local_simulator_verified':'official_contract_required',capabilities:Object.fromEntries(PROVIDER_DOCUMENT_KINDS.map(kind=>[kind,{send:(simulated&&(FISCAL_KINDS as readonly string[]).includes(kind)?'verified_simulated':'unverified')as CapabilityEvidence,lookup:(simulated&&(FISCAL_KINDS as readonly string[]).includes(kind)?'verified_simulated':'unverified')as CapabilityEvidence,local_business_flow:(FISCAL_KINDS as readonly string[]).includes(kind)?'existing_restricted_fe001':'not_enabled_requires_business_and_ledger_mapping'}])),webhook:simulated?'local_HMAC_fixture_only':'unverified',cost:{status:'unknown',currency:null,setup_per_company:null,per_document:null},requirements:simulated?[]:[...providerRequirements]};
}
export const fiscalProviderCatalogue=()=>FISCAL_PROVIDER_IDS.map(fiscalProviderProfile);
