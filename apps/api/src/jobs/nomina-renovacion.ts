import cron from "node-cron";
import { db, tenants, pool_documentos_nomina_tenant, bold_payments, plans } from "@workspace/db";
import { and, eq, lte, sql, asc } from "drizzle-orm";
/** A due date alone cannot create a new funded annual allowance. Each boundary
 * is advanced under the company lock, using an already-applied PAY002 receipt. */
export async function procesarRenovacionesNomina(now = new Date()): Promise<{
    procesados: number;
}> {
    const due = await db.select().from(pool_documentos_nomina_tenant).where(and(lte(pool_documentos_nomina_tenant.fecha_renovacion, now.toISOString().slice(0, 10)), sql `EXISTS(SELECT 1 FROM bold_payments b WHERE b.tenant_id=${pool_documentos_nomina_tenant.tenant_id} AND b.application_state='APPLIED' AND b.estado='APPROVED' AND b.ciclo_pago='anual' AND b.applied_result->>'product'='nomina' AND (b.applied_result->>'starts_at')::timestamptz>=${pool_documentos_nomina_tenant.fecha_renovacion}::date AND (b.applied_result->>'starts_at')::timestamptz<=${now.toISOString()} AND (b.applied_result->>'ends_at')::timestamptz>${pool_documentos_nomina_tenant.fecha_renovacion}::date)`)).limit(100);
    let processed = 0;
    for (const item of due)
        await db.transaction(async (tx) => {
            await tx.select().from(tenants).where(eq(tenants.id, item.tenant_id)).for("update");
            const [pool] = await tx.select().from(pool_documentos_nomina_tenant).where(eq(pool_documentos_nomina_tenant.tenant_id, item.tenant_id)).for("update");
            if (!pool || pool.fecha_renovacion > now.toISOString().slice(0, 10))
                return;
            const [funded] = await tx.select({ payment: bold_payments, plan: plans }).from(bold_payments).innerJoin(plans, eq(plans.slug, bold_payments.plan_id)).where(and(eq(bold_payments.tenant_id, item.tenant_id), eq(bold_payments.application_state, "APPLIED"), eq(bold_payments.estado, "APPROVED"), eq(plans.product, "nomina"), eq(bold_payments.ciclo_pago, "anual"), sql `(${bold_payments.applied_result}->>'starts_at')::timestamptz>=${pool.fecha_renovacion}::date`, sql `(${bold_payments.applied_result}->>'starts_at')::timestamptz<=${now.toISOString()}`, sql `(${bold_payments.applied_result}->>'ends_at')::timestamptz>${pool.fecha_renovacion}::date`)).orderBy(asc(bold_payments.applied_at)).limit(1);
            if (!funded)
                return;
            const end = String(funded.payment.applied_result!.ends_at).slice(0, 10);
            if (end <= pool.fecha_renovacion)
                return;
            const docs = funded.plan.document_limit ?? 999999;
            await tx.update(pool_documentos_nomina_tenant).set({ plan_slug: funded.plan.slug, documentos_incluidos: docs, limite_acumulacion: docs * 2, documentos_acumulados_previos: Math.min(pool.documentos_acumulados_previos + Math.max(0, pool.documentos_incluidos - pool.documentos_consumidos_ciclo), docs * 2), documentos_consumidos_ciclo: 0, documentos_adicionales_comprados: 0, fecha_renovacion: end, updated_at: now }).where(eq(pool_documentos_nomina_tenant.tenant_id, pool.tenant_id));
            processed++;
        });
    return { procesados: processed };
}
export function iniciarCronRenovacionNomina() { cron.schedule("0 5 * * *", () => { void procesarRenovacionesNomina().catch(() => console.error("[SUB001] Payroll allowance retained for review.")); }); }
