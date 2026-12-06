/** Candidate ordinary-regime arithmetic. Sources do not constitute specialist approval. */
import { money, weeklyHours, restPremium } from '../calculation.js';
import { decimal, rounded, scaled } from '../../../lib/valuation-decimal.js';
import { validFinancialDate } from '../../financial-reports.service.js';
export const RULESET = 'co-ordinary-candidate-2026.1';
export const RULE_SOURCES = { common: 'https://www.cancilleria.gov.co/sites/default/files/Normograma/docs/codigo_sustantivo_trabajo_pr007.htm', minimum: 'https://www.corteconstitucional.gov.co/relatoria/2007/c-543-07.htm', labour: 'https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=16752', vacation: 'https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=39430', retention: 'https://normograma.dian.gov.co/dian/compilacion/docs/estatuto_tributario.htm', reform: 'https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=260676' } as const;
export function integer(v: unknown, min: number, max: number) { if (!Number.isInteger(v) || Number(v) < min || Number(v) > max)
    throw Error('NOM003_INTEGER_REQUIRED'); return Number(v); }
export function reviewed(v: unknown) { if (typeof v !== 'string' || !v.trim() || v.length > 500)
    throw Error('NOM003_EVIDENCE_REQUIRED'); return v; }
export function commonIncapacity(base: string, minimum: string, days: number, priorDays: number) { const b = money(base), m = money(minimum); integer(days, 1, 30); integer(priorDays, 0, 179); if (!m || b < m || priorDays + days > 180)
    throw Error('NOM003_INCAPACITY_REGIME_REVIEW_REQUIRED'); const first = Math.max(0, Math.min(days, 90 - priorDays)), rest = days - first; const numerator = (b * 2n > m * 3n ? b * 4n : m * 6n) * BigInt(first) + (b > m * 2n ? b * 3n : m * 6n) * BigInt(rest); const value = rounded(numerator, 180n); const employerDays = Math.max(0, Math.min(days, 2 - priorDays)); const employerValue = rounded((b * 2n > m * 3n ? b * 2n : m * 3n) * BigInt(employerDays), 90n); return { amount: decimal(value), employer_days: employerDays, EPS_days: days - employerDays, employer_amount: decimal(employerValue), EPS_amount: decimal(value - employerValue), formula: 'CST227 rates2/3 through90,1/2 through180; C543/07 minimum floor; initial2days employer, remainder EPS; no actual reimbursement', source: RULE_SOURCES.common }; }
export function labourIncapacity(base: string, days: number) { integer(days, 1, 30); return { amount: decimal(rounded(money(base) * BigInt(days), 30n)), formula: 'Law776/2002 art3,100% reviewed IBC; accident day excluded by context validation', source: RULE_SOURCES.labour }; }
export function combinedPremium(input: {
    salary: string;
    monthly_hours: string;
    hours: string;
    date: string;
    kind: 'extra_day_rest' | 'extra_night_rest' | 'night_rest';
    ordinary_base_already_paid: boolean;
    review: string;
}) { validFinancialDate(input.date); reviewed(input.review); const hours = money(input.hours), divisor = money(input.monthly_hours); if (!input.ordinary_base_already_paid || hours <= 0n || hours > 1200n || divisor <= 0n)
    throw Error('NOM003_SURCHARGE_CLASSIFICATION_REQUIRED'); const rest = scaled(restPremium(input.date), 2); const pct = input.kind === 'extra_day_rest' ? 12500n + rest : input.kind === 'extra_night_rest' ? 17500n + rest : input.kind === 'night_rest' ? 3500n + rest : null; if (pct === null)
    throw Error('NOM003_SURCHARGE_KIND'); return { amount: decimal(rounded(money(input.salary) * hours * pct, divisor * 10000n)), percentage: decimal(pct), formula: 'one exclusive ordinary/extra/night classification plus reviewed rest-day premium; base-paid context explicit', weekly_hours: weeklyHours(input.date), source: RULE_SOURCES.reform }; }
/** Procedure1 table on an already independently depurated monthly taxable base. No automatic depuration. */
export function retention383(taxable: string, uvt: string, year: number) { integer(year, 2023, 2100); const b = money(taxable), u = money(uvt); if (u <= 0n)
    throw Error('NOM003_UVT_REQUIRED'); const bands = [[2300, 39, 770], [945, 37, 268], [640, 35, 162], [360, 33, 69], [150, 28, 10], [95, 19, 0]]; for (const [lower, rate, offset] of bands)
    if (b > BigInt(lower) * u)
        return { amount: decimal(rounded((b - BigInt(lower) * u) * BigInt(rate), 100n) + BigInt(offset) * u), year, formula: `(reviewed_taxable_COP - ${lower}*UVT)*${rate}/100 + ${offset}*UVT`, source: RULE_SOURCES.retention }; return { amount: '0.00', year, formula: 'reviewed taxable base <=95UVT; procedure1 only', source: RULE_SOURCES.retention }; }
export function indefiniteIndemnity(input: {
    salary: string;
    minimum: string;
    service_days: number;
    contract_start: string;
    termination_date: string;
    cause: 'without_just_cause';
    special_protection_review: string;
    review: string;
}) { validFinancialDate(input.contract_start); validFinancialDate(input.termination_date); reviewed(input.review); reviewed(input.special_protection_review); integer(input.service_days, 1, 36000); const s = money(input.salary), m = money(input.minimum); if (input.cause !== 'without_just_cause' || input.contract_start < '2003-01-01' || input.contract_start > input.termination_date || input.service_days>Math.floor((Date.parse(input.termination_date+'T12:00:00Z')-Date.parse(input.contract_start+'T12:00:00Z'))/86400000)+3 || !m || s < m)
    throw Error('NOM003_TERMINATION_REGIME_REVIEW_REQUIRED'); const low = s < m * 10n, first = low ? 30n : 20n, next = low ? 20n : 15n, extra = BigInt(Math.max(0, input.service_days - 360)); return { amount: decimal(rounded(s * (first * 360n + next * extra), 10800n)), formula: 'CST64 ordinary indefinite contract after2002; reviewed service-day convention; no protected-status or judicial decision inferred', execution_enabled: false, certified: false }; }
