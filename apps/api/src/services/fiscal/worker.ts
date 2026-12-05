import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { randomUUID, createHmac, timingSafeEqual } from 'node:crypto';
import { encrypt, decrypt } from '../encryption.js';
import type { FinancialTx } from '../financial-operation.service.js';
import type { FiscalDocument, FiscalProvider, FiscalResult } from './contracts.js';
import { hasAcceptanceEvidence, retrySeconds } from './contracts.js';
import { fiscalState, fiscalEvent, fiscalJob, sha256, payloadHash } from './persistence.js';
import { fiscalProvider } from './providers.js';
import { fiscalQuotaTransition } from './quota.js';
import { requireFiscalActor, fiscalEntitlement } from './authority.js';
import { requireSyntheticFiscal } from './safety.js';
import { applyFiscalLocalEffects } from './effects.js';
import type { Product } from '../subscription-lifecycle.service.js';
export interface FiscalClaim {
    id: string;
    tenant_id: string;
    document_id: string;
    action: 'send' | 'reconcile' | 'effects';
    attempts: number;
    max_attempts: number;
    lease_token: string;
}
export type FiscalWorkerOptions = {
    provider?: (d: FiscalDocument) => FiscalProvider;
    afterProviderResult?: (d: FiscalDocument, result: FiscalResult) => Promise<void>;
    duringLocalEffects?: () => Promise<void>;
};
async function lockDoc(tx: FinancialTx, tenant: string, id: string) {
    const [d] = await tx.execute(sql `SELECT * FROM fe001_documents WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid FOR UPDATE`);
    if (!d)
        throw Error('FISCAL_DOCUMENT_NOT_OWNED');
    return d as unknown as FiscalDocument;
}
async function leaseValid(tx: FinancialTx, c: FiscalClaim) { const [j] = await tx.execute(sql `SELECT * FROM fe001_jobs WHERE id=${c.id}::uuid AND tenant_id=${c.tenant_id}::uuid AND document_id=${c.document_id}::uuid AND state='leased' AND lease_token=${c.lease_token}::uuid AND lease_until>clock_timestamp() FOR UPDATE`); return j; }
export async function claimFiscalJob(worker: string, tenant?: string): Promise<FiscalClaim | null> {
    const token = randomUUID();
    try {
        return await db.transaction(async (tx) => { const [j] = await tx.execute(sql `UPDATE fe001_jobs SET state='leased',attempts=attempts+1,lease_token=${token}::uuid,lease_until=clock_timestamp()+interval '120 seconds',worker=${worker.slice(0, 100)} WHERE id=(SELECT j.id FROM fe001_jobs j WHERE j.state='ready' AND j.attempts<j.max_attempts AND j.available_at<=clock_timestamp() AND (${tenant ?? null}::uuid IS NULL OR j.tenant_id=${tenant ?? null}::uuid) AND NOT EXISTS(SELECT 1 FROM fe001_jobs x WHERE x.tenant_id=j.tenant_id AND x.document_id=j.document_id AND x.state='leased') ORDER BY j.available_at,j.created_at,j.id FOR UPDATE OF j SKIP LOCKED LIMIT 1) RETURNING *`); return j as unknown as FiscalClaim ?? null; });
    }
    catch (error) {
        if ((error as any).cause?.code === '23505' || (error as any).code === '23505')
            return null;
        throw error;
    }
}
async function finishJob(tx: FinancialTx, c: FiscalClaim, state: 'done' | 'manual' = 'done', error: string | null = null) { await tx.execute(sql `UPDATE fe001_jobs SET state=${state},last_error=${error},lease_token=NULL,lease_until=NULL WHERE id=${c.id}::uuid AND tenant_id=${c.tenant_id}::uuid AND lease_token=${c.lease_token}::uuid`); }
export async function recoverExpiredFiscalLeases(tenant?: string, providerOf = fiscalProvider) {
    const expired = await db.execute(sql `SELECT id,tenant_id,document_id,action FROM fe001_jobs WHERE state='leased' AND lease_until<=clock_timestamp() AND (${tenant ?? null}::uuid IS NULL OR tenant_id=${tenant ?? null}::uuid) ORDER BY lease_until LIMIT 50`);
    let count = 0;
    for (const old of expired)
        await db.transaction(async (tx) => {
            const d = await lockDoc(tx, String(old.tenant_id), String(old.document_id));
            const [j] = await tx.execute(sql `SELECT * FROM fe001_jobs WHERE id=${String(old.id)}::uuid AND state='leased' AND lease_until<=clock_timestamp() FOR UPDATE`);
            if (!j)
                return;
            const c = j as unknown as FiscalClaim;
            await finishJob(tx, c);
            await fiscalEvent(tx, d, 'lease_expired', { action: c.action, attempt: c.attempts });
            if (d.fiscal_status === 'accepted') {
                if (c.action === 'effects' && c.attempts >= c.max_attempts) {
                    if (d.state === 'effects_pending')
                        await fiscalState(tx, d, 'manual_review', 'LOCAL_EFFECT_ATTEMPTS_EXHAUSTED');
                    return;
                }
                if (d.state === 'accepted')
                    await fiscalState(tx, d, 'effects_pending');
                if (d.state === 'effects_pending') {
                    await fiscalJob(tx, d, 'effects');
                }
                return;
            }
            if (d.state === 'completed' || d.state === 'rejected' || d.state === 'cancelled_before_send')
                return;
            if (c.action === 'send' && d.state === 'queued') {
                if (c.attempts < c.max_attempts)
                    await fiscalJob(tx, d, 'send');
                else
                    await fiscalState(tx, d, 'manual_review', 'PRE_SEND_ATTEMPTS_EXHAUSTED');
                return;
            }
            if (d.state === 'sending' || d.state === 'confirmation_pending')
                await fiscalState(tx, d, 'unknown', 'EXPIRED_SEND_OR_QUERY_LEASE');
            if (c.action === 'reconcile' && c.attempts >= c.max_attempts) {
                await fiscalState(tx, d, 'manual_review', 'CONFIRMATION_ATTEMPTS_EXHAUSTED');
                await tx.execute(sql `UPDATE fe001_jobs SET state='manual',last_error='CONFIRMATION_ATTEMPTS_EXHAUSTED' WHERE id=${c.id}::uuid AND tenant_id=${c.tenant_id}::uuid`);
                return;
            }
            if (providerOf(d).capabilities.lookup) {
                if (d.state === 'unknown')
                    await fiscalState(tx, d, 'confirmation_pending');
                await fiscalJob(tx, d, 'reconcile');
            }
            else
                await fiscalState(tx, d, 'manual_review', 'SAFE_LOOKUP_UNVERIFIED');
            count++;
        });
    return count;
}
function safeResult(d: FiscalDocument, r: FiscalResult): FiscalResult { return { outcome: r.outcome, provider: r.provider, identity: r.identity, payload_hash: r.payload_hash, ...(r.reference ? { reference: r.reference.slice(0, 250) } : {}), ...(r.identifiers ? { identifiers: Object.fromEntries(Object.entries(r.identifiers).filter(([k, v]) => ['CUFE', 'CUDE', 'CUDS', 'CUNE'].includes(k) && typeof v === 'string').map(([k, v]) => [k, String(v).slice(0, 256)])) } : {}), ...(r.proof ? { proof: { verified: r.proof.verified === true, simulated: r.proof.simulated === true, receipt: String(r.proof.receipt ?? '').slice(0, 250) } } : {}) }; }
async function saveEvidence(tx: FinancialTx, d: FiscalDocument, key: string, type: string, content: string) {
    if (Buffer.byteLength(content) > 1024 * 1024)
        throw Error('FISCAL_EVIDENCE_SIZE_REVIEW_REQUIRED');
    const digest = sha256(content);
    const [old] = await tx.execute(sql `SELECT sha256 FROM fe001_evidence WHERE tenant_id=${d.tenant_id}::uuid AND document_id=${d.id}::uuid AND source_key=${key}`);
    if (old) {
        if (old.sha256 !== digest)
            throw Error('FISCAL_EVIDENCE_CONFLICT');
        return;
    }
    await tx.execute(sql `INSERT INTO fe001_evidence(tenant_id,document_id,source_key,content_type,content_encrypted,sha256,simulated) VALUES(${d.tenant_id}::uuid,${d.id}::uuid,${key},${type},${encrypt(content)},${digest},${d.simulated})`);
}
async function applyObservation(tx: FinancialTx, d: FiscalDocument, result: FiscalResult, provider: FiscalProvider, source: string) {
    const r = safeResult(d, result);
    if (r.provider !== d.provider || r.identity !== d.id || r.payload_hash !== d.payload_hash)
        throw Error('FISCAL_CONFIRMATION_IDENTITY_MISMATCH');
    await saveEvidence(tx, d, source, 'application/json', JSON.stringify(r));
    if (d.fiscal_status !== 'unconfirmed') {
        await fiscalEvent(tx, d, 'duplicate_or_out_of_order_confirmation', { source, outcome: r.outcome });
        return;
    }
    await tx.execute(sql `UPDATE fe001_documents SET normalized_result=${JSON.stringify(r)}::jsonb WHERE tenant_id=${d.tenant_id}::uuid AND id=${d.id}::uuid`);
    if (r.outcome === 'accepted' && hasAcceptanceEvidence(d, r) && provider.capabilities.verifiedContract && provider.simulated === d.simulated) {
        if (d.state === 'manual_review')
            await fiscalState(tx, d, 'confirmation_pending');
        await tx.execute(sql `UPDATE fe001_documents SET fiscal_status='accepted',external_reference=${r.reference!},normalized_result=${JSON.stringify(r)}::jsonb WHERE tenant_id=${d.tenant_id}::uuid AND id=${d.id}::uuid`);
        d.fiscal_status = 'accepted';
        d.external_reference = r.reference!;
        d.normalized_result = r;
        await fiscalState(tx, d, 'accepted');
        await fiscalQuotaTransition(tx, d, 'accepted');
        await fiscalState(tx, d, 'effects_pending');
        if (d.local_policy === 'restricted') {
            await fiscalState(tx, d, 'manual_review', 'DOCUMENT_LOCAL_POLICY_REVIEW_REQUIRED');
        }
        else
            await fiscalJob(tx, d, 'effects');
        return;
    }
    if (r.outcome === 'rejected' && r.proof?.verified && r.proof.simulated === d.simulated && r.reference && provider.capabilities.verifiedContract) {
        if (d.state === 'manual_review')
            await fiscalState(tx, d, 'confirmation_pending');
        await tx.execute(sql `UPDATE fe001_documents SET fiscal_status='rejected',external_reference=${r.reference},normalized_result=${JSON.stringify(r)}::jsonb WHERE tenant_id=${d.tenant_id}::uuid AND id=${d.id}::uuid`);
        d.fiscal_status = 'rejected';
        await fiscalState(tx, d, 'rejected');
        await fiscalQuotaTransition(tx, d, 'rejected');
        await tx.execute(sql `UPDATE fe001_stock_holds SET state='released' WHERE tenant_id=${d.tenant_id}::uuid AND document_id=${d.id}::uuid AND state='held'`);
        return;
    }
    if (['authentication_error', 'configuration_error', 'validation_error'].includes(r.outcome)) {
        await fiscalState(tx, d, 'manual_review', 'PROVIDER_' + r.outcome.toUpperCase());
        return;
    }
    if (d.state === 'sending')
        await fiscalState(tx, d, r.outcome === 'pending' ? 'confirmation_pending' : 'unknown', 'PROVIDER_CONFIRMATION_UNPROVEN');
    if (d.state === 'unknown' && provider.capabilities.lookup)
        await fiscalState(tx, d, 'confirmation_pending');
    if (!provider.capabilities.lookup)
        await fiscalState(tx, d, 'manual_review', 'SAFE_LOOKUP_UNVERIFIED');
    else
        await fiscalJob(tx, d, 'reconcile', retrySeconds(1));
}
export async function processFiscalClaim(c: FiscalClaim, options: FiscalWorkerOptions = {}) {
    const providerOf = options.provider ?? fiscalProvider;
    let d: FiscalDocument | null = null;
    try {
        d = await db.transaction(async (tx) => {
            const doc = await lockDoc(tx, c.tenant_id, c.document_id);
            if (!await leaseValid(tx, c))
                return null;
            if (c.action === 'send') {
                if (doc.send_started_at)
                    throw Error('RECONCILE_NEVER_RESEND');
                if (doc.state !== 'queued') {
                    await finishJob(tx, c);
                    return null;
                }
                await requireFiscalActor(tx, doc.tenant_id, doc.actor_id,doc.kind);
                await fiscalEntitlement(tx, doc.tenant_id, doc.product as Product);
                const provider = providerOf(doc);
                if (!provider.capabilities.send || !provider.capabilities.verifiedContract || provider.simulated !== doc.simulated || provider.name !== doc.provider)
                    throw Error('PROVIDER_CONTRACT_REQUIRED');
                await provider.validateConfiguration(doc);
                await tx.execute(sql `UPDATE fe001_documents SET send_started_at=clock_timestamp() WHERE id=${doc.id}::uuid AND tenant_id=${doc.tenant_id}::uuid`);
                await fiscalState(tx, doc, 'sending');
                await fiscalQuotaTransition(tx, doc, 'sent');
            }
            if (c.action === 'reconcile' && doc.fiscal_status !== 'unconfirmed') {
                await finishJob(tx, c);
                return null;
            }
            if (c.action === 'effects' && doc.fiscal_status !== 'accepted') {
                await finishJob(tx, c, 'manual', 'FISCAL_ACCEPTANCE_REQUIRED');
                return null;
            }
            await fiscalEvent(tx, doc, 'worker_attempt', { action: c.action, attempt: c.attempts });
            return doc;
        });
    }
    catch {
        return db.transaction(async (tx) => {
            const doc = await lockDoc(tx, c.tenant_id, c.document_id);
            if (await leaseValid(tx, c)) {
                await fiscalState(tx, doc, 'manual_review', 'AUTHORIZATION_OR_CONFIGURATION_REVIEW');
                await finishJob(tx, c, 'manual', 'AUTHORIZATION_OR_CONFIGURATION_REVIEW');
            }
            return false;
        });
    }
    if (!d)
        return false;
    const provider = providerOf(d);
    if (c.action === 'effects') {
        try {
            const recoveredEvidence = provider.capabilities.evidence ? await provider.evidence(d) : [];
            return await db.transaction(async (tx) => {
                const doc = await lockDoc(tx, c.tenant_id, c.document_id);
                if (!await leaseValid(tx, c))
                    return false;
                if (doc.state === 'manual_review')
                    await fiscalState(tx, doc, 'effects_pending');
                for (const e of recoveredEvidence)
                    await saveEvidence(tx, doc, e.source_key, e.type, e.content);
                const result = await applyFiscalLocalEffects(tx, doc);
                if (options.duringLocalEffects)
                    await options.duringLocalEffects();
                if (!await leaseValid(tx, c))
                    throw Error('LOCAL_EFFECT_LEASE_EXPIRED');
                await fiscalState(tx, doc, 'completed');
                await finishJob(tx, c);
                return result;
            });
        }
        catch {
            return db.transaction(async (tx) => {
                const doc = await lockDoc(tx, c.tenant_id, c.document_id);
                if (!await leaseValid(tx, c))
                    return false;
                if (c.attempts >= c.max_attempts) {
                    await fiscalState(tx, doc, 'manual_review', 'LOCAL_EFFECT_ATTEMPTS_EXHAUSTED');
                    await finishJob(tx, c, 'manual', 'LOCAL_EFFECTS_PENDING');
                }
                else {
                    await finishJob(tx, c);
                    await fiscalJob(tx, doc, 'effects', retrySeconds(c.attempts));
                    await tx.execute(sql `UPDATE fe001_documents SET error_code='LOCAL_EFFECTS_PENDING' WHERE tenant_id=${doc.tenant_id}::uuid AND id=${doc.id}::uuid`);
                    await fiscalEvent(tx, doc, 'local_effects_rolled_back', { attempt: c.attempts });
                }
                return false;
            });
        }
    }
    let result: FiscalResult;
    // No PostgreSQL transaction is open during send/lookup/evidence retrieval.
    try {
        if (c.action === 'reconcile') {
            if (!provider.capabilities.lookup)
                throw Error('LOOKUP_UNVERIFIED');
            result = await provider.lookup(d);
        }
        else
            result = await provider.send(d, await provider.prepare(d, JSON.parse(decrypt(d.payload_encrypted))));
    }
    catch {
        result = { outcome: 'transport_error', provider: d.provider, identity: d.id, payload_hash: d.payload_hash };
    }
    // A test hook models actual process death: the lease stays durable, no cleanup.
    if (options.afterProviderResult)
        await options.afterProviderResult(d, result);
    let evidence: {
        type: string;
        content: string;
        source_key: string;
    }[] = [];
    if (result.outcome === 'accepted' && hasAcceptanceEvidence(d, result) && provider.capabilities.evidence) {
        try {
            evidence = await provider.evidence(d);
        }
        catch { /* receipt remains durable; evidence recovery is explicitly reported */ }
    }
    return db.transaction(async (tx) => {
        const doc = await lockDoc(tx, c.tenant_id, c.document_id);
        if (!await leaseValid(tx, c)) {
            if (result.identity === doc.id && result.provider === doc.provider && result.payload_hash === doc.payload_hash)
                await saveEvidence(tx, doc, 'STALE:' + c.id + ':' + c.attempts, 'application/json', JSON.stringify(safeResult(doc, result)));
            await fiscalEvent(tx, doc, 'stale_worker_result', { action: c.action, outcome: result.outcome });
            return false;
        }
        await applyObservation(tx, doc, result, provider, 'worker:' + c.id + ':' + c.attempts);
        for (const e of evidence)
            await saveEvidence(tx, doc, e.source_key, e.type, e.content);
        await finishJob(tx, c);
        if (doc.state === 'confirmation_pending' && c.action === 'reconcile') {
            if (c.attempts >= c.max_attempts) {
                await fiscalState(tx, doc, 'manual_review', 'CONFIRMATION_ATTEMPTS_EXHAUSTED');
                await tx.execute(sql `UPDATE fe001_jobs SET state='manual' WHERE id=${c.id}::uuid`);
            }
            else
                await fiscalJob(tx, doc, 'reconcile', retrySeconds(c.attempts));
        }
        return doc;
    });
}
export async function runFiscalWorkerBatch(tenant?: string, limit = 20, options: FiscalWorkerOptions = {}) {
    await recoverExpiredFiscalLeases(tenant, options.provider ?? fiscalProvider);
    let count = 0;
    for (let i = 0; i < Math.min(Math.max(0, limit), 50); i++) {
        const c = await claimFiscalJob('fe001-local-worker', tenant);
        if (!c)
            break;
        await processFiscalClaim(c, options);
        count++;
    }
    return { processed: count };
}
/** Explicit simulator-only webhook contract. This is NOT a Plemsi signature. */
export async function ingestSimulatedFiscalEvent(tenant: string, id: string, eventId: string, result: FiscalResult, signature: string, secret: string) {
    requireSyntheticFiscal();
    if (secret.length < 32 || !eventId || eventId.length > 150)
        throw Error('SIMULATED_WEBHOOK_AUTH_REQUIRED');
    const expected = createHmac('sha256', secret).update(JSON.stringify({ eventId, result })).digest('hex');
    if (!/^[a-f0-9]{64}$/.test(signature) || !timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex')))
        throw Error('SIMULATED_WEBHOOK_AUTH_REQUIRED');
    return db.transaction(async (tx) => {
        const d = await lockDoc(tx, tenant, id);
        const provider = fiscalProvider(d);
        if (!d.simulated)
            throw Error('REAL_WEBHOOK_DISABLED');
        const [sent] = await tx.execute(sql `SELECT state FROM commercial_usage WHERE tenant_id=${tenant}::uuid AND operation_key=${id} AND resource=${d.quota_resource} AND period_key=${d.quota_period}`);
        if (!sent || sent.state === 'reserved' || sent.state === 'released')
            throw Error('SIMULATED_DOCUMENT_NOT_SENT');
        await applyObservation(tx, d, result, provider, 'SIM-WEBHOOK:' + eventId);
        return { state: d.state, simulated: true };
    });
}
