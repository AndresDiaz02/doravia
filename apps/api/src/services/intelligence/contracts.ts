import { exactObject } from '../ai/contracts.js';
import { scaled, decimal, rounded } from '../../lib/valuation-decimal.js';
import { validFinancialDate } from '../financial-reports.service.js';
export const TIMEZONE = 'America/Bogota';
export type Period = {
    from: string;
    to: string;
};
export type Quality = 'complete' | 'partial' | 'unknown' | 'inconsistent' | 'blocked';
export function todayInBusiness(now = new Date()) { return new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now); }
export function shiftDay(date: string, days: number) { validFinancialDate(date); const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
export const dayCount = (p: Period) => Math.round((Date.parse(p.to + 'T00:00:00Z') - Date.parse(p.from + 'T00:00:00Z')) / 86400000) + 1;
export function validatePeriod(p: unknown, today = todayInBusiness()): Period {
    exactObject(p, ['from', 'to']);
    if (typeof p.from !== 'string' || typeof p.to !== 'string')
        throw Error('AI_ANALYSIS_PERIOD_INVALID');
    validFinancialDate(p.from);
    validFinancialDate(p.to);
    if (p.from < '2000-01-01' || p.from > p.to || p.to > today || dayCount(p as Period) > 366)
        throw Error('AI_ANALYSIS_PERIOD_INVALID');
    return { from: p.from, to: p.to };
}
export function presetPeriods(preset: string, today = todayInBusiness()) {
    validFinancialDate(today);
    let from = today;
    const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
    if (preset === 'week') {
        const day = new Date(today + 'T12:00:00Z').getUTCDay() || 7;
        from = shiftDay(today, 1 - day);
    }
    else if (preset === 'month')
        from = today.slice(0, 7) + '-01';
    else if (preset === 'quarter')
        from = `${y}-${String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, '0')}-01`;
    else if (preset === 'year')
        from = y + '-01-01';
    else if (preset !== 'day')
        throw Error('AI_ANALYSIS_PRESET_INVALID');
    const current = { from, to: today };
    let previous: Period;
    if (preset === 'day')
        previous = { from: shiftDay(today, -1), to: shiftDay(today, -1) };
    else if (preset === 'week')
        previous = { from: shiftDay(from, -7), to: shiftDay(today, -7) };
    else if (preset === 'month' || preset === 'quarter') {
        const months = preset === 'month' ? 1 : 3, d = new Date(from + 'T12:00:00Z');
        d.setUTCMonth(d.getUTCMonth() - months);
        const pf = d.toISOString().slice(0, 10), last = shiftDay(from, -1);
        previous = { from: pf, to: shiftDay(pf, dayCount(current) - 1) > last ? last : shiftDay(pf, dayCount(current) - 1) };
    }
    else
        previous = previousYear(current);
    return { current, previous, comparison_policy: 'same elapsed calendar days in prior calendar period; truncated at its end when shorter' };
}
export function previousYear(p: Period) { const shift = (s: string) => { const y = Number(s.slice(0, 4)) - 1, md = s.slice(5); return md === '02-29' ? y + '-02-28' : y + '-' + md; }; return { from: shift(p.from), to: shift(p.to) }; }
export function parseAnalysis(body: unknown, today = todayInBusiness()) {
    exactObject(body, ['product', 'period', 'comparison', 'preset']);
    if (!['erp', 'pos', 'facturacion', 'nomina'].includes(String(body.product)))
        throw Error('AI_ANALYSIS_PRODUCT_INVALID');
    if (body.preset !== undefined && body.period !== undefined)
        throw Error('AI_ANALYSIS_PERIOD_AMBIGUOUS');
    const ps = body.preset !== undefined ? presetPeriods(String(body.preset), today) : null;
    const period = validatePeriod(body.period ?? ps?.current ?? presetPeriods('month', today).current, today);
    const comparison = body.comparison === 'previous_year' ? validatePeriod(previousYear(period), today) : body.comparison ? validatePeriod(body.comparison, today) : ps ? validatePeriod(ps.previous, today) : shiftDay(period.from, -dayCount(period)) >= '2000-01-01' ? validatePeriod({ from: shiftDay(period.from, -dayCount(period)), to: shiftDay(period.from, -1) }, today) : null;
    return { product: String(body.product), period, comparison, timezone: TIMEZONE, timezone_basis: 'Explicit Colombia business default; no per-company timezone policy verified', partial_period: period.to === today, comparison_warning: !comparison ? 'Previous period unavailable in the supported date horizon' : comparison && dayCount(period) !== dayCount(comparison) ? 'Different calendar durations; not an equivalent-period comparison' : period.to === today ? 'Current business day is incomplete; both values are observations, not complete-period totals' : null };
}
export function ratioPercent(n: string | null, d: string | null) {
    if (n === null || d === null)
        return null;
    const den = scaled(d, 2);
    return den === 0n ? null : decimal(rounded(scaled(n, 2) * 10000n, den < 0n ? -den : den));
}
export function compareValues(current: string | null, previous: string | null) {
    if (current === null || previous === null)
        return { absolute: null, percent: null, reason: 'missing_data' };
    const diff = scaled(current, 2) - scaled(previous, 2);
    return { absolute: decimal(diff), percent: ratioPercent(decimal(diff), previous), reason: scaled(previous, 2) === 0n ? 'zero_denominator' : scaled(previous, 2) < 0n ? 'negative_base_absolute_denominator' : 'observed_difference_not_causality' };
}
export function metric(value: string | null, unit: string, period: Period, source: string[], scope: string, quality: Quality, formula: string, limitations: string[] = [], asOf = period.to) { return { value, unit, currency: unit === 'COP' ? 'COP' : null, period, as_of: asOf, source, scope, quality: value === null && quality === 'complete' ? 'unknown' : quality, formula, limitations, certified: false }; }
export function amount(n: unknown) { return decimal(scaled(String(n), 2)); }
export const RULE_TYPES = ['low_stock', 'overdue_fiados', 'sales_drop', 'expense_rise', 'fiscal_pending', 'resolution_expiry', 'accounting_inconsistency', 'ai_budget_percent', 'quota_percent'] as const;
export function validateRule(body: unknown) {
    exactObject(body, ['product', 'type', 'threshold', 'enabled', 'version']);
    if (!RULE_TYPES.includes(body.type as any) || !['erp', 'pos', 'facturacion'].includes(String(body.product)) || typeof body.enabled !== 'boolean' || typeof body.threshold !== 'string' || !/^\d{1,6}(?:\.\d{1,2})?$/.test(body.threshold) || !Number.isInteger(body.version) || Number(body.version) < 0)
        throw Error('AI_ANALYSIS_RULE_INVALID');
    if (['ai_budget_percent', 'quota_percent', 'sales_drop', 'expense_rise'].includes(String(body.type)) && scaled(body.threshold, 2) > 10000n)
        throw Error('AI_ANALYSIS_RULE_INVALID');
    return { product: String(body.product), type: String(body.type), threshold: body.threshold, enabled: body.enabled, version: Number(body.version) };
}
export function safeCSV(value: unknown) { const s = value === null ? 'UNKNOWN' : String(value); return '"' + (/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""') + '"'; }
/** Approval evidence is read, never granted here. Account validation remains FIN002's responsibility. */
export function approvedValuationEvidence(p: any) { return p?.method === 'moving_weighted_average_candidate' && p?.stage === 'approved' && p?.negative_allowed === false && typeof p?.founder_approval === 'string' && !!p.founder_approval.trim() && typeof p?.accountant_approval === 'string' && !!p.accountant_approval.trim(); }
