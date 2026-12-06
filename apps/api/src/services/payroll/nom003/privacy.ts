import { createHmac } from 'node:crypto';
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { mutate, payrollAccess, readPayroll } from '../service.js';
import { encrypt, decryptEncrypted } from '../../encryption.js';
import { reviewed } from './rules.js';
/** Prospective shadow candidate only. Numeric legacy columns are not rewritten or declared protected. */
export async function salaryProtectionCandidate(t: string, u: string, employee: string, reason: string, key: string) {
    reviewed(reason);
    return mutate(t, u, 'nom003-salary-protection', key, { employee, reason }, async (tx) => {
        const [e] = await tx.execute(sql `SELECT id,salario_base FROM empleados WHERE tenant_id=${t}::uuid AND id=${employee}::uuid FOR SHARE`);
        if (!e)
            throw Error('PAYROLL_EMPLOYEE_NOT_OWNED');
        const secret = process.env.ENCRYPTION_KEY;
        if (!secret)
            throw Error('NOM003_ENCRYPTION_CONFIGURATION_REQUIRED');
        const source = JSON.stringify({ tenant: t, employee, salary: String(e.salario_base) });
        const hash = createHmac('sha256', secret).update('nom003-shadow\0' + source).digest('hex');
        const encrypted = encrypt(source);
        if (decryptEncrypted(encrypted) !== source)
            throw Error('NOM003_CIPHER_ROUNDTRIP_REQUIRED');
        const [existing] = await tx.execute(sql `SELECT id FROM nom003_salary_protection_candidates WHERE tenant_id=${t}::uuid AND employee_id=${employee}::uuid AND source_hmac=${hash}`);
        if (existing)
            return { id: String(existing.id), legacy_rewritten: false, transition_enabled: false, simulated: true };
        const [r] = await tx.execute(sql `INSERT INTO nom003_salary_protection_candidates(tenant_id,employee_id,source_hmac,payload_encrypted,actor_id) VALUES(${t}::uuid,${employee}::uuid,${hash},${encrypted},${u}::uuid) RETURNING id`);
        return { id: String(r.id), legacy_rewritten: false, transition_enabled: false, simulated: true };
    });
}
export async function salaryPrivacyStatus(t: string, u: string) {
    return db.transaction(async (tx) => {
        await payrollAccess(tx, t, u);
        const [e] = await tx.execute(sql `SELECT count(*)::int n FROM empleados WHERE tenant_id=${t}::uuid`);
        const [c] = await tx.execute(sql `SELECT count(*)::int n FROM nom003_salary_protection_candidates WHERE tenant_id=${t}::uuid`);
        return { legacy_numeric_employee_records: Number(e.n), encrypted_shadow_candidates: Number(c.n), salary_values_exposed: false, master_salary_encrypted: false, transition_enabled: false, limitations: ['Legacy salary/contract/detail numeric columns still require database access controls and approved staged migration.', 'Encrypted immutable snapshots do not encrypt legacy master columns.', 'No key rotation, historical rewrite or retention decision is performed.'] };
    });
}
export async function payrollInterchangeDraft(t: string, u: string, run: string) {
    const data = await readPayroll(t, u, run);
    return {
        version: 'nom003-interchange-draft-v1', run_id: run, simulated: true, transmission_enabled: false, PILA_ready: false, fiscal_adjustment_ready: false,
        employees: data.results.map(r => ({ employee_id: r.employee_id, IBCs: r.calculation.IBCs ?? null, health: r.calculation.health, pension: r.calculation.pension, solidarity: r.calculation.solidarity ?? null, operator_code: null, contributor_type: null, novelty_codes: null, rounding_policy: null })),
        blockers: ['PILA_OPERATOR_LAYOUT_AND_CODES_REVIEW_REQUIRED', 'PILA_MONTHLY_RECONCILIATION_REQUIRED', 'FISCAL_SOURCE_AND_ADJUSTMENT_CONTRACT_REVIEW_REQUIRED'],
        limitations: ['Internal reviewed draft, not a valid PILA file or DIAN document. No transmission, bank payment or fiscal acceptance.']
    };
}
