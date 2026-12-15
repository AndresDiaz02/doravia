import {legacyTenantFixture,legacyFixtureDb,legacyEntries} from "./helpers/legacy-financial-fixtures.js";
import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID, createHmac } from "node:crypto";
import { eq, and, sql } from "drizzle-orm";
import { decodeSignedBoldObservation } from "../lib/bold-signed-observation.js";
vi.mock("../services/email.service.js", () => ({ enviarNotificacionSistema: vi.fn(), enviarResetPassword: vi.fn(), enviarEmailBienvenida: vi.fn(), enviarBienvenidaTrial: vi.fn(async () => undefined) }));
describe("SUB001 synthetic PostgreSQL lifecycle and isolation", () => {
    let d: typeof import("@workspace/db"), life: typeof import("../services/subscription-lifecycle.service.js"), auth: typeof import("../services/auth.service.js"), pay: typeof import("../services/bold-payment-integrity.service.js");
    let server: Server, base: string;
    const prefix = `s1-${Date.now().toString(36)}`;
    let seq = 0;
    const now = () => new Date();
    const later = (days: number) => new Date(Date.now() + days * 86400000);
    async function fixture(extra: Record<string, unknown> = {}, tenantExtra: Record<string, unknown> = {}) {
        const [p] = await d.db.insert(d.plans).values({ slug: `${prefix}-${seq++}`, nombre: "SUB001 synthetic", product: "erp", precio_anual_cop: 1200, precio_mensual_cop: 200, features: { inventario: true }, accounting_level: 4, max_usuarios: null, max_bodegas: null, max_facturas_mes: null, max_facturas_ano: null, max_ia_docs_mes: null, ...extra } as any).returning();
        const [t] = await legacyTenantFixture(d.db.insert(d.tenants).values({ nit: `${prefix}-${seq++}`, nombre: "Synthetic", plan_id: p.id, plan_starts_at: now(), plan_ends_at: later(30), onboarding_completado: true, subscription_model_version: 2, ...tenantExtra } as any).returning());
        const [u] = await d.db.insert(d.users).values({ tenant_id: t.id, email: `${prefix}-${seq++}@example.invalid`, nombre: "Admin", role: "admin", password_hash: "synthetic-not-a-password" }).returning();
        const token = (await auth.cambiarEmpresa(u.id, t.id)).accessToken;
        return { p, t, u, token };
    }
    async function subscription(f: Awaited<ReturnType<typeof fixture>>, extra: Record<string, unknown> = {}) { return (await d.db.insert(d.product_subscriptions).values({ tenant_id: f.t.id, product: f.p.product === "origen" ? "facturacion" : f.p.product, plan_id: f.p.id, status: "active", starts_at: now(), ends_at: later(30), grace_days: 3, ...extra } as any).returning())[0]; }
    async function get(path: string, token: string, init: RequestInit = {}) { const r = await fetch(base + path, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init.headers } }); return { status: r.status, body: await r.json() }; }
    async function readSub(id: string) { return (await d.db.select().from(d.product_subscriptions).where(eq(d.product_subscriptions.id, id)))[0]; }
    function approved(p: {
        reference_id: string;
        monto: string;
    }) {
        const transaction = randomUUID();
        const raw = Buffer.from(JSON.stringify({ id: randomUUID(), type: "SALE_APPROVED", subject: transaction, data: { payment_id: transaction, merchant_id: "sub001-synthetic", amount: { total: p.monto, currency: "COP" }, metadata: { reference: p.reference_id } } }));
        return decodeSignedBoldObservation(raw, createHmac("sha256", "sub001-synthetic-key").update(raw.toString("base64")).digest("hex"), "sub001-synthetic-key", "sub001-synthetic");
    }
    beforeAll(async () => {
        const url = new URL(process.env.DATABASE_URL!);
        if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/doravia_test_"))
            throw Error("Ephemeral loopback PostgreSQL required");
        process.env.JWT_SECRET = "sub001-synthetic-session-signing-secret";
        d = await import("@workspace/db");
        life = await import("../services/subscription-lifecycle.service.js");
        auth = await import("../services/auth.service.js");
        pay = await import("../services/bold-payment-integrity.service.js");
        const { authenticate } = await import("../middleware/auth.js");
        const { default: miPlan } = await import("../routes/mi-plan.js");
        const app = express();
        app.use(express.json());
        const { default: authRouter } = await import("../routes/auth.js");
        app.use("/api/auth", authRouter);
        app.use(authenticate);
        app.use("/api/mi-plan", miPlan);
        const { requireProductoActivo } = await import("../middleware/product-access.js");
        const { requireNominaActivo } = await import("../middleware/nomina.js");
        app.get("/api/pos/guarded", requireProductoActivo("pos", "pos"), (_req, res) => res.json({ ok: true }));
        app.get("/api/nomina/guarded", requireNominaActivo, (_req, res) => res.json({ ok: true }));
        app.all(["/api/pos/probe", "/api/nomina/probe", "/api/clientes/probe", "/api/soporte/probe", "/api/exportar/clientes"], (req, res) => res.json({ tenant_id: req.tenantId, role: req.userRole }));
        const { requirePlanFeature } = await import("../middleware/require-plan-feature.js");
        app.use("/api/pos", requireProductoActivo("pos", "pos"), (await import("../routes/pos.js")).default);
        app.use("/api/empresa", (await import("../routes/empresa.js")).default);
        app.use("/api/clientes", (await import("../routes/clientes.js")).default);
        app.use("/api/productos", (await import("../routes/productos.js")).default);
        app.use("/api/bodegas", requirePlanFeature("inventario"), (await import("../routes/bodegas.js")).default);
        app.use("/api/inventario", requirePlanFeature("inventario"), (await import("../routes/inventario.js")).default);
        app.use("/api/cotizaciones", requirePlanFeature("cotizaciones"), (await import("../routes/cotizaciones.js")).default);
        app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => res.status(500).json({ error: String(err) }));
        server = await new Promise<Server>(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });
    afterAll(async () => {
        if (server)
            await new Promise<void>(resolve => server.close(() => resolve()));
    });
    it("starts configurable 7-day trial with append-only provenance", async () => {
        const f = await fixture();
        const start = new Date("2027-02-01T12:00:00Z");
        const sub = await d.db.transaction(tx => life.initializeTrialInTransaction(tx, f.t.id, f.p, start));
        expect(sub.status).toBe("trial");
        expect(sub.ends_at.toISOString()).toBe("2027-02-08T12:00:00.000Z");
        expect(sub.grace_days).toBe(3);
        expect(await d.db.select().from(d.subscription_transitions).where(eq(d.subscription_transitions.subscription_id, sub.id))).toHaveLength(1);
    });
    it("trial -> grace -> suspension has exact boundaries, preserves data and company activation", async () => {
        const f = await fixture();
        const sub = await subscription(f, { status: "trial", origin: "trial", ends_at: new Date("2027-02-08T12:00:00Z") });
        await life.reconcileSubscriptions(new Date("2027-02-08T12:00:00Z"), 500);
        expect((await readSub(sub.id)).status).toBe("grace");
        await life.reconcileSubscriptions(new Date("2027-02-11T12:00:00Z"), 500);
        expect((await readSub(sub.id)).status).toBe("suspended");
        expect((await d.db.select().from(d.tenants).where(eq(d.tenants.id, f.t.id)))[0].activo).toBe(true);
        expect(await d.db.select().from(d.users).where(eq(d.users.id, f.u.id))).toHaveLength(1);
    });
    it("repeated/concurrent expiry crons produce one event and one in-app notification", async () => {
        const f = await fixture();
        const s = await subscription(f, { status: "trial", ends_at: later(-1) });
        await Promise.all(Array.from({ length: 5 }, () => life.reconcileSubscriptions(now(), 500)));
        await life.reconcileSubscriptions(now(), 500);
        const events = await d.db.select().from(d.subscription_transitions).where(eq(d.subscription_transitions.subscription_id, s.id));
        expect(events).toHaveLength(1);
        expect(await d.db.select().from(d.notifications).where(eq(d.notifications.tenant_id, f.t.id))).toHaveLength(1);
    });
    it("an interrupted transition rolls back audit and state, then recovers", async () => {
        const f = await fixture();
        const s = await subscription(f, { ends_at: later(-10) });
        await d.db.execute(sql.raw(`CREATE FUNCTION sub001_test_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.tenant_id='${f.t.id}'::uuid THEN RAISE EXCEPTION 'synthetic interruption'; END IF; RETURN NEW; END $$`));
        await d.db.execute(sql `CREATE TRIGGER sub001_test_failure BEFORE INSERT ON notification_queue FOR EACH ROW EXECUTE FUNCTION sub001_test_failure()`);
        try {
            await expect(life.reconcileSubscriptions(now(), 500)).rejects.toThrow();
            expect((await readSub(s.id)).status).toBe("active");
        }
        finally {
            await d.db.execute(sql `DROP TRIGGER sub001_test_failure ON notification_queue`);
            await d.db.execute(sql `DROP FUNCTION sub001_test_failure()`);
        }
        await life.reconcileSubscriptions(now(), 500);
        expect((await readSub(s.id)).status).toBe("suspended");
    });
    it.each(["mensual", "anual"] as const)("applies %s payment through PAY002 exactly once", async (cycle) => {
        const f = await fixture();
        const s = await subscription(f, { origin: "payment", billing_cycle: cycle, recurring_amount_cop: cycle === "anual" ? "1200" : "200" });
        const p = await pay.createBoldPurchase(f.p, { tenant_id: f.t.id }, cycle);
        const observation = approved(p);
        await Promise.all(Array.from({ length: 5 }, () => pay.checkBoldPayment(p.reference_id, async () => observation)));
        await pay.checkBoldPayment(p.reference_id, async () => observation);
        const { addBillingPeriod } = await import("../lib/subscription-policy.js");
        expect((await readSub(s.id)).ends_at).toEqual(addBillingPeriod(s.ends_at, cycle));
        expect(await d.db.select().from(d.subscription_transitions).where(eq(d.subscription_transitions.payment_id, p.id))).toHaveLength(1);
        expect(await d.db.select().from(d.comisiones_contador).where(eq(d.comisiones_contador.bold_payment_id, p.id))).toHaveLength(0);
    });
    it("expired subscription is reactivated without reviving an old paid period", async () => {
        const f = await fixture();
        const s = await subscription(f, { status: "suspended", suspension_reason: "period_expired", ends_at: later(-20) });
        const p = await pay.createBoldPurchase(f.p, { tenant_id: f.t.id });
        await pay.checkBoldPayment(p.reference_id, async () => approved(p));
        const after = await readSub(s.id);
        expect(after.status).toBe("active");
        expect(after.starts_at.getTime()).toBeGreaterThan(Date.now() - 5000);
        expect(after.ends_at.getUTCFullYear()).toBe(new Date().getUTCFullYear() + 1);
    });
    it("first paid conversion does not infer a purchased free-trial extension", async () => {
        const f = await fixture();
        const s = await subscription(f, { origin: "trial", status: "trial", ends_at: later(7) });
        const p = await pay.createBoldPurchase(f.p, { tenant_id: f.t.id });
        await pay.checkBoldPayment(p.reference_id, async () => approved(p));
        const row = await readSub(s.id);
        const delta = row.ends_at.getTime() - Date.now();
        expect(delta / 86400000).toBeLessThan(367);
        expect(row.origin).toBe("payment");
    });
    it("independent POS can renew early without altering expired ERP", async () => {
        const f = await fixture();
        const erp = await subscription(f, { ends_at: later(-10) });
        const pos = await fixture({ product: "pos" });
        const s = (await d.db.insert(d.product_subscriptions).values({ tenant_id: f.t.id, product: "pos", plan_id: pos.p.id, ends_at: later(30) }).returning())[0];
        const p = await pay.createBoldPurchase(pos.p, { tenant_id: f.t.id });
        await pay.checkBoldPayment(p.reference_id, async () => approved(p));
        expect((await readSub(s.id)).ends_at > s.ends_at).toBe(true);
        expect((await readSub(erp.id)).ends_at).toEqual(erp.ends_at);
        expect((await get("/api/pos/probe", f.token)).status).toBe(200);
        expect((await get("/api/nomina/probe", f.token)).status).toBe(403);
    });
    it.each(["admin", "contador", "cajero"])("suspended %s retains only authorized recovery", async (role) => {
        const f = await fixture();
        await d.db.update(d.users).set({ role: role as any }).where(eq(d.users.id, f.u.id));
        f.token = (await auth.cambiarEmpresa(f.u.id, f.t.id)).accessToken;
        await subscription(f, { status: "suspended", suspension_reason: "period_expired", ends_at: later(-10) });
        expect((await get("/api/clientes/probe", f.token)).status).toBe(403);
        expect((await get("/api/mi-plan", f.token)).status).toBe(200);
        expect((await get("/api/soporte/probe", f.token, { method: "POST", body: "{}" })).status).toBe(200);
        expect((await get("/api/exportar/clientes", f.token)).status).toBe(role === "cajero" ? 403 : 200);
    });
    it("disabled users cannot use recovery routes with an existing token", async () => { const f = await fixture(); await d.db.update(d.users).set({ activo: false }).where(eq(d.users.id, f.u.id)); expect((await get("/api/mi-plan", f.token)).status).toBe(401); });
    it.each(["suspend", "archive"] as const)("a payment cannot override manual %s", async (action) => {
        const f = await fixture();
        const s = await subscription(f);
        await life.setSubscriptionRestriction(f.t.id, "erp", action, now(), f.u.id);
        const p = await pay.createBoldPurchase(f.p, { tenant_id: f.t.id });
        await pay.checkBoldPayment(p.reference_id, async () => approved(p));
        const [receipt] = await d.db.select().from(d.bold_payments).where(eq(d.bold_payments.id, p.id));
        expect(receipt.application_state).toBe("BLOCKED");
        expect((await readSub(s.id)).status).toBe(action === "archive" ? "archived" : "suspended");
    });
    it("manual restore uses remaining dates and never grants new days", async () => { const f = await fixture(); const s = await subscription(f); await life.setSubscriptionRestriction(f.t.id, "erp", "suspend", now(), f.u.id); await life.setSubscriptionRestriction(f.t.id, "erp", "restore", now(), f.u.id); expect((await readSub(s.id)).ends_at).toEqual(s.ends_at); expect((await get("/api/clientes/probe", f.token)).status).toBe(200); });
    it("legacy adoption is explicit, idempotent, dated and never inferred as revenue", async () => {
        const f = await fixture({}, { subscription_model_version: 1 });
        await life.adoptLegacySubscriptions(f.t.id, f.u.id);
        await life.adoptLegacySubscriptions(f.t.id, f.u.id);
        const [s] = await d.db.select().from(d.product_subscriptions).where(eq(d.product_subscriptions.tenant_id, f.t.id));
        expect(s.ends_at).toEqual(f.t.plan_ends_at);
        expect(s.recurring_amount_cop).toBeNull();
        expect(s.grace_days).toBe(0);
        const events = await d.db.select().from(d.subscription_transitions).where(eq(d.subscription_transitions.subscription_id, s.id));
        expect(events).toHaveLength(1);
        expect(events[0].actor_id).toBe(f.u.id);
    });
    it.each(["bodegas", "users", "uso_ia"] as const)("serializes concurrent %s limits", async (table) => {
        const f = await fixture({ max_bodegas: 1, max_usuarios: 2, max_ia_docs_mes: 1 });
        await subscription(f);
        const insert = () => table === "bodegas" ? d.db.insert(d.bodegas).values({ tenant_id: f.t.id, nombre: "Synthetic" }) : table === "users" ? d.db.insert(d.users).values({ tenant_id: f.t.id, nombre: "Synthetic", email: `${randomUUID()}@example.invalid`, password_hash: "synthetic" }) : d.db.insert(d.uso_ia).values({ tenant_id: f.t.id, status: "reserved" });
        const result = await Promise.allSettled(Array.from({ length: 6 }, () => insert()));
        expect(result.filter(r => r.status === "fulfilled")).toHaveLength(1);
        expect(result.filter(r => r.status === "rejected")).toHaveLength(5);
    });
    it("IA support is available without consuming paid document quota", async () => { const f = await fixture({ max_ia_docs_mes: 0 }); await subscription(f, { status: "suspended", ends_at: later(-10) }); await expect(d.db.insert(d.uso_ia).values({ tenant_id: f.t.id, tipo: "soporte_chat" })).resolves.toBeDefined(); });
    it("cross-company transition references are rejected by PostgreSQL", async () => { const a = await fixture(), b = await fixture(); const s = await subscription(a); await expect(d.db.insert(d.subscription_transitions).values({ tenant_id: b.t.id, subscription_id: s.id, from_state: "active", to_state: "grace", reason: "synthetic" })).rejects.toThrow(); });
    it("JWT company context ignores a forged company header", async () => { const a = await fixture(), b = await fixture(); const r = await get("/api/clientes/probe", a.token, { headers: { "X-Tenant-Id": b.t.id } }); expect(r.status).toBe(200); expect(r.body.tenant_id).toBe(a.t.id); });
    it("notifications enqueue once including in-app rows", async () => { const f = await fixture(); const { enqueueNotification } = await import("../services/notification.service.js"); const opts = { tenant_id: f.t.id, template: "subscription_grace" as const, ref_id: randomUUID(), now: now() }; await Promise.all(Array.from({ length: 5 }, () => enqueueNotification(opts))); expect(await d.db.select().from(d.notifications).where(eq(d.notifications.tenant_id, f.t.id))).toHaveLength(1); });
    it("delivery lease recovers interruption; simulations are never marked sent", async () => {
        const f = await fixture();
        const { enqueueNotification } = await import("../services/notification.service.js");
        await enqueueNotification({ tenant_id: f.t.id, template: "subscription_grace", ref_id: randomUUID() });
        await d.db.update(d.notification_queue).set({ status: "processing", lease_token: randomUUID(), lease_until: later(-1), scheduled_at: later(-1) }).where(and(eq(d.notification_queue.tenant_id, f.t.id), eq(d.notification_queue.channel, "email")));
        const { procesarNotificacionesEmail } = await import("../jobs/notification-dispatch.js");
        vi.stubEnv("NOTIFICATION_EMAIL_DISPATCH_ENABLED", "true");
        vi.stubEnv("RESEND_API_KEY", "synthetic-not-real");
        try {
            await procesarNotificacionesEmail(now(), async () => ({ delivered: false, simulated: true }));
            const [row] = await d.db.select().from(d.notification_queue).where(and(eq(d.notification_queue.tenant_id, f.t.id), eq(d.notification_queue.channel, "email")));
            expect(row.status).toBe("sent_stub");
            expect(row.sent_at).toBeNull();
        }
        finally {
            vi.unstubAllEnvs();
        }
    });
    it("missing provider acknowledgement remains recoverable and unsent", async () => {
        const f = await fixture();
        const { enqueueNotification } = await import("../services/notification.service.js");
        await enqueueNotification({ tenant_id: f.t.id, template: "subscription_suspended", ref_id: randomUUID() });
        await d.db.update(d.notification_queue).set({ scheduled_at: later(-1) }).where(eq(d.notification_queue.tenant_id, f.t.id));
        const { procesarNotificacionesEmail } = await import("../jobs/notification-dispatch.js");
        vi.stubEnv("NOTIFICATION_EMAIL_DISPATCH_ENABLED", "true");
        vi.stubEnv("RESEND_API_KEY", "synthetic-not-real");
        try {
            await procesarNotificacionesEmail(now(), async () => ({ delivered: false }));
            const [r] = await d.db.select().from(d.notification_queue).where(and(eq(d.notification_queue.tenant_id, f.t.id), eq(d.notification_queue.channel, "email")));
            expect(r.status).toBe("pending");
            expect(r.sent_at).toBeNull();
            expect(r.retry_count).toBeGreaterThan(0);
        }
        finally {
            vi.unstubAllEnvs();
        }
    });
    it("concurrent dispatchers use a stable provider key and one live lease", async () => {
        const f = await fixture();
        const { enqueueNotification } = await import("../services/notification.service.js");
        await enqueueNotification({ tenant_id: f.t.id, template: "subscription_suspended", ref_id: randomUUID() });
        await d.db.update(d.notification_queue).set({ scheduled_at: later(-1) }).where(eq(d.notification_queue.tenant_id, f.t.id));
        const { procesarNotificacionesEmail } = await import("../jobs/notification-dispatch.js");
        vi.stubEnv("NOTIFICATION_EMAIL_DISPATCH_ENABLED", "true");
        vi.stubEnv("RESEND_API_KEY", "synthetic-not-real");
        const calls: string[] = [];
        try {
            const sender = async (p: any) => { calls.push(p.idempotencyKey); return { delivered: true, providerId: "synthetic-ack" }; };
            await Promise.all([procesarNotificacionesEmail(now(), sender), procesarNotificacionesEmail(now(), sender)]);
            const [r] = await d.db.select().from(d.notification_queue).where(and(eq(d.notification_queue.tenant_id, f.t.id), eq(d.notification_queue.channel, "email")));
            expect(r.status).toBe("sent");
            expect(r.sent_at).not.toBeNull();
            expect(calls.filter(key => key === `doravia:notification:${r.id}`)).toHaveLength(1);
        }
        finally {
            vi.unstubAllEnvs();
        }
    });
    it("MRR excludes trial, expired and unclassified contracts; cash remains distinct", async () => {
        const f = await fixture();
        await subscription(f, { origin: "payment", recurring_amount_cop: "1200", billing_cycle: "anual" });
        const b = await fixture();
        await subscription(b, { origin: "payment", recurring_amount_cop: "200", billing_cycle: "mensual" });
        const c = await fixture();
        await subscription(c, { origin: "trial", status: "trial" });
        const e = await fixture();
        await subscription(e, { origin: "payment", recurring_amount_cop: "999999", billing_cycle: "anual", ends_at: later(-10) });
        const exclude = (await d.db.select({ id: d.tenants.id }).from(d.tenants)).map(t => t.id).filter(id => ![f.t.id, b.t.id, c.t.id, e.t.id].includes(id));
        const { subscriptionMetrics } = await import("../services/subscription-metrics.service.js");
        const m = await subscriptionMetrics(now(), exclude);
        expect(m.mrr).toBe(300);
        expect(m.arr).toBe(3600);
        expect(m.cash_received_month).not.toBe(m.mrr);
        expect(m.trials).toBe(1);
    });
    it("payroll cron never replenishes quota without a funded PAY002 period", async () => {
        const f = await fixture({ product: "nomina", document_limit: 100 });
        await subscription(f);
        await d.db.insert(d.pool_documentos_nomina_tenant).values({ tenant_id: f.t.id, plan_slug: f.p.slug, documentos_incluidos: 100, documentos_consumidos_ciclo: 90, fecha_renovacion: "2020-01-01", limite_acumulacion: 200 });
        const { procesarRenovacionesNomina } = await import("../jobs/nomina-renovacion.js");
        await procesarRenovacionesNomina();
        await procesarRenovacionesNomina();
        const [r] = await d.db.select().from(d.pool_documentos_nomina_tenant).where(eq(d.pool_documentos_nomina_tenant.tenant_id, f.t.id));
        expect(r.documentos_consumidos_ciclo).toBe(90);
        expect(r.fecha_renovacion).toBe("2020-01-01");
    });
    it("grace permits legitimate work until its exact end without cron dependence", async () => {
        const f = await fixture();
        const s = await subscription(f, { ends_at: later(-1), grace_days: 3 });
        expect((await get("/api/clientes/probe", f.token)).status).toBe(200);
        await d.db.update(d.product_subscriptions).set({ ends_at: later(-4) }).where(eq(d.product_subscriptions.id, s.id));
        expect((await get("/api/clientes/probe", f.token)).status).toBe(403);
    });
    it("active independent payroll remains available when ERP expires", async () => {
        const f = await fixture();
        await subscription(f, { ends_at: later(-20) });
        const n = await fixture({ product: "nomina" });
        await d.db.insert(d.product_subscriptions).values({ tenant_id: f.t.id, product: "nomina", plan_id: n.p.id, ends_at: later(30) });
        expect((await get("/api/nomina/probe", f.token)).status).toBe(200);
        expect((await get("/api/pos/probe", f.token)).status).toBe(403);
    });
    it("an authorized accountant switches companies without sharing entitlements", async () => {
        const a = await fixture(), b = await fixture();
        await subscription(b, { status: "suspended", suspension_reason: "period_expired", ends_at: later(-20) });
        await d.db.insert(d.user_accesos).values({ tenant_id: b.t.id, user_id: a.u.id, role: "contador", permisos_contables: true });
        const external = (await auth.cambiarEmpresa(a.u.id, b.t.id)).accessToken;
        expect((await get("/api/clientes/probe", a.token)).status).toBe(200);
        expect((await get("/api/clientes/probe", external)).status).toBe(403);
        expect((await get("/api/exportar/clientes", external)).body.tenant_id).toBe(b.t.id);
    });
    it("employee count limit also serializes concurrent hires", async () => {
        const f = await fixture({ product: "nomina", max_empleados: 1 });
        await subscription(f);
        const results = await Promise.allSettled(Array.from({ length: 5 }, () => d.db.insert(d.empleados).values({ tenant_id: f.t.id, cedula: randomUUID().slice(0, 20), nombres: "Synthetic", apellidos: "Employee", fecha_ingreso: "2026-01-01", salario_base: "1000000", tipo_contrato: "indefinido" })));
        expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    });
    it.each(["month", "year"])("invoice %s cap is enforced atomically", async (period) => {
        const f = await fixture({ max_facturas_mes: period === "month" ? 1 : null, max_facturas_ano: period === "year" ? 1 : null });
        await subscription(f);
        const [c] = await d.db.insert(d.clientes).values({ tenant_id: f.t.id, nombre: "Synthetic", tipo_persona: "natural", tipo_documento: "CC", numero_documento: randomUUID().slice(0, 20) }).returning();
        const [r] = await d.db.insert(d.resoluciones_dian).values({ tenant_id: f.t.id, numero_resolucion: randomUUID(), fecha_resolucion: "2026-01-01", prefijo: "S1", consecutivo_desde: 1, consecutivo_hasta: 10000, consecutivo_actual: 1, fecha_desde: "2026-01-01", fecha_hasta: "2030-12-31" }).returning();
        const result = await Promise.allSettled(Array.from({ length: 5 }, (_, i) => d.db.insert(d.facturas).values({ tenant_id: f.t.id, cliente_id: c.id, resolucion_id: r.id, prefijo: "S1", consecutivo: i + 1, numero: `S1-${i}`, fecha_emision: now(), subtotal: "100", iva_total: "0", total: "100" })));
        expect(result.filter(r => r.status === "fulfilled")).toHaveLength(1);
    });
    it("quota reactivation is limited and a deactivation frees capacity", async () => {
        const f = await fixture({ max_bodegas: 1 });
        await subscription(f);
        const [b] = await d.db.insert(d.bodegas).values({ tenant_id: f.t.id, nombre: "One" }).returning();
        await d.db.update(d.bodegas).set({ activo: false }).where(eq(d.bodegas.id, b.id));
        await d.db.insert(d.bodegas).values({ tenant_id: f.t.id, nombre: "Two" });
        await expect(d.db.update(d.bodegas).set({ activo: true }).where(eq(d.bodegas.id, b.id))).rejects.toThrow();
    });
    it("payment concurrent with expiry cannot lose reactivation or extend twice", async () => {
        const f = await fixture();
        const s = await subscription(f, { ends_at: later(-10) });
        const p = await pay.createBoldPurchase(f.p, { tenant_id: f.t.id });
        const o = approved(p);
        await Promise.all([pay.checkBoldPayment(p.reference_id, async () => o), life.reconcileSubscriptions(now(), 500)]);
        const row = await readSub(s.id);
        expect(row.status).toBe("active");
        expect(row.ends_at > later(360)).toBe(true);
        expect((await get("/api/clientes/probe", f.token)).status).toBe(200);
    });
    it("funded payroll boundary replenishes once under concurrent crons", async () => {
        const f = await fixture({ product: "nomina", document_limit: 100 });
        const s = await subscription(f, { origin: "payment", billing_cycle: "anual" });
        const boundary = new Date(s.ends_at.getTime() + 1000);
        await d.db.insert(d.pool_documentos_nomina_tenant).values({ tenant_id: f.t.id, plan_slug: f.p.slug, documentos_incluidos: 100, documentos_consumidos_ciclo: 90, fecha_renovacion: s.ends_at.toISOString().slice(0, 10), limite_acumulacion: 200 });
        const p = await pay.createBoldPurchase(f.p, { tenant_id: f.t.id });
        await pay.checkBoldPayment(p.reference_id, async () => approved(p));
        const { procesarRenovacionesNomina } = await import("../jobs/nomina-renovacion.js");
        await Promise.all([procesarRenovacionesNomina(boundary), procesarRenovacionesNomina(boundary)]);
        await procesarRenovacionesNomina(boundary);
        const [r] = await d.db.select().from(d.pool_documentos_nomina_tenant).where(eq(d.pool_documentos_nomina_tenant.tenant_id, f.t.id));
        expect(r.documentos_consumidos_ciclo).toBe(0);
        expect(r.documentos_acumulados_previos).toBe(10);
        expect(r.fecha_renovacion).toBe((await readSub(s.id)).ends_at.toISOString().slice(0, 10));
    });
    it("early payroll payment leaves current allowance untouched until its funded boundary", async () => {
        const f = await fixture({ product: "nomina", document_limit: 100 });
        const s = await subscription(f, { origin: "payment", billing_cycle: "anual" });
        await d.db.insert(d.pool_documentos_nomina_tenant).values({ tenant_id: f.t.id, plan_slug: f.p.slug, documentos_incluidos: 100, documentos_consumidos_ciclo: 90, fecha_renovacion: s.ends_at.toISOString().slice(0, 10), limite_acumulacion: 200 });
        const p = await pay.createBoldPurchase(f.p, { tenant_id: f.t.id });
        await pay.checkBoldPayment(p.reference_id, async () => approved(p));
        const [r] = await d.db.select().from(d.pool_documentos_nomina_tenant).where(eq(d.pool_documentos_nomina_tenant.tenant_id, f.t.id));
        expect(r.documentos_consumidos_ciclo).toBe(90);
        expect(r.fecha_renovacion).toBe(s.ends_at.toISOString().slice(0, 10));
    });
    it("installment contracts remain blocked rather than granting a full annual term", async () => { const f = await fixture(); await expect(pay.createBoldPurchase(f.p, { tenant_id: f.t.id }, "cuotas")).rejects.toThrow("SUB001_CYCLE_UNRESOLVED"); });
    it("unapproved monthly payroll stays blocked", async () => { const f = await fixture({ product: "nomina" }); await expect(pay.createBoldPurchase(f.p, { tenant_id: f.t.id }, "mensual")).rejects.toThrow("MONTHLY_TERMS_UNAPPROVED"); });
    it("archives preserve all records and do not silently restore", async () => { const f = await fixture(); const s = await subscription(f); await life.setSubscriptionRestriction(f.t.id, "erp", "archive", now(), f.u.id); await expect(life.setSubscriptionRestriction(f.t.id, "erp", "restore", now(), f.u.id)).rejects.toThrow(); expect(await readSub(s.id)).toBeDefined(); expect((await d.db.select().from(d.users).where(eq(d.users.id, f.u.id)))).toHaveLength(1); });
    it("MRR normalizes receipts independently of cash collected", async () => {
        const f = await fixture();
        await subscription(f, { origin: "trial", status: "trial" });
        const { subscriptionMetrics } = await import("../services/subscription-metrics.service.js");
        const before = await subscriptionMetrics();
        const p = await pay.createBoldPurchase(f.p, { tenant_id: f.t.id });
        await pay.checkBoldPayment(p.reference_id, async () => approved(p));
        const after = await subscriptionMetrics();
        expect(after.mrr - before.mrr).toBe(100);
        expect(after.cash_received_month - before.cash_received_month).toBe(1200);
        expect(after.cash_applied_month - before.cash_applied_month).toBe(1200);
    });
    it("QA-002 signup, setup, purchase, stock, quotation and tenant boundaries", async () => {
        const f = await fixture({ features: { inventario: true, cotizaciones: true } });
        const signup = { plan_slug: f.p.slug, tenant_nombre: "QA local", nit: randomUUID().slice(0, 18),
            usuario_nombre: "QA", email: randomUUID()+"@example.invalid", password: "SyntheticOnlyTest1!" };
        const post = (path: string, body: unknown, token = "", key = randomUUID()) =>
            get("/api/"+path, token, { method: "POST", body: JSON.stringify(body), headers: { "Idempotency-Key": key } });
        expect((await post("auth/register-trial", { ...signup, plan_slug: "semilla" })).status).toBe(409);
        const created = await post("auth/register-trial", signup);
        expect(created.status).toBe(201);
        const token = created.body.accessToken;
        const id = created.body.tenant.id;
        expect(created.body.tenant.onboarding_completado).toBe(false);
        const patch = (path: string, body: unknown) => get("/api/empresa"+path, token, {method:"PATCH", body:JSON.stringify(body)});
        expect((await patch("", { ciudad:"Bogotá" })).status).toBe(200);
        expect((await patch("/onboarding", {})).status).toBe(200);
        const [tenant] = await d.db.select().from(d.tenants).where(eq(d.tenants.id,id));
        expect(tenant).toMatchObject({ ciudad:"Bogotá", onboarding_completado:true });
        const create = async (path: string, body: unknown, key = randomUUID()) => {
            const r = await post(path, body, token, key);
            expect(r.status, path+" "+(r.body.code ?? r.body.error ?? "")).toBe(201);
            return r.body;
        };
        const customer = await create("clientes", { tipo_persona:"natural", tipo_documento:"CC", numero_documento:"12345", nombre:"Comprador QA" });
        const product = await create("productos", { codigo:"QA1", nombre:"Artículo QA", tipo:"producto", precio_base:500, iva_pct:19 });
        const warehouse = await create("bodegas", { nombre:"Central" });
        const lot = { bodega_id:warehouse.id, items:[{ producto_id:product.id, cantidad:10, precio_costo:300 }], crear_gasto:false };
        const blocked = await post("inventario/recibir-lote",lot,token);
        expect(blocked.status).toBe(409);
        expect(blocked.body.code).toBe("VALUATION_OPENING_REQUIRED");
        // Mirror FIN002's candidate setup only in the ephemeral test database.
        const accounts: string[] = [];
        for (const [codigo,tipo,naturaleza] of [
            ["1435","activo","debito"], ["6135","costo","debito"],
            ["2205","pasivo","credito"], ["5195","gasto","debito"],
            ["1105","activo","debito"], ["1305","activo","debito"], ["4135","ingreso","credito"],
            ["2408","pasivo","credito"], ["2410","pasivo","credito"], ["1110","activo","debito"],
        ] as const) {
            const [account] = await d.db.insert(d.cuentas_contables).values({
                tenant_id:id, codigo, nombre:codigo, tipo, naturaleza, nivel:4,
            }).returning();
            accounts.push(account.id);
        }
        await d.db.execute(sql`INSERT INTO fin002_policies
            (tenant_id,stock_account_id,cogs_account_id,purchase_account_id,adjustment_account_id)
            VALUES(${id},${accounts[0]},${accounts[1]},${accounts[2]},${accounts[3]})`);
        vi.stubEnv("FIN002_ALLOW_SYNTHETIC_POLICY","true");
        try {
            await create("inventario/valoracion/apertura", { product_id:product.id, warehouse_id:warehouse.id,
                quantity:"0", value_cop:"0", date:now().toISOString().slice(0,10), evidence:"Synthetic zero opening for QA-002" });
            const key = randomUUID();
            for (const path of ["inventario/recibir-lote","inventario/entrada","inventario/valoracion/operacion"])
                expect((await post(path,{...lot,kind:"receipt"},token)).body.code).toBe("SUPPLIER_DOCUMENT_REQUIRED");
            const [supplier] = await d.db.execute(sql`INSERT INTO proveedores(tenant_id,nombre) VALUES(${id},'Proveedor QA') RETURNING id`);
            const purchase = {supplier:supplier.id,document:"FC-01",date:now().toISOString().slice(0,10),
                lines:[{product_id:product.id,warehouse_id:warehouse.id,quantity:"10",unit_cost:"300"}]};
            const receipt = await create("inventario/valoracion/recepcion",purchase,key);
            expect(receipt.id).toBeTruthy();
            expect((await post("inventario/valoracion/recepcion",purchase,token,key)).body.id).toBe(receipt.id);
        } finally {
            vi.unstubAllEnvs();
        }
        const line = { producto_id:product.id, descripcion:"QA", cantidad:2, precio_unitario:500, iva_pct:19 };
        const quote = { cliente_id:customer.id, items:[line] };
        const [other] = await d.db.insert(d.productos).values({tenant_id:f.t.id,codigo:"QA2",nombre:"Otro",precio_base:"500"}).returning();
        const foreign = await post("cotizaciones", { ...quote, items:[{ ...line, producto_id:other.id }] },token);
        expect(foreign.status).toBe(404);
        // Force a storage failure after header insertion, independently of request validation.
        await d.db.execute(sql`ALTER TABLE items_cotizacion ADD CONSTRAINT qa002_line_failure
            CHECK (descripcion <> 'QA002_FAIL_LINE') NOT VALID`);
        try {
            const failed = await post("cotizaciones", { ...quote, items:[{...line,descripcion:"QA002_FAIL_LINE"}] },token);
            expect(failed.status).toBe(500);
            expect(await d.db.select().from(d.cotizaciones).where(eq(d.cotizaciones.tenant_id,id))).toHaveLength(0);
        } finally {
            await d.db.execute(sql`ALTER TABLE items_cotizacion DROP CONSTRAINT qa002_line_failure`);
        }
        const saved = await create("cotizaciones",quote);
        expect(saved.consecutivo).toBe(1);
        expect(Number(saved.total)).toBe(1190);
        const detail = await get("/api/cotizaciones/"+saved.id,token);
        expect(detail.body.items[0].producto_id).toBe(product.id);
        await subscription(f);
        expect((await get("/api/cotizaciones/"+saved.id,f.token)).status).toBe(404);
        expect((await get("/api/nomina/guarded",token)).status).toBe(403);
        const [stock] = await d.db.select().from(d.productos).where(eq(d.productos.id,product.id));
        expect(Number(stock.stock_actual)).toBe(10);
        expect((await get("/api/pos/guarded",token)).status).toBe(403);
        const pos = await fixture({ product:"pos", features:{pos:true} });
        await d.db.insert(d.product_subscriptions).values({ tenant_id:id, product:"pos", plan_id:pos.p.id, ends_at:later(30) });
        const [cash] = await d.db.insert(d.cajas_pos).values({tenant_id:id,nombre:"Principal"}).returning();
        const shift = await create("pos/turnos",{ caja_id:cash.id, bodega_id:warehouse.id, monto_inicial:0 });
        vi.stubEnv("FIN002_ALLOW_SYNTHETIC_POLICY","true");
        try {
            const sale = await create("pos/ventas", { turno_id:shift.id, caja_id:cash.id, cliente_id:customer.id,
                metodo_pago:"efectivo", items:[{ producto_id:product.id, cantidad:2 }] });
            expect(Number(sale.total)).toBe(Number(saved.total));
            const credit = await create("pos/fiados",{ caja_id:cash.id, bodega_id:warehouse.id,
                nombre_cliente:customer.nombre, cliente_id:customer.id, items:[{...line,cantidad:1,iva_pct:0}] });
            const payment = "pos/fiados/"+credit.id+"/abonos";
            const firstKey = randomUUID();
            const partial = await create(payment,{ monto:200, metodo_pago:"efectivo" },firstKey);
            const retry = await post(payment,{ monto:200, metodo_pago:"efectivo" },token,firstKey);
            expect(retry.body.abono.id).toBe(partial.abono.id);
            await create(payment,{ monto:300, metodo_pago:"efectivo" });
            const [loan] = await d.db.select().from(d.fiados).where(eq(d.fiados.id,credit.id));
            expect(loan.estado).toBe("pagado");
            expect(Number(loan.monto_pagado)).toBe(500);
            const [remaining] = await d.db.select().from(d.productos).where(eq(d.productos.id,product.id));
            expect(Number(remaining.stock_actual)).toBe(7);
            const close = await get("/api/pos/turnos/"+shift.id+"/cerrar",token,{
                method:"PATCH", body:JSON.stringify({monto_final_declarado:1690}),
            });
            expect(close.status).toBe(200);
            expect(close.body.estado).toBe("cerrado");
            const [book] = await d.db.execute(sql`SELECT quantity, value_minor FROM fin002_stock
                WHERE tenant_id=${id} AND product_id=${product.id} AND warehouse_id=${warehouse.id}`);
            expect(Number(book.quantity)).toBe(7);
            expect(Number(book.value_minor)).toBe(210000);
            const balances = await d.db.execute(sql`
                SELECT c.codigo, sum(l.debito - l.credito) AS net
                FROM lineas_asiento l JOIN asientos_contables a ON a.id=l.asiento_id
                JOIN cuentas_contables c ON c.id=l.cuenta_id
                WHERE a.tenant_id=${id} GROUP BY c.codigo`);
            const ledger = Object.fromEntries(balances.map(row => [String(row.codigo), Number(row.net)]));
            expect(ledger).toMatchObject({
                "1105": Number(close.body.monto_final_declarado), "1305": 0,
                "1435": 2100, "6135": 900, "2205": -3000,
            });
        } finally {
            vi.unstubAllEnvs();
        }
    });
    it("public trial onboarding creates v2; legitimate login and refresh retain recovery access", async () => {
        const f = await fixture();
        const email = `${randomUUID()}@example.invalid`;
        const password = "Sub001SyntheticOnly1!";
        const send = async (path: string, body: unknown) => { const r = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
        const signup = await send("/api/auth/register-trial", { plan_slug: f.p.slug, tenant_nombre: "Synthetic trial signup", nit: randomUUID().slice(0, 20), usuario_nombre: "Synthetic", email, password });
        expect(signup.status).toBe(201);
        const [u] = await d.db.select().from(d.users).where(eq(d.users.email, email));
        const [t] = await d.db.select().from(d.tenants).where(eq(d.tenants.id, u.tenant_id));
        expect(t.subscription_model_version).toBe(2);
        expect(t.trial_ends_at!.getTime() - t.plan_starts_at!.getTime()).toBe(7 * 86400000);
        const login = await send("/api/auth/login", { email, password });
        expect(login.status).toBe(200);
        await d.db.update(d.product_subscriptions).set({ ends_at: later(-10), status: "suspended", suspension_reason: "period_expired" }).where(eq(d.product_subscriptions.tenant_id, t.id));
        const refresh = await send("/api/auth/refresh", { refresh_token: login.body.refreshToken });
        expect(refresh.status).toBe(200);
        expect((await get("/api/mi-plan", refresh.body.accessToken)).status).toBe(200);
        expect((await get("/api/clientes/probe", refresh.body.accessToken)).status).toBe(403);
        await d.db.update(d.users).set({ activo: false }).where(eq(d.users.id, u.id));
        expect((await send("/api/auth/refresh", { refresh_token: refresh.body.refreshToken })).status).toBe(401);
    });
    it("a v2 effects interruption preserves provider proof and rolls back subscription audit", async () => {
        const f = await fixture();
        const s = await subscription(f, { origin: "payment", billing_cycle: "anual" });
        const p = await pay.createBoldPurchase(f.p, { tenant_id: f.t.id });
        await d.db.execute(sql.raw(`CREATE FUNCTION sub001_payment_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.tenant_id='${f.t.id}'::uuid AND NEW.reason='payment_applied' THEN RAISE EXCEPTION 'synthetic interruption'; END IF; RETURN NEW; END $$`));
        await d.db.execute(sql `CREATE TRIGGER sub001_payment_failure BEFORE INSERT ON subscription_transitions FOR EACH ROW EXECUTE FUNCTION sub001_payment_failure()`);
        try {
            await pay.checkBoldPayment(p.reference_id, async () => approved(p));
            expect((await readSub(s.id)).ends_at).toEqual(s.ends_at);
            const [receipt] = await d.db.select().from(d.bold_payments).where(eq(d.bold_payments.id, p.id));
            expect(receipt.provider_confirmation).not.toBeNull();
            expect(receipt.application_state).not.toBe("APPLIED");
        }
        finally {
            await d.db.execute(sql `DROP TRIGGER sub001_payment_failure ON subscription_transitions`);
            await d.db.execute(sql `DROP FUNCTION sub001_payment_failure()`);
        }
        // A programming/transaction failure is never reclassified as an approved administrative restriction.
        const [receipt] = await d.db.select().from(d.bold_payments).where(eq(d.bold_payments.id, p.id));
        expect(receipt.application_state).toBe("RETRY");
        await d.db.update(d.bold_payments).set({ next_attempt_at: later(-1) }).where(eq(d.bold_payments.id, p.id));
        await pay.applyConfirmedBoldPayment(p.id);
        expect((await readSub(s.id)).ends_at > s.ends_at).toBe(true);
        expect(await d.db.select().from(d.subscription_transitions).where(eq(d.subscription_transitions.payment_id, p.id))).toHaveLength(1);
    });
    it("archive cannot be escaped through suspend then restore", async () => { const f = await fixture(); await subscription(f); await life.setSubscriptionRestriction(f.t.id, "erp", "archive", now(), f.u.id); await expect(life.setSubscriptionRestriction(f.t.id, "erp", "suspend", now(), f.u.id)).rejects.toThrow(); });
    it("legacy authentication compatibility never bypasses real POS/payroll product gates", async () => { const f = await fixture({}, { subscription_model_version: 1 }); expect((await get("/api/pos/guarded", f.token)).status).toBe(403); expect((await get("/api/nomina/guarded", f.token)).status).toBe(403); });
    async function payrollFixture() { const f = await fixture({ product: "nomina", document_limit: 1 }); const sub = await subscription(f); await d.db.insert(d.pool_documentos_nomina_tenant).values({ tenant_id: f.t.id, plan_slug: f.p.slug, documentos_incluidos: 1, fecha_renovacion: sub.ends_at.toISOString().slice(0, 10), limite_acumulacion: 2 }); const periods = await d.db.insert(d.nominas_periodo).values([1, 2].map(mes => ({ tenant_id: f.t.id, ano: 2026, mes, estado: "aprobada" as const }))).returning(); return { ...f, sub, periods }; }
    it("concurrent payroll periods cannot overspend the same document pool", async () => { const f = await payrollFixture(); const { reservarCupoNomina } = await import("../services/nomina.service.js"); const r = await Promise.allSettled(f.periods.map(p => reservarCupoNomina(f.t.id, p.id, 1))); expect(r.filter(x => x.status === "fulfilled")).toHaveLength(1); const [pool] = await d.db.select().from(d.pool_documentos_nomina_tenant).where(eq(d.pool_documentos_nomina_tenant.tenant_id, f.t.id)); expect(pool.documentos_consumidos_ciclo).toBe(1); });
    it("concurrent attempts for one payroll period reserve once", async () => { const f = await payrollFixture(); const { reservarCupoNomina } = await import("../services/nomina.service.js"); const r = await Promise.allSettled(Array.from({ length: 5 }, () => reservarCupoNomina(f.t.id, f.periods[0].id, 1))); expect(r.filter(x => x.status === "fulfilled")).toHaveLength(1); const [period] = await d.db.select().from(d.nominas_periodo).where(eq(d.nominas_periodo.id, f.periods[0].id)); expect(period.quota_reserved_count).toBe(1); });
    it("payroll reservation revalidates product expiry inside its transaction", async () => { const f = await payrollFixture(); await d.db.update(d.product_subscriptions).set({ ends_at: later(-10) }).where(eq(d.product_subscriptions.id, f.sub.id)); const { reservarCupoNomina } = await import("../services/nomina.service.js"); await expect(reservarCupoNomina(f.t.id, f.periods[0].id, 1)).rejects.toThrow(); const [pool] = await d.db.select().from(d.pool_documentos_nomina_tenant).where(eq(d.pool_documentos_nomina_tenant.tenant_id, f.t.id)); expect(pool.documentos_consumidos_ciclo).toBe(0); });
    it("payroll reservation rejects a period from another company without consuming quota", async () => { const a = await payrollFixture(), b = await payrollFixture(); const { reservarCupoNomina } = await import("../services/nomina.service.js"); await expect(reservarCupoNomina(a.t.id, b.periods[0].id, 1)).rejects.toThrow(); const [pool] = await d.db.select().from(d.pool_documentos_nomina_tenant).where(eq(d.pool_documentos_nomina_tenant.tenant_id, a.t.id)); expect(pool.documentos_consumidos_ciclo).toBe(0); });
});
