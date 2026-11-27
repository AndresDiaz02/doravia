import { resolveEntitlements, composeEntitledPlan } from "../services/subscription-lifecycle.service.js";
import {usableSubscription} from "../lib/subscription-policy.js";
import type { NextFunction, Request, Response } from "express";
import type { PlanFeature } from "@workspace/shared";

export type ProductoDoravia = "erp" | "pos" | "facturacion" | "nomina";

type SubscriptionState = {
  status: string;
  ends_at: Date | string;
} | undefined;

export function tieneAccesoProducto(
  subscription: SubscriptionState,
  incluyePlanPrincipal: boolean,
  addonHistorico: boolean,
  now = new Date(),
): boolean {
  // A subscription is authoritative when it exists: this prevents an old addon
  // flag from keeping a separately purchased product enabled after expiration.
  if (subscription) {
    return incluyePlanPrincipal || (
      subscription.status === "active" && new Date(subscription.ends_at) >= now
    );
  }
  return incluyePlanPrincipal || addonHistorico;
}

/**
 * Enforces independent product subscriptions while honoring plans that include
 * the feature. Legacy add-ons are only accepted when no subscription record
 * exists, so cancelled products cannot remain accessible accidentally.
 */
export function requireProductoActivo(product: ProductoDoravia, _feature: PlanFeature) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const all=req.subscriptionContext??await resolveEntitlements(req.tenant);
      const entitlement=all[product];
      if(!entitlement||!usableSubscription(entitlement.state))return res.status(403).json({error:"Renueva o activa este producto para continuar.",code:"PRODUCT_SUBSCRIPTION_NOT_ACTIVE",product,upgrade_required:true});
      req.tenant={...req.tenant,plan:composeEntitledPlan(entitlement,all)};
      next();
    } catch (err) {
      next(err);
    }
  };
}
