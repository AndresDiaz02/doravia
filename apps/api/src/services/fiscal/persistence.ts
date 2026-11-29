import { sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { fiscalTransitionAllowed, type FiscalState } from '@workspace/shared';
import type { FinancialTx } from '../financial-operation.service.js';
import type { FiscalDocument } from './contracts.js';
import { hashIdempotencyPayload } from '../idempotency.service.js';
export const payloadHash = (value: unknown) => hashIdempotencyPayload(JSON.parse(JSON.stringify(value)));
export async function fiscalEvent(tx: FinancialTx, doc: FiscalDocument, event: string, metadata: Record<string, unknown> = {}) { await tx.execute(sql `INSERT INTO fe001_events(tenant_id,document_id,event,state,metadata) VALUES(${doc.tenant_id}::uuid,${doc.id}::uuid,${event},${doc.state},${JSON.stringify(metadata)}::jsonb)`); }
export async function fiscalState(tx: FinancialTx, doc: FiscalDocument, state: FiscalState, code: string | null = null) {
    if (!fiscalTransitionAllowed(doc.state, state))
        throw Error('INVALID_FISCAL_TRANSITION');
    await tx.execute(sql `UPDATE fe001_documents SET state=${state},error_code=${code},updated_at=clock_timestamp() WHERE tenant_id=${doc.tenant_id}::uuid AND id=${doc.id}::uuid`);
    doc.state = state;
    doc.error_code = code;
    await fiscalEvent(tx, doc, 'state_transition', { to: state, error_code: code });
}
export async function fiscalJob(tx: FinancialTx, doc: FiscalDocument, action: 'send' | 'reconcile' | 'effects', delay = 0) { await tx.execute(sql `INSERT INTO fe001_jobs(tenant_id,document_id,action,available_at) VALUES(${doc.tenant_id}::uuid,${doc.id}::uuid,${action},clock_timestamp()+${delay}*interval '1 second') ON CONFLICT(tenant_id,document_id,action) DO UPDATE SET state=CASE WHEN fe001_jobs.attempts<fe001_jobs.max_attempts THEN 'ready' ELSE 'manual' END,available_at=clock_timestamp()+${delay}*interval '1 second',lease_token=NULL,lease_until=NULL`); await tx.execute(sql `UPDATE fe001_documents SET next_attempt_at=clock_timestamp()+${delay}*interval '1 second' WHERE tenant_id=${doc.tenant_id}::uuid AND id=${doc.id}::uuid`); }
export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
