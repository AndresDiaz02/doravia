import { users } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { lockedAccess } from '../session-access.service.js';
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { exactObject, positiveInt, AI_TASKS } from './contracts.js';
import { requireSyntheticAI, ensureAIRegistry } from './registry.js';
import { authorizeAI } from './authorization.js';
import type { Product } from '../subscription-lifecycle.service.js';
export async function aiAvailability(tenant: string, actor: string, product: Product) {
    let reason = 'AI_PLAN_CAPACITY_PENDING', policy: any = null;
    try {
        policy = (await db.transaction(tx => authorizeAI(tx, tenant, actor, product, 'conversation'))).policy;
        reason = 'AI_REAL_MODELS_NOT_VALIDATED';
    }
    catch { }
    const [c] = await db.execute(sql `SELECT enabled,config FROM ai001_control WHERE id=1`);
    const budgets = await db.execute(sql `SELECT period_key,limit_minor::text,reserved_minor::text,spent_minor::text FROM ai001_budget_accounts WHERE scope_key=${'tenant:' + tenant} ORDER BY expires_at DESC LIMIT 12`);
    const accounts = await db.execute(sql `SELECT period_key,hard_limit::text,reserved::text,consumed::text,(hard_limit-reserved-consumed)::text AS available,expires_at>clock_timestamp() AND starts_at<=clock_timestamp() AS usable,expires_at FROM commercial_resource_accounts WHERE tenant_id=${tenant}::uuid AND resource='ai_credits' ORDER BY expires_at DESC LIMIT 12`);
    let synthetic = false;
    try {
        requireSyntheticAI();
        synthetic = true;
    }
    catch { }
    return { available: synthetic && !!policy && c?.enabled === true, commercial_available: false, simulated_only: true, reason, credits: accounts, budgets, period_key: policy?.period_key ?? null, retention_approved: policy?.privacy_reviewed === true };
}
export async function aiMetrics(tenant?: string) {
    const operations = await db.execute(sql `SELECT product,task,model_id,provider,model_name,state,cost_status,count(*)::int requests,count(DISTINCT tenant_id)::int companies,coalesce(sum(credit_units),0)::text credits,count(*) FILTER(WHERE actual_cost_minor IS NULL)::int unknown_cost_requests,coalesce(sum(actual_cost_minor),0)::text known_cost_minor,coalesce(sum((usage->>'input_tokens')::bigint),0)::text input_tokens,coalesce(sum((usage->>'output_tokens')::bigint),0)::text output_tokens,coalesce(sum((usage->>'cache_read_tokens')::bigint),0)::text cache_read_tokens,coalesce(sum((usage->>'cache_write_tokens')::bigint),0)::text cache_write_tokens,coalesce(sum((usage->>'images')::bigint),0)::text images,coalesce(sum((usage->>'tool_units')::bigint),0)::text tool_units,min(duration_ms)::int min_ms,max(duration_ms)::int max_ms FROM ai001_operations WHERE (${tenant ?? null}::uuid IS NULL OR tenant_id=${tenant ?? null}::uuid) GROUP BY product,task,model_id,provider,model_name,state,cost_status`);
    const errors = await db.execute(sql `SELECT model_id,error_code,count(*)::int requests FROM ai001_operations WHERE error_code IS NOT NULL AND (${tenant ?? null}::uuid IS NULL OR tenant_id=${tenant ?? null}::uuid) GROUP BY model_id,error_code`);
    const budgets = await db.execute(sql `SELECT scope_key,period_key,limit_minor::text,reserved_minor::text,spent_minor::text,expires_at FROM ai001_budget_accounts WHERE (${tenant ?? null}::uuid IS NULL OR tenant_id=${tenant ?? null}::uuid) ORDER BY scope_key,period_key LIMIT 100`);
    const denials = await db.execute(sql `SELECT metadata->>'code' AS code,count(*)::int requests FROM ai001_events WHERE event='request_denied' AND (${tenant ?? null}::uuid IS NULL OR tenant_id=${tenant ?? null}::uuid) GROUP BY metadata->>'code'`);
    return { simulated: operations.every(o=>o.provider==='simulated'), commercial_available: false, operations, errors, denials, budgets, cost_warning: 'Subtotal conocido; costos desconocidos no son cero.', contribution_margin: null, margin_reason: 'Faltan ingresos netos y otros costos variables verificados; usar simulador con hipótesis explícitas.', load_capacity_measured: false };
}
export async function configureAIControl(actor: string, body: unknown) {
    exactObject(body, ['enabled', 'max_concurrency', 'global_limit_minor', 'period_key', 'kill_providers', 'kill_tasks', 'kill_models']);
    await ensureAIRegistry();
    if (body.enabled !== undefined && typeof body.enabled !== 'boolean')
        throw Error('AI_CONFIG_INVALID');
    if (body.enabled === true)
        requireSyntheticAI();
    if (body.max_concurrency !== undefined)
        positiveInt(body.max_concurrency, 100);
    if (body.kill_providers !== undefined && (!Array.isArray(body.kill_providers) || body.kill_providers.some(x => !['simulated', 'anthropic', 'openai', 'gemini', 'deepseek', 'mistral'].includes(String(x)))))
        throw Error('AI_CONFIG_INVALID');
    if(body.kill_models!==undefined&&(!Array.isArray(body.kill_models)||body.kill_models.length>100||body.kill_models.some(x=>typeof x!=='string'||x.length>150)))throw Error('AI_CONFIG_INVALID');
    if (body.kill_tasks !== undefined && (!Array.isArray(body.kill_tasks) || body.kill_tasks.some(x => !(AI_TASKS as readonly unknown[]).includes(x))))
        throw Error('AI_CONFIG_INVALID');
    if (body.global_limit_minor !== undefined && !/^\d{1,18}$/.test(String(body.global_limit_minor)))
        throw Error('AI_CONFIG_INVALID');
    if (body.period_key !== undefined && (typeof body.period_key !== 'string' || !/^[a-zA-Z0-9:-]{1,80}$/.test(body.period_key)))
        throw Error('AI_CONFIG_INVALID');
    return db.transaction(async (tx) => {
        const [user] = await tx.select().from(users).where(eq(users.id, actor));
        if (!user)
            throw Error('AI_FOUNDER_REQUIRED');
        const access = await lockedAccess(actor, user.tenant_id, tx);
        if (!(process.env.FUNDADOR_EMAILS ?? '').split(',').map(s => s.trim().toLowerCase()).includes(access.user.email.toLowerCase()))
            throw Error('AI_FOUNDER_REQUIRED');
        const [c] = await tx.execute(sql `SELECT * FROM ai001_control WHERE id=1 FOR UPDATE`);
        const config = { ...(c.config as any), ...Object.fromEntries(Object.entries(body).filter(([k]) => !['enabled', 'global_limit_minor'].includes(k))) };
        if (body.global_limit_minor !== undefined) {
            const changed = await tx.execute(sql `UPDATE ai001_budget_accounts SET limit_minor=${String(body.global_limit_minor)}::numeric WHERE scope_key='global' AND period_key=${config.period_key ?? ''} RETURNING scope_key`);
            if (!changed.length)
                throw Error('AI_GLOBAL_BUDGET_WINDOW_MISSING');
        }
        await tx.execute(sql `UPDATE ai001_control SET enabled=${body.enabled ?? c.enabled},config=${JSON.stringify(config)}::jsonb,updated_at=clock_timestamp() WHERE id=1`);
        await tx.execute(sql `INSERT INTO ai001_events(event,metadata) VALUES('founder_control_changed',${JSON.stringify({ actor, keys: Object.keys(body) })}::jsonb)`);
        return { enabled: body.enabled ?? c.enabled, config, real_providers_enabled: false };
    });
}
