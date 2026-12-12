import{externalRevision,externalProviderFor,minimizeExternalContext}from'./external-policy.js';
import { aiRetrySeconds } from './contracts.js';
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { decrypt, encrypt } from '../encryption.js';
import { authorizeAI, assertAIContextStamp } from './authorization.js';
import { sendAICredits, settleAIEconomy } from './ledger.js';
import { aiCostMinor, type AITariff } from './economics.js';
import { aiEvent } from './gateway.js';
import { validateAIOutput } from './privacy.js';
import { SimulatedAIProvider } from './providers.js';
import type { AIProvider, AIProviderResult, AITask } from './contracts.js';
import type { Product } from '../subscription-lifecycle.service.js';
import { runAITool } from './tools.js';
import { requireSyntheticAI } from './registry.js';
import { payloadHash } from '../fiscal/persistence.js';
import { positiveInt, exactObject } from './contracts.js';
export type AIWorkerOptions = {
    provider?: AIProvider;
    afterProviderResult?: (result: AIProviderResult) => Promise<void>;
    beforeDispatch?: () => Promise<void>;
};
export async function processAI(tenant: string, id: string, options: AIWorkerOptions = {}) {
    requireSyntheticAI();
    const[identity]=await db.execute(sql`SELECT provider,model_name,task,policy,max_cost_minor,tenant_id FROM ai001_operations WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid`);
    if(!identity)return false;
    const p = options.provider ?? (identity.provider==='simulated'?new SimulatedAIProvider():await externalProviderFor(identity)), lease = randomUUID();
    if (options.beforeDispatch)
        await options.beforeDispatch();
    const op: any = await db.transaction(async (tx) => {
        const [peek] = await tx.execute(sql `SELECT *,lease_until>clock_timestamp() AS lease_current,expires_at>clock_timestamp() AS retention_current FROM ai001_operations WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid`);
        if (!peek)
            return null;
        let allowed: any = null;
        try {
            allowed = await authorizeAI(tx, tenant, String(peek.user_id), peek.product as Product, peek.task as AITask);
            assertAIContextStamp(peek.auth_stamp, allowed);
        }
        catch {
            allowed = null;
        }
        const [c] = await tx.execute(sql `SELECT * FROM ai001_control WHERE id=1 FOR UPDATE`);
        const [o] = await tx.execute(sql `SELECT *,lease_until>clock_timestamp() AS lease_current,expires_at>clock_timestamp() AS retention_current FROM ai001_operations WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid FOR UPDATE`);
        if (o?.state !== 'reserved' || o.send_started_at)
            return null;
        let externalAllowed=true;try{if(o.provider!=='simulated'){await externalRevision(tx,tenant,String(o.provider),String(o.model_name),String(o.task),String((o.policy as any).external_revision??''));}}catch{externalAllowed=false;}
        const [tariff] = await tx.execute(sql `SELECT id FROM ai001_tariffs WHERE id=${o.tariff_id}::uuid AND valid_from<=clock_timestamp() AND valid_to>clock_timestamp()`);
        const [windows] = await tx.execute(sql `SELECT count(*)::int n FROM ai001_budget_accounts WHERE period_key=${o.period_key} AND scope_key IN ('global',${'tenant:' + tenant},${'conversation:' + o.conversation_id}) AND starts_at<=clock_timestamp() AND expires_at>clock_timestamp()`);
        const [creditWindow] = await tx.execute(sql `SELECT period_key FROM commercial_resource_accounts WHERE tenant_id=${tenant}::uuid AND resource='ai_credits' AND period_key=${o.period_key} AND starts_at<=clock_timestamp() AND expires_at>clock_timestamp()`);
        if (!allowed || payloadHash(allowed.policy) !== payloadHash(o.policy) || !tariff || Number(windows.n) !== 3 || !creditWindow || (c.config as any).period_key !== o.period_key || !c.enabled || (c.config as any).kill_tasks?.includes(o.task) || (c.config as any).kill_providers?.includes(p.name) || !externalAllowed || p.name!==o.provider || !p.capabilities.verified || p.capabilities.simulated!==(o.provider==='simulated') || (c.config as any).kill_models?.includes(o.model_id) || o.retention_current !== true || o.cancel_requested) {
            await settleAIEconomy(tx, o, null);
            await tx.execute(sql `UPDATE ai001_operations SET state=${o.cancel_requested ? 'cancelled' : 'failed'},actual_cost_minor=0,cost_status='confirmed',error_code='AI_DISPATCH_NOT_AUTHORIZED' WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid`);
            await aiEvent(tx, o, 'not_sent_released');
            return null;
        }
        const [active] = await tx.execute(sql `SELECT count(*)::int total,count(*) FILTER(WHERE tenant_id=${tenant}::uuid)::int tenant_count FROM ai001_operations WHERE state='dispatched' AND lease_until>clock_timestamp()`);
        if (Number(active.total) >= positiveInt((c.config as any).max_concurrency, 100) || Number(active.tenant_count) >= positiveInt(allowed.policy.max_concurrency, 20))
            return null;
        await sendAICredits(tx, o);
        await tx.execute(sql `UPDATE ai001_operations SET state='dispatched',send_started_at=clock_timestamp(),lease_token=${lease}::uuid,lease_until=clock_timestamp()+interval '60 seconds' WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid`);
        if(o.provider!=='simulated'){const r=await externalRevision(tx,tenant,String(o.provider),String(o.model_name),String(o.task),String((o.policy as any).external_revision??''));minimizeExternalContext(JSON.parse(decrypt(String(o.input_encrypted))),JSON.parse(decrypt(String(o.context_encrypted))),r.review.allowed_data);}
        const [prompt] = await tx.execute(sql `SELECT system_text FROM ai001_prompts WHERE task=${o.task} AND version=${o.prompt_version}`);
        return { ...o, system: String(prompt.system_text) };
    });
    if (!op)
        return false;
    const start = process.hrtime.bigint(), abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let result: AIProviderResult;
    try {
        result = await Promise.race([p.generate({ identity: id, tenant, task: op.task as AITask, model: String(op.model_name), system: op.system, untrusted: JSON.parse(decrypt(String(op.input_encrypted))), context: JSON.parse(decrypt(String(op.context_encrypted))), max_output_tokens: 256, signal: abort.signal }), new Promise<never>((_, reject) => { timer = setTimeout(() => { abort.abort(); reject(Error('AI_TIMEOUT')); }, Number((op.policy as any).timeout_ms)); })]);
    }
    catch {
        if (timer)
            clearTimeout(timer);
        await markAIUnknown(tenant, id, lease, 'AI_TRANSPORT_UNKNOWN');
        return false;
    }
    finally {
        if (timer)
            clearTimeout(timer);
    }
    if(op.provider!=='simulated'){await db.execute(sql`UPDATE ai001_operations SET result_encrypted=${encrypt(JSON.stringify({unverified_provider_result:result}))} WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid AND state='dispatched' AND lease_token=${lease}::uuid`);}
    if (options.afterProviderResult)
        await options.afterProviderResult(result);
    try {
        validateAIOutput(result);
        if(op.provider!=='simulated'&&result.actual_model!==op.model_name)throw Error('AI004_MODEL_IDENTITY_REVIEW_REQUIRED');
        const references = [];
        if (result.tool_calls?.length) {
            if (!p.capabilities.tools)
                throw Error('AI_PROVIDER_TOOL_CAPABILITY_UNVERIFIED');
            for (const t of result.tool_calls) {
                if (references.length >= 2)
                    throw Error('AI_TOOL_LOOP_LIMIT');
                references.push(await runAITool(tenant, String(op.user_id), op.product as Product, t.name, t.arguments));
            }
        }
        if (result.usage && references.length)
            result.usage = { ...result.usage, tool_units: result.usage.tool_units + references.length };
        return await commitAIResult(tenant, id, result, lease, Number((process.hrtime.bigint() - start) / 1000000n), references);
    }
    catch {
        await markAIUnknown(tenant, id, lease, 'AI_OUTPUT_OR_COST_REVIEW_REQUIRED');
        return false;
    }
}
async function markAIUnknown(tenant: string, id: string, lease: string, code: string) {
    await db.transaction(async (tx) => {
        await tx.execute(sql `SELECT id FROM ai001_control WHERE id=1 FOR UPDATE`);
        const [o] = await tx.execute(sql `SELECT *,lease_until>clock_timestamp() AS lease_current,expires_at>clock_timestamp() AS retention_current FROM ai001_operations WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid FOR UPDATE`);
        if (o?.state !== 'dispatched' || o.lease_token !== lease)
            return;
        await tx.execute(sql `UPDATE ai001_operations SET state='unknown',cost_status='unknown',error_code=${code},lease_token=NULL,lease_until=NULL WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid`);
        await aiEvent(tx, o, 'result_unknown_reservations_held', { code });
    });
}
export async function commitAIResult(tenant: string, id: string, result: AIProviderResult, lease?: string, duration = 0, references: unknown[] = []) {
    validateAIOutput(result);
    if (result.tool_calls?.length && references.length !== result.tool_calls.length)
        throw Error('AI_TOOL_RECOVERY_REQUIRES_REVIEW');
    return db.transaction(async (tx) => {
        await tx.execute(sql `SELECT id FROM ai001_control WHERE id=1 FOR UPDATE`);
        const [o] = await tx.execute(sql `SELECT *,lease_until>clock_timestamp() AS lease_current,expires_at>clock_timestamp() AS retention_current FROM ai001_operations WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid FOR UPDATE`);
        if (!o || o.state === 'succeeded')
            return false;
        if (!['unknown', 'dispatched'].includes(String(o.state)) || lease && (o.lease_token !== lease || o.lease_current !== true))
            return false;
        if(o.provider!=='simulated'&&result.actual_model!==o.model_name)throw Error('AI004_MODEL_IDENTITY_REVIEW_REQUIRED');
        if (result.simulated !== (o.provider==='simulated') || (o.provider==='simulated'?result.reference !== 'SIM-AI-' + id:!result.reference||result.reference.startsWith('SIM-')) || !result.usage)
            throw Error('AI_USAGE_UNKNOWN');
        exactObject(result.usage, ['input_tokens', 'output_tokens', 'cache_read_tokens', 'cache_write_tokens', 'images', 'tool_units']);
        const u = result.usage;
        if (u.input_tokens + u.cache_read_tokens + u.cache_write_tokens > 4096 || u.output_tokens > 256 || u.images > 1 || u.tool_units > 2)
            throw Error('AI_USAGE_BOUND_EXCEEDED');
        const [t] = await tx.execute(sql `SELECT definition FROM ai001_tariffs WHERE id=${o.tariff_id}::uuid`);
        const cost = aiCostMinor(u, t.definition as unknown as AITariff);
        if (cost === null)
            throw Error('AI_COST_UNKNOWN');
        await settleAIEconomy(tx, o, cost);
        const supplied = JSON.parse(decrypt(String(o.context_encrypted)));
        const output = { actual_model:result.actual_model??o.model_name,text: result.text, structured: result.structured ?? null, references: [...supplied, ...references], provenance: o.provider==='simulated'?'simulated_model; server_tools_are_deterministic':'external_model; server_tools_are_deterministic; human_review_required', review_required: true, certified: false };
        await tx.execute(sql `UPDATE ai001_operations SET state='succeeded',actual_cost_minor=${cost.toString()}::numeric,cost_status=${(t.definition as any).knowledge === 'confirmed' ? 'confirmed' : 'estimated'},result_encrypted=${encrypt(JSON.stringify(output))},usage=${JSON.stringify(u)}::jsonb,provider_reference=${result.reference},duration_ms=${duration},error_code=NULL,lease_token=NULL,lease_until=NULL,updated_at=clock_timestamp() WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid`);
        await tx.execute(sql `INSERT INTO ai001_messages(tenant_id,conversation_id,operation_id,role,content_encrypted,expires_at) VALUES(${tenant}::uuid,${o.conversation_id}::uuid,${id}::uuid,'assistant',${encrypt(JSON.stringify(output))},${new Date(String(o.expires_at)).toISOString()}) ON CONFLICT DO NOTHING`);
        await aiEvent(tx, o, 'settled', { provider: o.provider, model: o.model_id, cost_status: (t.definition as any).knowledge });
        return true;
    });
}
export async function recoverAI(tenant: string, id: string) {
    requireSyntheticAI();
    const ready = await db.transaction(async (tx) => {
        await tx.execute(sql `SELECT id FROM ai001_control WHERE id=1 FOR UPDATE`);
        const [o] = await tx.execute(sql `SELECT *,lease_until>clock_timestamp() AS lease_current,next_recovery_at>clock_timestamp() AS backoff_active FROM ai001_operations WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid FOR UPDATE`);
        if (!o)
            return false;
        if (o.state === 'dispatched' && o.lease_current !== true) {
            await tx.execute(sql `UPDATE ai001_operations SET state='unknown',cost_status='unknown',error_code='AI_LEASE_EXPIRED',lease_token=NULL,lease_until=NULL WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid`);
            o.state = 'unknown';
        }
        if (o.state !== 'unknown' || o.backoff_active)
            return false;
        if (Number(o.recovery_attempts) >= 3) {
            await tx.execute(sql `UPDATE ai001_operations SET error_code='AI_RECONCILIATION_REVIEW_REQUIRED' WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid`);
            return false;
        }
        const delay = aiRetrySeconds(Number(o.recovery_attempts));
        await tx.execute(sql `UPDATE ai001_operations SET recovery_attempts=recovery_attempts+1,next_recovery_at=clock_timestamp()+${delay}*interval '1 second' WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid`);
        await aiEvent(tx, o, 'lookup_attempt', { attempt: Number(o.recovery_attempts) + 1 });
        return true;
    });
    if (!ready)
        return false;
    const[identity]=await db.execute(sql`SELECT provider FROM ai001_operations WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid`);if(identity?.provider!=='simulated'){const[saved]=await db.execute(sql`SELECT result_encrypted FROM ai001_operations WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid AND state='unknown'`);if(saved?.result_encrypted){try{const recovered=JSON.parse(decrypt(String(saved.result_encrypted))).unverified_provider_result;if(recovered)return await commitAIResult(tenant,id,recovered);}catch{/* retain reserves and manual review; never retry generation */}}await db.execute(sql`UPDATE ai001_operations SET error_code='AI004_PROVIDER_LOOKUP_UNVERIFIED_MANUAL_REVIEW' WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid AND state='unknown'`);return false;}
    const r = await new SimulatedAIProvider().lookup(id, tenant);
    if (!r)
        return false;
    try {
        return await commitAIResult(tenant, id, r);
    }
    catch {
        return false;
    }
}
export async function cancelAI(tenant: string, actor: string, id: string) {
    return db.transaction(async (tx) => {
        const [peek] = await tx.execute(sql `SELECT *,lease_until>clock_timestamp() AS lease_current,expires_at>clock_timestamp() AS retention_current FROM ai001_operations WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid AND user_id=${actor}::uuid`);
        if (!peek)
            throw Error('AI_OPERATION_NOT_OWNED');
        await authorizeAI(tx, tenant, actor, peek.product as Product, peek.task as AITask);
        await tx.execute(sql `SELECT id FROM ai001_control WHERE id=1 FOR UPDATE`);
        const [o] = await tx.execute(sql `SELECT *,lease_until>clock_timestamp() AS lease_current,expires_at>clock_timestamp() AS retention_current FROM ai001_operations WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid FOR UPDATE`);
        if (o.state === 'reserved') {
            await settleAIEconomy(tx, o, null);
            await tx.execute(sql `UPDATE ai001_operations SET state='cancelled',actual_cost_minor=0,cost_status='confirmed',cancel_requested=true WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid`);
        }
        else if (o.state === 'dispatched')
            await tx.execute(sql `UPDATE ai001_operations SET cancel_requested=true WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid`);
        await aiEvent(tx, o, 'cancellation_requested', { sent: !!o.send_started_at });
        return { state: o.state === 'reserved' ? 'cancelled' : o.state, release_guaranteed: !o.send_started_at };
    });
}
