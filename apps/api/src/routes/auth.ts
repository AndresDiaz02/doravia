import {publicErrorMessage} from '../lib/safe-router.js';
import {commercialOffer} from "@workspace/shared";
import {subscriptionPolicy} from "../lib/subscription-policy.js";
import { Router } from "../lib/safe-router.js";
import { db, users, tenants, plans, pending_registrations, password_reset_tokens, bold_payments, contador_registrations } from "@workspace/db";
import { eq, and, ilike, gt, isNull, sql } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { authenticate } from "../middleware/auth.js";
import { enviarResetPassword, enviarEmailBienvenida, enviarBienvenidaTrial } from "../services/email.service.js";
import {
  registrarTenant,
  completarRegistroPendiente,
  signAccessToken,
  createRefreshToken,
  login,
  refreshAccessToken,
  logout,
  cambiarPassword,
  selectEmpresa,
  cambiarEmpresa,
  getEmpresasUsuario,
} from "../services/auth.service.js";
import { hashRegistrationSecret } from "../services/registration-payment.service.js";
import { resolverMontoBold, type CicloPago } from "../lib/bold-monto.js";

const router = Router();
router.post(["/register","/check-payment"],(_req,res)=>res.status(409).json({error:"Nuevas contrataciones pendientes de validación comercial y fiscal",code:"COM002_COMMERCIAL_BLOCK"}));
router.get("/trial-policy",(_req,res)=>res.json({...subscriptionPolicy(),commercial_monthly_enabled:false,commercial_installments_enabled:false}));

// POST /api/auth/register
// Plan gratuito ("origen"): crea empresa + usuario inmediatamente.
// Plan de pago: guarda registro pendiente y retorna parámetros de checkout Wompi.
router.post("/register", async (req, res) => {
  const { plan_slug, tenant_nombre, nit, usuario_nombre, email, password, fuente_adquisicion } = req.body;

  if (!plan_slug || !tenant_nombre || !nit || !usuario_nombre || !email || !password) {
    return res.status(400).json({
      error: "Campos requeridos: plan_slug, tenant_nombre, nit, usuario_nombre, email, password.",
    });
  }

  if ((password as string).length < 8) {
    return res.status(400).json({ error: "La contraseña debe tener al menos 8 caracteres." });
  }

  try {
    const emailNormalizado = email.trim().toLowerCase();
    const resultado = await registrarTenant({ plan_slug, tenant_nombre, nit, usuario_nombre, email: emailNormalizado, password, fuente_adquisicion: fuente_adquisicion === "asistente_web" ? "asistente_web" : undefined });

    if (resultado.payment_required) {
      // Plan de pago: retornar datos de checkout (sin crear cuenta todavía)
      return res.status(202).json(resultado);
    }

    // Plan gratuito: cuenta lista — enviar email de bienvenida (fire and forget)
    void enviarEmailBienvenida({
      destinatario: emailNormalizado,
      nombre: usuario_nombre as string,
      empresa: tenant_nombre as string,
    }).catch((e) => console.error("Error enviando email de bienvenida:", e));

    return res.status(201).json(resultado);
  } catch (err) {
    if (err instanceof Error) return res.status(422).json({ error: publicErrorMessage(err, "No se pudo completar la operación.") });
    throw err;
  }
});

// POST /api/auth/register-trial
// Crea cuenta con la prueba configurable sin pago previo (planes de pago únicamente).
router.post("/register-trial", async (req, res) => {
  if(commercialOffer(String(req.body.plan_slug??"")))return res.status(409).json({error:"Prueba del catálogo pendiente de habilitación comercial",code:"COM002_COMMERCIAL_BLOCK"});
  const { plan_slug, tenant_nombre, nit, usuario_nombre, email, password } = req.body as {
    plan_slug?: string; tenant_nombre?: string; nit?: string;
    usuario_nombre?: string; email?: string; password?: string;
  };

  if (!plan_slug || !tenant_nombre || !nit || !usuario_nombre || !email || !password) {
    return res.status(400).json({ error: "Todos los campos son requeridos." });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: "La contraseña debe tener al menos 8 caracteres." });
  }

  try {
    const emailNormalizado = email.trim().toLowerCase();
    const [plan] = await db.select().from(plans).where(eq(plans.slug, plan_slug)).limit(1);
    if (!plan) return res.status(422).json({ error: `Plan "${plan_slug}" no encontrado.` });
    if (plan.precio_anual_cop === 0) {
      return res.status(400).json({ error: "El plan gratuito no requiere período de prueba." });
    }

    const [nitExistente] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.nit, nit)).limit(1);
    if (nitExistente) return res.status(422).json({ error: "Ya existe una empresa registrada con ese NIT." });

    const [emailExistente] = await db.select({ id: users.id }).from(users).where(ilike(users.email, emailNormalizado)).limit(1);
    if (emailExistente) return res.status(422).json({ error: "Ya existe un usuario con ese correo electrónico." });

    const ahora = new Date();
    const trialFin = new Date(ahora);
    trialFin.setTime(ahora.getTime()+subscriptionPolicy().trialDays*86400000);
    const password_hash = await bcrypt.hash(password, 12);

    const { tenant, user } = await db.transaction(async (tx) => {
      const [tenant] = await tx.insert(tenants).values({
        subscription_model_version: 2,
        nombre: tenant_nombre,
        nit,
        plan_id: plan.id,
        plan_starts_at: ahora,
        plan_ends_at: trialFin,
        trial_ends_at: trialFin,
        activo: true,
      }).returning();

      const [user] = await tx.insert(users).values({
        tenant_id: tenant.id,
        email: emailNormalizado,
        nombre: usuario_nombre,
        role: "admin",
        password_hash,
      }).returning();

      const {initializeTrialInTransaction}=await import("../services/subscription-lifecycle.service.js");
      await initializeTrialInTransaction(tx,tenant.id,plan,ahora);
      return { tenant, user };
    });

    void enviarBienvenidaTrial({ destinatario: emailNormalizado, nombre: usuario_nombre, empresa: tenant_nombre, plan: plan.nombre })
      .catch((e) => console.error("[register-trial] Error email bienvenida:", e));

    const { accessToken, refreshToken } = await (async () => {
      const at = signAccessToken(user, tenant.id);
      const rt = await createRefreshToken(user.id, tenant.id);
      return { accessToken: at, refreshToken: rt };
    })();

    return res.status(201).json({
      tenant,
      user: { id: user.id, email: user.email, nombre: user.nombre, role: user.role },
      accessToken,
      refreshToken,
      trial_ends_at: trialFin.toISOString(),
    });
  } catch (err) {
    if (err instanceof Error) return res.status(422).json({ error: publicErrorMessage(err, "No se pudo completar la operación.") });
    throw err;
  }
});

// POST /api/auth/register-from-payment
// Crea cuenta después de un pago Bold exitoso (flujo: pagar → registrarse).
router.post("/register-from-payment", async (req, res) => {
  const { bold_reference, registration_secret, tenant_nombre, nit, usuario_nombre, email, password } = req.body as {
    bold_reference?: string;
    registration_secret?: string;
    tenant_nombre?: string;
    nit?: string;
    usuario_nombre?: string;
    email?: string;
    password?: string;
  };

  if (!bold_reference || !registration_secret || !tenant_nombre || !nit || !usuario_nombre || !email || !password) {
    return res.status(400).json({ error: "Todos los campos son requeridos." });
  }
  if ((password as string).length < 8) {
    return res.status(400).json({ error: "La contraseña debe tener al menos 8 caracteres." });
  }

  let verifiedPaymentId: string | undefined;
  try {
    const emailNormalizado = email.trim().toLowerCase();
    const ahora = new Date();
    // Las comprobaciones iniciales dan mensajes útiles. El consumo real se hace
    // atómicamente dentro de la transacción para impedir carreras y reutilización.
    const [pago] = await db
      .select()
      .from(bold_payments)
      .where(eq(bold_payments.reference_id, bold_reference))
      .limit(1);

    if (!pago) return res.status(404).json({ error: "Referencia de pago no encontrada." });
    if (pago.tenant_id || pago.registro_secret_used_at) return res.status(409).json({ error: "Este pago ya fue usado para crear una cuenta." });
    if (pago.estado !== "APPROVED") {
      return res.status(402).json({ error: `El pago no está aprobado. Estado actual: ${pago.estado}.` });
    }
    if (!pago.registro_secret_expires_at || new Date(pago.registro_secret_expires_at) <= ahora) {
      return res.status(410).json({ error: "El secreto de registro expiró. Inicia una nueva compra." });
    }
    if (pago.registro_email !== emailNormalizado || pago.registro_secret_hash !== hashRegistrationSecret(registration_secret)) {
      return res.status(403).json({ error: "No se pudo verificar la identidad del comprador." });
    }

    if (pago.application_state !== "AWAITING_REGISTRATION" || !pago.provider_confirmation || !pago.purchase_snapshot) {
      return res.status(422).json({ error: "El pago requiere verificación completa antes de activar la cuenta." });
    }

    // Validaciones de unicidad
    const [nitExistente] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.nit, nit)).limit(1);
    if (nitExistente) return res.status(422).json({ error: "Ya existe una empresa registrada con ese NIT." });

    const [emailExistente] = await db.select({ id: users.id }).from(users).where(ilike(users.email, emailNormalizado)).limit(1);
    if (emailExistente) return res.status(422).json({ error: "Ya existe un usuario con ese correo electrónico." });

    const planSlug = pago.plan_id ?? "semilla";
    const [plan] = await db.select().from(plans).where(eq(plans.slug, planSlug)).limit(1);
    if (!plan) return res.status(422).json({ error: `Plan "${planSlug}" no encontrado.` });
    const montoEsperado = resolverMontoBold(plan, pago.ciclo_pago as CicloPago);
    if (Number(pago.monto) !== montoEsperado || pago.moneda !== "COP") {
      return res.status(422).json({ error: "El pago no coincide con el plan registrado." });
    }

    const planFin = new Date(ahora);
    planFin.setFullYear(planFin.getFullYear() + 1);
    const password_hash = await bcrypt.hash(password, 12);

    verifiedPaymentId = pago.id;
    const paymentIntegrity = await import("../services/bold-payment-integrity.service.js");
    await paymentIntegrity.beginBoldRegistrationAttempt(pago.id);
    const { tenant, user } = await db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
      await tx.execute(sql`SET LOCAL statement_timeout = '30s'`);
      const [consumido] = await tx.update(bold_payments).set({ registro_secret_used_at: sql`statement_timestamp()`, updated_at: sql`statement_timestamp()` })
        .where(and(
          eq(bold_payments.reference_id, bold_reference),
          eq(bold_payments.estado, "APPROVED"),
          eq(bold_payments.application_state, "AWAITING_REGISTRATION"),
          eq(bold_payments.registro_email, emailNormalizado),
          eq(bold_payments.registro_secret_hash, hashRegistrationSecret(registration_secret)),
          eq(bold_payments.plan_id, planSlug),
          eq(bold_payments.moneda, "COP"),
          eq(bold_payments.monto, String(montoEsperado)),
          isNull(bold_payments.tenant_id),
          isNull(bold_payments.registro_secret_used_at),
          gt(bold_payments.registro_secret_expires_at, sql`clock_timestamp()`),
        )).returning({ id: bold_payments.id });
      if (!consumido) throw new Error("El pago ya fue usado, expiró o no coincide con el registro.");
      const [tenant] = await tx.insert(tenants).values({
        subscription_model_version: 2,
        nombre: tenant_nombre,
        nit,
        plan_id: plan.id,
        plan_starts_at: ahora,
        plan_ends_at: planFin,
        activo: true,
        ultimo_pago_confirmado_at: ahora,
      }).returning();

      const [user] = await tx.insert(users).values({
        tenant_id: tenant.id,
        email: emailNormalizado,
        nombre: usuario_nombre,
        role: "admin",
        password_hash,
      }).returning();

      // Asociar el pago al nuevo tenant
      await tx.update(bold_payments).set({ tenant_id: tenant.id, updated_at: ahora })
        .where(eq(bold_payments.id, consumido.id));

      await paymentIntegrity.applyBoldPaymentInTransaction(tx, consumido.id, true);
      return { tenant, user };
    });

    // Email de bienvenida (fire and forget)
    void enviarEmailBienvenida({
      destinatario: email,
      nombre: usuario_nombre,
      empresa: tenant_nombre,
    }).catch((e) => console.error("Error enviando email de bienvenida:", e));

    const accessToken = signAccessToken(user, tenant.id);
    const refreshToken = await createRefreshToken(user.id, tenant.id);
    const { password_hash: _ph, ...userSinHash } = user;
    return res.status(201).json({ tenant, user: userSinHash, accessToken, refreshToken });
  } catch (err) {
    if (verifiedPaymentId) {
      try { await (await import("../services/bold-payment-integrity.service.js")).noteBoldRegistrationFailure(verifiedPaymentId); }
      catch { console.error("[PAY002] Registration failure audit unavailable; payment retained."); }
    }
    return res.status(422).json({ error: "No se pudo completar el registro. Conserva tu referencia; si la cuenta ya se creó, inicia sesión con tu contraseña." });
  }
});

// POST /api/auth/verificar-registro
// Verifica si un registro pendiente ya fue completado (para usar en ResultadoPago).
// Nunca emite credenciales: la referencia de pago no prueba la identidad del usuario.
router.post("/verificar-registro", async (req, res) => {
  const { wompi_reference } = req.body as { wompi_reference?: string };
  if (!wompi_reference) return res.status(400).json({ error: "wompi_reference es requerido." });

  try {
    const [pending] = await db
      .select()
      .from(pending_registrations)
      .where(eq(pending_registrations.wompi_reference, wompi_reference))
      .limit(1);

    if (!pending) return res.status(404).json({ error: "Registro no encontrado." });

    if (!pending.completed_at) {
      return res.status(202).json({ completed: false, message: "Pago aún en proceso." });
    }

    return res.json({ completed: true });
  } catch (err) {
    if (err instanceof Error) return res.status(422).json({ error: publicErrorMessage(err, "No se pudo completar la operación.") });
    throw err;
  }
});

// POST /api/auth/login
// Acepta { email, password } para usuarios normales o { usuario, password } para cajeros POS
router.post("/login", async (req, res) => {
  const { email, usuario, password } = req.body;

  if ((!email && !usuario) || !password) {
    return res.status(400).json({ error: "Campos requeridos: email (o usuario) y password." });
  }

  try {
    // Inicio de sesión con usuario_pos (cajeros POS sin email)
    if (usuario && !email) {
      const [cajero] = await db
        .select()
        .from(users)
        .where(and(ilike(users.usuario_pos, usuario), eq(users.activo, true)))
        .limit(1);

      if (!cajero || !cajero.usuario_pos) {
        return res.status(401).json({ error: "Usuario o contraseña incorrectos." });
      }

      const resultado = await login(cajero.email, password);
      return res.json(resultado);
    }

    // Inicio de sesión normal con email
    const resultado = await login(email, password);
    res.json(resultado);
  } catch (err) {
    if (err instanceof Error) return res.status(401).json({ error: publicErrorMessage(err, "No se pudo completar la operación.") });
    throw err;
  }
});

// POST /api/auth/refresh
// Body: { refresh_token: "<uuid>" }
router.post("/refresh", async (req, res) => {
  const { refresh_token } = req.body;

  if (!refresh_token) {
    return res.status(400).json({ error: "Campo requerido: refresh_token." });
  }

  try {
    const tokens = await refreshAccessToken(refresh_token);
    res.json(tokens);
  } catch (err) {
    if (err instanceof Error) return res.status(401).json({ error: publicErrorMessage(err, "No se pudo completar la operación.") });
    throw err;
  }
});

// POST /api/auth/logout
// Revoca el refresh token. El access token expira solo (1h).
router.post("/logout", async (req, res) => {
  const { refresh_token } = req.body;

  if (refresh_token) {
    await logout(refresh_token).catch(() => {}); // silencioso si ya estaba revocado
  }

  res.json({ ok: true });
});

// PATCH /api/auth/password — cambia la contraseña del usuario autenticado
router.patch("/password", authenticate, async (req, res) => {
  const { current_password, new_password } = req.body;

  if (!current_password || !new_password) {
    return res.status(400).json({ error: "Campos requeridos: current_password, new_password." });
  }

  if ((new_password as string).length < 8) {
    return res.status(400).json({ error: "La nueva contraseña debe tener al menos 8 caracteres." });
  }

  try {
    await cambiarPassword(req.userId, current_password, new_password);
    res.json({ ok: true });
  } catch (err) {
    if (err instanceof Error) return res.status(401).json({ error: publicErrorMessage(err, "No se pudo completar la operación.") });
    throw err;
  }
});

// GET /api/auth/me — requiere access token válido
router.get("/me", authenticate, async (req, res) => {
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      nombre: users.nombre,
      role: users.role,
      activo: users.activo,
      dark_mode: users.dark_mode,
      created_at: users.created_at,
    })
    .from(users)
    .where(eq(users.id, req.userId))
    .limit(1);

  if (!user) return res.status(404).json({ error: "Usuario no encontrado." });

  const plan = req.tenant.plan;

  const fundadorList = (process.env.FUNDADOR_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  // El POS no usa empresas externas ni el estado del Hub de Contadores. Evitar
  // esas dos lecturas en su arranque reduce el tiempo de acceso para cada
  // cajero, mientras ERP conserva exactamente la respuesta completa.
  const esClientePos = req.header("X-Doravia-Client") === "pos";
  let empresas: Awaited<ReturnType<typeof getEmpresasUsuario>> = [];
  let registroContador: { id: string } | undefined;
  if (!esClientePos) {
    // El Hub de Contadores es exclusivo de cuentas que completaron el formulario
    // público de registro. Tener el rol contador o pertenecer al tenant hub no es
    // suficiente, pues un usuario normal puede compartir ese tenant técnico.
    const [empresasResult, registrosContador] = await Promise.all([
      getEmpresasUsuario(req.userId, req.tenantId),
      db
        .select({ id: contador_registrations.id })
        .from(contador_registrations)
        .where(and(
          eq(contador_registrations.user_id, req.userId),
          eq(contador_registrations.confirmado, true),
        ))
        .limit(1),
    ]);
    empresas = empresasResult;
    [registroContador] = registrosContador;
  }

  res.json({
    subscriptions:Object.values(req.subscriptionContext??{}).map(e=>({product:e!.product,state:e!.state,ends_at:e!.ends_at,source:e!.source})),
    user: {
      ...user,
      role: req.userRole,
      // El permiso viene del acceso activo (usuario propio o acceso externo),
      // revalidado en BD por authenticate, no de claims históricos ni del usuario base.
      permisos_dian: req.userDian,
      permisos_contables: req.userContable,
      is_fundador: fundadorList.includes(user.email.toLowerCase()),
      is_contador_registrado: Boolean(registroContador),
    },
    tenant: {
      id: req.tenant.id,
      nombre: req.tenant.nombre,
      nit: req.tenant.nit,
      plan_ends_at: req.tenant.plan_ends_at,
      plan_starts_at: req.tenant.plan_starts_at ?? null,
      activo: req.tenant.activo,
      ultimo_pago_confirmado_at: req.tenant.ultimo_pago_confirmado_at ?? null,
      onboarding_completado: req.tenant.onboarding_completado,
      facturacion_electronica: req.tenant.facturacion_electronica,
      pos_config: req.tenant.pos_config ?? {},
      // Los productos independientes (como POS) se habilitan como add-ons
      // del tenant, aunque el plan principal sea ERP.
      addons: req.tenant.addons ?? {},
    },
    plan: {
      slug: plan.slug,
      nombre: plan.nombre,
      product: plan.product,
      features: plan.features,
      max_usuarios: plan.max_usuarios,
      max_bodegas: plan.max_bodegas,
      max_facturas_mes: plan.max_facturas_mes,
      accounting_level: plan.accounting_level,
    },
    empresas,
  });
});

// PATCH /api/auth/preferencias — guarda preferencias del usuario (ej. dark_mode)
router.patch("/preferencias", authenticate, async (req, res) => {
  const { dark_mode } = req.body as { dark_mode?: boolean };
  if (typeof dark_mode !== "boolean") {
    return res.status(400).json({ error: "Campo requerido: dark_mode (boolean)." });
  }
  await db.update(users).set({ dark_mode }).where(eq(users.id, req.userId));
  return res.json({ ok: true });
});

// POST /api/auth/select-empresa — elige empresa tras login multi-empresa
router.post("/select-empresa", async (req, res) => {
  const { selectionToken, tenantId } = req.body as { selectionToken?: string; tenantId?: string };
  if (!selectionToken || !tenantId) {
    return res.status(400).json({ error: "Campos requeridos: selectionToken, tenantId." });
  }
  try {
    const resultado = await selectEmpresa(selectionToken, tenantId);
    res.json(resultado);
  } catch (err) {
    if (err instanceof Error) return res.status(401).json({ error: publicErrorMessage(err, "No se pudo completar la operación.") });
    throw err;
  }
});

// POST /api/auth/cambiar-empresa — cambia de empresa estando autenticado
router.post("/cambiar-empresa", authenticate, async (req, res) => {
  const { tenantId } = req.body as { tenantId?: string };
  if (!tenantId) return res.status(400).json({ error: "Campo requerido: tenantId." });
  try {
    const resultado = await cambiarEmpresa(req.userId, tenantId);
    res.json(resultado);
  } catch (err) {
    if (err instanceof Error) return res.status(403).json({ error: publicErrorMessage(err, "No se pudo completar la operación.") });
    throw err;
  }
});

// POST /api/auth/solicitar-reset
// Envía email con enlace de reset. Siempre responde 200 para no revelar si el email existe.
router.post("/solicitar-reset", async (req, res) => {
  const { email } = req.body as { email?: string };
  if (!email) return res.status(400).json({ error: "Campo requerido: email." });

  try {
    const [user] = await db
      .select({ id: users.id, nombre: users.nombre, email: users.email })
      .from(users)
      .where(eq(users.email, email.toLowerCase().trim()))
      .limit(1);

    if (user) {
      const rawToken = randomBytes(32).toString("hex");
      const tokenHash = createHash("sha256").update(rawToken).digest("hex");
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hora

      await db.insert(password_reset_tokens).values({
        user_id:    user.id,
        token_hash: tokenHash,
        expires_at: expiresAt,
      });

      void enviarResetPassword(user.email, user.nombre, rawToken).catch(
        (e) => console.error("Error enviando email de reset:", e),
      );
    }

    res.json({ ok: true, message: "Si el correo existe, recibirás un enlace en los próximos minutos." });
  } catch (err) {
    if (err instanceof Error) return res.status(422).json({ error: publicErrorMessage(err, "No se pudo completar la operación.") });
    throw err;
  }
});

// POST /api/auth/resetear-password
router.post("/resetear-password", async (req, res) => {
  const { token, new_password } = req.body as { token?: string; new_password?: string };
  if (!token || !new_password) {
    return res.status(400).json({ error: "Campos requeridos: token, new_password." });
  }
  if (new_password.length < 8) {
    return res.status(400).json({ error: "La contraseña debe tener al menos 8 caracteres." });
  }

  try {
    const tokenHash = createHash("sha256").update(token).digest("hex");

    const [resetToken] = await db
      .select()
      .from(password_reset_tokens)
      .where(eq(password_reset_tokens.token_hash, tokenHash))
      .limit(1);

    if (!resetToken || resetToken.used || resetToken.expires_at < new Date()) {
      return res.status(400).json({ error: "El enlace es inválido o ha expirado. Solicita uno nuevo." });
    }

    const password_hash = await bcrypt.hash(new_password, 12);

    await db.transaction(async (tx) => {
      const [claimed] = await tx.update(password_reset_tokens).set({ used: true }).where(and(
        eq(password_reset_tokens.id, resetToken.id),
        eq(password_reset_tokens.used, false),
        gt(password_reset_tokens.expires_at, new Date()),
      )).returning({ id: password_reset_tokens.id });
      if (!claimed) throw new Error("El enlace ya fue utilizado o expiró.");
      await tx.update(users)
        .set({ password_hash })
        .where(eq(users.id, resetToken.user_id));
    });

    res.json({ ok: true, message: "Contraseña actualizada correctamente." });
  } catch (err) {
    if (err instanceof Error) return res.status(422).json({ error: publicErrorMessage(err, "No se pudo completar la operación.") });
    throw err;
  }
});

// POST /api/auth/verify-fundador-pin — verifica PIN del panel fundadores (solo requiere auth, no requireFundador)
router.post("/verify-fundador-pin", authenticate, (req, res) => {
  const { pin } = req.body as { pin?: string };
  const fundadorPin = process.env.FUNDADOR_PIN;
  if (!fundadorPin) return res.json({ ok: true });
  if (pin === fundadorPin) return res.json({ ok: true });
  return res.status(403).json({ error: "PIN incorrecto." });
});

// POST /api/auth/register-fundador
// Crea el tenant interno de Doravia + el usuario fundador, sin pasar por el flujo de compra.
// Protegido por FUNDADOR_PIN y FUNDADOR_EMAILS.
router.post("/register-fundador", async (req, res) => {
  const { pin, nombre, email, password } = req.body as {
    pin?: string; nombre?: string; email?: string; password?: string;
  };

  // Validar PIN
  const fundadorPin = process.env.FUNDADOR_PIN;
  if (process.env.NODE_ENV === "production" && !fundadorPin) {
    return res.status(503).json({ error: "El registro de fundadores no está configurado de forma segura." });
  }
  if (fundadorPin && pin !== fundadorPin) {
    return res.status(403).json({ error: "PIN incorrecto." });
  }

  // Validar que el correo esté autorizado
  const fundadorEmails = (process.env.FUNDADOR_EMAILS ?? "")
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!email || !fundadorEmails.includes(email.toLowerCase())) {
    return res.status(403).json({ error: "Este correo no está autorizado como fundador." });
  }

  if (!nombre || !password || password.length < 8) {
    return res.status(400).json({ error: "Campos requeridos: nombre, password (mínimo 8 caracteres)." });
  }

  try {
    // Si el usuario ya existe, no lo crea de nuevo
    const [existingUser] = await db.select({ id: users.id })
      .from(users).where(eq(users.email, email)).limit(1);
    if (existingUser) {
      return res.status(422).json({ error: "Ya existe un usuario con ese correo. Inicia sesión normalmente." });
    }

    // Buscar o crear el tenant interno de Doravia
    const DORAVIA_NIT = "000000000";
    let [doraviaTenant] = await db.select({ id: tenants.id })
      .from(tenants).where(eq(tenants.nit, DORAVIA_NIT)).limit(1);

    if (!doraviaTenant) {
      const [plan] = await db.select({ id: plans.id }).from(plans).limit(1);
      if (!plan) return res.status(500).json({ error: "No hay planes configurados en el sistema." });

      const now = new Date();
      const planEnd = new Date(now);
      planEnd.setFullYear(planEnd.getFullYear() + 100);

      [doraviaTenant] = await db.insert(tenants).values({
        nombre: "Doravia (Interno)",
        nit: DORAVIA_NIT,
        plan_id: plan.id,
        plan_starts_at: now,
        plan_ends_at: planEnd,
      }).returning({ id: tenants.id });
    }

    const password_hash = await bcrypt.hash(password, 12);
    await db.insert(users).values({
      tenant_id: doraviaTenant.id,
      email,
      nombre,
      role: "admin",
      password_hash,
    });

    res.json({ ok: true });
  } catch (err) {
    console.error("Error en POST /auth/register-fundador:", err);
    return res.status(500).json({ error: "No fue posible configurar el fundador. Intenta de nuevo o contacta a soporte." });
  }
});

export default router;
