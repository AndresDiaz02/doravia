import { COMMERCIAL_CATALOG, commercialPrice } from '@workspace/shared';
import { contributionScenario } from './economics.js';
export const AI_COMPANY_SCENARIOS = [5, 10, 25, 50, 100, 500, 1000] as const;
/** Workload hypotheses, not observed demand, credits or approved plan allowances. */
export const AI_WORKLOAD_HYPOTHESES = { low: 10, medium: 50, high: 200, extreme: 1000 } as const;
export function aiEconomicScenario(sku: string, companies: number, cycle: 'mensual' | 'anual', utilization: keyof typeof AI_WORKLOAD_HYPOTHESES, assumptions: {
    ai_per_request_minor: string | null;
    other_variable_per_company_minor: string | null;
    normalized_net_per_company_minor: string | null;
} = { ai_per_request_minor: null, other_variable_per_company_minor: null, normalized_net_per_company_minor: null }) {
    if (!(AI_COMPANY_SCENARIOS as readonly number[]).includes(companies) || !(utilization in AI_WORKLOAD_HYPOTHESES))
        throw Error('AI_SCENARIO_INVALID');
    const gross = BigInt(commercialPrice(sku, cycle)) * 100n * BigInt(companies);
    const requests = AI_WORKLOAD_HYPOTHESES[utilization] * companies;
    const ai = assumptions.ai_per_request_minor === null ? null : (BigInt(assumptions.ai_per_request_minor) * BigInt(requests)).toString();
    const other = assumptions.other_variable_per_company_minor === null ? null : (BigInt(assumptions.other_variable_per_company_minor) * BigInt(companies)).toString();
    const net = assumptions.normalized_net_per_company_minor === null ? null : (BigInt(assumptions.normalized_net_per_company_minor) * BigInt(companies)).toString();
    return { catalog_version: COMMERCIAL_CATALOG.version, sku, companies, cycle, utilization, requests_hypothesis: requests, credits_commercial: null, workload_measured: false, live_provider_tariff_known: false, cash_collection_hypothesis_minor: gross.toString(), mrr_catalog_gross_minor_fraction: { numerator: gross.toString(), denominator: cycle === 'anual' ? '12' : '1' }, net_monthly_revenue_minor: net, ai_monthly_cost_minor: ai, other_variable_monthly_minor: other, contribution: net && BigInt(net) > 0n ? contributionScenario(net, ai, other) : { quality: 'unknown', margin_basis_points: null, warning: 'Ingresos netos de impuestos y costos variables requieren validación.' }, target_ai_envelope_minor: net !== null && other !== null ? (BigInt(net) * 20n / 100n - BigInt(other)).toString() : null, ordinary_ai_envelope_minor: net !== null && other !== null ? (BigInt(net) * 30n / 100n - BigInt(other)).toString() : null, warning: 'Las hipótesis no son tarifas reales ni límites comerciales. No todo el costo variable está disponible para IA; no habilita precios ni contratación.' };
}
