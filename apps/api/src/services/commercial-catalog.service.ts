import{LAUNCH_CATALOG_VERSION}from'@workspace/shared';
import { randomUUID, createHash } from 'node:crypto';
import { db, plans, plan_features, bold_payments, bold_payment_events, tenants, product_subscriptions } from '@workspace/db';
import type { BoldPayment } from '@workspace/db';
import { COMMERCIAL_CATALOG, commercialOffer, commercialPackage, commercialPrice, commercialPlanSlug, allocatePackage, type CommercialOffer, type CommercialCycle } from '@workspace/shared';
import { eq, and, sql } from 'drizzle-orm';
import { VERSIONED_PLAN_SEEDS } from '../../../../packages/db/src/seed/plans.js';
import { renewSubscriptionInTransaction, type Tx } from './subscription-lifecycle.service.js';
import { activarSuscripcionProducto, productFromPlan } from './product-subscription.service.js';
/** No caller-supplied amounts, features or limits. Approval evidence is operational
 * configuration, never a request-body switch. All approvals default to absent/false. */
export async function requireCommercialReadiness(tx:Tx,sku:string,version:string=COMMERCIAL_CATALOG.version):Promise<CommercialOffer[]>{
 const [revision]=await tx.execute(sql`SELECT digest,payload FROM commercial_catalog_versions WHERE version=${version}`);
 if(!revision)throw Error('Revisión comercial desconocida');
 if(version===LAUNCH_CATALOG_VERSION)throw Error('COM004_CANDIDATE_NOT_PURCHASABLE');
 if(version===COMMERCIAL_CATALOG.version&&revision.digest!==createHash('sha256').update(JSON.stringify(COMMERCIAL_CATALOG)).digest('hex'))throw Error('Catálogo runtime distinto de la revisión autorizada');
 const catalog=revision.payload as any;const offer=catalog.offers.find((p:any)=>p.sku===sku),bundle=catalog.packages.find((p:any)=>p.sku===sku);
 if(!offer&&!bundle)throw Error('SKU desconocido');const components:CommercialOffer[]=offer?[offer]:bundle.components.map((s:string)=>catalog.offers.find((p:any)=>p.sku===s));
 if(components.some(p=>!p))throw Error('Componente desconocido');
 const required=[...new Set<string>(['catalog_release',...(offer?offer.blockers:bundle.blockers),...components.flatMap(c=>[...c.blockers])])];
 const ready=await tx.execute(sql`SELECT key FROM commercial_readiness WHERE enabled=true AND evidence IS NOT NULL AND length(trim(evidence))>0`);const keys=new Set(ready.map(r=>String(r.key)));if(required.some(k=>!keys.has(k)))throw Error('COM002_COMMERCIALLY_BLOCKED');return components;
}

export async function createCommercialOrder(tenantId: string, sku: string, cycle: CommercialCycle, key: string) {
    if (!['mensual', 'anual'].includes(cycle))
        throw Error('Financiación no habilitada');
    if (!key || key.length < 8 || key.length > 200)
        throw Error('Clave de operación requerida');
    const hash = createHash('sha256').update(JSON.stringify({ sku, cycle, version: COMMERCIAL_CATALOG.version })).digest('hex');
    return db.transaction(async (tx) => {
        await tx.select().from(tenants).where(eq(tenants.id, tenantId)).for('update');
        const [old] = await tx.execute(sql `SELECT * FROM commercial_orders WHERE tenant_id=${tenantId}::uuid AND request_key=${key}`);
        if (old) {
            if (old.request_hash !== hash)
                throw Error('Clave usada con otra solicitud');
            return old;
        }
        const components = await requireCommercialReadiness(tx, sku);
        if(components.some(c=>c.product==='origen')){
          const covered=await tx.execute(sql`SELECT 1 FROM product_subscriptions WHERE tenant_id=${tenantId}::uuid AND product IN ('erp','pos') AND status IN ('active','trial','grace') AND ends_at+make_interval(days=>grace_days)>now()
            UNION ALL SELECT 1 FROM tenants t JOIN plans p ON p.id=t.plan_id WHERE t.id=${tenantId}::uuid AND p.product IN ('erp','pos') AND t.plan_ends_at>now() LIMIT 1`);
          if(covered.length)throw Error('Cobertura fiscal ya incluida; cupos adicionales requieren un complemento aprobado');
        }

        const amount = commercialPrice(sku, cycle);
        if (amount <= 0)
            throw Error('Alta gratuita restringida');
        const bindings = [];
        for (const component of components) {
            const seed = VERSIONED_PLAN_SEEDS.find(p => p.slug === commercialPlanSlug(component.sku))!;
            await tx.insert(plans).values(seed).onConflictDoNothing({ target: plans.slug });
            const [plan] = await tx.select().from(plans).where(eq(plans.slug, seed.slug!));
            // Insert-only flags avoid overwriting rights of any existing contract.
            for (const [feature_key, enabled] of Object.entries(component.features))
                await tx.insert(plan_features).values({ plan_id: plan.id, feature_key, enabled }).onConflictDoNothing();
            bindings.push({ offer: component, plan });
        }
        const amounts = commercialPackage(sku) ? allocatePackage(sku, cycle) : [{ sku, amount_cop: String(amount) + '.00' }];
        const snapshot = { version: 2, catalog_version: COMMERCIAL_CATALOG.version, sku, cycle, amount: String(amount), currency: 'COP', components: bindings.map(b => ({ sku: b.offer.sku, product: productFromPlan(b.plan.product), plan_id: b.plan.id, amount_cop: amounts.find(a => a.sku === b.offer.sku)!.amount_cop, terms: b.offer })), allocation_policy: commercialPackage(sku)?.allocation_policy ?? 'standalone', trial_days: COMMERCIAL_CATALOG.trial_days, grace_days: COMMERCIAL_CATALOG.grace_days, provisional: true };
        const [payment] = await tx.insert(bold_payments).values({ tenant_id: tenantId, reference_id: 'DORAVIA-' + randomUUID(), plan_id: bindings[0].plan.slug, ciclo_pago: cycle, monto: String(amount), moneda: 'COP', purchase_snapshot: snapshot }).returning();
        await tx.insert(bold_payment_events).values({ payment_id: payment.id, kind: 'purchase_created', provider_state: payment.estado, application_state: payment.application_state });
        const [order] = await tx.execute(sql `INSERT INTO commercial_orders(tenant_id,payment_id,request_key,request_hash,catalog_version,snapshot) VALUES(${tenantId}::uuid,${payment.id}::uuid,${key},${hash},${COMMERCIAL_CATALOG.version},${JSON.stringify(snapshot)}::jsonb) RETURNING *`);
        for (const c of snapshot.components)
            await tx.execute(sql `INSERT INTO commercial_components(order_id,product,plan_id,amount_cop,snapshot) VALUES(${String(order.id)}::uuid,${c.product},${c.plan_id}::uuid,${c.amount_cop},${JSON.stringify(c)}::jsonb)`);
        return order;
    });
}
export async function applyCommercialOrderInTransaction(tx: Tx, p: BoldPayment) {
    const [order] = await tx.execute(sql `SELECT * FROM commercial_orders WHERE payment_id=${p.id}::uuid AND tenant_id=${p.tenant_id}::uuid FOR UPDATE`);
    if (!order)
        throw Error('Contrato comercial no encontrado');
    if (JSON.stringify(order.snapshot) !== JSON.stringify(p.purchase_snapshot)) {
        // JSONB object ordering is canonical on both sides; use SQL equality for certainty.
        const [same] = await tx.execute(sql `SELECT snapshot=${JSON.stringify(p.purchase_snapshot)}::jsonb AS ok FROM commercial_orders WHERE id=${String(order.id)}::uuid`);
        if (!same.ok)
            throw Error('Snapshot alterado');
    }
    const snapshot = order.snapshot as any;
    if (snapshot.amount !== p.monto && Number(snapshot.amount) !== Number(p.monto))
        throw Error('Monto contratado distinto');
    const [company] = await tx.select().from(tenants).where(eq(tenants.id, p.tenant_id!)).for('update');
    if (!company || company.subscription_model_version !== 2)
        throw Error('Adopción SUB001 requerida');
    if (order.state === 'applied')
        return { order_id: String(order.id), tenant_id: p.tenant_id };
    await requireCommercialReadiness(tx,snapshot.sku,String(order.catalog_version));
    // Do not reinterpret old rights, replace prepaid products, or pool entitlements.
    for (const component of snapshot.components) {
        const [previous] = await tx.select().from(product_subscriptions).where(and(eq(product_subscriptions.tenant_id, p.tenant_id!), eq(product_subscriptions.product, component.product))).for('update');
        if (previous && previous.plan_id !== component.plan_id && previous.ends_at > new Date() && previous.origin !== 'trial')
            throw Error('Derechos adquiridos requieren transición aprobada');
        const [plan] = await tx.select().from(plans).where(eq(plans.id, component.plan_id)).for('share');
        if (!plan)
            throw Error('Plan no encontrado');
        const period = await renewSubscriptionInTransaction(tx, p.tenant_id!, plan, snapshot.cycle, component.amount_cop, p.id);
        await tx.update(product_subscriptions).set({grace_days:snapshot.grace_days}).where(eq(product_subscriptions.id,period.subscription.id));
        await activarSuscripcionProducto(p.tenant_id!, plan.slug, tx, { startsAt: period.startsAt, endsAt: period.endsAt, managed: true });
        if (plan.product === 'erp')
            await tx.update(tenants).set({ plan_id: plan.id, plan_starts_at: period.startsAt, plan_ends_at: period.endsAt, trial_ends_at: null, ultimo_pago_confirmado_at: new Date() }).where(eq(tenants.id, p.tenant_id!));
    }
    await tx.execute(sql `UPDATE commercial_orders SET state='applied' WHERE id=${String(order.id)}::uuid`);
    return { order_id: String(order.id), tenant_id: p.tenant_id, sku: snapshot.sku, catalog_version: order.catalog_version, components: snapshot.components.map((c: any) => ({ product: c.product, amount_cop: c.amount_cop })), commission_id: null };
}
