import { money, validatePolicy, weeklyHours, restPremium, type Novelty, type PayrollPolicy } from '../calculation.js';
import { validateFacts, type ReviewedFacts } from '../reviewed-calculation.js';
import { decimal, rounded, scaled } from '../../../lib/valuation-decimal.js';
import { exactObject } from '../../ai/contracts.js';
import { validFinancialDate } from '../../financial-reports.service.js';
import { RULESET, integer, reviewed, commonIncapacity, labourIncapacity, combinedPremium, retention383 } from './rules.js';
export type Absence = {
    id: string;
    kind: 'common_incapacity' | 'labour_incapacity' | 'paid_leave' | 'unpaid_leave' | 'maternity' | 'paternity' | 'vacation';
    from: string;
    to: string;
    days: number;
    prior_days: number;
    base_monthly: string | null;
    evidence: string;
    accident_date: string | null;
    entitlement_days: number | null;
    work_dates: string[];
};
export type Combined = {
    id: string;
    kind: 'extra_day_rest' | 'extra_night_rest' | 'night_rest';
    date: string;
    hours: string;
    monthly_hours: string;
    ordinary_base_already_paid: boolean;
    review: string;
};
export type CandidateContext = {
    version: typeof RULESET;
    review: string;
    absences: Absence[];
    combined_hours: Combined[];
    benefit_service_days: number | null;
    contributions: {
        regime: 'legacy_law100_candidate' | 'unknown';
        review: string | null;
        days: number | null;
        ibc: {
            health: string | null;
            pension: string | null;
            arl: string | null;
            compensation: string | null;
            sena: string | null;
            icbf: string | null;
        };
        exempt: boolean | null;
        employer_eligible: boolean | null;
        monthly_income: string | null;
    };
    transport: {
        eligible: boolean | null;
        days: number | null;
        monthly_income: string | null;
        review: string | null;
    };
    retention: {
        mode: 'reviewed_amount' | 'table383' | 'unknown';
        amount: string | null;
        base: string | null;
        uvt: string | null;
        year: number | null;
        review: string | null;
    };
    vacation: {
        opening_days: string | null;
        baseline_from: string | null;
        compensated_days: string | null;
        written_agreement: string | null;
        review: string | null;
    };
};
const boolOrNull = (v: unknown) => { if (v !== null && typeof v !== 'boolean')
    throw Error('NOM003_BOOLEAN_REQUIRED'); };
const optionalMoney = (v: unknown) => { if (v !== null)
    money(v); };
export function validateContext(c: CandidateContext) { exactObject(c, ['version', 'review', 'absences', 'combined_hours', 'benefit_service_days', 'contributions', 'transport', 'retention', 'vacation']); if (c.version !== RULESET)
    throw Error('NOM003_RULESET_REQUIRED'); reviewed(c.review); if (!Array.isArray(c.absences) || c.absences.length > 30 || !Array.isArray(c.combined_hours) || c.combined_hours.length > 100)
    throw Error('NOM003_CONTEXT_LIMIT'); if (c.benefit_service_days !== null)
    integer(c.benefit_service_days, 0, 30); exactObject(c.contributions, ['regime', 'review', 'days', 'ibc', 'exempt', 'employer_eligible', 'monthly_income']); if (!['legacy_law100_candidate', 'unknown'].includes(c.contributions.regime))
    throw Error('NOM003_REGIME_REQUIRED'); if (c.contributions.days !== null)
    integer(c.contributions.days, 1, 30); if (c.contributions.review !== null)
    reviewed(c.contributions.review); exactObject(c.contributions.ibc, ['health', 'pension', 'arl', 'compensation', 'sena', 'icbf']); for (const value of Object.values(c.contributions.ibc))
    optionalMoney(value); boolOrNull(c.contributions.exempt); boolOrNull(c.contributions.employer_eligible); optionalMoney(c.contributions.monthly_income); exactObject(c.transport, ['eligible', 'days', 'monthly_income', 'review']); boolOrNull(c.transport.eligible); if (c.transport.days !== null)
    integer(c.transport.days, 0, 30); optionalMoney(c.transport.monthly_income); if (c.transport.review !== null)
    reviewed(c.transport.review); exactObject(c.retention, ['mode', 'amount', 'base', 'uvt', 'year', 'review']); if (!['reviewed_amount', 'table383', 'unknown'].includes(c.retention.mode))
    throw Error('NOM003_RETENTION_MODE'); for (const k of ['amount', 'base', 'uvt'] as const)
    optionalMoney(c.retention[k]); if (c.retention.year !== null)
    integer(c.retention.year, 2023, 2100); if (c.retention.review !== null)
    reviewed(c.retention.review); exactObject(c.vacation, ['opening_days', 'baseline_from', 'compensated_days', 'written_agreement', 'review']); optionalMoney(c.vacation.opening_days); optionalMoney(c.vacation.compensated_days); if (c.vacation.baseline_from !== null)
    validFinancialDate(c.vacation.baseline_from); if (c.vacation.review !== null)
    reviewed(c.vacation.review); if (c.vacation.written_agreement !== null)
    reviewed(c.vacation.written_agreement); return c; }
const pct = (b: bigint, p: string) => rounded(b * scaled(p, 4), 1000000n);
export function calculateCandidate(input: {
    salary: string;
    from: string;
    to: string;
    policy: PayrollPolicy;
    novelties: Novelty[];
    contract_type: string;
    integral?: boolean;
    high_risk?: boolean;
    facts: ReviewedFacts;
    max_days: number;
    context: CandidateContext;
    known_vacation_used?: string;
}) {
    const p = validatePolicy(input.policy), f = validateFacts(input.facts, input.max_days), c = validateContext(input.context);
    validFinancialDate(input.from);
    validFinancialDate(input.to);
    if (input.from > input.to || input.from < p.from || input.to > p.to || input.integral || input.high_risk || !['indefinido', 'termino_fijo', 'obra_labor'].includes(input.contract_type))
        throw Error('NOM003_PERIOD_OR_SPECIAL_REGIME');
    const salary = money(input.salary), minimum = money(p.minimum_salary);
    if (!minimum || salary < minimum)
        throw Error('NOM003_SALARY_REVIEW_REQUIRED');
    const blockers: string[] = [], lines: any[] = [], seen = new Set<string>(), occupied = new Set<string>(), overtimeDay = new Map<string, bigint>(), overtimeWeek = new Map<string, bigint>();
    const vacationEvents: {
        date: string;
        days: string;
        kind: string;
    }[] = [];
    let absenceDays = 0, vacationUsed = 0n;
    let special: bigint | null = 0n;
    const totalDays = f.paid_days;
    const identity = (id: string) => { if (typeof id !== 'string' || !id.trim() || id.length > 100 || seen.has(id))
        throw Error('NOM003_DUPLICATE_IDENTITY'); seen.add(id); };
    for (const a of c.absences) {
        exactObject(a, ['id', 'kind', 'from', 'to', 'days', 'prior_days', 'base_monthly', 'evidence', 'accident_date', 'entitlement_days', 'work_dates']);
        identity(a.id);
        reviewed(a.evidence);
        validFinancialDate(a.from);
        validFinancialDate(a.to);
        integer(a.days, 1, totalDays);
        integer(a.prior_days, 0, 1000);
        optionalMoney(a.base_monthly);
        if(a.base_monthly!==null&&money(a.base_monthly)<=0n)throw Error('NOM003_POSITIVE_REVIEWED_BASE_REQUIRED');
        if (!Array.isArray(a.work_dates) || a.work_dates.length > 31)
            throw Error('NOM003_CALENDAR_LIMIT');
        if (a.entitlement_days !== null)
            integer(a.entitlement_days, 1, 365);
        if (a.accident_date !== null)
            validFinancialDate(a.accident_date);
        if (a.from < input.from || a.to > input.to || a.from > a.to)
            throw Error('NOM003_ABSENCE_OUTSIDE_CONTRACT');
        const calendar = Math.floor((Date.parse(a.to + 'T12:00:00Z') - Date.parse(a.from + 'T12:00:00Z')) / 86400000) + 1;
        if (a.days > calendar || a.from === input.from && a.to === input.to && a.days !== totalDays)
            throw Error('NOM003_ABSENCE_DAYS_INVALID');
        for (let day = Date.parse(a.from + 'T12:00:00Z'); day <= Date.parse(a.to + 'T12:00:00Z'); day += 86400000) {
            const date = new Date(day).toISOString().slice(0, 10);
            if (occupied.has(date))
                throw Error('NOM003_OVERLAPPING_ABSENCES');
            occupied.add(date);
        }
        absenceDays += a.days;
        if (absenceDays > totalDays)
            throw Error('NOM003_ABSENCE_DAYS_EXCEED_PERIOD');
        let value: bigint | null = null;
        let evidence: any = {};
        if (a.kind === 'common_incapacity') {
            if (a.base_monthly === null || a.prior_days + a.days > 180) {
                blockers.push('COMMON_INCAPACITY_BASE_OR_EXTENSION_REQUIRED');
            }
            else {
                evidence = commonIncapacity(a.base_monthly, p.minimum_salary, a.days, a.prior_days);
                value = money(evidence.amount);
            }
        }
        else if (a.kind === 'labour_incapacity') {
            if (a.base_monthly === null || !a.accident_date || a.prior_days + a.days > 180) {
                blockers.push('LABOUR_INCAPACITY_BASE_DATE_OR_EXTENSION_REQUIRED');
            }
            else {
                validFinancialDate(a.accident_date);
                if (a.from <= a.accident_date)
                    throw Error('NOM003_ACCIDENT_DAY_EXCLUDED');
                evidence = labourIncapacity(a.base_monthly, a.days);
                value = money(evidence.amount);
            }
        }
        else if (a.kind === 'paid_leave')
            value = rounded(salary * BigInt(a.days), 30n);
        else if (a.kind === 'unpaid_leave')
            value = 0n;
        else if (['maternity', 'paternity'].includes(a.kind)) {
            const ordinary = a.kind === 'maternity' ? 126 : 14;
            if (a.base_monthly === null || a.entitlement_days !== ordinary || a.prior_days + a.days > ordinary) {
                blockers.push('PARENTAL_ELIGIBILITY_OR_SPECIAL_ENTITLEMENT_REQUIRED');
            }
            else
                value = rounded(money(a.base_monthly) * BigInt(a.days), 30n);
        }
        else if (a.kind === 'vacation') {
            if (a.base_monthly === null || !Array.isArray(a.work_dates) || !a.work_dates.length) {
                blockers.push('VACATION_BASE_OR_REVIEWED_WORK_CALENDAR_REQUIRED');
            }
            else {
                const dates = new Set<string>();
                for (const date of a.work_dates) {
                    validFinancialDate(date);
                    if (date < a.from || date > a.to || dates.has(date))
                        throw Error('NOM003_VACATION_CALENDAR_INVALID');
                    dates.add(date);
                }
                for (const date of dates)
                    vacationEvents.push({ date, days: '1.00', kind: 'enjoyed' });
                vacationUsed += BigInt(dates.size) * 100n;
                value = rounded(money(a.base_monthly) * BigInt(a.days), 30n);
            }
        }
        else
            throw Error('NOM003_ABSENCE_KIND');
        if (value === null)
            special = null;
        else if (special !== null)
            special += value;
        lines.push({ kind: a.kind, amount: value === null ? null : decimal(value), days: a.days, from: a.from, to: a.to, evidence_ref: a.evidence, ...evidence });
    }
    const checkHours = (date: string, h: bigint, extra: boolean) => { validFinancialDate(date); if (date < input.from || date > input.to || occupied.has(date))
        throw Error('NOM003_HOURS_OUTSIDE_WORK_DAY'); if (h <= 0n || h > 1200n)
        throw Error('NOM003_HOURS_INVALID'); if (extra) {
        const d = new Date(date + 'T12:00:00Z');
        d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() || 7) - 1));
        const week = d.toISOString().slice(0, 10), daily = (overtimeDay.get(date) ?? 0n) + h, weekly = (overtimeWeek.get(week) ?? 0n) + h;
        if (daily > 200n || weekly > 1200n)
            throw Error('NOM003_OVERTIME_LIMIT');
        overtimeDay.set(date, daily);
        overtimeWeek.set(week, weekly);
    } };
    let extras = 0n, otherDeductions = 0n;
    for (const n of input.novelties) {
        exactObject(n, ['id', 'kind', 'date', 'amount', 'hours', 'reference']);
        identity(n.id);
        identity('ref:' + n.reference);
        reviewed(n.reference);
        validFinancialDate(n.date);
        if (n.date < input.from || n.date > input.to)
            throw Error('NOM003_NOVELTY_DATE');
        let amount: bigint;
        if (['commission', 'authorized_deduction'].includes(n.kind)) {
            if (n.hours != null)
                throw Error('NOM003_AMBIGUOUS_NOVELTY');
            amount = money(n.amount);
        }
        else if (['extra_day', 'extra_night', 'night', 'rest_day'].includes(n.kind)) {
            if (n.amount != null || typeof n.hours !== 'string' || money(p.monthly_hours) <= 0n)
                throw Error('NOM003_HOURLY_BASE_REQUIRED');
            if (weeklyHours(input.from) !== weeklyHours(input.to))
                throw Error('NOM003_SPLIT_HOURLY_RULE_REQUIRED');
            const h = money(n.hours);
            checkHours(n.date, h, n.kind.startsWith('extra_'));
            const rate = n.kind === 'extra_day' ? '125' : n.kind === 'extra_night' ? '175' : n.kind === 'night' ? '35' : restPremium(n.date);
            amount = rounded(salary * h * scaled(rate, 2), money(p.monthly_hours) * 10000n);
        }
        else
            throw Error('NOM003_LEGACY_SPECIAL_NOVELTY_USE_STRUCTURED_ABSENCE');
        if (n.kind === 'authorized_deduction')
            otherDeductions += amount;
        else
            extras += amount;
        lines.push({ kind: n.kind, amount: decimal(amount), date: n.date, source_reference: n.reference });
    }
    for (const n of c.combined_hours) {
        exactObject(n, ['id', 'kind', 'date', 'hours', 'monthly_hours', 'ordinary_base_already_paid', 'review']);
        identity(n.id);
        checkHours(n.date, money(n.hours), n.kind.startsWith('extra_'));
        const result = combinedPremium({ ...n, salary: input.salary });
        extras += money(result.amount);
        lines.push({ kind: n.kind, date: n.date, ...result });
    }
    const salaryPaid = rounded(salary * BigInt(totalDays - absenceDays), 30n);
    let earnings: bigint | null = special === null ? null : salaryPaid + special + extras;
    const compensated = c.vacation.compensated_days === null ? null : money(c.vacation.compensated_days);
    let vacationComp: bigint | null = 0n;
    if (compensated === null) {
        blockers.push('VACATION_COMPENSATION_STATUS_REQUIRED');
        vacationComp = null;
    }
    else if (compensated > 0n) {
        if (!c.vacation.written_agreement || !c.vacation.review || compensated > 750n) {
            blockers.push('VACATION_COMPENSATION_AGREEMENT_OR_SCOPE_REQUIRED');
            vacationComp = null;
        }
        else {
            vacationEvents.push({ date: input.to, days: decimal(compensated), kind: 'compensated' });
            vacationUsed += compensated;
            vacationComp = rounded(money(f.vacation_base) * compensated, 3000n);
            if (earnings !== null)
                earnings += vacationComp;
        }
    }
    if (vacationComp === null)
        earnings = null;
    if (vacationUsed > 0n) {
        if (c.vacation.opening_days === null || !c.vacation.baseline_from || !c.vacation.review) {
            blockers.push('VACATION_OPENING_AND_CALENDAR_REVIEW_REQUIRED');
        }
        else {
            validFinancialDate(c.vacation.baseline_from);
            const used = money(input.known_vacation_used ?? '0');
            if (c.vacation.baseline_from > input.from || vacationUsed + used > money(c.vacation.opening_days))
                throw Error('NOM003_VACATION_BALANCE_EXCEEDED');
        }
    }
    let transport: bigint | null = null;
    const tr = c.transport;
    if (tr.eligible === null || tr.days === null || tr.monthly_income === null || !tr.review) {
        blockers.push('TRANSPORT_ELIGIBILITY_REQUIRED');
    }
    else if (tr.days > totalDays - absenceDays || tr.eligible && money(tr.monthly_income) > minimum * 2n) {
        blockers.push('TRANSPORT_DAYS_OR_MONTHLY_THRESHOLD_REVIEW_REQUIRED');
    }
    else
        transport = tr.eligible ? rounded(money(p.transport) * BigInt(tr.days), 30n) : 0n;
    const con = c.contributions, ibc = con.ibc;
    if (input.to >= '2027-04-01')
        blockers.push('PENSION_2027_TRANSITION_REVIEW_REQUIRED');
    const contributionReady = input.to < '2027-04-01' && con.regime === 'legacy_law100_candidate' && !!con.review && con.days !== null;
    let health: bigint | null = null, pensionRegular: bigint | null = null, solidarity: bigint | null = null;
    const employer: Record<string, string | null> = { health_employer: null, pension_employer: null, arl: null, sena: null, icbf: null, compensation: null };
    const values: Record<string, bigint | null> = {};
    for (const [k, v] of Object.entries(ibc)) {
        values[k] = v === null ? null : money(v);
        if (values[k] !== null && values[k]! > minimum * 25n)
            throw Error('NOM003_IBC_CAP_REVIEW_REQUIRED');
    }
    if (!contributionReady)
        blockers.push('PENSION_REGIME_AND_IBC_REVIEW_REQUIRED');
    else {
        for (const k of ['health', 'pension'])
            if (values[k] !== null && values[k]! < rounded(minimum * BigInt(con.days!), 30n))
                throw Error('NOM003_IBC_MINIMUM_REVIEW_REQUIRED');
        if (values.health !== null)
            health = pct(values.health, '4');
        if (values.pension !== null) {
            pensionRegular = pct(values.pension, '4');
            if (values.pension >= minimum * 16n) {
                blockers.push('LEGACY_SOLIDARITY_ADDITIONAL_BANDS_REVIEW_REQUIRED');
            }
            else
                solidarity = values.pension >= minimum * 4n ? pct(values.pension, '1') : 0n;
        }
        const exemptKnown = con.exempt !== null && con.monthly_income !== null && (con.exempt === false || con.employer_eligible === true && money(con.monthly_income) < minimum * 10n);
        if (!exemptKnown)
            blockers.push('EMPLOYER_EXEMPTION_REVIEW_REQUIRED');
        const apply = (base: bigint | null, rate: string) => base === null ? null : decimal(pct(base, rate));
        employer.health_employer = exemptKnown ? apply(values.health, con.exempt ? '0' : '8.5') : null;
        employer.pension_employer = apply(values.pension, '12');
        employer.arl = apply(values.arl, p.arl);
        employer.compensation = apply(values.compensation, '4');
        employer.sena = exemptKnown ? apply(values.sena, con.exempt ? '0' : '2') : null;
        employer.icbf = exemptKnown ? apply(values.icbf, con.exempt ? '0' : '3') : null;
    }
    if (Object.values(values).some(v => v === null) || Object.values(employer).some(v => v === null) || health === null || pensionRegular === null || solidarity === null)
        blockers.push('CONTRIBUTION_COMPONENTS_UNKNOWN');
    let retention: bigint | null = null;
    const rt = c.retention;
    if (!rt.review || rt.mode === 'unknown')
        blockers.push('RETENTION_DEPURATION_REVIEW_REQUIRED');
    else if (rt.mode === 'reviewed_amount' && rt.amount !== null)
        retention = money(rt.amount);
    else if (rt.mode === 'table383' && rt.base !== null && rt.uvt !== null && rt.year === Number(input.to.slice(0, 4)))
        retention = money(retention383(rt.base, rt.uvt, rt.year!).amount);
    else
        blockers.push('RETENTION_INPUT_REQUIRED');
    const d = c.benefit_service_days;
    const provisions: Record<string, string | null> = { provision_prima: null, provision_cesantias: null, provision_interest: null, provision_vacations: null };
    if (d === null)
        blockers.push('BENEFIT_SERVICE_DAYS_REVIEW_REQUIRED');
    else {
        if (d > totalDays || f.year_service_days < d)
            throw Error('NOM003_BENEFIT_DAYS_INVALID');
        const interest = rounded(money(f.year_cesantias_balance) * BigInt(f.year_service_days) * 12n, 36000n) - money(f.interest_already_accrued);
        if (interest < 0n)
            blockers.push('INTEREST_NEGATIVE_ADJUSTMENT_REVIEW_REQUIRED');
        provisions.provision_prima = decimal(rounded(money(f.benefit_base) * BigInt(d), 360n));
        provisions.provision_cesantias = decimal(rounded(money(f.benefit_base) * BigInt(d), 360n));
        provisions.provision_vacations = decimal(rounded(money(f.vacation_base) * BigInt(d), 720n));
        provisions.provision_interest = interest < 0n ? null : decimal(interest);
    }
    const pension = pensionRegular !== null && solidarity !== null ? pensionRegular + solidarity : null;
    const deductions = health !== null && pension !== null && retention !== null ? health + pension + retention + otherDeductions : null;
    let net = earnings !== null && transport !== null && deductions !== null ? earnings + transport - deductions : null;
    if (net !== null && net < 0n) {
        blockers.push('NEGATIVE_NET_REVIEW_REQUIRED');
        net = null;
    }
    if (net === null)
        blockers.push('NET_UNKNOWN');
    const format = (v: bigint | null) => v === null ? null : decimal(v);
    return { version: 'nom003-v3', ruleset: RULESET, policy_version: p.version, simulated: true, certified: false, period: { from: input.from, to: input.to }, days: totalDays, salary: decimal(salaryPaid), earnings: format(earnings), transport: format(transport), health: format(health), pension: format(pension), pension_regular: format(pensionRegular), solidarity: format(solidarity), retention: format(retention), other_deductions: decimal(otherDeductions), deductions: format(deductions), net: format(net), employer, provisions, lines, reviewed_facts: f, IBCs: ibc, vacation_consumed_days: decimal(vacationUsed), vacation_usage_events: vacationEvents, vacation_compensation: format(vacationComp), sources: p.sources, approval_blockers: [...new Set(blockers)], approval_ready: blockers.length === 0, execution_enabled: false, limitations: ['Candidate ordinary-regime simulation, not legal certification or real bank payment.', 'IBC, eligibility, bases and pension-transition selection require explicit specialist review; unknown values remain null.', 'PILA operator layout/rounding and fiscal transmission remain disabled.'] };
}
