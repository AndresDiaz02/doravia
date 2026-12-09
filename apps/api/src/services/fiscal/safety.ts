import{executionEnvironment,boundStaging}from'../../runtime/config.js';
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import type { FinancialTx } from '../financial-operation.service.js';
export function syntheticFiscalDatabase() {
    if(executionEnvironment()==='staging')return boundStaging();
    if(process.env.DORAVIA_ENV==='production')return false;
    try {
        const u = new URL(process.env.DATABASE_URL ?? '');
        return ['127.0.0.1', '[::1]'].includes(u.hostname) && u.pathname.startsWith('/doravia_test_');
    }
    catch {
        return false;
    }
}
export function requireSyntheticFiscal() {
    if(executionEnvironment()==='staging'){boundStaging();return;}
    if (!syntheticFiscalDatabase() || process.env.FE001_ALLOW_SYNTHETIC !== 'true')
        throw Error('FE002_PROVIDER_CONTRACT_REQUIRED');
}
export async function requireFiscalMode(tx: FinancialTx, tenant: string) {
    const [s] = await tx.execute(sql `SELECT * FROM fe001_settings WHERE tenant_id=${tenant}::uuid FOR SHARE`);
    if (!s || !s.enabled || !s.simulated || s.provider !== 'simulated')
        throw Error('FE002_PROVIDER_CONTRACT_REQUIRED');
    requireSyntheticFiscal();
    return s;
}
/** Old mocked integration tests remain explicit; this is impossible on remote DBs.
 * No historic client exception may turn on live provider calls. */
export async function allowLegacyFiscalFixture(tenant: string) {
    if(executionEnvironment()==='staging')return false;
    if (!syntheticFiscalDatabase())
        return false;
    const rows = await db.execute(sql `SELECT tenant_id FROM fin002_legacy_compat WHERE tenant_id=${tenant}::uuid AND enabled AND length(trim(evidence))>0`);
    const managed = await db.execute(sql `SELECT id FROM fe001_scopes WHERE tenant_id=${tenant}::uuid LIMIT 1`);
    return rows.length > 0 && managed.length === 0;
}
