import { db, tenants, plans, product_subscriptions, subscription_transitions, plan_features } from "@workspace/db";
import { and, eq, asc, sql, inArray } from "drizzle-orm";
import type { PlanFeatures } from "@workspace/shared";
import type { TenantWithPlan } from "../lib/tenant.js";
import { subscriptionState, usableSubscription, subscriptionPolicy, renewalPeriod, type BillingCycle } from "../lib/subscription-policy.js";
import { activarSuscripcionProducto } from "./product-subscription.service.js";
import { enqueueNotification } from "./notification.service.js";
export class SubscriptionRestrictionError extends Error {
}
export type Product = "erp" | "pos" | "facturacion" | "nomina";
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export const productCode = (s: string): Product => s === "origen" ? "facturacion" : s as Product;
export type Entitlement = {
    product: Product;
    state: ReturnType<typeof subscriptionState>;
    plan: typeof plans.$inferSelect;
    ends_at: Date;
    starts_at?: Date;
    billing_cycle?: string;
    grace_ends_at?: Date;
    source: string;
    subscription_id?: string;
};
export async function resolveEntitlements(tenant: TenantWithPlan, now = new Date(),reader:Pick<typeof db,"select">=db) {
    const rows = await reader.select({ subscription: product_subscriptions, plan: plans }).from(product_subscriptions).innerJoin(plans, eq(plans.id, product_subscriptions.plan_id)).where(eq(product_subscriptions.tenant_id, tenant.id));
    const ids = [...new Set(rows.map(r => r.plan.id))];
    const features = ids.length ? await reader.select().from(plan_features).where(inArray(plan_features.plan_id, ids)) : [];
    for (const row of rows) {
        const f = features.filter(x => x.plan_id === row.plan.id);
        if (f.length)
            row.plan.features = Object.fromEntries(f.map(x => [x.feature_key, x.enabled])) as PlanFeatures;
    }
    const result = {} as Record<Product, Entitlement | undefined>;
    for (const { subscription: s, plan } of rows)
        result[s.product as Product] = { product: s.product as Product, state: productCode(plan.product) === s.product ? subscriptionState(s, now) : "suspended", plan, ends_at: s.ends_at, starts_at: s.starts_at, billing_cycle: s.billing_cycle, grace_ends_at: new Date(s.ends_at.getTime() + s.grace_days * 86400000), source: s.origin, subscription_id: s.id };
    const primary = productCode(tenant.plan.product);
    if (!result[primary])
        result[primary] = { product: primary, state: subscriptionState({ status: tenant.trial_ends_at && !tenant.ultimo_pago_confirmado_at ? "trial" : "active", ends_at: tenant.trial_ends_at && !tenant.ultimo_pago_confirmado_at ? tenant.trial_ends_at : tenant.plan_ends_at, grace_days: 0 }, now), plan: tenant.plan, ends_at: tenant.trial_ends_at && !tenant.ultimo_pago_confirmado_at ? tenant.trial_ends_at : tenant.plan_ends_at, starts_at: tenant.plan_starts_at ?? undefined, billing_cycle: "legacy_unknown", source: "legacy_primary" };
    const main = result[primary];
    if (main && usableSubscription(main.state)) {
        const included: Product[] = [];
        if (primary === "erp" || primary === "pos" || main.plan.features.facturacion_ilimitada)
            included.push("facturacion");
        if (main.plan.features.pos || (tenant.addons as Record<string, boolean> | null)?.pos && !result.pos)
            included.push("pos");
        for (const product of included)
            if (!result[product] || !usableSubscription(result[product]!.state))
                result[product] = { ...main, product, source: "included" };
    }
    for(const code of ["erp","pos"] as const){const e=result[code];if(e&&usableSubscription(e.state)&&(!result.facturacion||!usableSubscription(result.facturacion.state)))result.facturacion={...e,product:"facturacion",source:"included"};}
    return result;
}
export function composeEntitledPlan(selected: Entitlement, all: Partial<Record<Product, Entitlement>>) {
    const active = Object.values(all).filter((e): e is Entitlement => !!e && usableSubscription(e.state));
    const features: Record<string, boolean> = {};
    for (const e of active)
        for (const [key, value] of Object.entries(e.plan.features as Record<string, boolean>))
            features[key] = features[key] || value;
    return { ...selected.plan, features: features as unknown as PlanFeatures, accounting_level: Math.max(...active.map(e => e.plan.accounting_level), selected.plan.accounting_level) };
}
export function recoveryRoute(path: string, method: string, role: string) {
    if (/^\/api\/auth\/(me|empresas|cambiar-empresa|select-empresa|refresh|logout|cambiar-password)$/.test(path))
        return true;
    if (method === "GET" && /^\/api\/(mi-plan|suscripciones|notificaciones)(\/|$)/.test(path))
        return true;
    if (/^\/api\/fundador(\/|$)/.test(path))
        return true; // requireFundador remains mandatory downstream
    if (/^\/api\/soporte(\/|$)/.test(path))
        return true;
    if (role === "admin" && /^\/api\/pagos\/bold\/(intent|status\/[^/]+)$/.test(path))
        return true;
    return method === "GET" && ["admin", "contador"].includes(role) && /^\/api\/exportar\/(facturas|clientes|productos|inventario|gastos|proveedores|retenciones|notas-credito|notas-debito|cotizaciones|remisiones|datos-empresa|kardex\/[^/]+)$/.test(path);
}
export function entitlementForRoute(all: Partial<Record<Product, Entitlement>>, path: string) {
    const valid = (p: Product) => all[p] && usableSubscription(all[p]!.state) ? all[p] : undefined;
    if (/^\/api\/pos(\/|$)/.test(path))
        return valid("pos");
    if (/^\/api\/nomina(\/|$)/.test(path))
        return valid("nomina");
    if (/^\/api\/(facturas|notas-credito|notas-debito|resoluciones-dian|recurrentes)(\/|$)/.test(path))
        return valid("facturacion");
    const candidates = (["erp", "pos", "facturacion", "nomina"] as Product[]).map(valid).filter((v): v is Entitlement => !!v);
    if (/^\/api\/contabilidad(\/|$)/.test(path))
        return candidates.find(e => e.plan.accounting_level >= 1);
    if (/^\/api\/(gastos|cartera|retenciones|activos-fijos|conciliacion|centros-costos|ensamble|documentos-soporte|retenciones-proveedor)(\/|$)/.test(path))
        return valid("erp");
    return candidates[0];
}
export async function initializeTrialInTransaction(tx: Tx, tenantId: string, plan: typeof plans.$inferSelect, now = new Date()) {
    const policy = subscriptionPolicy(), end = new Date(now.getTime() + policy.trialDays * 86400000);
    const [s] = await tx.insert(product_subscriptions).values({ tenant_id: tenantId, product: productCode(plan.product), plan_id: plan.id, status: "trial", starts_at: now, ends_at: end, origin: "trial", billing_cycle: "legacy_unknown", grace_days: policy.graceDays }).returning();
    await tx.insert(subscription_transitions).values({ tenant_id: tenantId, subscription_id: s.id, from_state: "none", to_state: "trial", reason: "trial_started", created_at: now });
    await activarSuscripcionProducto(tenantId, plan.slug, tx, { startsAt: now, endsAt: end, managed: true });
    return s;
}
/** Called inside PAY002's row/tenant-locked effects transaction. Never provider I/O. */
export async function renewSubscriptionInTransaction(tx: Tx, tenantId: string, plan: typeof plans.$inferSelect, cycle: BillingCycle, amount: string, paymentId: string, now = new Date(), registration = false) {
    const [old] = await tx.select().from(product_subscriptions).where(and(eq(product_subscriptions.tenant_id, tenantId), eq(product_subscriptions.product, productCode(plan.product)))).for("update");
    if (old && (["archived", "cancelled"].includes(old.status) || old.status === "suspended" && old.suspension_reason !== "period_expired" || old.suspension_reason && old.suspension_reason !== "period_expired"))
        throw new SubscriptionRestrictionError("SUBSCRIPTION_MANUALLY_RESTRICTED");
    const [tenant] = await tx.select().from(tenants).where(eq(tenants.id, tenantId));
    if (!tenant?.activo || tenant.account_status !== "active")
        throw new SubscriptionRestrictionError("TENANT_ADMINISTRATIVELY_RESTRICTED");
    const fallback = plan.product === "erp" && !old && !registration ? tenant.plan_ends_at : undefined;
    const period = renewalPeriod(old?.origin === "trial" ? undefined : old?.ends_at ?? fallback, cycle, now);
    const coverageStart = old && old.origin !== "trial" && old.ends_at > now ? old.starts_at : now;
    const values = { plan_id: plan.id, status: "active", starts_at: coverageStart, ends_at: period.endsAt, origin: "payment", billing_cycle: cycle, recurring_amount_cop: amount, grace_days: subscriptionPolicy().graceDays, suspension_reason: null, first_paid_at: old?.first_paid_at ?? now, updated_at: now };
    const [current] = await tx.insert(product_subscriptions).values({ tenant_id: tenantId, product: productCode(plan.product), ...values }).onConflictDoUpdate({ target: [product_subscriptions.tenant_id, product_subscriptions.product], set: values }).returning();
    await tx.insert(subscription_transitions).values({ tenant_id: tenantId, subscription_id: current.id, from_state: old ? subscriptionState(old, now) : "none", to_state: "active", reason: "payment_applied", payment_id: paymentId, details: { cycle, amount_cop: amount, starts_at: period.startsAt.toISOString(), ends_at: period.endsAt.toISOString() }, created_at: now });
    return { subscription: current, ...period };
}
/** Adapted PR#1 row-lock/idempotent transition pattern, scoped to each product. */
export async function reconcileSubscriptions(now = new Date(), limit = 100) {
    const candidates = await db.select({ id: product_subscriptions.id, tenant_id: product_subscriptions.tenant_id }).from(product_subscriptions).innerJoin(tenants, eq(tenants.id, product_subscriptions.tenant_id)).where(and(eq(tenants.subscription_model_version, 2), sql `(${product_subscriptions.suspension_reason} IS NULL OR ${product_subscriptions.suspension_reason}='period_expired') AND ((${product_subscriptions.status} IN ('trial','active') AND ${product_subscriptions.ends_at}<=${now.toISOString()}) OR (${product_subscriptions.status}='grace' AND ${product_subscriptions.ends_at}+make_interval(days=>${product_subscriptions.grace_days})<=${now.toISOString()}))`)).orderBy(asc(product_subscriptions.ends_at)).limit(Math.min(500, Math.max(1, limit)));
    let changed = 0;
    for (const candidate of candidates)
        await db.transaction(async (tx) => {
            await tx.select().from(tenants).where(eq(tenants.id, candidate.tenant_id)).for("update");
            const [row] = await tx.select().from(product_subscriptions).where(eq(product_subscriptions.id, candidate.id)).for("update", { skipLocked: true });
            if (!row)
                return;
            const target = subscriptionState(row, now);
            if (target === row.status)
                return;
            const [updated] = await tx.update(product_subscriptions).set({ status: target, suspension_reason: target === "suspended" ? "period_expired" : null, updated_at: now }).where(eq(product_subscriptions.id, row.id)).returning();
            const [transition] = await tx.insert(subscription_transitions).values({ tenant_id: row.tenant_id, subscription_id: row.id, from_state: row.status, to_state: target, reason: "period_elapsed", created_at: now }).returning();
            await enqueueNotification({ tenant_id: row.tenant_id, template: target === "grace" ? "subscription_grace" : "subscription_suspended", ref_id: transition.id, payload: { product: row.product }, now }, tx);
            changed++;
        });
    return { changed, candidates: candidates.length };
}
export async function setSubscriptionRestriction(tenantId: string, product: Product, action: "suspend" | "archive" | "restore", now = new Date(), actorId?: string) {
    return db.transaction(async (tx) => {
        await tx.select().from(tenants).where(eq(tenants.id, tenantId)).for("update");
        const [s] = await tx.select().from(product_subscriptions).where(and(eq(product_subscriptions.tenant_id, tenantId), eq(product_subscriptions.product, product))).for("update");
        if (!s)
            throw new Error("Subscription not found");
        if (["archived", "cancelled"].includes(s.status) && action !== "archive")
            throw new Error("Archive recovery requires approved commercial review");
        const state = action === "archive" ? "archived" : action === "suspend" ? "suspended" : subscriptionState({ ...s, suspension_reason: null, status: s.origin === "trial" ? "trial" : "active" }, now);
        const reason = action === "restore" ? (state === "suspended" ? "period_expired" : null) : "manual";
        if (state === s.status && reason === s.suspension_reason)
            return s;
        const [updated] = await tx.update(product_subscriptions).set({ status: state, suspension_reason: reason, updated_at: now }).where(eq(product_subscriptions.id, s.id)).returning();
        await tx.insert(subscription_transitions).values({ tenant_id: tenantId, subscription_id: s.id, from_state: s.status, to_state: state, reason: `founder_${action}`, actor_id: actorId, created_at: now });
        return updated;
    });
}
/** Explicit founder-reviewed adoption. No inferred payment, extra days or trial reset. */
export async function adoptLegacySubscriptions(tenantId: string, actorId: string, now = new Date()) {
    return db.transaction(async (tx) => {
        const [t] = await tx.select().from(tenants).where(eq(tenants.id, tenantId)).for("update");
        if (!t || !t.activo || t.account_status !== "active")
            throw Error("Company requires administrative review");
        if (t.subscription_model_version === 2)
            return { adopted: false };
        const [plan] = await tx.select().from(plans).where(eq(plans.id, t.plan_id));
        const rows = await tx.select().from(product_subscriptions).where(eq(product_subscriptions.tenant_id, tenantId));
        const primary = productCode(plan.product);
        if (!rows.some(r => r.product === primary)) {
            const [row] = await tx.insert(product_subscriptions).values({ tenant_id: tenantId, product: primary, plan_id: plan.id, status: t.trial_ends_at && !t.ultimo_pago_confirmado_at ? "trial" : "active", starts_at: t.plan_starts_at ?? now, ends_at: t.trial_ends_at && !t.ultimo_pago_confirmado_at ? t.trial_ends_at : t.plan_ends_at, origin: "legacy", grace_days: 0 }).returning();
            rows.push(row);
        }
        for (const row of rows)
            await tx.insert(subscription_transitions).values({ tenant_id: tenantId, subscription_id: row.id, from_state: row.status, to_state: subscriptionState(row, now), reason: "legacy_adoption", actor_id: actorId, created_at: now, details: { billing_cycle: row.billing_cycle, ends_at: row.ends_at.toISOString(), grace_days: row.grace_days } });
        await tx.update(tenants).set({ subscription_model_version: 2 }).where(eq(tenants.id, tenantId));
        return { adopted: true };
    });
}
