import aiCoreRouter from './routes/ai-core.js';
import {aiLegacyContext} from './services/ai/legacy.js';
import fiscalRouter from './routes/fiscal.js';
import commercialCatalogRouter from "./routes/commercial-catalog.js";
import {isSubscriptionLimitError} from "./lib/subscription-errors.js";
import * as Sentry from "@sentry/node";

// Inicializar Sentry antes de todo lo demás (opcional: si SENTRY_DSN no está, no hace nada)
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.DIAN_AMBIENTE === "1" ? "production" : "staging",
    tracesSampleRate: 0.1,
  });
}

import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { authenticate } from "./middleware/auth.js";
import { requirePlanFeature, requireAccountingLevel } from "./middleware/require-plan-feature.js";
import { requireProductoActivo } from "./middleware/product-access.js";
import { PlanLimitError, PlanFeatureError } from "@workspace/shared";

import authRouter from "./routes/auth.js";
import clientesRouter from "./routes/clientes.js";
import facturasRouter from "./routes/facturas.js";
import contabilidadRouter from "./routes/contabilidad.js";
import reportesRouter from "./routes/reportes.js";
import resolucionesDianRouter from "./routes/resoluciones-dian.js";
import productosRouter from "./routes/productos.js";
import usuariosRouter from "./routes/usuarios.js";
import bodegasRouter from "./routes/bodegas.js";
import inventarioRouter from "./routes/inventario.js";
import alertasRouter from "./routes/alertas.js";
import recurrentesRouter from "./routes/recurrentes.js";
import cotizacionesRouter from "./routes/cotizaciones.js";
import gastosRouter from "./routes/gastos.js";
import iaRouter from "./routes/ia.js";
import tutorialesRouter from "./routes/tutoriales.js";
import pagosRouter from "./routes/pagos.js";
import { boldRouter } from "./routes/bold.js";
import { pagosCotizacionRouter } from "./routes/pagos-cotizacion.js";
import retencionesRouter from "./routes/retenciones.js";
import notasCreditoRouter from "./routes/notas-credito.js";
import notasDebitoRouter  from "./routes/notas-debito.js";
import exportarRouter from "./routes/exportar.js";
import empresaRouter from "./routes/empresa.js";
import centrosCostosRouter from "./routes/centros-costos.js";
import ensambleRouter from "./routes/ensamble.js";
import carteraRouter from "./routes/cartera.js";
import documentosRouter from "./routes/documentos.js";
import posRouter from "./routes/pos.js";
import auditLogRouter from "./routes/audit-log.js";
import fundadorRouter from "./routes/fundador.js";
import salesPropuestasRouter from "./routes/sales-propuestas.js";
import miPlanRouter from "./routes/mi-plan.js";
import soporteRouter from "./routes/soporte.js";
import { contadoresRouter } from "./routes/contadores.js";
import remisionesRouter from "./routes/remisiones.js";
import notificacionesRouter from "./routes/notificaciones.js";
import activosFijosRouter from "./routes/activos-fijos.js";
import documentosSoporteRouter from "./routes/documentos-soporte.js";
import retencionesProveedorRouter from "./routes/retenciones-proveedor.js";
import conciliacionRouter from "./routes/conciliacion.js";
import agendaRouter from "./routes/agenda.js";
import buscarRouter from "./routes/buscar.js";
import nominaRouter from "./routes/nomina.js";
import asistentePublicoRouter from "./routes/asistente-publico.js";
import { requireFundador } from "./middleware/fundador.js";
import { requireNominaActivo } from "./middleware/nomina.js";
import { iniciarCronRecurrentes } from "./jobs/recurrentes.js";
import { iniciarCronAlertasCobro } from "./jobs/alertas-cobro.js";
import { iniciarCronTrialExpiry } from "./jobs/trial-expiry.js";
import { iniciarCronResetConsumoDian } from "./jobs/reset-consumo-dian.js";
import { iniciarCronNotificaciones } from "./jobs/notification-dispatch.js";
import { iniciarCronBoldPayments } from "./jobs/bold-payment-reconciliation.js";
import { iniciarCronRenovacionNomina } from "./jobs/nomina-renovacion.js";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { assertDianConfiguration, isDianEnProduccion } from "./services/dian.service.js";

// Fallar antes de abrir el puerto es preferible a emitir documentos sin validez
// fiscal por un DIAN_PROVEEDOR ausente, stub o inválido en producción.
assertDianConfiguration();

const app = express();
app.set("trust proxy", 1);
const IS_PROD = process.env.NODE_ENV === "production";

// Structured request logging (skip health checks)
app.use((req, res, next) => {
  if (req.path === "/health") return next();
  const t0 = Date.now();
  res.on("finish", () => {
    const ms = Date.now() - t0;
    const tenantId = (req as { tenantId?: string }).tenantId;
    const line: Record<string, unknown> = {
      ts: new Date().toISOString(),
      method: req.method,
      path: req.path,
      status: res.statusCode,
      ms,
    };
    if (tenantId) line.tenant = tenantId;
    if (res.statusCode >= 500) {
      console.error(JSON.stringify(line));
    } else if (res.statusCode >= 400) {
      console.warn(JSON.stringify(line));
    } else {
      console.log(JSON.stringify(line));
    }
  });
  next();
});

const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? "http://localhost:5173,http://localhost:5174")
  .split(",")
  .map((o) => o.trim());
const PUBLIC_MARKETING_ORIGINS = ["https://doraviasoft.com", "https://www.doraviasoft.com"];

app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
}));

app.use(cors({
  origin: (origin, cb) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin) || PUBLIC_MARKETING_ORIGINS.includes(origin)) return cb(null, true);
    cb(new Error(`Origin ${origin} no permitido por CORS`));
  },
  credentials: true,
}));

app.use("/api/ia", express.json({ limit: "10mb" })); // imágenes y PDFs
app.use("/api/ai", express.json({ limit: "1500kb" })); // 1 MiB PNG + base64 envelope; gateway validates decoded bounds
app.use(express.json({ limit: "1mb" }));

const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: parseInt(process.env.LOGIN_RATE_LIMIT ?? "10", 10),
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: (req) => req.ip === "127.0.0.1" || req.ip === "::1" || req.ip === "::ffff:127.0.0.1",
  message: { error: "Demasiados intentos de acceso. Intenta de nuevo en 15 minutos." },
});

// Rate limit para endpoints de escritura — configurable por WRITE_RATE_LIMIT_PER_MIN (default 60)
// Usa el tenantId como clave para usuarios autenticados, IP como fallback
const WRITE_RL_LIMIT = parseInt(process.env.WRITE_RATE_LIMIT_PER_MIN ?? "60", 10);
const writeRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: WRITE_RL_LIMIT,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: (req) => req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS",
  keyGenerator: (req) => (req as { tenantId?: string }).tenantId ?? ipKeyGenerator(req.ip ?? "anon"),
  message: { error: "Demasiadas solicitudes. Intenta de nuevo en un minuto." },
});

// Rate limit para registro de nuevas empresas
const registerRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hora
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Demasiados intentos de registro. Intenta de nuevo en una hora." },
});

const founderRegistrationRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Demasiados intentos de configuración de fundador. Intenta de nuevo más tarde." },
});

// ── Sin auth ────────────────────────────────────────────────────────────────
// Liveness: no consulta la base. Render la usa para saber si el proceso puede
// atender tráfico sin confundir una latencia puntual de Neon con una API caída.
app.get("/live", (_req, res) => {
  res.json({ ok: true, uptime_s: Math.floor(process.uptime()) });
});

// Readiness/diagnóstico: confirma además que la base de datos responde. Útil
// para monitores y soporte, pero no debe controlar los reinicios de Render.
app.get("/health", async (_req, res) => {
  const start = Date.now();
  try {
    await db.execute(sql`SELECT 1`);
    res.json({
      ok: true,
      db: "connected",
      db_ms: Date.now() - start,
      dian: isDianEnProduccion() ? "produccion" : "stub",
      uptime_s: Math.floor(process.uptime()),
    });
  } catch (e) {
    res.status(503).json({
      ok: false,
      db: "error",
      error: IS_PROD ? "Servicio temporalmente no disponible." : (e instanceof Error ? e.message : "DB unreachable"),
    });
  }
});
app.use("/api/auth/login", loginRateLimit);
app.use("/api/auth/register", registerRateLimit);
app.use("/api/auth/register-fundador", founderRegistrationRateLimit);
app.use("/api/catalog",commercialCatalogRouter);
app.use("/api/auth", authRouter);
app.use("/api/propuestas", salesPropuestasRouter);
app.use("/api/asistente-publico", asistentePublicoRouter);

// ── Fase 1 — Semilla (todos los planes) ─────────────────────────────────────
app.use(writeRateLimit);
app.use("/api/clientes",           authenticate, clientesRouter);
app.use("/api/ai", authenticate, aiCoreRouter);
app.use("/api/fiscal", authenticate, fiscalRouter);
app.use("/api/facturas",           authenticate, requireProductoActivo("facturacion", "facturacion_ilimitada"), facturasRouter);
app.use("/api/contabilidad",       authenticate, contabilidadRouter);
app.use("/api/reportes",           authenticate, reportesRouter);
app.use("/api/resoluciones-dian",  authenticate, requireProductoActivo("facturacion", "facturacion_ilimitada"), resolucionesDianRouter);
app.use("/api/productos",          authenticate, productosRouter);
app.use("/api/usuarios",           authenticate, usuariosRouter);

// ── Fase 2 — Raíz (requiere módulo de inventario) ───────────────────────────
app.use("/api/bodegas",       authenticate, requirePlanFeature("inventario"),            bodegasRouter);
app.use("/api/inventario",    authenticate, aiLegacyContext, requirePlanFeature("inventario"),            inventarioRouter);
app.use("/api/alertas",       authenticate,                                              alertasRouter);

// ── Fase 3 — Brote ──────────────────────────────────────────────────────────
app.use("/api/recurrentes",    authenticate, requirePlanFeature("facturacion_recurrente"), recurrentesRouter);
app.use("/api/cotizaciones",  authenticate, requirePlanFeature("cotizaciones"),            cotizacionesRouter);
app.use("/api/gastos",        authenticate, requirePlanFeature("gastos"),                  gastosRouter);
app.use("/api/ia",            authenticate, aiLegacyContext, requirePlanFeature("ia_asistente"),            iaRouter);
app.use("/api/tutoriales",   authenticate, tutorialesRouter);
app.use("/api/pagos/bold",         boldRouter);             // Doravia Bold subscriptions
app.use("/api/pagos/cotizaciones", pagosCotizacionRouter); // tenant payment links (FASE 9.1)
app.use("/api/pagos",              pagosRouter);            // Wompi/otros

// ── Fase 4 — Cosecha ────────────────────────────────────────────────────────
app.use("/api/retenciones",    authenticate, retencionesRouter);
app.use("/api/notas-credito",  authenticate, requireProductoActivo("facturacion", "facturacion_ilimitada"), notasCreditoRouter);
app.use("/api/notas-debito",   authenticate, requireProductoActivo("facturacion", "facturacion_ilimitada"), notasDebitoRouter);
app.use("/api/exportar",       authenticate, exportarRouter);
app.use("/api/empresa",        authenticate, empresaRouter);
app.use("/api/centros-costos", authenticate, requirePlanFeature("centros_costos"),  centrosCostosRouter);
app.use("/api/ensamble",       authenticate, requirePlanFeature("ensamble"),        ensambleRouter);
app.use("/api/cartera",        authenticate, requirePlanFeature("cartera_avanzada"), carteraRouter);
app.use("/api/documentos",     authenticate, documentosRouter);
app.use("/api/pos",            authenticate, aiLegacyContext, requireProductoActivo("pos", "pos"), posRouter);
app.use("/api/audit-log",      authenticate, auditLogRouter);
app.use("/api/mi-plan",        authenticate, miPlanRouter);
app.use("/api/soporte",        authenticate, aiLegacyContext, soporteRouter);
app.use("/api/remisiones",     authenticate, remisionesRouter);
app.use("/api/contadores",     contadoresRouter); // registro público + rutas autenticadas internas
app.use("/api/fundador",       requireFundador, aiLegacyContext, fundadorRouter);
app.use("/api/notificaciones", authenticate, notificacionesRouter);
app.use("/api/activos-fijos", authenticate, activosFijosRouter);
app.use("/api/documentos-soporte", authenticate, documentosSoporteRouter);
app.use("/api/retenciones-proveedor", authenticate, retencionesProveedorRouter);
app.use("/api/conciliacion", authenticate, requirePlanFeature("conciliacion_bancaria"), conciliacionRouter);
app.use("/api/agenda",      authenticate, requirePlanFeature("agenda_servicios"),      agendaRouter);
app.use("/api/buscar",     authenticate, buscarRouter);

// ── Fase 10 — Nómina electrónica (línea de producto independiente) ─────────
app.use("/api/nomina", authenticate, requireNominaActivo, nominaRouter);

// ── Manejo de errores ────────────────────────────────────────────────────────
// El handler de Sentry debe ir ANTES del handler personalizado
if (process.env.SENTRY_DSN) {
  Sentry.setupExpressErrorHandler(app);
}

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if(isSubscriptionLimitError(err))return res.status(403).json({error:"Se alcanzó el límite vigente del producto. Revisa Mi plan.",code:"PLAN_LIMIT_EXCEEDED"});
  if (err instanceof PlanLimitError || err.name === "PlanLimitError") {
    return res.status(403).json({ error: err.message, code: "PLAN_LIMIT_EXCEEDED" });
  }
  if (err instanceof PlanFeatureError || err.name === "PlanFeatureError") {
    return res.status(403).json({ error: err.message, code: "PLAN_FEATURE_NOT_INCLUDED" });
  }
  console.error("[API Error]", err);
  res.status(500).json({ error: "Error interno del servidor." });
});

// Capturar promesas rechazadas no manejadas para evitar crash del proceso
process.on("unhandledRejection", (reason) => {
  console.error("[unhandledRejection]", reason);
  if (process.env.SENTRY_DSN) Sentry.captureException(reason);
});

const PORT = process.env.PORT ?? 3001;
app.listen(PORT, () => {
  console.log(`API Doravia corriendo en http://localhost:${PORT}`);
  iniciarCronRecurrentes();
  iniciarCronAlertasCobro();
  iniciarCronTrialExpiry();
  iniciarCronResetConsumoDian();
  iniciarCronNotificaciones();
  iniciarCronRenovacionNomina();
  iniciarCronBoldPayments();
});
