import { financialOperation } from '../financial-operation.service.js';
import { randomUUID } from 'node:crypto';
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { decrypt, encrypt } from '../encryption.js';
import type { FiscalDocument } from './contracts.js';
import { fiscalPublicLabel, type FiscalState } from '@workspace/shared';
import { fiscalState, fiscalEvent, fiscalJob, sha256 } from './persistence.js';
import { fiscalQuotaTransition } from './quota.js';
import { requireFiscalActor } from './authority.js';
import { fiscalProvider } from './providers.js';
import { recoverExpiredFiscalLeases } from './worker.js';
export function publicFiscalDocument(d: Record<string, any>) { return { id: d.id, product: d.product, kind: d.kind, business_type: d.business_type, business_id: d.business_id, prefix: d.prefix, number: d.number, state: d.state, fiscal_status: d.fiscal_status, label: fiscalPublicLabel(d.state as FiscalState, Boolean(d.simulated)), simulated: d.simulated, error_code: d.error_code, provider: d.provider, external_reference: d.external_reference, local_effects_pending: d.fiscal_status === 'accepted' && d.state !== 'completed', created_at: d.created_at, updated_at: d.updated_at }; }
export async function listFiscalDocuments(tenant: string, limit = 50) { const rows = await db.execute(sql `SELECT * FROM fe001_documents WHERE tenant_id=${tenant}::uuid ORDER BY created_at DESC,id DESC LIMIT ${Math.min(100, Math.max(1, limit))}`); return rows.map(publicFiscalDocument); }
export async function fiscalDocumentDetail(tenant: string, id: string) {
    const [d] = await db.execute(sql `SELECT * FROM fe001_documents WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid`);
    if (!d)
        return null;
    const events = await db.execute(sql `SELECT id,event,state,metadata,created_at FROM fe001_events WHERE tenant_id=${tenant}::uuid AND document_id=${id}::uuid ORDER BY id DESC LIMIT 100`);
    const evidence = await db.execute(sql `SELECT id,source_key,content_type,sha256,simulated,created_at FROM fe001_evidence WHERE tenant_id=${tenant}::uuid AND document_id=${id}::uuid ORDER BY created_at,id`);
    const jobs = await db.execute(sql `SELECT action,state,attempts,max_attempts,available_at,last_error FROM fe001_jobs WHERE tenant_id=${tenant}::uuid AND document_id=${id}::uuid ORDER BY created_at`);
    return { ...publicFiscalDocument(d), events, evidence, jobs };
}
export async function fiscalEvidenceContent(tenant: string, id: string, evidence: string) {
    const [r] = await db.execute(sql `SELECT e.* FROM fe001_evidence e JOIN fe001_documents d ON d.id=e.document_id AND d.tenant_id=e.tenant_id WHERE e.tenant_id=${tenant}::uuid AND e.document_id=${id}::uuid AND e.id=${evidence}::uuid`);
    if (!r)
        return null;
    const content = decrypt(String(r.content_encrypted));
    if (sha256(content) !== r.sha256)
        throw Error('EVIDENCE_DIGEST_MISMATCH');
    return { type: String(r.content_type), content, simulated: r.simulated };
}
export async function requestFiscalRecovery(tenant: string, id: string, actor: string, reason: string, key: string) {
    if (!key || key.length < 8 || key.length > 200)
        throw Error('FISCAL_INTENT_REQUIRED');
    if (!reason?.trim() || reason.length > 500)
        throw Error('RECOVERY_REASON_REQUIRED');
    await db.transaction(tx => requireFiscalActor(tx, tenant, actor));
    await recoverExpiredFiscalLeases(tenant);
    return financialOperation(tenant, 'fe001.recover', key, { id, actor, reason }, async (tx) => {
        await requireFiscalActor(tx, tenant, actor);
        const [row] = await tx.execute(sql `SELECT * FROM fe001_documents WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid FOR UPDATE`);
        if (!row)
            throw Error('FISCAL_DOCUMENT_NOT_OWNED');
        const d = row as unknown as FiscalDocument;
        await requireFiscalActor(tx,tenant,actor,d.kind);
        if (['completed', 'rejected', 'cancelled_before_send'].includes(d.state))
            return publicFiscalDocument(d);
        const active = await tx.execute(sql `SELECT id FROM fe001_jobs WHERE tenant_id=${tenant}::uuid AND document_id=${id}::uuid AND state='leased' AND lease_until>clock_timestamp() FOR UPDATE`);
        if (active.length)
            throw Error('WORKER_STILL_PROCESSING');
        const action = d.fiscal_status === 'accepted' ? 'effects' : (!d.send_started_at && d.state === 'manual_review' ? 'send' : 'reconcile');
        if (action === 'reconcile' && !fiscalProvider(d).capabilities.lookup) {
            await fiscalEvent(tx, d, 'manual_recovery_lookup_unverified', { actor, reason_hash: sha256(reason) });
            return publicFiscalDocument(d);
        }
        if (action === 'send') {
            for (const state of ['validation_pending', 'prepared', 'queued'] as const)
                await fiscalState(tx, d, state);
        }
        else if (action === 'effects' && d.state === 'manual_review')
            await fiscalState(tx, d, 'effects_pending');
        else if (action === 'reconcile' && ['unknown', 'manual_review'].includes(d.state))
            await fiscalState(tx, d, 'confirmation_pending');
        else if (action === 'reconcile' && !['confirmation_pending'].includes(d.state))
            throw Error('RECOVERY_CANNOT_RESEND');
        await tx.execute(sql `UPDATE fe001_jobs SET attempts=0,state='done',lease_token=NULL,lease_until=NULL WHERE tenant_id=${tenant}::uuid AND document_id=${id}::uuid AND action=${action}`);
        await fiscalJob(tx, d, action);
        const audit = JSON.stringify({ actor, reason });
        await tx.execute(sql `INSERT INTO fe001_evidence(tenant_id,document_id,source_key,content_type,content_encrypted,sha256,simulated) VALUES(${tenant}::uuid,${id}::uuid,${'LOCAL-RECOVERY:' + randomUUID()},'application/json',${encrypt(audit)},${sha256(audit)},${d.simulated})`);
        await fiscalEvent(tx, d, 'manual_recovery_requested', { actor, action, reason_hash: sha256(reason) });
        return publicFiscalDocument(d);
    });
}
export async function cancelBeforeFiscalSend(tenant: string, id: string, actor: string, key: string) {
    if (!key || key.length < 8 || key.length > 200)
        throw Error('FISCAL_INTENT_REQUIRED');
    return financialOperation(tenant, 'fe001.cancel', key, { id, actor }, async (tx) => {
        await requireFiscalActor(tx, tenant, actor);
        const [row] = await tx.execute(sql `SELECT * FROM fe001_documents WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid FOR UPDATE`);
        if (!row)
            throw Error('FISCAL_DOCUMENT_NOT_OWNED');
        const d = row as unknown as FiscalDocument;
        await requireFiscalActor(tx,tenant,actor,d.kind);
        if (d.state === 'cancelled_before_send')
            return publicFiscalDocument(d);
        const jobs = await tx.execute(sql `SELECT * FROM fe001_jobs WHERE tenant_id=${tenant}::uuid AND document_id=${id}::uuid FOR UPDATE`);
        if (!['queued', 'prepared'].includes(d.state) || jobs.some(j => j.state === 'leased' || Number(j.attempts) > 0))
            throw Error('CANNOT_CANCEL_POSSIBLY_SENT_DOCUMENT');
        await fiscalQuotaTransition(tx, d, 'released');
        await tx.execute(sql `UPDATE fe001_jobs SET state='done' WHERE tenant_id=${tenant}::uuid AND document_id=${id}::uuid`);
        await fiscalState(tx, d, 'cancelled_before_send');
        await tx.execute(sql `UPDATE fe001_stock_holds SET state='released' WHERE tenant_id=${tenant}::uuid AND document_id=${id}::uuid`);
        await fiscalEvent(tx, d, 'cancelled_before_send', { actor, number_retained: d.number });
        return publicFiscalDocument(d);
    });
}
export async function fiscalOperationsMetrics(tenant?: string) { const states = await db.execute(sql `SELECT provider,simulated,state,count(*)::int count,min(created_at) oldest_created_at FROM fe001_documents WHERE (${tenant ?? null}::uuid IS NULL OR tenant_id=${tenant ?? null}::uuid) GROUP BY provider,simulated,state ORDER BY provider,state`); const attempts = await db.execute(sql `SELECT action,state,count(*)::int jobs,coalesce(sum(attempts),0)::int attempts,min(available_at) oldest_available_at FROM fe001_jobs WHERE (${tenant ?? null}::uuid IS NULL OR tenant_id=${tenant ?? null}::uuid) GROUP BY action,state`); const cost = await db.execute(sql `SELECT resource,state,count(*)::int operations,count(*) FILTER(WHERE cost_minor IS NULL)::int unknown_cost_operations,coalesce(sum(cost_minor),0)::text known_cost_minor FROM commercial_usage WHERE resource IN ('factura_electronica','nota_credito','nota_debito','equivalente_pos','documento_soporte','nomina_electronica','ajuste_nomina') AND (${tenant ?? null}::uuid IS NULL OR tenant_id=${tenant ?? null}::uuid) GROUP BY resource,state`); const errors = await db.execute(sql `SELECT provider,simulated,error_code,count(*)::int count FROM fe001_documents WHERE error_code IS NOT NULL AND (${tenant ?? null}::uuid IS NULL OR tenant_id=${tenant ?? null}::uuid) GROUP BY provider,simulated,error_code ORDER BY provider,error_code`); return { states, attempts, cost, errors, as_of: new Date().toISOString(), cost_warning: 'Known subtotal excludes unknown costs; it is not the total provider cost.', load_capacity_measured: false, real_provider_validated: false }; }
