import {legacyTenantFixture,legacyFixtureDb,legacyEntries} from "./helpers/legacy-financial-fixtures.js";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, inArray, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createHash } from "node:crypto";

describe("SEC-003 real sessions and tenant membership (PostgreSQL)", () => {
  let database: typeof import("@workspace/db");
  let auth: typeof import("../services/auth.service.js");
  let server: Server;
  let base: string;
  let planId: string;
  let tenantIds: string[] = [];
  let userId: string;
  let email: string;
  const password = "sec003-local-test-password";
  let memberId: string;

  async function request(path: string, token?: string, body?: unknown, client?: "pos") {
    const response = await fetch(`${base}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(client ? { "X-Doravia-Client": client } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() };
  }
  async function session(tenant = tenantIds[1]) { return auth.cambiarEmpresa(userId, tenant); }

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? "http://invalid");
    if (!["127.0.0.1", "[::1]"].includes(url.hostname) || !/^\/doravia_test_/.test(url.pathname)) {
      throw new Error("SEC-003 requires an isolated literal-loopback doravia_test_* database");
    }
    process.env.JWT_SECRET = "sec003-only-local-test-signing-key";
    database = await import("@workspace/db");
    auth = await import("../services/auth.service.js");
    const { db, plans, tenants, users } = database;
    const unique = `s3-${Date.now().toString(36)}`;
    const [plan] = await db.insert(plans).values({ slug: unique, nombre: "SEC003 fixture", accounting_level: 1, features: {}, precio_anual_cop: 0 }).returning();
    planId = plan.id;
    for (let i = 0; i < 3; i++) {
      const [tenant] = await legacyTenantFixture(db.insert(tenants).values({ nombre: `SEC003-${i}`, nit: `${unique}-${i}`, plan_id: planId, plan_starts_at: new Date(), plan_ends_at: new Date(Date.now() + 86400_000), onboarding_completado: true }).returning());
      tenantIds.push(tenant.id);
    }
    email = `${unique}@example.invalid`;
    const [user] = await db.insert(users).values({ tenant_id: tenantIds[0], email, nombre: "SEC003 fixture", role: "admin", password_hash: await bcrypt.hash(password, 4) }).returning();
    userId = user.id;
    const { default: router } = await import("../routes/auth.js");
    const { boldRouter } = await import("../routes/bold.js");
    const { default: usersRouter } = await import("../routes/usuarios.js");
    const { authenticate } = await import("../middleware/auth.js");
    const app = express();
    app.use(express.json());
    app.use("/api/auth", router);
    app.use("/api/pagos/bold", boldRouter);
    app.use("/api/usuarios", authenticate, usersRouter);
    for (const path of ["/api/probe", "/api/pos/probe", "/api/contabilidad/probe"]) {
      app.all(path, authenticate, (req, res) => res.json({ tenantId: req.tenantId, role: req.userRole, contable: req.userContable, dian: req.userDian }));
    }
    app.use((_err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => res.status(500).json({ error: "unexpected test error" }));
    server = await new Promise<Server>((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  beforeEach(async () => {
    const { db, users, tenants, user_accesos } = database;
    await db.update(users).set({ activo: true, role: "admin", usuario_pos: null, permisos_contables: false, permisos_dian: false, password_hash: await bcrypt.hash(password, 4) }).where(eq(users.id, userId));
    await db.update(tenants).set({ activo: true }).where(inArray(tenants.id, tenantIds));
    await db.delete(user_accesos).where(eq(user_accesos.user_id, userId));
    const [member] = await db.insert(user_accesos).values({ user_id: userId, tenant_id: tenantIds[1], role: "contador", permisos_contables: true, permisos_dian: true }).returning();
    memberId = member.id;
  });

  afterAll(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    if (!database || !userId) return;
    const { db, users, tenants, plans, refresh_tokens, user_accesos } = database;
    await db.delete(database.password_reset_tokens).where(eq(database.password_reset_tokens.user_id, userId));
    await db.delete(refresh_tokens).where(eq(refresh_tokens.user_id, userId));
    await db.delete(user_accesos).where(eq(user_accesos.user_id, userId));
    await db.delete(database.audit_log).where(eq(database.audit_log.user_id, userId));
    await db.delete(users).where(eq(users.id, userId));
    await db.delete(tenants).where(inArray(tenants.id, tenantIds));
    await db.delete(plans).where(eq(plans.id, planId));
  });

  it("rejects refresh issued before an external membership was deleted (AUD-001 reproduction)", async () => {
    const s = await session();
    await database.db.delete(database.user_accesos).where(eq(database.user_accesos.id, memberId));
    expect((await request("/api/auth/refresh", undefined, { refresh_token: s.refreshToken })).status).toBe(401);
  });

  it("rejects an already issued access token after membership deletion", async () => {
    const s = await session();
    await database.db.delete(database.user_accesos).where(eq(database.user_accesos.id, memberId));
    expect((await request("/api/probe", s.accessToken)).status).toBe(401);
  });

  it("does not preserve historical write permissions after a reduction", async () => {
    const s = await session();
    await database.db.update(database.user_accesos).set({ permisos_contables: false, permisos_dian: false }).where(and(eq(database.user_accesos.id, memberId), eq(database.user_accesos.user_id, userId)));
    expect((await request("/api/contabilidad/probe", s.accessToken, {})).status).not.toBe(200);
    expect((await request("/api/auth/refresh", undefined, { refresh_token: s.refreshToken })).status).toBe(401);
    const fresh = await session();
    expect((await request("/api/probe", fresh.accessToken)).body).toMatchObject({ contable: false, dian: false });
    expect((await request("/api/contabilidad/probe", fresh.accessToken, {})).status).toBe(403);
  });

  it("suspends membership through the existing admin endpoint and never resurrects old tokens on resume", async () => {
    const s = await session();
    // The authenticated administrator of B is the same fixture user temporarily
    // elevated in B, while the credential being revoked remains the older one.
    await database.db.update(database.user_accesos).set({ role: "admin" }).where(eq(database.user_accesos.id, memberId));
    const admin = await session();
    const suspend = await fetch(`${base}/api/usuarios/externo/${memberId}`, { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin.accessToken}` }, body: JSON.stringify({ activo: false }) });
    expect(suspend.status).toBe(200);
    expect((await request("/api/probe", s.accessToken)).status).toBe(401);
    expect((await request("/api/auth/refresh", undefined, { refresh_token: admin.refreshToken })).status).toBe(401);
    await expect(session()).rejects.toThrow();
    expect((await auth.getEmpresasUsuario(userId, tenantIds[0])).map((e) => e.tenant_id)).not.toContain(tenantIds[1]);
    await database.db.update(database.user_accesos).set({ activo: true }).where(eq(database.user_accesos.id, memberId));
    expect((await request("/api/probe", admin.accessToken)).status).toBe(401);
    expect((await request("/api/probe", (await session()).accessToken)).status).toBe(200);
  });

  it("rejects old access and refresh tokens when a user is disabled and re-enabled", async () => {
    const s = await session();
    await database.db.update(database.users).set({ activo: false }).where(eq(database.users.id, userId));
    expect((await request("/api/probe", s.accessToken)).status).toBe(401);
    expect((await request("/api/auth/refresh", undefined, { refresh_token: s.refreshToken })).status).toBe(401);
    expect((await request("/api/auth/login", undefined, { email, password })).status).toBe(401);
    await database.db.update(database.users).set({ activo: true }).where(eq(database.users.id, userId));
    expect((await request("/api/probe", s.accessToken)).status).toBe(401);
  });

  it("invalidates historical external roles and grants only the new role on fresh login", async () => {
    const s = await session();
    await database.db.update(database.user_accesos).set({ role: "vendedor", permisos_contables: false, permisos_dian: false }).where(eq(database.user_accesos.id, memberId));
    expect((await request("/api/probe", s.accessToken)).status).toBe(401);
    expect((await request("/api/probe", (await session()).accessToken)).body.role).toBe("vendedor");
    expect((await request("/api/contabilidad/probe", (await session()).accessToken)).status).toBe(403);
  });

  it("invalidates primary role and permission changes too", async () => {
    const s = await session(tenantIds[0]);
    await database.db.update(database.users).set({ role: "contador", permisos_contables: false, permisos_dian: false }).where(eq(database.users.id, userId));
    expect((await request("/api/probe", s.accessToken)).status).toBe(401);
    expect((await request("/api/auth/refresh", undefined, { refresh_token: s.refreshToken })).status).toBe(401);
    const fresh = await session(tenantIds[0]);
    expect((await request("/api/contabilidad/probe", fresh.accessToken, {})).status).toBe(403);
  });

  it("preserves the primary company while removing only a different company's membership", async () => {
    const primary = await session(tenantIds[0]);
    const external = await session();
    await database.db.delete(database.user_accesos).where(eq(database.user_accesos.id, memberId));
    expect((await request("/api/probe", primary.accessToken)).status).toBe(200);
    expect((await request("/api/auth/refresh", undefined, { refresh_token: primary.refreshToken })).status).toBe(200);
    expect((await request("/api/probe", external.accessToken)).status).toBe(401);
    expect((await auth.getEmpresasUsuario(userId, tenantIds[0])).map((e) => e.tenant_id)).toEqual([tenantIds[0]]);
  });

  it("does not resurrect a deleted membership's credentials when the user is invited again", async () => {
    const old = await session();
    await database.db.delete(database.user_accesos).where(eq(database.user_accesos.id, memberId));
    await database.db.insert(database.user_accesos).values({ user_id: userId, tenant_id: tenantIds[1], role: "contador" });
    expect((await request("/api/probe", old.accessToken)).status).toBe(401);
    expect((await request("/api/auth/refresh", undefined, { refresh_token: old.refreshToken })).status).toBe(401);
    expect((await request("/api/probe", (await session()).accessToken)).body.contable).toBe(false);
  });

  it("rejects a signed cross-tenant token even when it claims admin", async () => {
    const primary = await session(tenantIds[0]);
    const decoded = jwt.decode(primary.accessToken) as Record<string, unknown>;
    const forged = jwt.sign({ ...decoded, tenantId: tenantIds[2], role: "admin" }, process.env.JWT_SECRET!);
    expect((await request("/api/probe", forged)).status).toBe(401);
    await expect(session(tenantIds[2])).rejects.toThrow();
  });

  it("rejects selection tokens as bearer credentials and rechecks a revoked choice", async () => {
    const login = await request("/api/auth/login", undefined, { email, password });
    expect(login.status).toBe(200);
    expect(login.body.requiresEmpresaSelect).toBe(true);
    expect((await request("/api/probe", login.body.selectionToken)).status).toBe(401);
    await database.db.delete(database.user_accesos).where(eq(database.user_accesos.id, memberId));
    await expect(auth.selectEmpresa(login.body.selectionToken, tenantIds[1])).rejects.toThrow();
    expect((await request("/api/probe", (await auth.selectEmpresa(login.body.selectionToken, tenantIds[0])).accessToken)).status).toBe(200);
  });

  it("fails closed for legacy access and refresh credentials without authorization stamps", async () => {
    const token = jwt.sign({ sub: userId, tenantId: tenantIds[0], role: "admin", type: "access" }, process.env.JWT_SECRET!);
    expect((await request("/api/probe", token)).status).toBe(401);
    const raw = "sec003-legacy-refresh-fixture";
    await database.db.insert(database.refresh_tokens).values({ user_id: userId, tenant_id: tenantIds[0], token_hash: createHash("sha256").update(raw).digest("hex"), expires_at: new Date(Date.now() + 60_000) });
    expect((await request("/api/auth/refresh", undefined, { refresh_token: raw })).status).toBe(401);
  });

  it("rotates a refresh token once under concurrent requests and preserves legitimate renewal", async () => {
    const s = await session();
    const results = await Promise.all([1, 2].map(() => request("/api/auth/refresh", undefined, { refresh_token: s.refreshToken })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
    const success = results.find((r) => r.status === 200)!;
    expect((await request("/api/probe", success.body.accessToken)).body).toMatchObject({ tenantId: tenantIds[1], role: "contador" });
    expect((await request("/api/auth/refresh", undefined, { refresh_token: success.body.refreshToken })).status).toBe(200);
  });

  it("rejects renewal queued behind a committed deletion (deterministic lock race)", async () => {
    const s = await session();
    let pending: ReturnType<typeof request> | undefined;
    await database.db.transaction(async (tx) => {
      await tx.delete(database.user_accesos).where(eq(database.user_accesos.id, memberId));
      pending = request("/api/auth/refresh", undefined, { refresh_token: s.refreshToken });
      let blocked = false;
      for (let i = 0; i < 200 && !blocked; i++) {
        const rows = await database.db.execute(sql`select pid from pg_stat_activity where datname=current_database() and wait_event_type='Lock' and query like '%user_accesos%' and pid <> pg_backend_pid()`);
        blocked = rows.length > 0;
        if (!blocked) await new Promise((resolve) => setTimeout(resolve, 10));
      }
      expect(blocked).toBe(true);
    });
    expect((await pending!).status).toBe(401);
    expect((await request("/api/probe", s.accessToken)).status).toBe(401);
  });

  it("never leaves usable renewed credentials after simultaneous revocation commits", async () => {
    const s = await session();
    const [renewal] = await Promise.all([
      request("/api/auth/refresh", undefined, { refresh_token: s.refreshToken }),
      database.db.update(database.user_accesos).set({ activo: false }).where(eq(database.user_accesos.id, memberId)),
    ]);
    expect([200, 401]).toContain(renewal.status);
    if (renewal.status === 200) {
      expect((await request("/api/probe", renewal.body.accessToken)).status).toBe(401);
      expect((await request("/api/auth/refresh", undefined, { refresh_token: renewal.body.refreshToken })).status).toBe(401);
    }
  });

  it("invalidates access, refresh and selection credentials after password changes", async () => {
    const s = await session();
    const login = await request("/api/auth/login", undefined, { email, password });
    await auth.cambiarPassword(userId, password, "sec003-replacement-password");
    expect((await request("/api/probe", s.accessToken)).status).toBe(401);
    expect((await request("/api/auth/refresh", undefined, { refresh_token: s.refreshToken })).status).toBe(401);
    await expect(auth.selectEmpresa(login.body.selectionToken, tenantIds[0])).rejects.toThrow();
    expect((await request("/api/auth/login", undefined, { email, password })).status).toBe(401);
    expect((await request("/api/auth/login", undefined, { email, password: "sec003-replacement-password" })).status).toBe(200);
  });

  it("invalidates sessions after a password reset through the real endpoint", async () => {
    const s = await session();
    const raw = `reset-${Date.now()}`;
    await database.db.insert(database.password_reset_tokens).values({ user_id: userId, token_hash: createHash("sha256").update(raw).digest("hex"), expires_at: new Date(Date.now() + 60_000) });
    expect((await request("/api/auth/resetear-password", undefined, { token: raw, new_password: "sec003-reset-password" })).status).toBe(200);
    expect((await request("/api/probe", s.accessToken)).status).toBe(401);
    expect((await request("/api/auth/refresh", undefined, { refresh_token: s.refreshToken })).status).toBe(401);
  });

  it("preserves ERP login, company selection, /me and refresh response contracts", async () => {
    const login = await request("/api/auth/login", undefined, { email, password });
    const selected = await request("/api/auth/select-empresa", undefined, { selectionToken: login.body.selectionToken, tenantId: tenantIds[1] });
    expect(selected.status).toBe(200);
    expect(selected.body.user.role).toBe("contador");
    const me = await request("/api/auth/me", selected.body.accessToken);
    expect(me.status).toBe(200);
    expect(me.body.tenant.id).toBe(tenantIds[1]);
    expect(me.body.user).toMatchObject({ role: "contador", permisos_contables: true, permisos_dian: true });
    expect((await request("/api/auth/refresh", undefined, { refresh_token: selected.body.refreshToken })).status).toBe(200);
    expect((await request("/api/auth/cambiar-empresa", selected.body.accessToken, { tenantId: tenantIds[0] })).body.user.role).toBe("admin");
    expect((await request("/api/auth/cambiar-empresa", selected.body.accessToken, { tenantId: tenantIds[2] })).status).toBe(403);
  });

  it("preserves POS username login, bearer /me and refresh while enforcing cajero perimeter", async () => {
    await database.db.delete(database.user_accesos).where(eq(database.user_accesos.id, memberId));
    await database.db.update(database.users).set({ role: "cajero", usuario_pos: "sec003-cashier" }).where(eq(database.users.id, userId));
    const login = await request("/api/auth/login", undefined, { usuario: "sec003-cashier", password });
    expect(login.status).toBe(200);
    expect(login.body.user.role).toBe("cajero");
    expect((await request("/api/auth/me", login.body.accessToken, undefined, "pos")).status).toBe(200);
    expect((await request("/api/pos/probe", login.body.accessToken)).status).toBe(200);
    expect((await request("/api/contabilidad/probe", login.body.accessToken)).status).toBe(403);
    expect((await request("/api/auth/refresh", undefined, { refresh_token: login.body.refreshToken })).status).toBe(200);
  });

  it("closes the manual Bold status authorization bypass without contacting Bold", async () => {
    const s = await session();
    await database.db.delete(database.user_accesos).where(eq(database.user_accesos.id, memberId));
    expect((await request("/api/pagos/bold/status/sec003-no-provider-call", s.accessToken)).status).toBe(401);
  });

  it("uses database roles even if signed historical role claims disagree", async () => {
    const s = await session();
    const decoded = jwt.decode(s.accessToken) as Record<string, unknown>;
    const staleClaims = jwt.sign({ ...decoded, role: "admin", permisos_contables: false, permisos_dian: false }, process.env.JWT_SECRET!);
    expect((await request("/api/probe", staleClaims)).body).toMatchObject({ role: "contador", contable: true, dian: true });
  });

  it("does not rotate a revoked or expired refresh token", async () => {
    const s = await session();
    await auth.logout(s.refreshToken);
    expect((await request("/api/auth/refresh", undefined, { refresh_token: s.refreshToken })).status).toBe(401);
    const expired = await session();
    await database.db.update(database.refresh_tokens).set({ expires_at: new Date(0) }).where(eq(database.refresh_tokens.token_hash, createHash("sha256").update(expired.refreshToken).digest("hex")));
    expect((await request("/api/auth/refresh", undefined, { refresh_token: expired.refreshToken })).status).toBe(401);
  });

  it("keeps a third legitimate company usable after another external membership is revoked", async () => {
    await database.db.insert(database.user_accesos).values({ user_id: userId, tenant_id: tenantIds[2], role: "vendedor" });
    const other = await session(tenantIds[2]);
    await database.db.delete(database.user_accesos).where(eq(database.user_accesos.id, memberId));
    expect((await request("/api/probe", other.accessToken)).body).toMatchObject({ tenantId: tenantIds[2], role: "vendedor" });
    expect((await request("/api/auth/refresh", undefined, { refresh_token: other.refreshToken })).status).toBe(200);
  });

  it("rolls back refresh consumption if storing the replacement fails", async () => {
    const s = await session();
    // Fault injection is restricted to this isolated fixture user/database.
    await database.db.execute(sql.raw(`CREATE FUNCTION sec003_test_refresh_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.user_id = '${userId}'::uuid THEN RAISE EXCEPTION 'SEC003 expected replacement failure'; END IF; RETURN NEW; END $$`));
    await database.db.execute(sql`CREATE TRIGGER sec003_test_refresh_failure BEFORE INSERT ON refresh_tokens FOR EACH ROW EXECUTE FUNCTION sec003_test_refresh_failure()`);
    try {
      expect((await request("/api/auth/refresh", undefined, { refresh_token: s.refreshToken })).status).toBe(401);
      const [original] = await database.db.select().from(database.refresh_tokens).where(eq(database.refresh_tokens.token_hash, createHash("sha256").update(s.refreshToken).digest("hex")));
      expect(original.revoked_at).toBeNull();
    } finally {
      await database.db.execute(sql`DROP TRIGGER sec003_test_refresh_failure ON refresh_tokens`);
      await database.db.execute(sql`DROP FUNCTION sec003_test_refresh_failure()`);
    }
    expect((await request("/api/auth/refresh", undefined, { refresh_token: s.refreshToken })).status).toBe(200);
  });

  it("consumes a password-reset credential once under concurrent requests", async () => {
    const old = await session();
    const raw = `reset-concurrent-${Date.now()}`;
    await database.db.insert(database.password_reset_tokens).values({ user_id: userId, token_hash: createHash("sha256").update(raw).digest("hex"), expires_at: new Date(Date.now() + 60_000) });
    const results = await Promise.all(["sec003-new-password-a", "sec003-new-password-b"].map((new_password) => request("/api/auth/resetear-password", undefined, { token: raw, new_password })));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.every((r) => [200, 400, 422].includes(r.status))).toBe(true);
    expect((await request("/api/probe", old.accessToken)).status).toBe(401);
    expect((await request("/api/auth/refresh", undefined, { refresh_token: old.refreshToken })).status).toBe(401);
  });

  it("rejects both access and renewal while the target company is inactive", async () => {
    const s = await session();
    await database.db.update(database.tenants).set({ activo: false }).where(eq(database.tenants.id, tenantIds[1]));
    expect((await request("/api/probe", s.accessToken)).status).toBe(401);
    expect((await request("/api/auth/refresh", undefined, { refresh_token: s.refreshToken })).status).toBe(401);
  });

  it("records local authorization lookup timings without claiming SaaS load capacity", async () => {
    const s = await session();
    const samples: number[] = [];
    for (let i = 0; i < 50; i++) {
      const start = performance.now();
      await auth.validateAccessSession(s.accessToken);
      samples.push(performance.now() - start);
    }
    samples.sort((a, b) => a - b);
    console.log("SEC003_LOCAL_AUTH_TIMING", JSON.stringify({ samples: 50, p50_ms: samples[24], p95_ms: samples[47], max_ms: samples[49], scope: "JWT verification + one local indexed authorization query; not a load test" }));
  });
});
