import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { mutate, payrollAccess, readPayroll } from '../service.js';
import { postFinancialEntry } from '../../financial-entry.service.js';
import { payloadHash } from '../../fiscal/persistence.js';
import { encrypt } from '../../encryption.js';
import { validFinancialDate } from '../../financial-reports.service.js';
import { exactObject } from '../../ai/contracts.js';
import { reviewed } from './rules.js';
export async function reverseSimulatedPayment(t: string, u: string, payment: string, body: {
    date: string;
    reason: string;
}, key: string) {
    exactObject(body, ['date', 'reason']);
    validFinancialDate(body.date);
    reviewed(body.reason);
    return mutate(t, u, 'nom003-payment-reverse', key, { payment, body }, async (tx) => {
        const hash = payloadHash(body);
        const [old] = await tx.execute(sql `SELECT payment_id,journal_id,request_hash FROM nom003_payment_reversals WHERE tenant_id=${t}::uuid AND payment_id=${payment}::uuid`);
        if (old) {
            if (old.request_hash !== hash)
                throw Error('NOM003_REVERSAL_CONTENT_CONFLICT');
            return { id: String(old.payment_id), journal_id: old.journal_id as string | null, simulated: true };
        }
        const [p] = await tx.execute(sql `SELECT p.*,r.state FROM nom001_payments p JOIN nom001_runs r ON r.id=p.run_id AND r.tenant_id=p.tenant_id WHERE p.tenant_id=${t}::uuid AND p.id=${payment}::uuid AND p.simulated=true FOR UPDATE OF p,r`);
        if (!p || p.state !== 'posted')
            throw Error('NOM003_POSTED_PAYMENT_NOT_OWNED');
        const [link] = await tx.execute(sql `SELECT journal_id FROM nom002_payment_postings WHERE tenant_id=${t}::uuid AND payment_id=${payment}::uuid`);
        let journal: string | null = null;
        if (link) {
            const original = String(link.journal_id);
            const lines = await tx.execute(sql `SELECT l.cuenta_id,l.debito,l.credito FROM asientos_contables a JOIN lineas_asiento l ON l.asiento_id=a.id WHERE a.tenant_id=${t}::uuid AND a.id=${original}::uuid AND a.source_type='pago_nomina' AND a.referencia_id=${payment}::uuid`);
            if (lines.length < 2)
                throw Error('NOM003_PAYMENT_JOURNAL_REQUIRED');
            journal = await postFinancialEntry(tx, t, 'reversion', original, body.date, 'NOM003 reversión de pago SIMULADO; sin banco', lines.map(l => ({ account_id: String(l.cuenta_id), debit: String(l.credito), credit: String(l.debito) })));
        }
        await tx.execute(sql `INSERT INTO nom003_payment_reversals(tenant_id,payment_id,journal_id,request_hash,reason_encrypted,actor_id) VALUES(${t}::uuid,${payment}::uuid,${journal}::uuid,${hash},${encrypt(body.reason)},${u}::uuid)`);
        await tx.execute(sql `INSERT INTO nom001_events(tenant_id,actor_id,subject_id,event) VALUES(${t}::uuid,${u}::uuid,${payment}::uuid,'nom003_simulated_payment_reversed')`);
        return { id: payment, journal_id: journal, simulated: true, real_bank_reversal: false };
    });
}
export async function reconciliationMonth(t: string, u: string, year: number, month: number) {
    if (!Number.isInteger(year) || year < 2023 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12)
        throw Error('NOM003_MONTH_INVALID');
    const periods = await db.transaction(async (tx) => { await payrollAccess(tx, t, u); return tx.execute(sql `SELECT p.id,p.quincena,r.id run_id,r.state,r.version FROM nominas_periodo p LEFT JOIN LATERAL(SELECT id,state,version FROM nom001_runs WHERE tenant_id=p.tenant_id AND period_id=p.id ORDER BY version DESC LIMIT 1)r ON true WHERE p.tenant_id=${t}::uuid AND p.ano=${year} AND p.mes=${month} ORDER BY p.quincena NULLS FIRST`); });
    const selected = [];
    for (const p of periods) {
        if (p.run_id) {
            const data = await readPayroll(t, u, String(p.run_id));
            selected.push({ period_id: p.id, cycle: p.quincena === null ? 'monthly' : p.quincena === 1 ? 'first' : 'second', run_id: p.run_id, state: p.state, superseded: data.superseded, results: data.results });
        }
    }
    const { money } = await import('../calculation.js'), { decimal } = await import('../../../lib/valuation-decimal.js');
    const values = ['earnings', 'transport', 'health', 'pension', 'retention', 'deductions', 'net'] as const;
    const sums: any = Object.fromEntries(values.map(k => [k, 0n]));
    let complete = selected.length > 0;
    for (const p of selected) {
        if (!['approved', 'posted'].includes(String(p.state)) || p.superseded)
            complete = false;
        for (const r of p.results)
            for (const k of values) {
                const value = r.calculation[k];
                if (value === null || value === undefined) {
                    sums[k] = null;
                    complete = false;
                }
                else if (sums[k] !== null)
                    sums[k] += money(value);
            }
    }
    const cycles = selected.map(p => p.cycle);
    if (cycles.includes('monthly') && cycles.length > 1 || new Set(cycles).size !== cycles.length)
        throw Error('NOM003_OVERLAPPING_PERIOD_HISTORY');
    if (selected.length === 0)
        for (const k of values)
            sums[k] = null;
    if (!cycles.includes('monthly') && !(cycles.includes('first') && cycles.includes('second')))
        complete = false;
    return { year, month, currency: 'COP', periods: selected.map(({ results, ...p }) => p), totals: Object.fromEntries(values.map(k => [k, sums[k] === null ? null : decimal(sums[k])])), quality: complete ? 'synthetic_reviewed' : 'partial', PILA_ready: false, monthly_adjustment: null, simulated: true, limitations: ['Sums preserve actual recorded rounding; they do not silently re-round or equal a certified monthly PILA.', 'Missing fortnight, draft/unknown components or supersession keep reconciliation partial.', 'Monthly adjustment requires separate reviewed decision; no automatic journal.'] };
}
