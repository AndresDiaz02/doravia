import {applyCommercialOrderInTransaction} from "./commercial-catalog.service.js";
import {renewSubscriptionInTransaction,SubscriptionRestrictionError} from "./subscription-lifecycle.service.js";
import { randomUUID } from "node:crypto";
import { db, bold_payments, bold_payment_events, plans, tenants, user_accesos, users, comisiones_contador, product_subscriptions } from "@workspace/db";
import type { BoldPayment, NewBoldPayment } from "@workspace/db";
import { and, eq, sql, asc, inArray, lte, or, isNull } from "drizzle-orm";
import { bold } from "./bold.service.js";
import { decodeBoldVoucher, confirmationError, moneyMinor, type BoldObservation } from "../lib/bold-confirmation.js";
import { activarSuscripcionProducto, productFromPlan } from "./product-subscription.service.js";
import { resolverMontoBold } from "../lib/bold-monto.js";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Plan = typeof plans.$inferSelect;
export type BoldReader = (reference: string) => Promise<BoldObservation>;
const LEASE_MS = 180_000;
class PaymentBlocked extends Error { constructor(readonly code: string) { super(code); } }

export function purchaseSnapshot(plan: Plan, cycle = "anual") {
  if (!["anual","mensual"].includes(cycle)) throw new PaymentBlocked("SUB001_CYCLE_UNRESOLVED");
  if(cycle==="mensual"&&(!plan.precio_mensual_cop||plan.product==="nomina"))throw new PaymentBlocked("MONTHLY_TERMS_UNAPPROVED");
  const amount = resolverMontoBold(plan, cycle as "anual"|"mensual");
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new PaymentBlocked("INVALID_PURCHASE_AMOUNT");
  return { version: 1, plan_uuid: plan.id, plan_slug: plan.slug, product: plan.product, cycle,
    amount: String(amount), currency: "COP", annual_price: plan.precio_anual_cop, document_limit: plan.document_limit, features: plan.features, ...(cycle==="mensual"?{monthly_price:plan.precio_mensual_cop}: {}) };
}
function purchaseError(p: BoldPayment, plan: Plan | undefined): string | null {
  const snapshot = p.purchase_snapshot;
  if(snapshot?.version===2){if(snapshot.currency!==p.moneda||p.moneda!=="COP"||moneyMinor(snapshot.amount)!==moneyMinor(p.monto)||snapshot.cycle!==p.ciclo_pago)return "PURCHASE_MISMATCH";return null;}
  if (!snapshot || snapshot.version !== 1) return "LEGACY_PURCHASE_UNVERIFIED";
  if (!plan || snapshot.plan_uuid !== plan.id || snapshot.plan_slug !== p.plan_id || snapshot.product !== plan.product) return "PRODUCT_MISMATCH";
  if (!["anual","mensual"].includes(p.ciclo_pago) || snapshot.cycle !== p.ciclo_pago) return "SUB001_CYCLE_UNRESOLVED";
  if (moneyMinor(snapshot.amount) !== moneyMinor(p.monto) || moneyMinor(p.monto) !== moneyMinor(p.ciclo_pago==="mensual"?plan.precio_mensual_cop:plan.precio_anual_cop) || snapshot.annual_price !== plan.precio_anual_cop || p.moneda !== "COP" || snapshot.currency !== p.moneda) return "PURCHASE_MISMATCH";
  if(p.ciclo_pago==="mensual"&&(!plan.precio_mensual_cop||snapshot.monthly_price!==plan.precio_mensual_cop||plan.product==="nomina"))return "MONTHLY_TERMS_UNAPPROVED";
  const features = (value: unknown) => JSON.stringify(Object.entries((value ?? {}) as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)));
  if (snapshot.document_limit !== plan.document_limit || features(snapshot.features) !== features(plan.features)) return "PURCHASE_TERMS_CHANGED";
  if (!["erp", "pos", "origen", "nomina"].includes(plan.product)) return "PRODUCT_UNSUPPORTED";
  return null;
}
export async function createBoldPurchase(plan: Plan, details: Pick<NewBoldPayment, "tenant_id" | "registro_email" | "registro_secret_hash" | "registro_secret_expires_at" | "descripcion" | "callback_url">, cycle="anual") {
  const snapshot = purchaseSnapshot(plan,cycle);
  if(cycle!=="anual") {
    const [tenant]=details.tenant_id?await db.select().from(tenants).where(eq(tenants.id,details.tenant_id)):[];
    if(tenant?.subscription_model_version!==2)throw new PaymentBlocked("MONTHLY_CHECKOUT_UNVALIDATED");
  }
  return db.transaction(async tx => {
    const reference = `DORAVIA-${randomUUID()}`;
    const origin = process.env.APP_URL ?? process.env.FRONTEND_URL ?? "http://localhost:5173";
    const callback = details.tenant_id ? `${origin}/pago/resultado?ref=${reference}` : `${origin}/registro-post-pago?ref=${reference}&plan=${encodeURIComponent(plan.slug)}&monto=${snapshot.amount}`;
    const [payment] = await tx.insert(bold_payments).values({ ...details, reference_id: reference, callback_url: callback,
      plan_id: plan.slug, ciclo_pago: cycle, monto: snapshot.amount, moneda: "COP", purchase_snapshot: snapshot }).returning();
    await event(tx, payment, "purchase_created"); return payment;
  });
}
async function event(tx: Tx, p: BoldPayment, kind: string, code: string | null = null, details: Record<string, unknown> = {}) {
  await tx.insert(bold_payment_events).values({ payment_id: p.id, kind, provider_state: p.estado,
    application_state: p.application_state, attempt: p.attempt_count, code, details });
}

/** Persistence boundary 1: external confirmation is durable before local effects.
 * No provider I/O occurs within this transaction. Observations are allowlisted;
 * payer data, raw error messages and credentials are never stored in the history.
 */
export async function recordBoldObservation(reference: string, observation: BoldObservation) {
  return db.transaction(async tx => {
    const [p] = await tx.select().from(bold_payments).where(eq(bold_payments.reference_id, reference)).for("update");
    if (!p) throw new PaymentBlocked("PAYMENT_NOT_FOUND");
    const now = new Date();
    const known = ["NO_TRANSACTION_FOUND", "PROCESSING", "PENDING", "APPROVED", "REJECTED", "FAILED", "VOIDED"].includes(observation.state);
    const invalid = !known ? "PROVIDER_STATUS_UNVERIFIED" : observation.reference !== reference ? "REFERENCE_MISMATCH" : null;
    let code = invalid;
    if (observation.state === "APPROVED" && !code) code = confirmationError(p, observation);
    // A confirmed transaction is monotonic; a conflicting later response is an
    // audit anomaly, never a second activation or an automatic refund decision.
    if (p.provider_confirmation) {
      if (!code && observation.state === "APPROVED" && observation.transactionId !== p.transaction_id) code = "TRANSACTION_CONFLICT";
      if (observation.state !== "APPROVED") code = "PROVIDER_STATE_CONFLICT";
      await event(tx, p, "provider_observed", code, { state: observation.state.slice(0, 30) });
      await tx.update(bold_payments).set({ last_checked_at: now, check_attempts: p.check_attempts + 1,
        ...(code ? { last_error_code: code } : {}) }).where(eq(bold_payments.id, p.id));
      return p;
    }
    const providerState = p.confirmed_at ? "APPROVED" : !invalid && observation.state !== "NO_TRANSACTION_FOUND" ? observation.state : p.estado;
    if (p.confirmed_at && observation.state !== "APPROVED") code = "PROVIDER_STATE_CONFLICT";
    let application = p.application_state;
    let confirmation: Record<string, unknown> | null = null;
    if (p.application_state === "LEGACY_REVIEW") code = "LEGACY_EFFECTS_UNVERIFIED";
    else if (observation.state === "APPROVED") {
      const [plan] = await tx.select().from(plans).where(eq(plans.slug, p.plan_id ?? "")).limit(1);
      code ??= purchaseError(p, plan);
      if (!code) confirmation = { reference: observation.reference, amount: String(observation.amount), currency: observation.currency, transactionId: observation.transactionId, state: "APPROVED", source: observation.source ?? "internal-adapter" };
      application = code ? "BLOCKED" : p.tenant_id ? "READY" : "AWAITING_REGISTRATION";
    } else if (invalid) application = "BLOCKED";
    const [updated] = await tx.update(bold_payments).set({ estado: providerState, application_state: application,
      ...(confirmation ? { provider_confirmation: confirmation, transaction_id: observation.transactionId } : {}),
      ...(observation.state === "APPROVED" && !invalid ? { confirmed_at: p.confirmed_at ?? now } : {}),
      last_error_code: code, last_checked_at: now, check_attempts: p.check_attempts + 1,
      next_attempt_at: new Date(now.getTime() + (observation.state === "APPROVED" ? 0 : 60_000)), updated_at: now,
      bold_response: { payment_status: observation.state.slice(0, 30), reference_id: observation.reference, total: observation.amount, transaction_id: observation.transactionId },
    }).where(eq(bold_payments.id, p.id)).returning();
    await event(tx, updated, "provider_observed", code, { observed_state: observation.state.slice(0, 30) });
    return updated;
  });
}

/** Used inside the same transaction that consumes the PR#4 registration secret.
 * The caller may already have bound a newly-created tenant. New accounts must
 * not receive a second year or a renewal commission for that initial purchase.
 */
export async function applyBoldPaymentInTransaction(tx: Tx, paymentId: string, registration = false) {
  await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
  await tx.execute(sql`SET LOCAL statement_timeout = '30s'`);
  const [p] = await tx.select().from(bold_payments).where(eq(bold_payments.id, paymentId)).for("update");
  if (!p) throw new PaymentBlocked("PAYMENT_NOT_FOUND");
  if (p.application_state === "APPLIED") return p.applied_result;
  if (p.estado !== "APPROVED" || !p.provider_confirmation || !p.tenant_id) throw new PaymentBlocked("PAYMENT_NOT_READY");
  if (!["READY", "RETRY", ...(registration ? ["AWAITING_REGISTRATION"] : [])].includes(p.application_state)) throw new PaymentBlocked("PAYMENT_RESTRICTED");
  const confirmation = p.provider_confirmation as unknown as BoldObservation;
  const error = confirmationError(p, confirmation); if (error) throw new PaymentBlocked(error);
  if(p.purchase_snapshot?.version===2){
    const result=await applyCommercialOrderInTransaction(tx,p);
    const [updated]=await tx.update(bold_payments).set({application_state:"APPLIED",applied_at:new Date(),applied_result:result,lease_token:null,lease_until:null,last_error_code:null}).where(eq(bold_payments.id,p.id)).returning();
    await event(tx,updated,"application_applied",null,result);return result;
  }
  const [plan] = await tx.select().from(plans).where(eq(plans.slug, p.plan_id ?? "")).for("share");
  const invalidPurchase = purchaseError(p, plan); if (invalidPurchase) throw new PaymentBlocked(invalidPurchase);
  const [tenant] = await tx.select().from(tenants).where(eq(tenants.id, p.tenant_id)).for("update");
  if (!tenant) throw new PaymentBlocked("TENANT_NOT_FOUND");
  if (!registration && !tenant.activo) throw new PaymentBlocked("SUB001_TENANT_SUSPENSION_UNRESOLVED");
  const now = new Date();
  const [previous] = await tx.select().from(product_subscriptions).where(and(eq(product_subscriptions.tenant_id, tenant.id), eq(product_subscriptions.product, productFromPlan(plan.product))));
  if (tenant.subscription_model_version!==2 && !registration && plan.product !== "erp" && previous?.status === "active" && previous.ends_at > now) throw new PaymentBlocked("SUB001_PRODUCT_RENEWAL_UNRESOLVED");
  if (!registration && plan.product === "erp" && tenant.plan_id !== plan.id && tenant.plan_ends_at > now && !tenant.trial_ends_at) throw new PaymentBlocked("SUB001_PLAN_CHANGE_UNRESOLVED");
  if(p.ciclo_pago!=="anual"&&tenant.subscription_model_version!==2)throw new PaymentBlocked("SUB001_CYCLE_UNRESOLVED");
  let startsAt = now; let endsAt = new Date(now);
  if (plan.product === "erp" && !registration && tenant.plan_ends_at > now) startsAt = tenant.plan_ends_at;
  endsAt = new Date(startsAt); endsAt.setFullYear(endsAt.getFullYear() + 1);
  if(tenant.subscription_model_version===2){
    try {
      const renewed=await renewSubscriptionInTransaction(tx,tenant.id,plan,p.ciclo_pago as "anual"|"mensual",p.monto,p.id,now,registration);
      startsAt=renewed.startsAt;endsAt=renewed.endsAt;
    } catch(error) {if(error instanceof SubscriptionRestrictionError)throw new PaymentBlocked("SUBSCRIPTION_REVIEW_REQUIRED");throw error;}
  }
  if (plan.product === "erp") await tx.update(tenants).set({ plan_id: plan.id, plan_starts_at: startsAt, plan_ends_at: endsAt,
    activo: true, ultimo_pago_confirmado_at: now, trial_ends_at: null }).where(eq(tenants.id, tenant.id));
  await activarSuscripcionProducto(tenant.id, plan.slug, tx, { startsAt, endsAt, managed:tenant.subscription_model_version===2 });
  // The legacy helper provides addons/pool effects. Managed contract fields
  // already written above remain authoritative (including trial/grace metadata).

  if (plan.product === "pos" && (plan.features as Record<string, boolean>).pos_multi_caja) {
    const [current] = await tx.select({ addons: tenants.addons }).from(tenants).where(eq(tenants.id, tenant.id));
    await tx.update(tenants).set({ addons: { ...((current.addons ?? {}) as Record<string, boolean>), pos_multi_caja: true } }).where(eq(tenants.id, tenant.id));
  }
  // Preserve the established 15% renewal rule only for the old supported ERP path.
  // Deterministic active accountant selection; one commission per payment in SQL.
  let commissionId: string | null = null;
  if (!registration && plan.product === "erp" && plan.precio_anual_cop > 0) {
    const accesses = await tx.select({ user_id: user_accesos.user_id }).from(user_accesos)
      .innerJoin(users, eq(users.id, user_accesos.user_id)).where(and(eq(user_accesos.tenant_id, tenant.id), eq(user_accesos.role, "contador"), eq(user_accesos.activo, true), eq(users.activo, true)))
      .orderBy(asc(user_accesos.created_at), asc(user_accesos.id)).limit(2);
    if (accesses.length > 1) throw new PaymentBlocked("SUB001_COMMISSION_ATTRIBUTION_UNRESOLVED");
    const access = accesses[0];
    if (access && p.ciclo_pago!=="anual")throw new PaymentBlocked("MONTHLY_COMMISSION_UNAPPROVED");
    if (access) {
      const [commission] = await tx.insert(comisiones_contador).values({ tenant_id: tenant.id, contador_user_id: access.user_id,
        bold_payment_id: p.id, tipo: "renovacion", porcentaje: "15", base_cop: plan.precio_anual_cop, valor_cop: Math.round(plan.precio_anual_cop * 15 / 100), pagada: false }).returning();
      commissionId = commission.id;
    }
  }
  const result = { tenant_id: tenant.id, product: productFromPlan(plan.product), plan_id: plan.id,
    starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString(), commission_id: commissionId, registration };
  const [updated] = await tx.update(bold_payments).set({ application_state: "APPLIED", applied_at: now, applied_result: result,
    lease_token: null, lease_until: null, last_error_code: null, updated_at: now }).where(eq(bold_payments.id, p.id)).returning();
  await event(tx, updated, "application_applied", null, result);
  return result;
}

export async function beginBoldRegistrationAttempt(id: string) {
  await db.transaction(async tx => {
    const [p] = await tx.select().from(bold_payments).where(eq(bold_payments.id, id)).for("update");
    if (!p || p.application_state !== "AWAITING_REGISTRATION") throw new PaymentBlocked("REGISTRATION_NOT_READY");
    const [updated] = await tx.update(bold_payments).set({ attempt_count: p.attempt_count + 1 }).where(eq(bold_payments.id, id)).returning();
    await event(tx, updated, "registration_started");
  });
}
export async function noteBoldRegistrationFailure(id: string) {
  await db.transaction(async tx => {
    const [p] = await tx.select().from(bold_payments).where(eq(bold_payments.id, id)).for("update");
    if (p) await event(tx, p, "registration_not_completed", "REGISTRATION_NOT_COMPLETED");
  });
}

async function claimPayment(id: string) {
  return db.transaction(async tx => {
    const [p] = await tx.select().from(bold_payments).where(and(eq(bold_payments.id, id), eq(bold_payments.estado, "APPROVED"),
      inArray(bold_payments.application_state, ["READY", "RETRY"]), lte(bold_payments.next_attempt_at, new Date()),
      or(isNull(bold_payments.lease_until), lte(bold_payments.lease_until, new Date())))).for("update", { skipLocked: true });
    if (!p) return null;
    if (p.lease_token) await event(tx, p, "application_reclaimed", "LEASE_EXPIRED");
    const token = randomUUID();
    const [claimed] = await tx.update(bold_payments).set({ lease_token: token, lease_until: new Date(Date.now() + LEASE_MS), attempt_count: p.attempt_count + 1 }).where(eq(bold_payments.id, p.id)).returning();
    await event(tx, claimed, "application_started");
    return { id: p.id, token };
  });
}
export async function applyConfirmedBoldPayment(id: string) {
  const claim = await claimPayment(id); if (!claim) return;
  try {
    await db.transaction(async tx => {
      await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
      await tx.execute(sql`SET LOCAL statement_timeout = '30s'`);
      const [locked] = await tx.select().from(bold_payments).where(eq(bold_payments.id, id)).for("update");
      if (locked.lease_token !== claim.token || locked.application_state === "APPLIED") return;
      await applyBoldPaymentInTransaction(tx, id);
    });
  } catch (err) {
    await db.transaction(async tx => {
      const [p] = await tx.select().from(bold_payments).where(eq(bold_payments.id, id)).for("update");
      if (!p || p.lease_token !== claim.token || p.application_state === "APPLIED") return;
      const blocked = err instanceof PaymentBlocked;
      const code = blocked ? err.code : "LOCAL_TRANSACTION_FAILED";
      const [updated] = await tx.update(bold_payments).set({ application_state: blocked ? "BLOCKED" : "RETRY", last_error_code: code,
        next_attempt_at: new Date(Date.now() + Math.min(900_000, 1000 * 2 ** Math.min(p.attempt_count, 10))), lease_token: null, lease_until: null, updated_at: new Date() }).where(eq(bold_payments.id, id)).returning();
      await event(tx, updated, "application_failed", code);
    });
  }
}
export const readBoldVoucher: BoldReader = async reference => {
  const response = await bold.estadoPago(reference);
  if (!response.ok || !response.data) throw new PaymentBlocked("PROVIDER_UNAVAILABLE");
  return decodeBoldVoucher(response.data);
};
export async function checkBoldPayment(reference: string, reader: BoldReader = readBoldVoucher) {
  const [exists] = await db.select().from(bold_payments).where(eq(bold_payments.reference_id, reference)).limit(1);
  if (!exists) throw new PaymentBlocked("PAYMENT_NOT_FOUND");
  if (exists.provider_confirmation) {
    await applyConfirmedBoldPayment(exists.id);
    return (await db.select().from(bold_payments).where(eq(bold_payments.id, exists.id)))[0];
  }
  // Deliberately before any transaction: provider timeout never holds DB locks.
  try {
    await recordBoldObservation(reference, await reader(reference));
  } catch (err) {
    await db.transaction(async tx => {
      const [p] = await tx.select().from(bold_payments).where(eq(bold_payments.id, exists.id)).for("update");
      const pgCode = (err as { cause?: { code?: string }; code?: string })?.cause?.code ?? (err as {code?:string})?.code;
      const code = pgCode === "23505" ? "PROVIDER_TRANSACTION_REUSED" : "PROVIDER_CHECK_FAILED";
      const [updated] = await tx.update(bold_payments).set({ check_attempts: p.check_attempts + 1, last_checked_at: new Date(),
        next_attempt_at: new Date(Date.now() + 60_000), last_error_code: code, ...(pgCode === "23505" && p.application_state !== "APPLIED" ? { application_state: "BLOCKED" } : {}) }).where(eq(bold_payments.id, p.id)).returning();
      await event(tx, updated, "provider_check_failed", code);
    });
  }
  await applyConfirmedBoldPayment(exists.id);
  return (await db.select().from(bold_payments).where(eq(bold_payments.id, exists.id)))[0];
}

/** Bounded batches, cross-process lease for polling; local application has its
 * own row claim. Disabled external polling does not disable recovery of READY.
 */
export async function reconcileBoldPayments(options: { reader?: BoldReader; poll?: boolean; limit?: number } = {}) {
  const requested = options.limit ?? 25;
  const limit = Number.isFinite(requested) ? Math.min(100, Math.max(1, Math.trunc(requested))) : 25;
  const ready = await db.select({ id: bold_payments.id }).from(bold_payments).where(and(eq(bold_payments.estado, "APPROVED"),
    inArray(bold_payments.application_state, ["READY", "RETRY"]), lte(bold_payments.next_attempt_at, new Date()),
    or(isNull(bold_payments.lease_until), lte(bold_payments.lease_until, new Date())))).orderBy(asc(bold_payments.next_attempt_at)).limit(limit);
  // Durable local recovery has priority over optional external polling.
  for (const p of ready) await applyConfirmedBoldPayment(p.id);
  let checked = 0;
  if (options.poll) {
    for (let i = 0; i < limit; i++) {
      // Claim immediately before its HTTP call, not a whole batch whose leases
      // might expire while earlier calls consume their provider timeouts.
      const claim = await db.transaction(async tx => {
        const [p] = await tx.select().from(bold_payments).where(and(inArray(bold_payments.estado, ["PENDING", "PROCESSING"]),
          eq(bold_payments.application_state, "PENDING"), lte(bold_payments.next_attempt_at, new Date()),
          or(isNull(bold_payments.lease_until), lte(bold_payments.lease_until, new Date())))).orderBy(asc(bold_payments.next_attempt_at)).limit(1).for("update", { skipLocked: true });
        if (!p) return null;
        const token = randomUUID();
        await tx.update(bold_payments).set({ lease_token: token, lease_until: new Date(Date.now() + LEASE_MS) }).where(eq(bold_payments.id, p.id));
        await event(tx, p, "provider_check_started");
        return { id: p.id, reference: p.reference_id, token };
      });
      if (!claim) break;
      try { await checkBoldPayment(claim.reference, options.reader); checked++; }
      finally { await db.update(bold_payments).set({ lease_token: null, lease_until: null }).where(and(eq(bold_payments.id, claim.id), eq(bold_payments.lease_token, claim.token))); }
      await applyConfirmedBoldPayment(claim.id);
    }
  }
  return { checked, candidates: ready.length };
}
