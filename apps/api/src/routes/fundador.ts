import{aiProviderDiagnostics}from'../services/ai/provider-diagnostics.js';
import{aiPlanEnvelope,aiTopupCandidate}from'@workspace/shared';
import {publicErrorMessage} from '../lib/safe-router.js';
import {operationalMetrics}from'../ops/http.js';
import {intelligenceMetrics} from './ai-intelligence.js';
import {assistantMetrics} from '../services/ai/assistant.service.js';
import {contributionScenario} from '../services/ai/economics.js';
import {aiMetrics,configureAIControl} from '../services/ai/management.js';
import {fiscalOperationsMetrics} from '../services/fiscal/queries.js';
import {subscriptionPolicy,subscriptionState} from "../lib/subscription-policy.js";
import {subscriptionMetrics} from "../services/subscription-metrics.service.js";
import {adoptLegacySubscriptions,setSubscriptionRestriction} from "../services/subscription-lifecycle.service.js";
import { Router } from "../lib/safe-router.js";
import type Anthropic from "@anthropic-ai/sdk";
import {legacyAIClient} from "../services/ai/legacy.js";
import {
  db, tenants, users, plans, plan_features, plan_feature_changes,
  tax_parameters, notification_queue, notifications,
  refresh_tokens, facturas, product_subscriptions,
  user_accesos, gastos_internos, comisiones_contador,
  retencion_seguimiento, leads_doravia, pending_registrations,
  pool_documentos_nomina_tenant, nomina_config_global,
} from "@workspace/db";
import { insertTaxParameter, getAllTaxParameters, getHistorialParametro, TaxParamValidationError } from "../services/tax-parameters.service.js";
import { audit } from "../services/audit.service.js";
import { activarSuscripcionProducto } from "../services/product-subscription.service.js";
import { eq, and, gte, lte, max, count, desc, sql, notInArray, inArray, isNull } from "drizzle-orm";
import fundadorSalesRouter from "./fundador-sales.js";

const router = Router();
router.get('/ai/proveedores',async(_q,s,n)=>{try{return s.json(await aiProviderDiagnostics());}catch(e){n(e);}});
router.post('/ai/economia',(_q,s)=>{try{return s.json(aiPlanEnvelope(_q.body.scenario,_q.body.credit_cost_cop??null,_q.body.documents??null));}catch{return s.status(422).json({code:'AI004_ECONOMY_INVALID'});}});
router.post('/ai/recarga-candidata',(_q,s)=>{try{return s.json(aiTopupCandidate(_q.body));}catch{return s.status(422).json({code:'AI004_TOPUP_INVALID'});}});
router.get('/operaciones',async(_q,res)=>{try{return res.header('Cache-Control','private, no-store').json(await operationalMetrics());}catch{return res.status(503).json({code:'OPERATIONAL_METRICS_UNAVAILABLE'});}});

router.get('/ai/inteligencia-metricas',async(_q,s)=>{try{return s.json(await intelligenceMetrics());}catch{return s.status(409).json({error:'Métricas no disponibles'});}});
router.get('/ai/asistente-metricas', async (_req,res)=>{try{return res.json(await assistantMetrics());}catch{return res.status(409).json({error:'Métricas no disponibles'});}});
router.post('/ai/simular',(req,res)=>{try{return res.json(contributionScenario(req.body.revenue_net_minor,req.body.ai_minor,req.body.other_variable_minor));}catch{return res.status(422).json({code:'AI_ECONOMIC_INPUT_INVALID'});}});
router.get('/ai/metricas',async(_req,res,next)=>{try{res.json(await aiMetrics());}catch(e){next(e);}});
router.patch('/ai/control',async(req,res,next)=>{try{res.json(await configureAIControl(req.userId,req.body));}catch(e){next(e);}});
router.get('/fiscal/metricas',async(_req,res,next)=>{try{return res.json(await fiscalOperationsMetrics());}catch(e){next(e);}});
router.use("/sales", fundadorSalesRouter);

// POST /api/fundador/verify-pin — valida el PIN de acceso al panel
// Si FUNDADOR_PIN no está configurado, devuelve ok sin verificar (PIN desactivado)
router.post("/verify-pin", (req, res) => {
  const { pin } = req.body as { pin?: string };
  const fundadorPin = process.env.FUNDADOR_PIN;
  if (!fundadorPin) return res.json({ ok: true });
  if (pin === fundadorPin) return res.json({ ok: true });
  return res.status(403).json({ error: "PIN incorrecto." });
});

// POST /api/fundador/mi-tenant/activar-prueba
// Habilita un trial de ERP exclusivamente para el tenant del fundador autenticado.
// No registra pago ni afecta a otros clientes; queda auditado para que sea reversible.
router.post("/mi-tenant/activar-prueba", async (req, res, next) => {
  try {
    const { plan_slug } = req.body as { plan_slug?: string };
    if (!plan_slug) return res.status(400).json({ error: "plan_slug es requerido." });

    const [plan] = await db.select().from(plans)
      .where(and(eq(plans.slug, plan_slug), eq(plans.product, "erp")))
      .limit(1);
    if (!plan) return res.status(400).json({ error: "Selecciona un plan ERP válido para la prueba." });

    if(req.tenant.subscription_model_version===2)return res.status(409).json({error:"La prueba vigente se gestiona por producto y no puede reiniciarse desde el acceso histórico.",code:"USE_SUBSCRIPTION_LIFECYCLE"});
    const inicio = new Date();
    const fin = new Date(inicio);
    fin.setTime(inicio.getTime()+subscriptionPolicy().trialDays*86400000);
    const planAnterior = req.tenant.plan.slug;

    await db.update(tenants)
      .set({
        plan_id: plan.id,
        plan_starts_at: inicio,
        plan_ends_at: fin,
        trial_ends_at: fin,
        activo: true,
        ultimo_pago_confirmado_at: null,
      })
      .where(eq(tenants.id, req.tenantId));

    void audit({
      tenantId: req.tenantId,
      userId: req.userId,
      accion: "fundador.trial_activado",
      entidadTipo: "tenant",
      entidadId: req.tenantId,
      detalle: { plan_anterior: planAnterior, plan_nuevo: plan.slug, trial_ends_at: fin.toISOString() },
      ip: req.ip,
    });

    res.json({ ok: true, plan: plan.slug, inicio, fin, dias: subscriptionPolicy().trialDays });
  } catch (err) { next(err); }
});

// POST /api/fundador/mi-tenant/activar-addon-prueba
// Complementos de prueba para validar productos independientes sin reemplazar
// el plan ERP activo del fundador. La vigencia queda limitada por el trial base.
router.post("/mi-tenant/activar-addon-prueba", async (req, res, next) => {
  try {
    const { addon } = req.body as { addon?: string };
    if (addon !== "pos") {
      return res.status(400).json({ error: "El único complemento de prueba disponible es 'pos'." });
    }

    const addonsActuales = (req.tenant.addons ?? {}) as Record<string, boolean>;
    const addons = { ...addonsActuales, pos: true };
    await db.update(tenants).set({ addons }).where(eq(tenants.id, req.tenantId));

    void audit({
      tenantId: req.tenantId,
      userId: req.userId,
      accion: "fundador.addon_prueba_activado",
      entidadTipo: "tenant",
      entidadId: req.tenantId,
      detalle: { addon: "pos", trial_ends_at: req.tenant.trial_ends_at?.toISOString() ?? null },
      ip: req.ip,
    });

    res.json({ ok: true, addon: "pos", vigente_hasta: req.tenant.trial_ends_at ?? req.tenant.plan_ends_at });
  } catch (err) { next(err); }
});

// ── Helpers ──────────────────────────────────────────────────────────────────

function calcularRiesgo(d: {
  diasSinLogin: number | null;
  facturasUlt30: number;
  diasPlanVence: number | null;
  onboardingCompletado: boolean;
}): { score: number; nivel: "bajo" | "medio" | "alto" } {
  let score = 0;
  const dias = d.diasSinLogin ?? 999;
  if (dias > 60) score += 40;
  else if (dias > 30) score += 25;
  else if (dias > 14) score += 10;

  if (d.facturasUlt30 === 0) score += 30;
  else if (d.facturasUlt30 < 3) score += 10;

  const vence = d.diasPlanVence ?? -1;
  if (vence < 0) score += 30;
  else if (vence < 15) score += 25;
  else if (vence < 30) score += 15;
  else if (vence < 60) score += 5;

  if (!d.onboardingCompletado) score += 20;
  score = Math.min(score, 100);
  return { score, nivel: score >= 60 ? "alto" : score >= 30 ? "medio" : "bajo" };
}

function anualizar(gastos: { monto_cop: number; frecuencia: string; activo: boolean }[]): number {
  return gastos
    .filter((g) => g.activo)
    .reduce((s, g) => s + (g.frecuencia === "mensual" ? g.monto_cop * 12 : g.monto_cop), 0);
}

// IDs de tenants del sistema que no deben aparecer en el panel fundador
async function getSistemaTenantIds(): Promise<string[]> {
  // Hub Contadores siempre excluido por NIT
  const [hub] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.nit, "0000000001")).limit(1);
  const ids: string[] = [];
  if (hub) ids.push(hub.id);

  // El tenant del fundador se identifica por FUNDADOR_EMAILS
  const fundadorEmails = (process.env.FUNDADOR_EMAILS ?? "")
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (fundadorEmails.length > 0) {
    const fundadores = await db
      .select({ tenant_id: users.tenant_id })
      .from(users)
      .where(inArray(users.email, fundadorEmails));
    for (const u of fundadores) {
      if (u.tenant_id && !ids.includes(u.tenant_id)) ids.push(u.tenant_id);
    }
  }
  return ids;
}

// Datos de actividad compartidos entre endpoints
async function getActividadMaps() {
  const ultimosLogin = await db
    .select({ tenant_id: refresh_tokens.tenant_id, ultimo: max(refresh_tokens.created_at) })
    .from(refresh_tokens)
    .groupBy(refresh_tokens.tenant_id);
  const loginMap = new Map(ultimosLogin.map((r) => [r.tenant_id, r.ultimo]));

  const hace30 = new Date(Date.now() - 30 * 86400000);
  const factUlt30 = await db
    .select({ tenant_id: facturas.tenant_id, total: count() })
    .from(facturas)
    .where(gte(facturas.created_at, hace30))
    .groupBy(facturas.tenant_id);
  const factMap = new Map(factUlt30.map((r) => [r.tenant_id, Number(r.total)]));

  const factTotal = await db
    .select({ tenant_id: facturas.tenant_id, total: count() })
    .from(facturas)
    .groupBy(facturas.tenant_id);
  const factTotalMap = new Map(factTotal.map((r) => [r.tenant_id, Number(r.total)]));

  return { loginMap, factMap, factTotalMap };
}

// Guarded by authenticate + requireFundador at the parent router; actor is recorded.
router.post("/empresas/:id/suscripciones/adoptar",async(req,res,next)=>{
 try {if(req.body.confirm_preserve_recorded_dates!==true)return res.status(400).json({error:"Confirma la revisión histórica y conservación de fechas."});
 return res.json(await adoptLegacySubscriptions(req.params.id as string,req.userId));}catch(e){next(e);}
});
router.post("/empresas/:id/suscripciones/:product/:action",async(req,res,next)=>{
 const {id,product,action}=req.params;
 if(!["erp","pos","facturacion","nomina"].includes(product as string)||!["suspend","restore","archive"].includes(action as string))return res.status(400).json({error:"Acción de suscripción inválida."});
 try{return res.json(await setSubscriptionRestriction(id as string,product as "erp",action as "suspend",new Date(),req.userId));}catch(e){next(e);}
});

// ── GET /api/fundador/metricas ────────────────────────────────────────────────

router.get("/metricas", async (_req, res, next) => {
  try {
    const excluir = await getSistemaTenantIds();
    const empresaRows = await db
      .select({
        id: tenants.id,
        activo: tenants.activo,
        precio_anual: plans.precio_anual_cop,
        plan_ends_at: tenants.plan_ends_at,
        plan_starts_at: tenants.plan_starts_at,
        created_at: tenants.created_at,
        onboarding_completado: tenants.onboarding_completado,
        cac_cop: tenants.cac_cop,
        ultimo_pago_confirmado_at: tenants.ultimo_pago_confirmado_at,
      })
      .from(tenants)
      .innerJoin(plans, eq(plans.id, tenants.plan_id))
      .where(excluir.length ? notInArray(tenants.id, excluir) : undefined);

    const activas = empresaRows.filter((e) => e.activo);
    const financial = await subscriptionMetrics(new Date(),excluir);
    const {arr,mrr}=financial;
    const acv=financial.paying_tenants?Math.round(arr/financial.paying_tenants):0;
    const inicioMes=new Date();inicioMes.setUTCDate(1);inicioMes.setUTCHours(0,0,0,0);
    const nuevasMes=empresaRows.filter(e=>e.created_at>=inicioMes);
    // Historic MRR deltas need event-time contract prices; don't infer them from signup dates.
    const mrrNuevo=null,mrrChurned=null;
    const revenueConfirmado=financial.cash_received_month;

    const vencenPronto = activas.filter((e) => {
      const d = (new Date(e.plan_ends_at).getTime() - Date.now()) / 86400000;
      return d < 30;
    }).length;

    const gastosRows = await db.select().from(gastos_internos);
    const gastosAnuales = anualizar(gastosRows);

    const { loginMap, factMap } = await getActividadMaps();
    let riesgoAlto = 0; let riesgoMedio = 0;
    const cacValues = activas.filter((e) => e.cac_cop).map((e) => e.cac_cop!);
    const cacPromedio = cacValues.length > 0
      ? Math.round(cacValues.reduce((s, v) => s + v, 0) / cacValues.length)
      : null;

    for (const e of activas) {
      const ul = loginMap.get(e.id);
      const diasSinLogin = ul ? Math.floor((Date.now() - new Date(ul).getTime()) / 86400000) : null;
      const diasPlanVence = Math.floor((new Date(e.plan_ends_at).getTime() - Date.now()) / 86400000);
      const { nivel } = calcularRiesgo({ diasSinLogin, facturasUlt30: factMap.get(e.id) ?? 0, diasPlanVence, onboardingCompletado: e.onboarding_completado });
      if (nivel === "alto") riesgoAlto++;
      else if (nivel === "medio") riesgoMedio++;
    }

    const ltv = acv > 0 ? Math.round(acv * 3) : null; // 3 años promedio estimado

    res.json({
      arr, mrr, acv, ltv_estimado: ltv,
      mrr_nuevo: mrrNuevo,
      mrr_churned_aprox: mrrChurned,
      mrr_neto: null,
      revenue_confirmado_mes: revenueConfirmado,
      revenue_pendiente_mes: null,
      subscription_metrics:financial,
      cac_promedio: cacPromedio,
      payback_meses: cacPromedio && mrr > 0 && activas.length > 0
        ? Math.round(cacPromedio / (mrr / activas.length))
        : null,
      total_empresas: empresaRows.length,
      empresas_activas: activas.length,
      nuevas_este_mes: nuevasMes.length,
      vencen_pronto: vencenPronto,
      gastos_anuales: gastosAnuales,
      ganancia_estimada: arr - gastosAnuales,
      empresas_riesgo_alto: riesgoAlto,
      empresas_riesgo_medio: riesgoMedio,
    });
  } catch (err) { next(err); }
});

// ── GET /api/fundador/empresas ────────────────────────────────────────────────

router.get("/empresas", async (_req, res, next) => {
  try {
    const excluir = await getSistemaTenantIds();
    const rows = await db
      .select({
        id: tenants.id, nombre: tenants.nombre, nit: tenants.nit,
        activo: tenants.activo, subscription_model_version:tenants.subscription_model_version, correo: tenants.correo, telefono: tenants.telefono,
        ciudad: tenants.ciudad, created_at: tenants.created_at,
        plan_starts_at: tenants.plan_starts_at, plan_ends_at: tenants.plan_ends_at,
        onboarding_completado: tenants.onboarding_completado,
        fuente_adquisicion: tenants.fuente_adquisicion,
        cac_cop: tenants.cac_cop,
        ultimo_pago_confirmado_at: tenants.ultimo_pago_confirmado_at,
        plan_nombre: plans.nombre, precio_anual: plans.precio_anual_cop,
      })
      .from(tenants)
      .innerJoin(plans, eq(plans.id, tenants.plan_id))
      .where(excluir.length ? notInArray(tenants.id, excluir) : undefined)
      .orderBy(tenants.nombre);

    const { loginMap, factMap, factTotalMap } = await getActividadMaps();

    const contracts=await db.select().from(product_subscriptions).where(rows.length?inArray(product_subscriptions.tenant_id,rows.map(r=>r.id)):sql`false`);
    const resultado = rows.map((e) => {
      const ul = loginMap.get(e.id);
      const diasSinLogin = ul ? Math.floor((Date.now() - new Date(ul).getTime()) / 86400000) : null;
      const diasPlanVence = Math.floor((new Date(e.plan_ends_at).getTime() - Date.now()) / 86400000);
      const facturasUlt30 = factMap.get(e.id) ?? 0;
      const { score, nivel } = calcularRiesgo({ diasSinLogin, facturasUlt30, diasPlanVence, onboardingCompletado: e.onboarding_completado });
      return {
        ...e,
        subscriptions:contracts.filter(s=>s.tenant_id===e.id).map(s=>({product:s.product,state:subscriptionState(s),ends_at:s.ends_at})),
        ultimo_login: ul ?? null, dias_sin_login: diasSinLogin,
        facturas_ult30: facturasUlt30, facturas_total: factTotalMap.get(e.id) ?? 0,
        dias_plan_vence: diasPlanVence, riesgo_score: score, riesgo_nivel: nivel,
        ltv_estimado: e.precio_anual ? e.precio_anual * 3 : null,
      };
    });

    resultado.sort((a, b) => b.riesgo_score - a.riesgo_score);
    res.json(resultado);
  } catch (err) { next(err); }
});

// ── PATCH /api/fundador/empresas/:id/meta ─────────────────────────────────────

router.patch("/empresas/:id/meta", async (req, res, next) => {
  try {
    const { fuente_adquisicion, cac_cop } = req.body as { fuente_adquisicion?: string; cac_cop?: number };
    const [t] = await db
      .update(tenants)
      .set({
        ...(fuente_adquisicion !== undefined && { fuente_adquisicion }),
        ...(cac_cop !== undefined && { cac_cop }),
      })
      .where(eq(tenants.id, req.params.id))
      .returning({ id: tenants.id });
    if (!t) { res.status(404).json({ error: "Empresa no encontrada." }); return; }
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── PATCH /api/fundador/empresas/:id/confirmar-pago ───────────────────────────

router.patch("/empresas/:id/confirmar-pago", async (req, res, next) => {
  try {
    const [t] = await db
      .update(tenants)
      .set({ ultimo_pago_confirmado_at: new Date() })
      .where(eq(tenants.id, req.params.id))
      .returning({ id: tenants.id });
    if (!t) { res.status(404).json({ error: "Empresa no encontrada." }); return; }
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── Pipeline de retención ─────────────────────────────────────────────────────

router.get("/retencion", async (_req, res, next) => {
  try {
    const rows = await db
      .select({
        id: retencion_seguimiento.id,
        etapa: retencion_seguimiento.etapa,
        notas: retencion_seguimiento.notas,
        responsable: retencion_seguimiento.responsable,
        proxima_accion_at: retencion_seguimiento.proxima_accion_at,
        updated_at: retencion_seguimiento.updated_at,
        tenant_id: tenants.id,
        tenant_nombre: tenants.nombre,
        correo: tenants.correo,
        telefono: tenants.telefono,
        plan_nombre: plans.nombre,
        precio_anual: plans.precio_anual_cop,
        plan_ends_at: tenants.plan_ends_at,
      })
      .from(retencion_seguimiento)
      .innerJoin(tenants, eq(tenants.id, retencion_seguimiento.tenant_id))
      .innerJoin(plans, eq(plans.id, tenants.plan_id))
      .orderBy(retencion_seguimiento.updated_at);
    res.json(rows);
  } catch (err) { next(err); }
});

router.post("/retencion", async (req, res, next) => {
  try {
    const { tenant_id, etapa, notas, responsable, proxima_accion_at } = req.body as {
      tenant_id: string; etapa?: string; notas?: string; responsable?: string; proxima_accion_at?: string;
    };
    if (!tenant_id) { res.status(400).json({ error: "Campo requerido: tenant_id." }); return; }

    const existing = await db
      .select({ id: retencion_seguimiento.id })
      .from(retencion_seguimiento)
      .where(eq(retencion_seguimiento.tenant_id, tenant_id))
      .limit(1);

    const values = {
      etapa: (etapa ?? "en_riesgo") as "en_riesgo" | "contactado" | "en_negociacion" | "renovado" | "cancelado",
      notas: notas ?? null,
      responsable: responsable ?? null,
      proxima_accion_at: proxima_accion_at ? new Date(proxima_accion_at) : null,
      updated_at: new Date(),
    };

    if (existing.length > 0) {
      await db.update(retencion_seguimiento).set(values).where(eq(retencion_seguimiento.tenant_id, tenant_id));
    } else {
      await db.insert(retencion_seguimiento).values({ tenant_id, ...values });
    }
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── GET /api/fundador/renovaciones ───────────────────────────────────────────

router.get("/renovaciones", async (req, res, next) => {
  try {
    const dias = Number((req.query as { dias?: string }).dias ?? 90);
    const hasta = new Date(Date.now() + dias * 86400000);
    const ahora = new Date();
    const excluir = await getSistemaTenantIds();

    const rows = await db
      .select({
        id: tenants.id, nombre: tenants.nombre, correo: tenants.correo,
        telefono: tenants.telefono, plan_ends_at: tenants.plan_ends_at,
        plan_nombre: plans.nombre, precio_anual: plans.precio_anual_cop,
        ultimo_pago_confirmado_at: tenants.ultimo_pago_confirmado_at,
      })
      .from(tenants)
      .innerJoin(plans, eq(plans.id, tenants.plan_id))
      .where(and(
        eq(tenants.activo, true),
        gte(tenants.plan_ends_at, ahora),
        lte(tenants.plan_ends_at, hasta),
        excluir.length > 0 ? notInArray(tenants.id, excluir) : undefined,
      ))
      .orderBy(tenants.plan_ends_at);

    res.json(
      rows.map((r) => ({
        ...r,
        dias_para_vencer: Math.ceil((new Date(r.plan_ends_at).getTime() - Date.now()) / 86400000),
      })),
    );
  } catch (err) { next(err); }
});

// ── GET /api/fundador/embajadores ─────────────────────────────────────────────

router.get("/embajadores", async (_req, res, next) => {
  try {
    const activas = await db
      .select({
        id: tenants.id, nombre: tenants.nombre, correo: tenants.correo,
        telefono: tenants.telefono, created_at: tenants.created_at,
        plan_nombre: plans.nombre,
      })
      .from(tenants)
      .innerJoin(plans, eq(plans.id, tenants.plan_id))
      .where(eq(tenants.activo, true));

    const { loginMap, factTotalMap } = await getActividadMaps();

    const candidatos = activas
      .map((t) => {
        const ul = loginMap.get(t.id);
        const diasSinLogin = ul ? Math.floor((Date.now() - new Date(ul).getTime()) / 86400000) : 999;
        const factTotal = factTotalMap.get(t.id) ?? 0;
        const diasActivo = Math.floor((Date.now() - new Date(t.created_at).getTime()) / 86400000);
        return { ...t, dias_sin_login: diasSinLogin, facturas_total: factTotal, dias_activo: diasActivo };
      })
      .filter((t) => t.dias_sin_login < 14 && t.facturas_total >= 5)
      .sort((a, b) => b.facturas_total - a.facturas_total)
      .slice(0, 10);

    res.json(candidatos);
  } catch (err) { next(err); }
});

// ── GET /api/fundador/contadores ──────────────────────────────────────────────

router.get("/contadores", async (_req, res, next) => {
  try {
    // Solo accesos de rol "contador" — no admins ni otros roles
    const accesos = await db
      .select({
        user_id: user_accesos.user_id,
        tenant_id: user_accesos.tenant_id,
        nombre: tenants.nombre,
        plan: plans.nombre,
        precio_anual: plans.precio_anual_cop,
      })
      .from(user_accesos)
      .innerJoin(tenants, eq(tenants.id, user_accesos.tenant_id))
      .innerJoin(plans, eq(plans.id, tenants.plan_id))
      .where(eq(user_accesos.role, "contador"));

    const userIds = [...new Set(accesos.map((a) => a.user_id))];
    if (userIds.length === 0) { res.json([]); return; }

    const usersRows = await db
      .select({ id: users.id, nombre: users.nombre, email: users.email })
      .from(users)
      .where(inArray(users.id, userIds));

    const comisiones = await db
      .select({ contador_user_id: comisiones_contador.contador_user_id, pagada: comisiones_contador.pagada, valor: comisiones_contador.valor_cop })
      .from(comisiones_contador);

    const comisionMap = new Map<string, { pendiente: number; pagada: number }>();
    for (const c of comisiones) {
      const prev = comisionMap.get(c.contador_user_id) ?? { pendiente: 0, pagada: 0 };
      if (c.pagada) prev.pagada += c.valor; else prev.pendiente += c.valor;
      comisionMap.set(c.contador_user_id, prev);
    }

    res.json(
      usersRows.map((u) => {
        const misEmpresas = accesos.filter((a) => a.user_id === u.id);
        const com = comisionMap.get(u.id) ?? { pendiente: 0, pagada: 0 };
        return {
          ...u,
          empresas_gestionadas: misEmpresas.length,
          empresas: misEmpresas,
          comision_pendiente: com.pendiente,
          comision_pagada: com.pagada,
        };
      }),
    );
  } catch (err) { next(err); }
});

// ── Gastos internos ───────────────────────────────────────────────────────────

router.get("/gastos", async (_req, res, next) => {
  try {
    const rows = await db.select().from(gastos_internos).orderBy(gastos_internos.created_at);
    const totalMensual = rows.filter((g) => g.activo).reduce((s, g) => s + (g.frecuencia === "mensual" ? g.monto_cop : Math.round(g.monto_cop / 12)), 0);
    res.json({ gastos: rows, total_mensual: totalMensual, total_anual: anualizar(rows) });
  } catch (err) { next(err); }
});

router.post("/gastos", async (req, res, next) => {
  try {
    const { concepto, proveedor, monto_cop, frecuencia, notas } = req.body as { concepto: string; proveedor?: string; monto_cop: number; frecuencia: string; notas?: string; };
    if (!concepto || !monto_cop || !frecuencia) { res.status(400).json({ error: "Campos requeridos." }); return; }
    const [g] = await db.insert(gastos_internos).values({ concepto, proveedor: proveedor ?? null, monto_cop, frecuencia: frecuencia as "mensual" | "anual" | "unico", notas: notas ?? null }).returning();
    res.status(201).json(g);
  } catch (err) { next(err); }
});

router.patch("/gastos/:id/toggle", async (req, res, next) => {
  try {
    const [g] = await db.select().from(gastos_internos).where(eq(gastos_internos.id, req.params.id));
    if (!g) { res.status(404).json({ error: "No encontrado." }); return; }
    const [u] = await db.update(gastos_internos).set({ activo: !g.activo }).where(eq(gastos_internos.id, req.params.id)).returning();
    res.json(u);
  } catch (err) { next(err); }
});

router.delete("/gastos/:id", async (req, res, next) => {
  try {
    await db.delete(gastos_internos).where(eq(gastos_internos.id, req.params.id));
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── Comisiones ────────────────────────────────────────────────────────────────

router.get("/comisiones", async (_req, res, next) => {
  try {
    const rows = await db
      .select({ id: comisiones_contador.id, tipo: comisiones_contador.tipo, ano_renovacion: comisiones_contador.ano_renovacion, porcentaje: comisiones_contador.porcentaje, base_cop: comisiones_contador.base_cop, valor_cop: comisiones_contador.valor_cop, pagada: comisiones_contador.pagada, fecha_pago: comisiones_contador.fecha_pago, notas: comisiones_contador.notas, created_at: comisiones_contador.created_at, contador_nombre: users.nombre, contador_email: users.email, empresa_nombre: tenants.nombre })
      .from(comisiones_contador)
      .innerJoin(users, eq(users.id, comisiones_contador.contador_user_id))
      .innerJoin(tenants, eq(tenants.id, comisiones_contador.tenant_id))
      .orderBy(desc(comisiones_contador.created_at));
    res.json(rows);
  } catch (err) { next(err); }
});

router.post("/comisiones", async (req, res, next) => {
  try {
    const { contador_user_id, tenant_id, tipo, ano_renovacion, porcentaje, base_cop, notas } = req.body as { contador_user_id: string; tenant_id: string; tipo: string; ano_renovacion?: number; porcentaje: number; base_cop: number; notas?: string; };
    if (!contador_user_id || !tenant_id || !tipo || !porcentaje || !base_cop) { res.status(400).json({ error: "Campos requeridos." }); return; }
    const valor_cop = Math.round((base_cop * porcentaje) / 100);
    const [c] = await db.insert(comisiones_contador).values({ contador_user_id, tenant_id, tipo: tipo as "venta_inicial" | "renovacion", ano_renovacion: ano_renovacion ?? 1, porcentaje: String(porcentaje), base_cop, valor_cop, notas: notas ?? null }).returning();
    res.status(201).json(c);
  } catch (err) { next(err); }
});

router.patch("/comisiones/:id/pagar", async (req, res, next) => {
  try {
    const [c] = await db.update(comisiones_contador).set({ pagada: true, fecha_pago: new Date() }).where(and(eq(comisiones_contador.id, req.params.id), eq(comisiones_contador.pagada, false))).returning();
    if (!c) { res.status(404).json({ error: "No encontrada o ya pagada." }); return; }
    res.json(c);
  } catch (err) { next(err); }
});

// ── Leads ─────────────────────────────────────────────────────────────────────

router.get("/leads", async (_req, res, next) => {
  try {
    const rows = await db.select().from(leads_doravia).orderBy(desc(leads_doravia.updated_at));
    res.json(rows);
  } catch (err) { next(err); }
});

router.post("/leads", async (req, res, next) => {
  try {
    const body = req.body as { empresa: string; contacto?: string; email?: string; telefono?: string; fuente?: string; etapa?: string; valor_potencial_cop?: number; notas?: string; responsable?: string; };
    if (!body.empresa) { res.status(400).json({ error: "Campo requerido: empresa." }); return; }
    const [l] = await db.insert(leads_doravia).values({
      empresa: body.empresa, contacto: body.contacto ?? null, email: body.email ?? null,
      telefono: body.telefono ?? null, fuente: (body.fuente as any) ?? null,
      etapa: (body.etapa as any) ?? "prospecto",
      valor_potencial_cop: body.valor_potencial_cop ?? null,
      notas: body.notas ?? null, responsable: body.responsable ?? null,
    }).returning();
    res.status(201).json(l);
  } catch (err) { next(err); }
});

router.patch("/leads/:id", async (req, res, next) => {
  try {
    const body = req.body as { empresa?: string; contacto?: string; email?: string; telefono?: string; fuente?: string; etapa?: string; valor_potencial_cop?: number; notas?: string; responsable?: string; };
    const [l] = await db.update(leads_doravia).set({ ...body, updated_at: new Date() } as any).where(eq(leads_doravia.id, req.params.id)).returning();
    if (!l) { res.status(404).json({ error: "Lead no encontrado." }); return; }
    res.json(l);
  } catch (err) { next(err); }
});

router.delete("/leads/:id", async (req, res, next) => {
  try {
    await db.delete(leads_doravia).where(eq(leads_doravia.id, req.params.id));
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── GET /api/fundador/marketing ───────────────────────────────────────────────

router.get("/marketing", async (_req, res, next) => {
  try {
    const allTenants = await db
      .select({ id: tenants.id, activo: tenants.activo, onboarding_completado: tenants.onboarding_completado, created_at: tenants.created_at, plan_nombre: plans.nombre, plan_slug: plans.slug, nombre: tenants.nombre, correo: tenants.correo, telefono: tenants.telefono, fuente_adquisicion: tenants.fuente_adquisicion })
      .from(tenants)
      .innerJoin(plans, eq(plans.id, tenants.plan_id));

    const conFacturas = await db.selectDistinct({ tenant_id: facturas.tenant_id }).from(facturas);
    const conFacturasSet = new Set(conFacturas.map((f) => f.tenant_id));

    const haceUnaS = new Date(Date.now() - 7 * 86400000);
    const haceUnM = new Date(Date.now() - 30 * 86400000);
    const hace60 = new Date(Date.now() - 60 * 86400000);

    const planDist: Record<string, number> = {};
    const fuenteDist: Record<string, number> = {};
    for (const t of allTenants) {
      planDist[t.plan_nombre] = (planDist[t.plan_nombre] ?? 0) + 1;
      const f = t.fuente_adquisicion ?? "sin_registrar";
      fuenteDist[f] = (fuenteDist[f] ?? 0) + 1;
    }

    const { loginMap, factMap } = await getActividadMaps();

    const empresasRiesgo = allTenants
      .filter((t) => t.activo)
      .map((t) => {
        const ul = loginMap.get(t.id);
        const diasSinLogin = ul ? Math.floor((Date.now() - new Date(ul).getTime()) / 86400000) : null;
        const { nivel, score } = calcularRiesgo({ diasSinLogin, facturasUlt30: factMap.get(t.id) ?? 0, diasPlanVence: null, onboardingCompletado: t.onboarding_completado });
        return { ...t, dias_sin_login: diasSinLogin, riesgo_nivel: nivel, riesgo_score: score };
      })
      .filter((t) => t.riesgo_nivel !== "bajo")
      .sort((a, b) => b.riesgo_score - a.riesgo_score)
      .slice(0, 20);

    res.json({
      funnel: {
        total: allTenants.length,
        activas: allTenants.filter((t) => t.activo).length,
        onboarding_completo: allTenants.filter((t) => t.onboarding_completado).length,
        con_facturas: conFacturasSet.size,
        sin_facturas: allTenants.filter((t) => !conFacturasSet.has(t.id)).length,
      },
      crecimiento: {
        nuevas_esta_semana: allTenants.filter((t) => new Date(t.created_at) >= haceUnaS).length,
        nuevas_este_mes: allTenants.filter((t) => new Date(t.created_at) >= haceUnM).length,
        mes_anterior: allTenants.filter((t) => new Date(t.created_at) >= hace60 && new Date(t.created_at) < haceUnM).length,
        variacion_pct: null,
      },
      distribucion_planes: planDist,
      distribucion_fuentes: fuenteDist,
      sin_fuente: allTenants.filter((t) => !t.fuente_adquisicion).length,
      empresas_sin_fuente: allTenants.filter((t) => !t.fuente_adquisicion).map((t) => ({ id: t.id, nombre: t.nombre })),
      empresas_para_outreach: empresasRiesgo,
    });
  } catch (err) { next(err); }
});

// ── POST /api/fundador/ia ─────────────────────────────────────────────────────

router.post("/ia", async (req, res, next) => {
  try {
    const { pregunta, contexto, historial } = req.body as { pregunta: string; contexto?: string; historial?: { role: "user" | "assistant"; content: string }[] };
    if (!pregunta?.trim()) { res.status(400).json({ error: "Campo requerido: pregunta." }); return; }

    const anthropic = legacyAIClient;

    const mensajesPrevios = (historial ?? []).slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const msg = await anthropic.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 1024,
      system: `Eres un experto en marketing para SaaS B2B en el mercado colombiano de pymes.
Trabajas con los fundadores de Doravia, un ERP contable y de facturación electrónica para empresas colombianas.
Tu trabajo es ayudar a la CEO de Marketing a crecer clientes, mejorar retención y generar contenido efectivo.
Responde en español, sé concreto y orientado a la acción. Máximo 350 palabras.
${contexto ? `\nContexto actual:\n${contexto}` : ""}`,
      messages: [
        ...mensajesPrevios,
        { role: "user", content: pregunta },
      ],
    });

    const respuesta = msg.content[0]?.type === "text" ? msg.content[0].text : "Sin respuesta.";
    res.json({ respuesta });
  } catch (err) { next(err); }
});

// ── GET /api/fundador/registros-pendientes ────────────────────────────────────
router.get("/registros-pendientes", async (_req, res, next) => {
  try {
    const pendientes = await db
      .select({
        id: pending_registrations.id,
        nit: pending_registrations.nit,
        tenant_nombre: pending_registrations.tenant_nombre,
        usuario_nombre: pending_registrations.usuario_nombre,
        email: pending_registrations.email,
        plan_slug: pending_registrations.plan_slug,
        wompi_reference: pending_registrations.wompi_reference,
        expires_at: pending_registrations.expires_at,
        created_at: pending_registrations.created_at,
      })
      .from(pending_registrations)
      .where(isNull(pending_registrations.completed_at))
      .orderBy(desc(pending_registrations.created_at));

    return res.json(pendientes);
  } catch (err) {
    console.error("Error en GET /fundador/registros-pendientes:", err);
    next(err);
  }
});

// POST /api/fundador/activar-registro/:id
// Activa un pending_registration sin pago — útil en desarrollo/QA y cuando el fundador
// quiere confirmar manualmente un registro (ej. pago por fuera).
// Protegido por requireFundador. En producción, solo el fundador puede usarlo.
router.post("/activar-registro/:id", async (req, res) => {
  const { id } = req.params;

  const [pending] = await db
    .select()
    .from(pending_registrations)
    .where(eq(pending_registrations.id, id))
    .limit(1);

  if (!pending) return res.status(404).json({ error: "Registro pendiente no encontrado." });
  if (pending.completed_at) return res.status(409).json({ error: "Este registro ya fue completado.", tenant_id: null });

  const [plan] = await db.select().from(plans).where(eq(plans.slug, pending.plan_slug)).limit(1);
  if (!plan) return res.status(422).json({ error: `Plan "${pending.plan_slug}" no encontrado en DB. Corre db:seed primero.` });

  const [nitExistente] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.nit, pending.nit)).limit(1);
  if (nitExistente) return res.status(422).json({ error: `Ya existe un tenant con NIT ${pending.nit}.` });

  const ahora = new Date();
  const planFin = new Date(ahora);
  planFin.setFullYear(planFin.getFullYear() + 1);

  const { tenant, user } = await db.transaction(async (tx) => {
    const [tenant] = await tx.insert(tenants).values({
      nombre: pending.tenant_nombre,
      nit: pending.nit,
      plan_id: plan.id,
      plan_starts_at: ahora,
      plan_ends_at: planFin,
      activo: true,
      ultimo_pago_confirmado_at: ahora,
    }).returning();

    const [user] = await tx.insert(users).values({
      tenant_id: tenant.id,
      email: pending.email,
      nombre: pending.usuario_nombre,
      role: "admin",
      password_hash: pending.password_hash,
    }).returning();

    await tx.update(pending_registrations)
      .set({ completed_at: ahora })
      .where(eq(pending_registrations.id, pending.id));

    return { tenant, user };
  });

  console.log(`[fundador] Registro activado manualmente: ${tenant.nombre} (${tenant.nit}) — ${user.email}`);
  res.status(201).json({
    ok: true,
    tenant_id: tenant.id,
    tenant_nombre: tenant.nombre,
    nit: tenant.nit,
    plan: plan.slug,
    email: user.email,
    plan_ends_at: planFin.toISOString(),
  });
});

// ── GET /api/fundador/plan-features — lista todos los planes con sus features ──
router.get("/plan-features", async (_req, res, next) => {
  try {
    const allPlans = await db.select().from(plans).orderBy(plans.product, plans.precio_anual_cop);
    const allFeatures = await db.select().from(plan_features);

    const featuresByPlan = new Map<string, Record<string, boolean>>();
    for (const f of allFeatures) {
      if (!featuresByPlan.has(f.plan_id)) featuresByPlan.set(f.plan_id, {});
      featuresByPlan.get(f.plan_id)![f.feature_key] = f.enabled;
    }

    const result = allPlans.map((p) => ({
      id: p.id,
      slug: p.slug,
      nombre: p.nombre,
      product: p.product,
      precio_anual_cop: p.precio_anual_cop,
      features: featuresByPlan.get(p.id) ?? {},
    }));

    res.json(result);
  } catch (err) { next(err); }
});

// ── PATCH /api/fundador/plan-features/:planId/:featureKey ─────────────────────
router.patch("/plan-features/:planId/:featureKey", async (req, res, next) => {
  try {
    const { planId, featureKey } = req.params;
    const { enabled, changed_by } = req.body as { enabled?: boolean; changed_by?: string };
    if (typeof enabled !== "boolean") {
      return res.status(400).json({ error: "Campo requerido: enabled (boolean)." });
    }

    const [plan] = await db.select().from(plans).where(eq(plans.id, planId)).limit(1);
    if (!plan) return res.status(404).json({ error: "Plan no encontrado." });

    // Leer valor anterior para el audit
    const [existing] = await db
      .select({ enabled: plan_features.enabled })
      .from(plan_features)
      .where(and(eq(plan_features.plan_id, planId), eq(plan_features.feature_key, featureKey)))
      .limit(1);

    const [upserted] = await db
      .insert(plan_features)
      .values({ plan_id: planId, feature_key: featureKey, enabled })
      .onConflictDoUpdate({
        target: [plan_features.plan_id, plan_features.feature_key],
        set: { enabled, updated_at: sql`now()` },
      })
      .returning();

    // Audit trail: escribe siempre, incluso cuando old_value === new_value (permite detectar toques)
    await db.insert(plan_feature_changes).values({
      plan_id: planId,
      feature_key: featureKey,
      old_value: existing?.enabled ?? null,
      new_value: enabled,
      changed_by: changed_by ?? "fundador",
    });

    res.json({ ok: true, plan_id: planId, feature_key: featureKey, enabled, old_value: existing?.enabled ?? null });
    void upserted;
  } catch (err) { next(err); }
});

// ── GET /api/fundador/consumo-dian ────────────────────────────────────────────
router.get("/consumo-dian", async (_req, res, next) => {
  try {
    const { loginMap } = await getActividadMaps();
    void loginMap; // usado en otros endpoints, aquí solo para consistencia del helper
    const rows = await db
      .select({
        id: tenants.id,
        nombre: tenants.nombre,
        nit: tenants.nit,
        facturas_mes_actual: tenants.facturas_mes_actual,
        plemsi_ambiente: tenants.plemsi_ambiente,
        plemsi_habilitado: tenants.plemsi_habilitado,
      })
      .from(tenants)
      .where(eq(tenants.activo, true))
      .orderBy(desc(tenants.facturas_mes_actual));

    const totalMes = rows.reduce((s, r) => s + (r.facturas_mes_actual ?? 0), 0);
    res.json({ total_mes: totalMes, tenants: rows });
  } catch (err) { next(err); }
});

// ── FASE 10 — Nómina electrónica: consumo de pool por tenant ─────────────────

// GET /api/fundador/nomina/consumo — pool de nómina de cada tenant que la tiene activa
router.get("/nomina/consumo", async (_req, res, next) => {
  try {
    const rows = await db
      .select({
        tenant_id: tenants.id,
        nombre: tenants.nombre,
        nit: tenants.nit,
        plan_slug: pool_documentos_nomina_tenant.plan_slug,
        documentos_incluidos: pool_documentos_nomina_tenant.documentos_incluidos,
        documentos_consumidos_ciclo: pool_documentos_nomina_tenant.documentos_consumidos_ciclo,
        documentos_acumulados_previos: pool_documentos_nomina_tenant.documentos_acumulados_previos,
        documentos_adicionales_comprados: pool_documentos_nomina_tenant.documentos_adicionales_comprados,
        fecha_renovacion: pool_documentos_nomina_tenant.fecha_renovacion,
        limite_acumulacion: pool_documentos_nomina_tenant.limite_acumulacion,
      })
      .from(pool_documentos_nomina_tenant)
      .innerJoin(tenants, eq(tenants.id, pool_documentos_nomina_tenant.tenant_id))
      .orderBy(desc(pool_documentos_nomina_tenant.documentos_consumidos_ciclo));

    const conAlerta = rows.filter((r) => {
      const disponibles = r.documentos_incluidos + r.documentos_acumulados_previos + r.documentos_adicionales_comprados - r.documentos_consumidos_ciclo;
      return disponibles <= Math.ceil(r.documentos_incluidos * 0.1);
    });

    res.json({ tenants: rows, alertas_cerca_limite: conAlerta.map((r) => r.tenant_id) });
  } catch (err) { next(err); }
});

// POST /api/fundador/nomina/activar — asigna/actualiza el plan de nómina de un tenant
router.post("/nomina/activar", async (req, res, next) => {
  try {
    const { tenant_id, plan_slug, fecha_renovacion } = req.body as {
      tenant_id?: string; plan_slug?: string; fecha_renovacion?: string;
    };
    if (!tenant_id || !plan_slug || !fecha_renovacion) {
      return res.status(400).json({ error: "Campos requeridos: tenant_id, plan_slug, fecha_renovacion." });
    }

    const [plan] = await db.select().from(plans)
      .where(and(eq(plans.slug, plan_slug), eq(plans.product, "nomina"))).limit(1);
    if (!plan) return res.status(400).json({ error: "plan_slug no corresponde a un plan de nómina válido." });

    const [owner]=await db.select().from(tenants).where(eq(tenants.id,tenant_id));
    if(owner?.subscription_model_version===2)return res.status(409).json({error:"El cupo y la vigencia requieren un pago aplicado o una decisión comercial auditada.",code:"USE_PAY002"});
    const documentosIncluidos = plan.document_limit ?? 999_999; // null = ilimitado (Plus/Pro)

    const [pool] = await db
      .insert(pool_documentos_nomina_tenant)
      .values({
        tenant_id,
        plan_slug,
        documentos_incluidos: documentosIncluidos,
        fecha_renovacion,
        limite_acumulacion: documentosIncluidos * 2,
      })
      .onConflictDoUpdate({
        target: pool_documentos_nomina_tenant.tenant_id,
        set: {
          plan_slug,
          documentos_incluidos: documentosIncluidos,
          fecha_renovacion,
          limite_acumulacion: documentosIncluidos * 2,
          updated_at: new Date(),
        },
      })
      .returning();

    await activarSuscripcionProducto(tenant_id, plan_slug);
    res.status(201).json(pool);
  } catch (err) { next(err); }
});

// PATCH /api/fundador/nomina/config-global — activa/desactiva el banner de advertencia
// (docs/NOMINA-DEUDA-TECNICA.md: debe permanecer activo hasta cerrar los 3 pendientes).
router.patch("/nomina/config-global", async (req, res, next) => {
  try {
    const { banner_activo, banner_mensaje } = req.body as { banner_activo?: boolean; banner_mensaje?: string };
    if (banner_activo === undefined && banner_mensaje === undefined) {
      return res.status(400).json({ error: "Campos permitidos: banner_activo, banner_mensaje." });
    }

    const patch: Partial<typeof nomina_config_global.$inferInsert> = {
      actualizado_por: req.userId,
      updated_at: new Date(),
    };
    if (banner_activo !== undefined) patch.banner_activo = banner_activo;
    if (banner_mensaje !== undefined) patch.banner_mensaje = banner_mensaje;

    const [config] = await db
      .insert(nomina_config_global)
      .values({ id: "global", ...patch })
      .onConflictDoUpdate({ target: nomina_config_global.id, set: patch })
      .returning();

    console.log(`[nomina-config-global] banner_activo=${config.banner_activo} actualizado por ${req.userId}`);
    res.json(config);
  } catch (err) { next(err); }
});

// ── GET /api/fundador/tax-parameters — todos los vigentes a una fecha ─────────
// ?fecha=YYYY-MM-DD opcional; por defecto hoy
router.get("/tax-parameters", async (req, res, next) => {
  try {
    const fecha = (req.query.fecha as string | undefined);
    const rows = await getAllTaxParameters(fecha);
    res.json(rows);
  } catch (err) { next(err); }
});

// ── GET /api/fundador/tax-parameters/:parametro — historial completo ──────────
router.get("/tax-parameters/:parametro", async (req, res, next) => {
  try {
    const historial = await getHistorialParametro(req.params.parametro);
    res.json(historial);
  } catch (err) { next(err); }
});

// ── POST /api/fundador/tax-parameters — insertar nueva vigencia ───────────────
// Rechaza si se traslapa con vigencia existente del mismo parámetro.
router.post("/tax-parameters", async (req, res, next) => {
  try {
    const body = req.body as {
      parametro?: string;
      descripcion?: string;
      valor?: string;
      unidad?: string;
      valido_desde?: string;
      valido_hasta?: string;
      fuente_normativa?: string;
      creado_por?: string;
    };
    const { parametro, descripcion, valor, unidad, valido_desde, valido_hasta, fuente_normativa, creado_por } = body;
    if (!parametro || !descripcion || !valor || !valido_desde || !valido_hasta) {
      return res.status(400).json({ error: "Campos requeridos: parametro, descripcion, valor, valido_desde, valido_hasta." });
    }
    const inserted = await insertTaxParameter({
      parametro,
      descripcion,
      valor,
      unidad: unidad ?? "cop",
      valido_desde,
      valido_hasta,
      fuente_normativa,
      creado_por,
    });
    res.status(201).json(inserted);
  } catch (err) {
    if (err instanceof TaxParamValidationError) {
      return res.status(422).json({ error: publicErrorMessage(err, "No se pudo completar la operación."), code: err.code });
    }
    next(err);
  }
});

// ── FASE 6 — Log de notificaciones enviadas ───────────────────────────────────

// GET /api/fundador/notifications?tenant_id=&limit=&status=
// Log consultable de la cola de notificaciones: filtra por tenant, estado, etc.
router.get("/notifications", async (req, res, next) => {
  try {
    const { tenant_id, status, limit: limitStr } = req.query as Record<string, string>;
    const limit = Math.min(Number(limitStr) || 50, 200);

    const filters: ReturnType<typeof and>[] = [];
    if (tenant_id) filters.push(eq(notification_queue.tenant_id, tenant_id));
    if (status)    filters.push(eq(notification_queue.status, status));

    const rows = await db
      .select({
        id:           notification_queue.id,
        tenant_id:    notification_queue.tenant_id,
        template:     notification_queue.template,
        channel:      notification_queue.channel,
        status:       notification_queue.status,
        scheduled_at: notification_queue.scheduled_at,
        sent_at:      notification_queue.sent_at,
        retry_count:  notification_queue.retry_count,
        error:        notification_queue.error,
        fecha_local:  notification_queue.fecha_local,
        ref_id:       notification_queue.ref_id,
        created_at:   notification_queue.created_at,
      })
      .from(notification_queue)
      .where(filters.length > 0 ? and(...(filters as [ReturnType<typeof and>])) : undefined)
      .orderBy(desc(notification_queue.created_at))
      .limit(limit);

    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// GET /api/fundador/notifications/in-app?limit= — alertas in-app del fundador (R7)
router.get("/notifications/in-app", async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 30, 100);
    const rows = await db
      .select()
      .from(notifications)
      .orderBy(desc(notifications.created_at))
      .limit(limit);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

export default router;
