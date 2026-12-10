import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import type { FiscalDocument, FiscalProvider, FiscalResult } from './contracts.js';
import { identifierForKind } from './contracts.js';
import{fiscalProviderProfile}from'@workspace/shared';
import { requireSyntheticFiscal } from './safety.js';
/** No live HTTP method is enabled until FE002 verifies transport, acceptance,
 * lookup identity, evidence URLs/auth and idempotency. Existing Plemsi helpers
 * remain for historical mocked fixtures; their ok flag is not fiscal proof. */
export class UnverifiedFiscalProvider implements FiscalProvider {
    constructor(readonly name:string){fiscalProviderProfile(name);}
    readonly simulated = false;
    readonly capabilities = { send: false, lookup: false, idempotentSend: false, evidence: false, webhook: false, verifiedContract: false };
    async validateConfiguration(_d: FiscalDocument) { throw Error('FE002_PROVIDER_CONTRACT_REQUIRED'); }
    async prepare(_d: FiscalDocument, _p: unknown): Promise<unknown> { throw Error('FE002_PROVIDER_CONTRACT_REQUIRED'); }
    async send(_d: FiscalDocument, _p: unknown): Promise<FiscalResult> { throw Error('FE002_PROVIDER_CONTRACT_REQUIRED'); }
    async lookup(_d: FiscalDocument): Promise<FiscalResult> { throw Error('FE002_LOOKUP_CONTRACT_REQUIRED'); }
    async evidence(_d: FiscalDocument): Promise<{
        type: string;
        content: string;
        source_key: string;
    }[]> { throw Error('FE002_EVIDENCE_CONTRACT_REQUIRED'); }
}
export class PlemsiFiscalProvider extends UnverifiedFiscalProvider{constructor(){super('plemsi');}}
export class SimulatedFiscalProvider implements FiscalProvider {
    readonly name = 'simulated';
    readonly simulated = true;
    readonly capabilities = { send: true, lookup: true, idempotentSend: false, evidence: true, webhook: false, verifiedContract: true };
    constructor(readonly scenario: 'accepted' | 'rejected' | 'pending' | 'transport_loss' | 'http_only' = 'accepted') { }
    async validateConfiguration(d: FiscalDocument) {
        requireSyntheticFiscal();
        if (!d.simulated || d.provider !== this.name)
            throw Error('SIMULATOR_CONTEXT_MISMATCH');
    }
    async prepare(d: FiscalDocument, payload: unknown) { await this.validateConfiguration(d); return payload; }
    async send(d: FiscalDocument, _request: unknown) {
        await this.validateConfiguration(d);
        const reference = 'SIM-REMOTE-' + d.id;
        const result: FiscalResult = { provider: this.name, identity: d.id, payload_hash: d.payload_hash, reference, outcome: this.scenario === 'rejected' ? 'rejected' : this.scenario === 'pending' || this.scenario === 'http_only' ? 'pending' : 'accepted', ...(this.scenario === 'http_only' ? {} : { identifiers: { [identifierForKind[d.kind]]: 'SIM-' + identifierForKind[d.kind] + '-' + d.id }, proof: { verified: true, simulated: true, receipt: 'SIM-RECEIPT-' + d.id } }) };
        // Independent transaction represents an external acceptance surviving worker death.
        await db.transaction(async (tx) => {
            await tx.execute(sql `SELECT pg_advisory_xact_lock(hashtext(${'fe001:sim:' + d.tenant_id + ':' + d.id}))`);
            const [old] = await tx.execute(sql `SELECT * FROM fe001_simulated_remote WHERE tenant_id=${d.tenant_id}::uuid AND document_id=${d.id}::uuid`);
            if (old) {
                if (old.payload_hash !== d.payload_hash)
                    throw Error('REMOTE_IDENTITY_CONTENT_CONFLICT');
                await tx.execute(sql `UPDATE fe001_simulated_remote SET send_calls=send_calls+1 WHERE tenant_id=${d.tenant_id}::uuid AND document_id=${d.id}::uuid`);
                return;
            }
            await tx.execute(sql `INSERT INTO fe001_simulated_remote(tenant_id,document_id,payload_hash,reference,result) VALUES(${d.tenant_id}::uuid,${d.id}::uuid,${d.payload_hash},${reference},${JSON.stringify(result)}::jsonb)`);
        });
        if (this.scenario === 'transport_loss')
            throw Error('SIMULATED_RESPONSE_LOST');
        return result;
    }
    async lookup(d: FiscalDocument) { await this.validateConfiguration(d); const [r] = await db.execute(sql `SELECT result FROM fe001_simulated_remote WHERE tenant_id=${d.tenant_id}::uuid AND document_id=${d.id}::uuid AND payload_hash=${d.payload_hash}`); return r?.result as FiscalResult ?? { outcome: 'unknown', provider: this.name, identity: d.id, payload_hash: d.payload_hash, error_code: 'SIMULATED_NOT_FOUND_NOT_PERMISSION_TO_RESEND' }; }
    async evidence(d: FiscalDocument) { await this.validateConfiguration(d); return [{ type: 'application/xml', content: `<Simulation validFiscalDocument="false" identity="${d.id}" hash="${d.payload_hash}" number="${d.number}"/>`, source_key: 'SIM-XML-' + d.id }]; }
}
export function fiscalProvider(d: FiscalDocument): FiscalProvider { fiscalProviderProfile(d.provider);return d.provider==='simulated'?new SimulatedFiscalProvider():d.provider==='plemsi'?new PlemsiFiscalProvider():new UnverifiedFiscalProvider(d.provider); }
