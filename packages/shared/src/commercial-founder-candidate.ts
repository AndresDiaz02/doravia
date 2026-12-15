import { LAUNCH_CATALOG, LAUNCH_CATALOG_VERSION } from './commercial-launch-catalog.js';

// COM-004 decision record only. Never feed this revision to checkout, seeding,
// trial provisioning or payouts. v1 is part of an immutable migration digest.
const prices = {
  origen_24: 19900, origen_60: 25900, origen_120: 38900, origen_300: 58900,
  semilla: 69900, raiz: 99900, brote: 139900, cosecha: 179900,
  punto: 33900, punto_plus: 59900,
  nomina_semilla: 23900, nomina_raiz: 29900, nomina_brote: 44900,
  nomina_plus: 74900, nomina_pro: 122900,
  comercio: 84900, business: 139900, business_nomina: 159900, doravia_360: 229900,
} as const;

type Key = keyof typeof prices;
type Source = { sku: string; name: string; brand?: string; components?: string[]; blockers: string[] };
function candidate(source: Source) {
  if (!Object.prototype.hasOwnProperty.call(prices, source.sku)) throw Error('COM004_UNREVIEWED_SKU');
  const sku = source.sku as Key;
  const directOnly = sku === 'origen_24';
  const cycle = (amount: number, direct: boolean) => Object.freeze({
    price_cop: amount,
    direct_only: direct,
    commission_cap_bps: direct ? 0 : 600,
    individual_margin_verified: false,
    activation_enabled: false,
  });
  return Object.freeze({
    sku, name: source.name, brand: source.brand ?? 'Paquete',
    components: Object.freeze([...(source.components ?? [])]),
    monthly_cop: prices[sku], annual_cop: prices[sku] * 10,
    mensual: cycle(prices[sku], directOnly), anual: cycle(prices[sku] * 10, false),
    blockers: Object.freeze([...source.blockers, 'individual_profitability', 'accounting_review',
      'external_providers', 'commercial_release', 'production_release']),
    active: false, purchasable: false,
    fiscal_quota: null, ai_credits: null,
  });
}

export const COM004_FOUNDER_CANDIDATE = Object.freeze({
  version: 'com004-2026-12-15-v2', based_on: LAUNCH_CATALOG_VERSION,
  lifecycle: 'candidate', price_decision: 'founder_conditional', currency: 'COP',
  effective_from: null, active: false, live_payments_enabled: false,
  free_signup_enabled: false, deferred_skus: Object.freeze(['origen']),
  trial_days: 7, trial_activation_enabled: false, annual_service_months: 12, annual_price_months: 10,
  commission: Object.freeze({ maximum_bps: 600, eligible_service_months: 6,
    margin_required: true, automatic_settlement_enabled: false }),
  profitability: Object.freeze({ scope: 'sku_cycle_channel', minimum_bps: 7000,
    target_bps: 8000, individual_review_required: true, aggregate_override: false }),
  ai: Object.freeze({ included: true, limited_credits_only: true, provider_enabled: false }),
  hiring: 'deferred_until_stable_revenue',
  offers: Object.freeze((LAUNCH_CATALOG.offers as Source[]).filter(p => p.sku !== 'origen').map(candidate)),
  packages: Object.freeze((LAUNCH_CATALOG.packages as Source[]).map(candidate)),
});
