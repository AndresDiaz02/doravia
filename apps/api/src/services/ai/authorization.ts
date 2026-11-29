import { db, tenants, plans, plan_features } from '@workspace/db';
import { sql, eq, and } from 'drizzle-orm';
import { lockedAccess, assertStamp } from '../session-access.service.js';
import { payloadHash } from '../fiscal/persistence.js';
import { resolveEntitlements, type Product } from '../subscription-lifecycle.service.js';
import { usableSubscription } from '../../lib/subscription-policy.js';
import type { FinancialTx } from '../financial-operation.service.js';
import type { AITask } from './contracts.js';
export async function authorizeAI(tx: FinancialTx, tenant: string, actor: string, product: Product, task: AITask) {
    const a = await lockedAccess(actor, tenant, tx);
    if (task === 'founder_marketing' && !(process.env.FUNDADOR_EMAILS ?? '').split(',').map(email => email.trim().toLowerCase()).includes(a.user.email.toLowerCase()))
        throw Error('AI_FOUNDER_REQUIRED');
    if (!['admin', 'contador', 'vendedor'].includes(a.role))
        throw Error('AI_ROLE_DENIED');
    if (['financial_analysis', 'accounting_reasoning', 'report'].includes(task) && a.role !== 'admin' && !(a.role === 'contador' && a.contable))
        throw Error('AI_ACCOUNTING_PERMISSION_REQUIRED');
    const [r] = await tx.select({ tenant: tenants, plan: plans }).from(tenants).innerJoin(plans, eq(tenants.plan_id, plans.id)).where(eq(tenants.id, tenant));
    if (!r)
        throw Error('AI_TENANT_DENIED');
    const flags = await tx.select().from(plan_features).where(eq(plan_features.plan_id, r.plan.id));
    if (flags.length)
        r.plan.features = Object.fromEntries(flags.map(f => [f.feature_key, f.enabled])) as any;
    const e = (await resolveEntitlements({ ...r.tenant, plan: r.plan }, new Date(), tx))[product];
    if (!e || !usableSubscription(e.state))
        throw Error('AI_PRODUCT_SUBSCRIPTION_REQUIRED');
    const [p] = await tx.execute(sql `SELECT * FROM ai001_policies WHERE tenant_id=${tenant}::uuid AND product=${product} FOR SHARE`);
    if ((p?.definition as any)?.plan_id !== e.plan.id)
        throw Error('AI_PLAN_CHANGED_REVIEW_REQUIRED');
    if (!p?.enabled || !(p.definition as any)?.tasks?.[task]?.enabled)
        throw Error('AI_PLAN_CAPACITY_PENDING');
    return { access: a, entitlement: e, policy: p.definition as Record<string, any>, entitlement_stamp: payloadHash({ plan_id: e.plan.id, features: e.plan.features, accounting_level: e.plan.accounting_level, max_ia_docs_mes: e.plan.max_ia_docs_mes }) };
}
export function assertAIContextStamp(expected: any, authority: Awaited<ReturnType<typeof authorizeAI>>) {
    try {
        assertStamp(expected, authority.access.stamp);
    }
    catch {
        throw Error('AI_CONTEXT_AUTHORITY_CHANGED');
    }
    if (expected.entitlement_stamp !== authority.entitlement_stamp)
        throw Error('AI_CONTEXT_AUTHORITY_CHANGED');
}
