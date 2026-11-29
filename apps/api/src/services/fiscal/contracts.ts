import type { FiscalKind, FiscalState } from '@workspace/shared';
export type FiscalOutcome = 'accepted' | 'rejected' | 'pending' | 'unknown' | 'transport_error' | 'authentication_error' | 'configuration_error' | 'validation_error';
export interface FiscalResult {
    outcome: FiscalOutcome;
    provider: string;
    identity: string;
    payload_hash: string;
    reference?: string;
    identifiers?: Partial<Record<'CUFE' | 'CUDE' | 'CUDS' | 'CUNE', string>>;
    proof?: {
        verified: boolean;
        simulated: boolean;
        receipt: string;
    };
    error_code?: string;
}
export interface FiscalDocument {
    id: string;
    tenant_id: string;
    product: string;
    kind: FiscalKind;
    business_type: string;
    business_id: string;
    actor_id: string;
    scope_id: string;
    prefix: string;
    number: number;
    request_key: string;
    request_hash: string;
    payload_hash: string;
    payload_encrypted: string;
    provider: string;
    simulated: boolean;
    state: FiscalState;
    send_started_at?: string | null;
    fiscal_status: 'unconfirmed' | 'accepted' | 'rejected';
    external_reference: string | null;
    normalized_result: FiscalResult | null;
    original_document_id: string | null;
    local_policy: string;
    quota_resource: string;
    quota_period: string;
    error_code: string | null;
}
export interface FiscalProvider {
    readonly name: string;
    readonly simulated: boolean;
    readonly capabilities: {
        send: boolean;
        lookup: boolean;
        idempotentSend: boolean;
        evidence: boolean;
        webhook: boolean;
        verifiedContract: boolean;
    };
    validateConfiguration(document: FiscalDocument): Promise<void>;
    prepare(document: FiscalDocument, payload: unknown): Promise<unknown>;
    send(document: FiscalDocument, request: unknown): Promise<FiscalResult>;
    lookup(document: FiscalDocument): Promise<FiscalResult>;
    evidence(document: FiscalDocument): Promise<{
        type: string;
        content: string;
        source_key: string;
    }[]>;
}
export const identifierForKind: Record<FiscalKind, 'CUFE' | 'CUDE' | 'CUDS' | 'CUNE'> = { factura_electronica: 'CUFE', nota_credito: 'CUDE', nota_debito: 'CUDE', equivalente_pos: 'CUDE', documento_soporte: 'CUDS', nomina_electronica: 'CUNE', ajuste_nomina: 'CUNE' };
export function hasAcceptanceEvidence(doc: FiscalDocument, result: FiscalResult) { const id = result.identifiers?.[identifierForKind[doc.kind]]; return result.outcome === 'accepted' && result.provider === doc.provider && result.identity === doc.id && result.payload_hash === doc.payload_hash && Boolean(result.reference && id && result.proof?.verified && result.proof.receipt) && result.proof!.simulated === doc.simulated; }
/** HTTP success is transport metadata, not an established provider fiscal contract. */
export function normalizeUnverifiedPlemsi(status: number, identity: string, hash: string): FiscalResult { return { provider: 'plemsi', identity, payload_hash: hash, outcome: status === 401 || status === 403 ? 'authentication_error' : status >= 500 ? 'transport_error' : status >= 200 && status < 300 ? 'pending' : 'unknown', error_code: 'PLEMSI_ACCEPTANCE_CONTRACT_UNVERIFIED' }; }
export function retrySeconds(attempt: number, random = Math.random()) { return Math.min(3600, Math.ceil(5 * 2 ** Math.min(attempt, 9) * (0.8 + Math.max(0, Math.min(1, random)) * 0.4))); }
