import { tenants, plans, plan_features } from '@workspace/db';
import { and, eq } from 'drizzle-orm';
import type { FinancialTx } from '../financial-operation.service.js';
import { lockedAccess } from '../session-access.service.js';
import { resolveEntitlements, type Product } from '../subscription-lifecycle.service.js';
import { usableSubscription } from '../../lib/subscription-policy.js';
export async function requireFiscalActor(tx: FinancialTx, tenant: string, actor: string, kind?: string) {
    const a = await lockedAccess(actor, tenant, tx);
    if (!(['admin', 'vendedor'].includes(a.role) || (a.role === 'contador' && a.dian && a.contable)))
        throw Error('FISCAL_PERMISSION_REQUIRED');
    if(['nomina_electronica','ajuste_nomina'].includes(kind??'') && a.role!=='admin' && !(a.role==='contador'&&a.contable&&a.dian))throw Error('PAYROLL_FISCAL_PERMISSION_REQUIRED');
    return a;
}
export async function fiscalEntitlement(tx: FinancialTx, tenant: string, product: Product) {
    const [r] = await tx.select({ tenant: tenants, plan: plans }).from(tenants).innerJoin(plans, eq(tenants.plan_id, plans.id)).where(and(eq(tenants.id, tenant), eq(tenants.activo, true)));
    if (!r)
        throw Error('TENANT_NOT_ACTIVE');
    const flags = await tx.select().from(plan_features).where(eq(plan_features.plan_id, r.plan.id));
    if (flags.length)
        r.plan.features = Object.fromEntries(flags.map(f => [f.feature_key, f.enabled])) as any;
    const all = await resolveEntitlements({ ...r.tenant, plan: r.plan }, new Date(), tx);
    const e = all[product];
    if (!e || !usableSubscription(e.state))
        throw Error('PRODUCT_SUBSCRIPTION_REQUIRED');
    if (product === 'facturacion' && e.source === 'included' && ['erp', 'pos'].includes(e.plan.product))
        throw Error('USE_EXISTING_PRODUCT_FISCAL_COVERAGE');
    return e;
}
