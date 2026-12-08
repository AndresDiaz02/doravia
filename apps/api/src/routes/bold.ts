import {commercialOffer} from "@workspace/shared";
import { Router } from "../lib/safe-router.js";
import { db, plans, bold_payments } from "@workspace/db";
import { eq, and, isNull } from "drizzle-orm";
import { authenticate } from "../middleware/auth.js";
import { validateAccessSession } from "../services/auth.service.js";
import { generarFirma, BOLD_IDENTITY_KEY, boldCheckoutConfigured } from "../services/bold.service.js";
import { createBoldPurchase, checkBoldPayment } from "../services/bold-payment-integrity.service.js";
import { createRegistrationSecret, hashRegistrationSecret, registrationSecretExpiresAt } from "../services/registration-payment.service.js";

const router = Router();
function checkoutBlocked() {
  // No documented currency evidence is available from the current voucher.
  // Keep real new purchases closed until a verified adapter can activate them.
  return process.env.NODE_ENV === "production" || !boldCheckoutConfigured();
}

function annualOnly(cycle: unknown) { return cycle === undefined || cycle === "anual"; }

router.post("/intent", authenticate, async (req, res) => {
  try {
    if (checkoutBlocked()) return res.status(503).json({ error: "Las compras están temporalmente deshabilitadas. Intenta más tarde o contacta a soporte." });
    if (!req.body.plan_id || typeof req.body.plan_id !== "string") return res.status(400).json({ error: "plan_id es requerido." });
    if (!annualOnly(req.body.ciclo)) return res.status(409).json({ error: "Este ciclo no está disponible temporalmente. Elige el ciclo anual o contacta a soporte." });
    const [plan] = await db.select().from(plans).where(eq(plans.slug, req.body.plan_id)).limit(1);
    if (!plan) return res.status(404).json({ error: "Plan no encontrado." });
    if(commercialOffer(plan.slug)||plan.slug.includes("__com"))return res.status(409).json({error:"Catálogo provisional: cobros no habilitados",code:"COM002_COMMERCIAL_BLOCK"});
    const payment = await createBoldPurchase(plan, { tenant_id: req.tenantId, descripcion: `Suscripción Doravia — ${plan.nombre}` });
    const monto = Number(payment.monto);
    return res.json({ reference_id: payment.reference_id, firma: generarFirma(payment.reference_id, monto), api_key: BOLD_IDENTITY_KEY, monto });
  } catch {
    return res.status(422).json({ error: "No se pudo crear una compra válida." });
  }
});

// Billing status intentionally validates the session without requiring an
// unexpired subscription. It never uses a tenant supplied in the request body.
router.get("/status/:reference_id", async (req, res) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return res.status(401).json({ error: "Se requiere autenticación." });
  let tenantId: string;
  try { tenantId = (await validateAccessSession(header.slice(7))).payload.tenantId; }
  catch { return res.status(401).json({ error: "Token inválido o expirado." }); }
  try {
    const [payment] = await db.select().from(bold_payments).where(and(eq(bold_payments.reference_id, req.params.reference_id), eq(bold_payments.tenant_id, tenantId))).limit(1);
    if (!payment) return res.status(404).json({ error: "Referencia de pago no encontrada." });
    const current = await checkBoldPayment(payment.reference_id);
    return res.json({ reference_id: current.reference_id, estado: current.estado, application_state: current.application_state,
      plan_id: current.plan_id, transaction_id: current.transaction_id });
  } catch { return res.status(500).json({ error: "No se pudo comprobar el pago. Su registro se conserva." }); }
});

router.post("/public/intent", async (req, res) => {
  try {
    if (checkoutBlocked()) return res.status(503).json({ error: "Las compras están temporalmente deshabilitadas. Intenta más tarde o contacta a soporte." });
    const { plan_id, ciclo, registro_email } = req.body;
    if (typeof plan_id !== "string" || !plan_id) return res.status(400).json({ error: "plan_id es requerido." });
    if (!annualOnly(ciclo)) return res.status(409).json({ error: "Este ciclo no está disponible temporalmente. Elige el ciclo anual o contacta a soporte." });
    const email = typeof registro_email === "string" ? registro_email.trim().toLowerCase() : "";
    if (!email || email.length > 200 || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: "registro_email válido es requerido." });
    const [plan] = await db.select().from(plans).where(eq(plans.slug, plan_id)).limit(1);
    if (!plan) return res.status(404).json({ error: "Plan no encontrado." });
    if(commercialOffer(plan.slug)||plan.slug.includes("__com"))return res.status(409).json({error:"Catálogo provisional: cobros no habilitados",code:"COM002_COMMERCIAL_BLOCK"});
    const secret = createRegistrationSecret();
    const payment = await createBoldPurchase(plan, { registro_email: email, registro_secret_hash: hashRegistrationSecret(secret),
      registro_secret_expires_at: registrationSecretExpiresAt(), descripcion: `Suscripción Doravia — ${plan.nombre}` });
    const monto = Number(payment.monto);
    return res.json({ reference_id: payment.reference_id, firma: generarFirma(payment.reference_id, monto), api_key: BOLD_IDENTITY_KEY, monto, registration_secret: secret });
  } catch { return res.status(422).json({ error: "No se pudo crear una compra válida." }); }
});

router.get("/public/status/:reference_id", async (req, res) => {
  try {
    const [payment] = await db.select().from(bold_payments).where(and(eq(bold_payments.reference_id, req.params.reference_id), isNull(bold_payments.tenant_id))).limit(1);
    if (!payment) return res.status(404).json({ error: "Referencia no encontrada." });
    const current = await checkBoldPayment(payment.reference_id);
    return res.json({ reference_id: current.reference_id, estado: current.estado, application_state: current.application_state, plan_id: current.plan_id });
  } catch { return res.status(500).json({ error: "No se pudo comprobar el pago. Su registro se conserva." }); }
});

// No unsigned webhook is a confirmation source, including development. Official
// documentation alone does not validate a merchant's raw-body/signature setup.
router.post("/webhook", (_req, res) => res.status(503).json({ error: "Webhook de suscripciones no habilitado de forma segura." }));
export { router as boldRouter };
export default router;
