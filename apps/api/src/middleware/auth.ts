import { resolveEntitlements, entitlementForRoute, recoveryRoute, composeEntitledPlan, type Entitlement, type Product } from "../services/subscription-lifecycle.service.js";
import type { Request, Response, NextFunction } from "express";
import { validateAccessSession } from "../services/auth.service.js";
import type { TenantWithPlan } from "../lib/tenant.js";
import { getTenantWithPlan } from "../lib/tenant.js";

declare global {
  namespace Express {
    interface Request {
      tenantId: string;
      userId: string;
      userRole: string;
      userContable: boolean;
      userDian: boolean;
      tenant: TenantWithPlan;
      subscriptionContext?:Partial<Record<Product,Entitlement>>;
      recoveryOnly?:boolean;
    }
  }
}

// Rutas financieras donde el contador con permisos contables puede trabajar.
// Nunca habilita nómina, facturación comercial, usuarios o configuración de empresa.
const CONTABLE_WRITE_OK: RegExp[] = [
  /^\/api\/contabilidad(\/|$)/,
  /^\/api\/gastos(\/|$)/,
  /^\/api\/conciliacion(\/|$)/,
  /^\/api\/retenciones(\/|$)/,
  /^\/api\/activos-fijos(\/|$)/,
  /^\/api\/documentos-soporte(\/|$)/,
];

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Se requiere autenticación." });
  }

  const token = header.slice(7);

  try {
    const { payload, access } = await validateAccessSession(token);
    req.tenantId = payload.tenantId;
    req.userId = payload.sub;
    req.userRole = access.role;
    req.userContable = access.contable;
    req.userDian = access.dian;
    req.tenant = await getTenantWithPlan(payload.tenantId);
  } catch {
    return res.status(401).json({ error: "Token inválido o expirado." });
  }

  if (!req.tenant.activo) {
    return res.status(403).json({
      error: "La empresa está inactiva. Contacta a soporte.",
      code: "TENANT_INACTIVE",
    });
  }

  const path = req.originalUrl.split("?")[0];
  const recover = recoveryRoute(path,req.method,req.userRole);
  req.recoveryOnly = recover;
  if(req.tenant.account_status!=="active"&&req.tenant.account_status!==undefined&&!recover) return res.status(403).json({error:"La empresa requiere revisión administrativa.",code:"TENANT_RESTRICTED"});
  try { req.subscriptionContext=await resolveEntitlements(req.tenant); } catch(error) { return next(error); }
  const selected=entitlementForRoute(req.subscriptionContext,path);
  const legacy=req.tenant.subscription_model_version!==2;
  const fallback=legacy&&/^\/api\/(pos|nomina)(\/|$)/.test(path)?entitlementForRoute(req.subscriptionContext,"/api/clientes"):undefined; // legacy module mounts still enforce requireProductoActivo / requireNominaActivo
  if(!recover&&!selected&&!fallback)return res.status(403).json({error:"La suscripción del producto requiere renovación. Tus datos se conservan.",code:"SUBSCRIPTION_EXPIRED"});
  const effective=selected??fallback;
  if(effective){req.tenant={...req.tenant,plan:composeEntitledPlan(effective,req.subscriptionContext)};res.setHeader("X-Subscription-State",effective.state);}

  // Bloqueo por onboarding incompleto después de 2 días de activación
  // Excluye rutas de onboarding y auth para no crear un loop
  const esRutaOnboarding = recover || req.originalUrl.startsWith("/api/empresa") ||
    req.originalUrl.startsWith("/api/auth") ||
    req.originalUrl.startsWith("/api/onboarding") ||
    req.originalUrl.startsWith("/api/fundador") ||
    req.originalUrl.startsWith("/health");
  if (!esRutaOnboarding && !req.tenant.onboarding_completado && req.tenant.plan_starts_at) {
    const msDesdeActivacion = Date.now() - new Date(req.tenant.plan_starts_at).getTime();
    const DOS_DIAS_MS = 2 * 24 * 60 * 60 * 1000;
    if (msDesdeActivacion > DOS_DIAS_MS) {
      return res.status(403).json({
        error: "Debes completar la configuración inicial de tu empresa para continuar.",
        code: "SETUP_REQUIRED",
      });
    }
  }

  // Rol Contador
  // /api/auth/cambiar-empresa es una acción de sesión, no de datos — siempre permitida
  const esAuthPropia = req.originalUrl.startsWith("/api/auth/");
  if (req.userRole === "contador" && req.method !== "GET" && !esAuthPropia && !(recover && path.startsWith("/api/soporte"))) {
    if (!req.userContable) {
      return res.status(403).json({
        error: "El rol Contador solo tiene permisos de lectura.",
        code: "CONTADOR_READ_ONLY",
      });
    }
    // Contador con permisos contables: puede escribir en contabilidad y gastos solamente
    // DELETE nunca está permitido para el contador
    const url = req.originalUrl;
    const contableOk = req.method !== "DELETE" && CONTABLE_WRITE_OK.some((re) => re.test(url));
    const reintentoDianAutorizado = req.userDian && req.method === "POST"
      && (/^\/api\/(facturas|notas-credito|notas-debito)\/[^/]+\/reenviar-dian(?:\?.*)?$/.test(url)||/^\/api\/fiscal\/documentos\/[^/]+\/recuperar(?:\?.*)?$/.test(url));
    if (!contableOk && !reintentoDianAutorizado) {
      return res.status(403).json({
        error: "El contador no tiene permisos para modificar este módulo.",
        code: "CONTADOR_READ_ONLY",
      });
    }
  }

  // Rol Vendedor: sin acceso a módulos de contabilidad/administración
  if (req.userRole === "vendedor") {
    const url = req.originalUrl;
    const BLOQUEADO = [
      "/api/gastos",
      "/api/contabilidad",
      "/api/retenciones",
      "/api/centros-costos",
      "/api/recurrentes",
      "/api/ensamble",
      "/api/usuarios",
      "/api/cartera",
      "/api/activos-fijos",
      "/api/documentos-soporte",
      "/api/retenciones-proveedor",
      "/api/nomina",
    ];
    if (BLOQUEADO.some((p) => url.startsWith(p))) {
      return res.status(403).json({ error: "No tienes acceso a esta sección.", code: "FORBIDDEN" });
    }
    // Empresa y DIAN: solo lectura
    if (
      (url.startsWith("/api/empresa") || url.startsWith("/api/resoluciones-dian")) &&
      req.method !== "GET"
    ) {
      return res.status(403).json({ error: "No tienes permisos para modificar esta información.", code: "FORBIDDEN" });
    }
  }

  // Rol Cajero: POS + auth + lista blanca explícita de lo que la app POS consume fuera de /api/pos/
  // /api/clientes  — GET para cargar lista de clientes al registrar fiados (Venta.tsx)
  // /api/bodegas   — GET para cargar bodegas al seleccionar caja (SeleccionCaja.tsx)
  // /api/tutoriales — GET/POST para estado y completar/saltar el tutorial de onboarding
  if (req.userRole === "cajero") {
    const url = req.originalUrl;
    const esPOS           = url.startsWith("/api/pos");
    const esAuth          = url.startsWith("/api/auth");
    const esTutorial      = url.startsWith("/api/tutoriales");
    const esClientesGet   = url.startsWith("/api/clientes") && req.method === "GET";
    const esBodegasGet    = url.startsWith("/api/bodegas")  && req.method === "GET";

    if (!esPOS && !esAuth && !esTutorial && !esClientesGet && !esBodegasGet && !recover) {
      return res.status(403).json({
        error: "El rol Cajero solo tiene acceso al módulo POS.",
        code: "FORBIDDEN",
      });
    }
  }

  // Rol Operario: mismo perímetro que vendedor (BUG-11C fix)
  if (req.userRole === "operario") {
    const url = req.originalUrl;
    const BLOQUEADO_OPERARIO = [
      "/api/gastos",
      "/api/contabilidad",
      "/api/retenciones",
      "/api/centros-costos",
      "/api/recurrentes",
      "/api/ensamble",
      "/api/usuarios",
      "/api/cartera",
      "/api/activos-fijos",
      "/api/documentos-soporte",
      "/api/retenciones-proveedor",
      "/api/nomina",
    ];
    if (BLOQUEADO_OPERARIO.some((p) => url.startsWith(p))) {
      return res.status(403).json({ error: "No tienes acceso a esta sección.", code: "FORBIDDEN" });
    }
    if (
      (url.startsWith("/api/empresa") || url.startsWith("/api/resoluciones-dian")) &&
      req.method !== "GET"
    ) {
      return res.status(403).json({ error: "No tienes permisos para modificar esta información.", code: "FORBIDDEN" });
    }
  }

  next();
}
