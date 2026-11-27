import {resolveEntitlements} from "../services/subscription-lifecycle.service.js";
import {usableSubscription} from "../lib/subscription-policy.js";
import type { Request, Response, NextFunction } from "express";
import { db, pool_documentos_nomina_tenant } from "@workspace/db";
import { eq } from "drizzle-orm";

declare global {
  namespace Express {
    interface Request {
      nominaPool?: typeof pool_documentos_nomina_tenant.$inferSelect;
    }
  }
}

/**
 * Payroll is an independent product from the ERP/POS plan. A tenant may use the
 * internal test workflow only when it has an active payroll allocation. Actual
 * electronic issuance remains protected by NOMINA_MODO in the payroll routes.
 */
export async function requireNominaActivo(req: Request, res: Response, next: NextFunction) {
  try {
    const [pool]=(await db.select().from(pool_documentos_nomina_tenant).where(eq(pool_documentos_nomina_tenant.tenant_id,req.tenantId)).limit(1));
    const subscription=(req.subscriptionContext??await resolveEntitlements(req.tenant)).nomina;
    if (!pool || !subscription || !usableSubscription(subscription.state)) {
      return res.status(403).json({
        error: "Tu suscripción de nómina electrónica no está activa. Renueva o activa el producto para continuar.",
        code: "NOMINA_NOT_ACTIVE",
      });
    }

    req.nominaPool = pool;
    next();
  } catch (err) {
    next(err);
  }
}
