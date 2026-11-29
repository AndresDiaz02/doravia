import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { positiveInt } from './contracts.js';
import { requireSyntheticAI } from './registry.js';
/** Prepared grant mechanism on COM002. No public purchase/price/activation endpoint. */
export async function grantAICredits(tenant: string, period: string, source: string, kind: 'included' | 'promotional' | 'purchased', units: number, expires: string) {
    requireSyntheticAI();
    positiveInt(units);
    if (!source || source.length > 100)
        throw Error('AI_GRANT_SOURCE_REQUIRED');
    if (kind === 'purchased')
        throw Error('AI_CREDIT_PACK_COMMERCIAL_BLOCKED');
    return db.transaction(async (tx) => {
        await tx.execute(sql `SELECT id FROM ai001_control WHERE id=1 FOR UPDATE`);
        const [a] = await tx.execute(sql `SELECT * FROM commercial_resource_accounts WHERE tenant_id=${tenant}::uuid AND resource='ai_credits' AND period_key=${period} FOR UPDATE`);
        if (!a || (a.config as any).ai001_reviewed !== true || new Date(expires).getTime() !== new Date(String(a.expires_at)).getTime() || new Date(expires) <= new Date())
            throw Error('AI_GRANT_PERIOD_REVIEW_REQUIRED');
        const [old] = await tx.execute(sql `SELECT * FROM commercial_resource_grants WHERE tenant_id=${tenant}::uuid AND resource='ai_credits' AND period_key=${period} AND source_key=${source}`);
        if (old) {
            if (Number(old.units) !== units || old.kind !== kind)
                throw Error('AI_GRANT_IDENTITY_CONFLICT');
            return old;
        }
        const [g] = await tx.execute(sql `INSERT INTO commercial_resource_grants(tenant_id,resource,period_key,source_key,kind,units,expires_at,terms) VALUES(${tenant}::uuid,'ai_credits',${period},${source},${kind},${units},${expires}::timestamptz,'{"simulated":true,"commercial_quantity_approved":false}'::jsonb) RETURNING *`);
        await tx.execute(sql `UPDATE commercial_resource_accounts SET hard_limit=hard_limit+${units} WHERE tenant_id=${tenant}::uuid AND resource='ai_credits' AND period_key=${period}`);
        return g;
    });
}
