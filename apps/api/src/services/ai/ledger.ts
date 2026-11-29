import { sql } from 'drizzle-orm';
import type { FinancialTx } from '../financial-operation.service.js';
export const AI_RESOURCE = 'ai_credits';
export const budgetScopes = (tenant: string, conversation: string) => ['global', 'tenant:' + tenant, 'conversation:' + conversation];
export async function reserveAIEconomy(tx: FinancialTx, o: any) {
    for (const scope of budgetScopes(o.tenant_id, o.conversation_id)) {
        const [a] = await tx.execute(sql `SELECT * FROM ai001_budget_accounts WHERE scope_key=${scope} AND period_key=${o.period_key} AND starts_at<=clock_timestamp() AND expires_at>clock_timestamp() FOR UPDATE`);
        if (!a || BigInt(String(a.reserved_minor)) + BigInt(String(a.spent_minor)) + BigInt(o.max_cost_minor) > BigInt(String(a.limit_minor)))
            throw Error('AI_BUDGET_EXHAUSTED_OR_UNKNOWN');
        await tx.execute(sql `UPDATE ai001_budget_accounts SET reserved_minor=reserved_minor+${o.max_cost_minor}::numeric WHERE scope_key=${scope} AND period_key=${o.period_key}`);
    }
    const [a] = await tx.execute(sql `SELECT * FROM commercial_resource_accounts WHERE tenant_id=${o.tenant_id}::uuid AND resource=${AI_RESOURCE} AND period_key=${o.period_key} AND starts_at<=clock_timestamp() AND expires_at>clock_timestamp() FOR UPDATE`);
    if (!a || (a.config as any)?.ai001_reviewed !== true || a.budget_minor === null || BigInt(String(a.reserved)) + BigInt(String(a.consumed)) + BigInt(o.credit_units) > BigInt(String(a.hard_limit)) || BigInt(String(a.spent_minor)) + BigInt(o.max_cost_minor) > BigInt(String(a.budget_minor)))
        throw Error('AI_CREDITS_OR_BUDGET_UNAVAILABLE');
    await tx.execute(sql `UPDATE commercial_resource_accounts SET reserved=reserved+${o.credit_units},spent_minor=spent_minor+${o.max_cost_minor}::bigint WHERE tenant_id=${o.tenant_id}::uuid AND resource=${AI_RESOURCE} AND period_key=${o.period_key}`);
    await tx.execute(sql `INSERT INTO commercial_usage(tenant_id,resource,period_key,operation_key,operation_type,units,cost_minor,state) VALUES(${o.tenant_id}::uuid,${AI_RESOURCE},${o.period_key},${o.id},${o.task},${o.credit_units},${o.max_cost_minor}::bigint,'reserved')`);
    await usageEvent(tx, o, 'reserved');
}
async function usageEvent(tx: FinancialTx, o: any, state: string) { await tx.execute(sql `INSERT INTO commercial_usage_events(tenant_id,resource,period_key,operation_key,state) VALUES(${o.tenant_id}::uuid,${AI_RESOURCE},${o.period_key},${o.id},${state})`); }
export async function sendAICredits(tx: FinancialTx, o: any) { await tx.execute(sql `UPDATE commercial_usage SET state='sent' WHERE tenant_id=${o.tenant_id}::uuid AND resource=${AI_RESOURCE} AND period_key=${o.period_key} AND operation_key=${o.id} AND state='reserved'`); await usageEvent(tx, o, 'sent'); }
export async function settleAIEconomy(tx: FinancialTx, o: any, actual: bigint | null) {
    const [u] = await tx.execute(sql `SELECT * FROM commercial_usage WHERE tenant_id=${o.tenant_id}::uuid AND resource=${AI_RESOURCE} AND period_key=${o.period_key} AND operation_key=${o.id} FOR UPDATE`);
    if (!u || ['accepted', 'released'].includes(String(u.state)))
        return;
    if (actual === null && u.state !== 'reserved')
        throw Error('AI_CANNOT_RELEASE_DISPATCHED');
    if (actual !== null && (actual < 0n || actual > BigInt(o.max_cost_minor)))
        throw Error('AI_USAGE_BOUND_EXCEEDED');
    for (const scope of budgetScopes(o.tenant_id, o.conversation_id)) {
        await tx.execute(sql `UPDATE ai001_budget_accounts SET reserved_minor=reserved_minor-${o.max_cost_minor}::numeric,spent_minor=spent_minor+${(actual ?? 0n).toString()}::numeric WHERE scope_key=${scope} AND period_key=${o.period_key}`);
    }
    await tx.execute(sql `UPDATE commercial_resource_accounts SET reserved=reserved-${o.credit_units},consumed=consumed+${actual === null ? 0 : o.credit_units},spent_minor=spent_minor-${o.max_cost_minor}::bigint+${(actual ?? 0n).toString()}::bigint WHERE tenant_id=${o.tenant_id}::uuid AND resource=${AI_RESOURCE} AND period_key=${o.period_key}`);
    await tx.execute(sql `UPDATE commercial_usage SET state=${actual === null ? 'released' : 'accepted'},cost_minor=${(actual ?? 0n).toString()}::bigint WHERE tenant_id=${o.tenant_id}::uuid AND resource=${AI_RESOURCE} AND period_key=${o.period_key} AND operation_key=${o.id}`);
    if (o.legacy_usage_id)
        await tx.execute(sql `UPDATE uso_ia SET status=${actual === null ? 'released' : 'completed'} WHERE tenant_id=${o.tenant_id}::uuid AND id=${o.legacy_usage_id}::uuid`);
    await usageEvent(tx, o, actual === null ? 'released' : 'accepted');
}
