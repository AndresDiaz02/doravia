import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { mutate, payrollAccess } from '../service.js';
import type { FinancialTx } from '../../financial-operation.service.js';
import { encrypt, decrypt, decryptEncrypted } from '../../encryption.js';
import { payloadHash } from '../../fiscal/persistence.js';
import { exactObject } from '../../ai/contracts.js';
import { validateFacts, periodWindow, type ReviewedPeriod } from '../reviewed-calculation.js';
import { validateContext, type CandidateContext } from './calculation.js';
import { validatePolicy, type PayrollPolicy } from '../calculation.js';
import { reviewed, integer } from './rules.js';
export type Adjustment = {
    novelty_id: string;
    replacement: null | {
        kind: string;
        date: string;
        amount: string | null;
        hours: string | null;
        reference: string;
    };
};
export type RevisionDefinition = {
    version: 'nom003-v3';
    policy_override?: PayrollPolicy | null;
    configuration: ReviewedPeriod;
    contexts: Record<string, CandidateContext>;
    adjustments: Adjustment[];
    reason: string;
};
export async function latestRevision(tx: FinancialTx, t: string, p: string) { const [r] = await tx.execute(sql `SELECT id,revision,definition_encrypted FROM nom003_period_revisions WHERE tenant_id=${t}::uuid AND period_id=${p}::uuid ORDER BY revision DESC LIMIT 1`); return r ? { id: String(r.id), number: Number(r.revision), definition: JSON.parse(decryptEncrypted(String(r.definition_encrypted))) as RevisionDefinition } : null; }
export async function createRevision(t: string, u: string, period: string, body: RevisionDefinition & {
    expected_revision: number;
    expected_run_id: string | null;
    expected_hash: string | null;
}, key: string) {
    exactObject(body, ['version', 'configuration', 'contexts', 'adjustments', 'reason', 'expected_revision', 'expected_run_id', 'expected_hash', 'policy_override']);
    if (body.policy_override)
        validatePolicy(body.policy_override);
    if (body.version !== 'nom003-v3')
        throw Error('NOM003_VERSION_REQUIRED');
    reviewed(body.reason);
    integer(body.expected_revision, 0, 1000);
    exactObject(body.configuration, ['version', 'from', 'to', 'cycle', 'review', 'employees']);
    if (body.configuration.version !== 'nom002-v2')
        throw Error('NOM003_BASE_CONFIGURATION_REQUIRED');
    reviewed(body.configuration.review);
    if (!body.contexts || typeof body.contexts !== 'object' || Array.isArray(body.contexts) || !body.configuration.employees || Array.isArray(body.configuration.employees) || Object.keys(body.configuration.employees).length < 1 || Object.keys(body.configuration.employees).length > 100 || !Array.isArray(body.adjustments) || body.adjustments.length > 100)
        throw Error('NOM003_REVISION_LIMIT');
    for (const id of Object.keys(body.contexts))
        if (!(id in body.configuration.employees))
            throw Error('NOM003_CONTEXT_EMPLOYEE_INVALID');
    return mutate(t, u, 'nom003-revision', key, { period, body }, async (tx) => {
        const [p] = await tx.execute(sql `SELECT * FROM nominas_periodo WHERE tenant_id=${t}::uuid AND id=${period}::uuid FOR UPDATE`);
        if (!p)
            throw Error('PAYROLL_PERIOD_NOT_OWNED');
        const current = await latestRevision(tx, t, period);
        const [original] = await tx.execute(sql `SELECT period_id FROM nom002_period_config WHERE tenant_id=${t}::uuid AND period_id=${period}::uuid`);
        const actual = current?.number ?? (original ? 1 : 0);
        if (body.expected_revision !== actual)
            throw Error('NOM003_REVISION_STALE');
        const [last] = await tx.execute(sql `SELECT id,state,input_hash FROM nom001_runs WHERE tenant_id=${t}::uuid AND period_id=${period}::uuid ORDER BY version DESC LIMIT 1 FOR UPDATE`);
        if (last ? (body.expected_run_id !== last.id || body.expected_hash !== last.input_hash) : (body.expected_run_id !== null || body.expected_hash !== null))
            throw Error('NOM003_REVIEWED_RUN_STALE');
        const posted = await tx.execute(sql `SELECT id FROM nom001_runs WHERE tenant_id=${t}::uuid AND period_id=${period}::uuid AND state='posted' FOR UPDATE`);
        if (posted.length)
            throw Error('NOM003_REVERSE_POSTING_FIRST');
        const fiscal = await tx.execute(sql `SELECT f.id FROM fe001_documents f JOIN nominas_detalle d ON d.id=f.business_id WHERE f.tenant_id=${t}::uuid AND d.nomina_periodo_id=${period}::uuid AND f.state<>'cancelled_before_send' LIMIT 1`);
        if (fiscal.length)
            throw Error('NOM003_FISCAL_CORRECTION_POLICY_REQUIRED');
        const w = periodWindow(Number(p.ano), Number(p.mes), body.configuration.cycle);
        const cycle = body.configuration.cycle === 'monthly' ? null : body.configuration.cycle === 'first' ? 1 : 2;
        if (cycle !== p.quincena || w.from !== body.configuration.from || w.to !== body.configuration.to)
            throw Error('NOM003_WINDOW_IMMUTABLE');
        for (const [id, f] of Object.entries(body.configuration.employees)) {
            if (!/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(id))
                throw Error('NOM003_EMPLOYEE_INVALID');
            validateFacts(f, w.maximum_paid_days);
            const [e] = await tx.execute(sql `SELECT id FROM empleados WHERE tenant_id=${t}::uuid AND id=${id}::uuid FOR SHARE`);
            if (!e)
                throw Error('PAYROLL_EMPLOYEE_NOT_OWNED');
            if (!body.contexts[id])
                throw Error('NOM003_EMPLOYEE_CONTEXT_REQUIRED');
            validateContext(body.contexts[id]);
        }
        const seen = new Set<string>();
        for (const a of body.adjustments) {
            exactObject(a, ['novelty_id', 'replacement']);
            if (seen.has(a.novelty_id))
                throw Error('NOM003_DUPLICATE_ADJUSTMENT');
            seen.add(a.novelty_id);
            const [n] = await tx.execute(sql `SELECT id FROM nom001_novelties WHERE tenant_id=${t}::uuid AND period_id=${period}::uuid AND id=${a.novelty_id}::uuid FOR SHARE`);
            if (!n)
                throw Error('NOM003_NOVELTY_NOT_OWNED');
            if (a.replacement !== null)
                exactObject(a.replacement, ['kind', 'date', 'amount', 'hours', 'reference']);
        }
        const revision = Math.max(2, actual + 1), definition: RevisionDefinition = { version: 'nom003-v3', ...(body.policy_override ? { policy_override: body.policy_override } : {}), configuration: body.configuration, contexts: body.contexts, adjustments: body.adjustments, reason: body.reason };
        const [r] = await tx.execute(sql `INSERT INTO nom003_period_revisions(tenant_id,period_id,revision,definition_encrypted,actor_id) VALUES(${t}::uuid,${period}::uuid,${revision},${encrypt(JSON.stringify(definition))},${u}::uuid) RETURNING id`);
        if (last)
            await tx.execute(sql `INSERT INTO nom003_supersessions(tenant_id,run_id,revision_id,actor_id) VALUES(${t}::uuid,${String(last.id)}::uuid,${String(r.id)}::uuid,${u}::uuid) ON CONFLICT(run_id) DO NOTHING`);
        await tx.execute(sql `UPDATE nominas_periodo SET estado='borrador',asiento_id=NULL,updated_at=now() WHERE tenant_id=${t}::uuid AND id=${period}::uuid`);
        await tx.execute(sql `INSERT INTO nom001_events(tenant_id,actor_id,subject_id,event) VALUES(${t}::uuid,${u}::uuid,${String(r.id)}::uuid,'nom003_revision_created_no_auto_calculation')`);
        return { id: String(r.id), period_id: period, revision, calculated_automatically: false };
    });
}
export function effectiveNovelties(novelties: any[], revision: RevisionDefinition) { const edits = new Map(revision.adjustments.map(a => [a.novelty_id, a.replacement])); return novelties.flatMap(n => { if (!edits.has(String(n.id)))
    return [n]; const value = edits.get(String(n.id)); return value === null ? [] : [{ ...n, kind: value!.kind, date: value!.date, amount: value!.amount, hours: value!.hours, reference: value!.reference }]; }); }
export async function knownVacationUsage(tx: FinancialTx, t: string, period: string, definition: RevisionDefinition) { const result: Record<string, string> = {}; const rows = await tx.execute(sql `SELECT c.employee_id,c.result_encrypted,np.ano,np.mes FROM nom003_run_context x JOIN nom001_runs r ON r.id=x.run_id AND r.tenant_id=x.tenant_id JOIN nom001_calculations c ON c.run_id=r.id AND c.tenant_id=r.tenant_id JOIN nominas_periodo np ON np.id=r.period_id AND np.tenant_id=r.tenant_id WHERE r.tenant_id=${t}::uuid AND r.state='posted' AND r.period_id<>${period}::uuid ORDER BY r.created_at LIMIT 5001`); if (rows.length > 5000)
    throw Error('NOM003_VACATION_HISTORY_LIMIT'); const { money } = await import('../calculation.js'), { decimal } = await import('../../../lib/valuation-decimal.js'); for (const [id, c] of Object.entries(definition.contexts)) {
    let total = 0n;
    for (const row of rows) {
        if (row.employee_id === id && c.vacation.baseline_from) {
            const calculation = JSON.parse(decryptEncrypted(String(row.result_encrypted)));
            if (!Array.isArray(calculation.vacation_usage_events))
                throw Error('NOM003_VACATION_HISTORY_AMBIGUOUS');
            for (const event of calculation.vacation_usage_events) {
                if (event.date >= c.vacation.baseline_from)
                    total += money(event.days);
            }
        }
    }
    result[id] = decimal(total);
} return result; }
export async function revisionStatus(t: string, u: string, period: string) { return db.transaction(async (tx) => { await payrollAccess(tx, t, u); const [p] = await tx.execute(sql `SELECT id FROM nominas_periodo WHERE tenant_id=${t}::uuid AND id=${period}::uuid`); if (!p)
    throw Error('PAYROLL_PERIOD_NOT_OWNED'); const r = await latestRevision(tx, t, period); const [base] = await tx.execute(sql `SELECT definition_encrypted FROM nom002_period_config WHERE tenant_id=${t}::uuid AND period_id=${period}::uuid`); const [last] = await tx.execute(sql `SELECT id,input_hash,state FROM nom001_runs WHERE tenant_id=${t}::uuid AND period_id=${period}::uuid ORDER BY version DESC LIMIT 1`); return { period_id: period, current_revision: r?.number ?? (base ? 1 : 0), definition: r?.definition ?? null, base_configuration: base ? JSON.parse(decrypt(String(base.definition_encrypted))) : null, latest_run: last ?? null, simulated: true, commercial_enabled: false }; }); }
