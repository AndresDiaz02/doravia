import {resolveEntitlements} from "../services/subscription-lifecycle.service.js";
import {usableSubscription,subscriptionPolicy} from "../lib/subscription-policy.js";
import { Router } from "../lib/safe-router.js";
import { db, facturas, plans, product_subscriptions } from "@workspace/db";
import { eq, and, gte, sql } from "drizzle-orm";

const router = Router();

// GET /api/mi-plan
// Retorna estado de suscripción, días de trial/vencimiento, uso de documentos
router.get("/", async (req, res) => {
  try {
    const tenant = req.tenant;
    const plan = tenant.plan;
    const hoy = new Date();
    const vencimiento = new Date((req.subscriptionContext?.[tenant.plan.product==="origen"?"facturacion":tenant.plan.product as "erp"]?.ends_at)??tenant.plan_ends_at);

    const diasRestantes = Math.max(0, Math.ceil((vencimiento.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24)));

    const context=req.subscriptionContext??await resolveEntitlements(tenant,hoy);
    const primary=context[plan.product==="origen"?"facturacion":plan.product as "erp"];
    const enTrial=primary?.state==="trial";
    // Uso de facturas (año calendario actual)
    let facturasUsadasAno = 0;
    if (plan.max_facturas_ano !== null) {
      const inicioAno = new Date(hoy.getFullYear(), 0, 1);
      const [row] = await db
        .select({ total: sql<number>`count(*)` })
        .from(facturas)
        .where(
          and(
            eq(facturas.tenant_id, req.tenantId),
            gte(facturas.fecha_emision, inicioAno),
          ),
        );
      facturasUsadasAno = Number(row?.total ?? 0);
    }

    const productos=Object.values(context).filter(e=>!!e).map(e=>({product:e.product,status:e.state,ends_at:e.ends_at,plan_slug:e.plan.slug,plan_nombre:e.plan.nombre,source:e.source,billing_cycle:e.billing_cycle,grace_ends_at:e.grace_ends_at,limits:{users:e.plan.max_usuarios,warehouses:e.plan.max_bodegas,invoices_month:e.plan.max_facturas_mes,invoices_year:e.plan.max_facturas_ano,ia_month:e.plan.max_ia_docs_mes,employees:e.plan.max_empleados},operations_allowed:usableSubscription(e.state)}));
    return res.json({
      lifecycle_model:tenant.subscription_model_version,policy:subscriptionPolicy(),
      commercial_channels:{monthly:false,installments:false,production_checkout:false},
      plan: {
        slug: plan.slug,
        nombre: plan.nombre,
        product: plan.product,
        precio_anual_cop: plan.precio_anual_cop,
        precio_mensual_cop: plan.precio_mensual_cop,
        precio_regular_anual_cop: plan.precio_regular_anual_cop,
        precio_regular_mensual_cop: plan.precio_regular_mensual_cop,
        features: plan.features,
        max_usuarios: plan.max_usuarios,
        max_facturas_ano: plan.max_facturas_ano,
      },
      suscripcion: {
        starts_at: primary?.starts_at??tenant.plan_starts_at,
        ends_at: tenant.plan_ends_at,
        dias_restantes: diasRestantes,
        en_trial: enTrial,
        state:primary?.state??"suspended",
        billing_cycle:primary?.billing_cycle??"legacy_unknown",
        grace_ends_at:primary?.grace_ends_at,
        account_status:tenant.account_status,
        recovery_actions:["renewal_support","support",...(["admin","contador"].includes(req.userRole)?["authorized_exports"]:[])],
        activo: tenant.activo,
        ultimo_pago_confirmado_at: tenant.ultimo_pago_confirmado_at ?? null,
      },
      uso: {
        facturas_usadas_ano: facturasUsadasAno,
        max_facturas_ano: plan.max_facturas_ano,
        facturas_mes_actual: tenant.facturas_mes_actual ?? 0,
        limite_mes: plan.max_facturas_mes,
        porcentaje_uso: null,
      },
      productos,
    });
  } catch (err) {
    console.error("Error en GET /mi-plan:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

export { router as miPlanRouter };
export default router;
