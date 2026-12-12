import{quotaAccount}from'./shared-pool.js';
import { sql } from 'drizzle-orm';
import type { FinancialTx } from '../financial-operation.service.js';
import type { FiscalDocument } from './contracts.js';
/** Uses COM002 accounts/usage/events; no second consumption ledger. Costs stay NULL
 * when unknown. Real quotas/candidate packs are never enabled by this installer. */
export async function reserveFiscalQuota(tx: FinancialTx, tenant: string, resource: string, period: string, key: string, product?:string) {
    const pool=await quotaAccount(tx,tenant,resource,period,product);
    if(pool.mapped&&!product)throw Error('COM004_PRODUCT_CONTEXT_REQUIRED');
    const [a] = await tx.execute(sql `SELECT * FROM commercial_resource_accounts WHERE tenant_id=${tenant}::uuid AND resource=${pool.resource} AND period_key=${pool.period} FOR UPDATE`);
    if (!a || !(a.config as any)?.fe001_reviewed || new Date(String(a.starts_at)) > new Date() || new Date(String(a.expires_at)) <= new Date())
        throw Error('FISCAL_QUOTA_NOT_APPROVED');
    const old = await tx.execute(sql `SELECT * FROM commercial_usage WHERE tenant_id=${tenant}::uuid AND resource=${resource} AND period_key=${period} AND operation_key=${key}`);
    if (old.length)
        return old[0];
    if (BigInt(String(a.reserved)) + BigInt(String(a.consumed)) >= BigInt(String(a.hard_limit)))
        throw Error('FISCAL_QUOTA_EXHAUSTED');
    const config = (a.config as any).operations?.[resource];
    const cost = config?.cost_minor;
    if (cost != null && (!Number.isSafeInteger(cost) || cost < 0))
        throw Error('INVALID_PROVIDER_COST');
    if (cost != null && a.budget_minor != null && BigInt(String(a.spent_minor)) + BigInt(cost) > BigInt(String(a.budget_minor)))
        throw Error('FISCAL_COST_BUDGET_EXHAUSTED');
    await tx.execute(sql `UPDATE commercial_resource_accounts SET reserved=reserved+1,spent_minor=spent_minor+${cost ?? 0} WHERE tenant_id=${tenant}::uuid AND resource=${pool.resource} AND period_key=${pool.period}`);
    const [u] = await tx.execute(sql `INSERT INTO commercial_usage(tenant_id,resource,period_key,operation_key,operation_type,units,cost_minor,state) VALUES(${tenant}::uuid,${resource},${period},${key},${resource},1,${cost ?? null},'reserved') RETURNING *`);
    await tx.execute(sql `INSERT INTO commercial_usage_events(tenant_id,resource,period_key,operation_key,state) VALUES(${tenant}::uuid,${resource},${period},${key},'reserved')`);
    return u;
}
export async function fiscalQuotaTransition(tx: FinancialTx, d: FiscalDocument, target: 'sent' | 'accepted' | 'rejected' | 'released') {
    const pool=await quotaAccount(tx,d.tenant_id,d.quota_resource,d.quota_period);
    await tx.execute(sql `SELECT 1 FROM commercial_resource_accounts WHERE tenant_id=${d.tenant_id}::uuid AND resource=${pool.resource} AND period_key=${pool.period} FOR UPDATE`);
    const [u] = await tx.execute(sql `SELECT * FROM commercial_usage WHERE tenant_id=${d.tenant_id}::uuid AND resource=${d.quota_resource} AND period_key=${d.quota_period} AND operation_key=${d.id} FOR UPDATE`);
    if (!u)
        throw Error('FISCAL_RESERVATION_MISSING');
    if (u.state === target)
        return;
    if (target === 'sent' && u.state !== 'reserved')
        throw Error('FISCAL_USAGE_TRANSITION_INVALID');
    if (target === 'released' && u.state !== 'reserved')
        throw Error('MAY_NOT_RELEASE_AFTER_SEND');
    if (['accepted', 'rejected'].includes(target) && u.state !== 'sent')
        throw Error('FISCAL_USAGE_TRANSITION_INVALID');
    if (target === 'accepted' || target === 'rejected')
        await tx.execute(sql `UPDATE commercial_resource_accounts SET reserved=reserved-${u.units},consumed=consumed+${u.units} WHERE tenant_id=${d.tenant_id}::uuid AND resource=${pool.resource} AND period_key=${pool.period}`);
    if (target === 'released')
        await tx.execute(sql `UPDATE commercial_resource_accounts SET reserved=reserved-${u.units},spent_minor=spent_minor-${u.cost_minor ?? 0} WHERE tenant_id=${d.tenant_id}::uuid AND resource=${pool.resource} AND period_key=${pool.period}`);
    await tx.execute(sql `UPDATE commercial_usage SET state=${target} WHERE tenant_id=${d.tenant_id}::uuid AND resource=${d.quota_resource} AND period_key=${d.quota_period} AND operation_key=${d.id}`);
    await tx.execute(sql `INSERT INTO commercial_usage_events(tenant_id,resource,period_key,operation_key,state) VALUES(${d.tenant_id}::uuid,${d.quota_resource},${d.quota_period},${d.id},${target})`);
}
