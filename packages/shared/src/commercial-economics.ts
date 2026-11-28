import { COMMERCIAL_CATALOG, commercialPrice, type CommercialCycle } from './commercial-catalog.js';
export const COST_CATEGORIES = ['fiscal_fixed', 'fiscal_activation', 'fiscal_documents', 'ai', 'payment_processing', 'direct_support', 'variable_infrastructure', 'commercial_commissions', 'financing', 'expected_credit_loss', 'applicable_taxes'] as const;
export type CostCategory = typeof COST_CATEGORIES[number];
export type CostValue = {
    status: 'known' | 'estimated' | 'unknown';
    amount_cop: string | null;
    evidence?: string;
};
function minor(v: string) { if (!/^\d{1,12}(\.\d{1,2})?$/.test(v))
    throw Error('Importe decimal inválido'); const [a, b = ''] = v.split('.'); return BigInt(a) * 100n + BigInt(b.padEnd(2, '0')); }
const display = (v: bigint) => `${v < 0n ? '-' : ''}${(v < 0n ? -v : v) / 100n}.${String((v < 0n ? -v : v) % 100n).padStart(2, '0')}`;
function ratio(n: bigint, d: bigint) { if (d <= 0n)
    throw Error('Divisor inválido'); return (n + d / 2n) / d; }
export function accountantCommission(netReceivedCop: string, serviceMonths: number, elapsedMonths: number) { if (!Number.isInteger(serviceMonths) || serviceMonths < 1 || !Number.isInteger(elapsedMonths) || elapsedMonths < 0)
    throw Error('Vigencia inválida'); const eligible = Math.min(serviceMonths, Math.max(0, COMMERCIAL_CATALOG.accountant_policy.eligible_service_months - elapsedMonths)); return display(ratio(minor(netReceivedCop) * BigInt(COMMERCIAL_CATALOG.accountant_policy.rate_bps) * BigInt(eligible), 10000n * BigInt(serviceMonths))); }
export interface ProfitabilityInput {
    sku: string;
    cycle: CommercialCycle;
    indirect_tax_bps: number | null;
    refund_cop?: string;
    discount_cop?: string;
    costs: Partial<Record<CostCategory, CostValue>>;
    utilization: 'low' | 'medium' | 'high';
    referred?: boolean;
    elapsed_service_months?: number;
}
/** Scenario model, never a ledger or proof of supplier costs. All amounts apply to
 * the entire contracted period; the caller must not mix monthly and annual costs. */
export function simulateProfitability(input: ProfitabilityInput) {
    const months = input.cycle === 'anual' ? 12 : 1;
    const gross = BigInt(commercialPrice(input.sku, input.cycle)) * 100n;
    const refunds = minor(input.refund_cop ?? '0'), discount = minor(input.discount_cop ?? '0');
    if (refunds + discount > gross)
        throw Error('Descuentos/devoluciones exceden el precio');
    const warnings: string[] = [];
    if (input.indirect_tax_bps === null)
        warnings.push('Impuestos indirectos desconocidos');
    else if (!Number.isInteger(input.indirect_tax_bps) || input.indirect_tax_bps < 0 || input.indirect_tax_bps > 10000)
        throw Error('Impuesto inválido');
    const net = input.indirect_tax_bps === null ? null : ratio((gross - refunds - discount) * 10000n, 10000n + BigInt(input.indirect_tax_bps));
    let costs = 0n;
    for (const category of COST_CATEGORIES) {
        const c = input.costs[category];
        if (!c || c.status === 'unknown' || c.amount_cop === null) {
            warnings.push('Costo desconocido: ' + category);
            continue;
        }
        if (!['known', 'estimated'].includes(c.status))
            throw Error('Estado de costo inválido');
        costs += minor(c.amount_cop);
        if (c.status === 'estimated')
            warnings.push('Costo estimado: ' + category);
    }
    const unknown = warnings.some(w => w.includes('desconocid'));
    const commission = net !== null && input.referred ? minor(accountantCommission(display(net), months, input.elapsed_service_months ?? 0)) : 0n;
    const ordinary = net === null || unknown ? null : net - costs;
    const promotional = ordinary === null ? null : ordinary - commission;
    const bps = (value: bigint | null) => value === null || !net ? null : Number(value * 10000n / net);
    if (bps(ordinary) !== null && bps(ordinary)! < COMMERCIAL_CATALOG.margin_minimum_bps)
        warnings.push('Margen ordinario inferior al mínimo');
    if (bps(promotional) !== null && bps(promotional)! < COMMERCIAL_CATALOG.margin_minimum_bps)
        warnings.push('Margen temporal inferior al mínimo');
    return { catalog_version: COMMERCIAL_CATALOG.version, sku: input.sku, utilization: input.utilization, simulation_only: true, indirect_tax_bps: input.indirect_tax_bps, gross_invoiced_cop: display(gross), cash_received_cop: null, net_contract_revenue_cop: net === null ? null : display(net), normalized_mrr_cop: net === null ? null : display(ratio(net, BigInt(months))), arr_cop: net === null ? null : display(ratio(net * 12n, BigInt(months))), known_or_estimated_costs_cop: display(costs), ordinary_contribution_cop: ordinary === null ? null : display(ordinary), temporary_commission_cop: display(commission), temporary_contribution_cop: promotional === null ? null : display(promotional), ordinary_margin_bps: bps(ordinary), temporary_margin_bps: bps(promotional), operating_expenses_cop: null, operating_profit_cop: null, receivables_cop: null, cash_flow_cop: null, warnings, real_profitability_verified: false };
}
