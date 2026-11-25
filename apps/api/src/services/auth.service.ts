import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createHash, randomBytes } from "crypto";
import { db, users, tenants, plans, refresh_tokens, user_accesos, pending_registrations } from "@workspace/db";
import { eq, and, inArray, ilike, isNull, gt } from "drizzle-orm";
import crypto from "node:crypto";
import { currentAccess, lockedAccess, assertStamp, type AuthorizationStamp } from "./session-access.service.js";
import type { User } from "@workspace/db";

const ACCESS_TTL_SECONDS = 60 * 60;   // 1 hora
const REFRESH_TTL_DAYS = 30;
const SELECTION_TTL_SECONDS = 60 * 5; // 5 minutos para elegir empresa

function jwtSecret(): string {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error("JWT_SECRET no está definida");
  return s;
}

// ── Tipos de payload ─────────────────────────────────────────────────────────

export interface AccessPayload {
  sub: string;       // userId
  tenantId: string;
  role: string;
  permisos_contables: boolean;
  permisos_dian: boolean;
  type: "access";
  authorization: AuthorizationStamp;
}

export interface SelectionPayload {
  sub: string;
  type: "selection";
  userVersion: number;
}

// ── Helpers JWT ──────────────────────────────────────────────────────────────

export function signAccessToken(user: User, tenantId: string, role?: string, permisos_contables?: boolean, permisos_dian?: boolean, authorization?: AuthorizationStamp): string {
  const payload: AccessPayload = {
    sub: user.id,
    tenantId,
    role: role ?? user.role,
    permisos_contables: permisos_contables ?? user.permisos_contables,
    permisos_dian: permisos_dian ?? user.permisos_dian,
    type: "access",
    authorization: authorization ?? { userVersion: user.auth_version ?? 0, membershipId: null, membershipVersion: 0 },
  };
  return jwt.sign(payload, jwtSecret(), { expiresIn: ACCESS_TTL_SECONDS });
}

function signSelectionToken(userId: string, userVersion: number): string {
  const payload: SelectionPayload = { sub: userId, type: "selection", userVersion };
  return jwt.sign(payload, jwtSecret(), { expiresIn: SELECTION_TTL_SECONDS });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function verifyAccessToken(token: string): AccessPayload {
  const payload = jwt.verify(token, jwtSecret(), { algorithms: ["HS256"] }) as AccessPayload;
  const stamp = payload.authorization;
  if (payload.type !== "access" || !UUID.test(payload.sub ?? "") || !UUID.test(payload.tenantId ?? "")
    || !stamp || !Number.isSafeInteger(stamp.userVersion) || stamp.userVersion < 0
    || !Number.isSafeInteger(stamp.membershipVersion) || stamp.membershipVersion < 0
    || (stamp.membershipId !== null && !UUID.test(stamp.membershipId ?? ""))) {
    throw new Error("Token de acceso inválido. Inicia sesión de nuevo.");
  }
  return payload;
}

/** The signature authenticates identity; the database supplies current authority. */
export async function validateAccessSession(token: string) {
  const payload = verifyAccessToken(token);
  const access = await currentAccess(payload.sub, payload.tenantId);
  assertStamp(payload.authorization, access.stamp);
  return { payload, access };
}

function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

type TokenWriter = Pick<typeof db, "insert">;
async function insertRefreshToken(userId: string, tenantId: string, stamp: AuthorizationStamp, writer: TokenWriter) {
  const raw = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 86400_000);
  await writer.insert(refresh_tokens).values({ user_id: userId, tenant_id: tenantId, token_hash: hashToken(raw), expires_at: expiresAt,
    auth_user_version: stamp.userVersion, auth_membership_id: stamp.membershipId, auth_membership_version: stamp.membershipVersion });
  return raw;
}

export async function createRefreshToken(userId: string, tenantId: string): Promise<string> {
  return db.transaction(async (tx) => {
    const access = await lockedAccess(userId, tenantId, tx);
    return insertRefreshToken(userId, tenantId, access.stamp, tx);
  });
}

async function issueSession(userId: string, tenantId: string, expected?: { passwordHash?: string; userVersion?: number }) {
  return db.transaction(async (tx) => {
    const a = await lockedAccess(userId, tenantId, tx);
    if ((expected?.passwordHash !== undefined && a.user.password_hash !== expected.passwordHash)
      || (expected?.userVersion !== undefined && a.stamp.userVersion !== expected.userVersion)) {
      throw new Error("Las credenciales cambiaron. Inicia sesión de nuevo.");
    }
    const accessToken = signAccessToken(a.user, tenantId, a.role, a.contable, a.dian, a.stamp);
    const refreshToken = await insertRefreshToken(userId, tenantId, a.stamp, tx);
    return { user: { ...sinHash(a.user), role: a.role, permisos_contables: a.contable, permisos_dian: a.dian }, tenant: a.tenant, accessToken, refreshToken };
  });
}

// ── Registro ─────────────────────────────────────────────────────────────────

export interface RegistrarTenantInput {
  plan_slug: string;
  tenant_nombre: string;
  nit: string;
  usuario_nombre: string;
  email: string;
  password: string;
  fuente_adquisicion?: string;
}

export type RegistrarTenantResult =
  | { payment_required: false; tenant: object; user: object; accessToken: string; refreshToken: string }
  | { payment_required: true; wompi_reference: string; checkout: WompiCheckoutParams };

export interface WompiCheckoutParams {
  public_key: string;
  currency: string;
  amount_in_cents: number;
  reference: string;
  signature: { integrity: string };
  redirect_url: string;
  plan_slug: string;
  plan_nombre: string;
  plan_precio_cop: number;
}

export async function registrarTenant(input: RegistrarTenantInput): Promise<RegistrarTenantResult> {
  const email = input.email.trim().toLowerCase();
  const [plan] = await db.select().from(plans).where(eq(plans.slug, input.plan_slug)).limit(1);
  if (!plan) throw new Error(`Plan no encontrado: ${input.plan_slug}.`);

  // Validaciones de unicidad
  const [nitExistente] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.nit, input.nit)).limit(1);
  if (nitExistente) throw new Error("Ya existe una empresa registrada con ese NIT.");

  const [emailExistente] = await db.select({ id: users.id }).from(users).where(ilike(users.email, email)).limit(1);
  if (emailExistente) throw new Error("Ya existe un usuario con ese correo electrónico.");

  // ── Plan gratuito (Origen): activar inmediatamente, permanente ────────────
  if (plan.precio_anual_cop === 0) {
    const ahora = new Date();
    const planFin = new Date(ahora);
    planFin.setFullYear(planFin.getFullYear() + 100);
    const password_hash = await bcrypt.hash(input.password, 12);

    const { tenant, user } = await db.transaction(async (tx) => {
      const [tenant] = await tx.insert(tenants).values({
        nombre: input.tenant_nombre,
        nit: input.nit,
        plan_id: plan.id,
        plan_starts_at: ahora,
        plan_ends_at: planFin,
        fuente_adquisicion: input.fuente_adquisicion,
      }).returning();

      const [user] = await tx.insert(users).values({
        tenant_id: tenant.id,
        email,
        nombre: input.usuario_nombre,
        role: "admin",
        password_hash,
      }).returning();

      return { tenant, user };
    });

    const accessToken = signAccessToken(user, tenant.id);
    const refreshToken = await createRefreshToken(user.id, tenant.id);
    return { payment_required: false, tenant, user: sinHash(user), accessToken, refreshToken };
  }

  // ── Plan de pago: crear registro pendiente y checkout ───────────────────
  const password_hash = await bcrypt.hash(input.password, 12);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 horas

  // Eliminar registro pendiente anterior para este email (si existe y no fue completado)
  await db.delete(pending_registrations)
    .where(ilike(pending_registrations.email, email));

  const wompiRef = `DOR-REG-${Date.now()}-${plan.slug}`;

  await db.insert(pending_registrations).values({
    plan_slug: plan.slug,
    tenant_nombre: input.tenant_nombre,
    nit: input.nit,
    usuario_nombre: input.usuario_nombre,
    email,
    password_hash,
    fuente_adquisicion: input.fuente_adquisicion,
    wompi_reference: wompiRef,
    expires_at: expiresAt,
  });

  // Generar firma de integridad Wompi
  const WOMPI_PRV_KEY = process.env.WOMPI_PRV_KEY ?? "";
  const APP_URL = process.env.APP_URL ?? "http://localhost:5173";
  const monto_centavos = plan.precio_anual_cop * 100;
  const cadena = `${wompiRef}${monto_centavos}COP${WOMPI_PRV_KEY}`;
  const firma = crypto.createHash("sha256").update(cadena).digest("hex");

  return {
    payment_required: true,
    wompi_reference: wompiRef,
    checkout: {
      public_key: process.env.WOMPI_PUB_KEY ?? "",
      currency: "COP",
      amount_in_cents: monto_centavos,
      reference: wompiRef,
      signature: { integrity: firma },
      redirect_url: `${APP_URL}/pago/resultado`,
      plan_slug: plan.slug,
      plan_nombre: plan.nombre,
      plan_precio_cop: plan.precio_anual_cop,
    },
  };
}

// Llamado desde el webhook de Wompi cuando se aprueba el pago de un registro pendiente
export async function completarRegistroPendiente(wompiReference: string) {
  const [pending] = await db
    .select()
    .from(pending_registrations)
    .where(eq(pending_registrations.wompi_reference, wompiReference))
    .limit(1);

  if (!pending) throw new Error("Registro pendiente no encontrado.");
  if (pending.completed_at) return null; // idempotente: ya fue procesado

  const expiresAt = new Date(pending.expires_at);
  if (expiresAt < new Date()) throw new Error("El enlace de registro expiró. Intenta registrarte de nuevo.");

  const [plan] = await db.select().from(plans).where(eq(plans.slug, pending.plan_slug)).limit(1);
  if (!plan) throw new Error("Plan no encontrado.");

  // Verificar que NIT y email siguen disponibles
  const [nitExistente] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.nit, pending.nit)).limit(1);
  if (nitExistente) throw new Error("Ya existe una empresa con ese NIT.");

  const [emailExistente] = await db.select({ id: users.id }).from(users).where(eq(users.email, pending.email)).limit(1);
  if (emailExistente) throw new Error("Ya existe un usuario con ese correo.");

  const ahora = new Date();
  const planFin = new Date(ahora);
  planFin.setFullYear(planFin.getFullYear() + 1);

  let nuevoTenantId: string | undefined;

  await db.transaction(async (tx) => {
    const [tenant] = await tx.insert(tenants).values({
      nombre: pending.tenant_nombre,
      nit: pending.nit,
      plan_id: plan.id,
      plan_starts_at: ahora,
      plan_ends_at: planFin,
      activo: true,
      fuente_adquisicion: pending.fuente_adquisicion,
    }).returning();

    nuevoTenantId = tenant.id;

    await tx.insert(users).values({
      tenant_id: tenant.id,
      email: pending.email,
      nombre: pending.usuario_nombre,
      role: "admin",
      password_hash: pending.password_hash,
    });

    await tx.update(pending_registrations)
      .set({ completed_at: ahora })
      .where(eq(pending_registrations.id, pending.id));
  });

  return { tenantId: nuevoTenantId!, planPrecio: plan.precio_anual_cop };
}

// ── Login ────────────────────────────────────────────────────────────────────

export async function login(email: string, password: string) {
  const emailNormalizado = email.trim().toLowerCase();
  const [user] = await db
    .select()
    .from(users)
    .where(and(ilike(users.email, emailNormalizado), eq(users.activo, true)))
    .limit(1);

  const hashParaComparar = user?.password_hash ?? "$2a$12$placeholder.hash.to.prevent.timing.attacks.xxxxxxxxxx";
  const valida = await bcrypt.compare(password, hashParaComparar);

  if (!user || !valida) {
    throw new Error("Correo electrónico o contraseña incorrectos.");
  }

  // Buscar accesos adicionales a otras empresas
  const accesosExtra = await db
    .select({ tenant_id: user_accesos.tenant_id, role: user_accesos.role })
    .from(user_accesos)
    .where(and(eq(user_accesos.user_id, user.id), eq(user_accesos.activo, true)));

  const entradasSinDuplicados = [
    { tenant_id: user.tenant_id, role: user.role as string },
    ...accesosExtra.map((a) => ({ tenant_id: a.tenant_id, role: a.role as string })),
  ].filter((entrada, indice, entradas) => entradas.findIndex((candidata) => candidata.tenant_id === entrada.tenant_id) === indice);

  if (entradasSinDuplicados.length === 1) {
    // Una sola empresa — flujo normal
    const [tenant] = await db
      .select()
      .from(tenants)
      .where(and(eq(tenants.id, user.tenant_id), eq(tenants.activo, true)))
      .limit(1);
    if (!tenant) throw new Error("La empresa está inactiva. Contacta a soporte.");

    return issueSession(user.id, tenant.id, { passwordHash: user.password_hash });
  }

  const [freshUser] = await db.select().from(users).where(and(eq(users.id, user.id), eq(users.activo, true))).limit(1);
  if (!freshUser || freshUser.password_hash !== user.password_hash || freshUser.auth_version !== user.auth_version) {
    throw new Error("Las credenciales cambiaron. Inicia sesión de nuevo.");
  }

  // Múltiples empresas — devolver lista para selección
  const tenantRows = await db
    .select({ id: tenants.id, nombre: tenants.nombre, nit: tenants.nit, activo: tenants.activo })
    .from(tenants)
    .where(and(inArray(tenants.id, entradasSinDuplicados.map((e) => e.tenant_id)), eq(tenants.activo, true)));

  const empresas = tenantRows
    .filter((t) => t.activo)
    .map((t) => ({
      tenant_id: t.id,
      tenant_nombre: t.nombre,
      nit: t.nit,
      role: entradasSinDuplicados.find((e) => e.tenant_id === t.id)?.role ?? user.role,
    }));

  return {
    requiresEmpresaSelect: true as const,
    selectionToken: signSelectionToken(user.id, user.auth_version),
    empresas,
  };
}

// ── Seleccionar empresa (paso 2 del login multi-empresa) ─────────────────────

export async function selectEmpresa(selectionToken: string, tenantId: string) {
  const payload = jwt.verify(selectionToken, jwtSecret(), { algorithms: ["HS256"] }) as SelectionPayload;
  if (payload.type !== "selection" || !UUID.test(payload.sub ?? "") || !Number.isSafeInteger(payload.userVersion)) throw new Error("Token de selección inválido.");
  return issueSession(payload.sub, tenantId, { userVersion: payload.userVersion });
}

export async function cambiarEmpresa(userId: string, tenantId: string) {
  return issueSession(userId, tenantId);
}

// ── Listar todas las empresas accesibles ─────────────────────────────────────

export async function getEmpresasUsuario(userId: string, currentTenantId: string) {
  const [user] = await db
    .select({ id: users.id, tenant_id: users.tenant_id, role: users.role })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.activo, true)))
    .limit(1);
  if (!user) return [];

  const accesosExtra = await db
    .select({ tenant_id: user_accesos.tenant_id, role: user_accesos.role })
    .from(user_accesos)
    .where(and(eq(user_accesos.user_id, userId), eq(user_accesos.activo, true)));

  const entradasSinDuplicados = [
    { tenant_id: user.tenant_id, role: user.role as string },
    ...accesosExtra.map((a) => ({ tenant_id: a.tenant_id, role: a.role as string })),
  ].filter((entrada, indice, entradas) => entradas.findIndex((candidata) => candidata.tenant_id === entrada.tenant_id) === indice);

  const tenantRows = await db
    .select({ id: tenants.id, nombre: tenants.nombre, nit: tenants.nit })
    .from(tenants)
    .where(and(inArray(tenants.id, entradasSinDuplicados.map((e) => e.tenant_id)), eq(tenants.activo, true)));

  return tenantRows.map((t) => ({
    tenant_id: t.id,
    tenant_nombre: t.nombre,
    nit: t.nit,
    role: entradasSinDuplicados.find((e) => e.tenant_id === t.id)?.role ?? user.role,
    es_activa: t.id === currentTenantId,
  }));
}

// ── Refresh ──────────────────────────────────────────────────────────────────

export async function refreshAccessToken(rawToken: string) {
  return db.transaction(async (tx) => {
    const [token] = await tx.select().from(refresh_tokens).where(eq(refresh_tokens.token_hash, hashToken(rawToken))).limit(1);
    if (!token || token.revoked_at || token.expires_at <= new Date()) throw new Error("Refresh token inválido, revocado o expirado.");
    const a = await lockedAccess(token.user_id, token.tenant_id, tx);
    assertStamp({ userVersion: token.auth_user_version, membershipId: token.auth_membership_id, membershipVersion: token.auth_membership_version }, a.stamp);
    // Atomic single-use rotation: exactly one concurrent request wins. On any
    // later insert/signing failure the transaction restores the original token.
    const [claimed] = await tx.update(refresh_tokens).set({ revoked_at: new Date() }).where(and(
      eq(refresh_tokens.id, token.id), isNull(refresh_tokens.revoked_at), gt(refresh_tokens.expires_at, new Date()),
    )).returning({ id: refresh_tokens.id });
    if (!claimed) throw new Error("Refresh token ya utilizado o revocado.");
    const accessToken = signAccessToken(a.user, token.tenant_id, a.role, a.contable, a.dian, a.stamp);
    const refreshToken = await insertRefreshToken(a.user.id, token.tenant_id, a.stamp, tx);
    return { accessToken, refreshToken };
  });
}

// ── Logout ───────────────────────────────────────────────────────────────────

export async function logout(rawToken: string) {
  await db
    .update(refresh_tokens)
    .set({ revoked_at: new Date() })
    .where(eq(refresh_tokens.token_hash, hashToken(rawToken)));
}

// ── Cambio de contraseña ─────────────────────────────────────────────────────

export async function cambiarPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) throw new Error("Usuario no encontrado.");

  const valida = await bcrypt.compare(currentPassword, user.password_hash);
  if (!valida) throw new Error("La contraseña actual es incorrecta.");

  const password_hash = await bcrypt.hash(newPassword, 12);
  const [changed] = await db.update(users).set({ password_hash }).where(and(
    eq(users.id, user.id), eq(users.activo, true), eq(users.password_hash, user.password_hash),
  )).returning({ id: users.id });
  if (!changed) throw new Error("Las credenciales cambiaron. Inicia sesión de nuevo.");
}

// ── Helper ───────────────────────────────────────────────────────────────────

function sinHash(user: User) {
  const { password_hash: _, ...resto } = user;
  return resto;
}
