import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
/** Accounting-independent resource reservations. Legacy fiscal/IA counters remain
 * authoritative until FE/AI migrations explicitly adopt these ledgers. No HTTP. */
export async function reserveCommercialUsage(tenant: string, resource: string, period: string, key: string, operation: string) {
    return db.transaction(async (tx) => {
        const [account] = await tx.execute(sql `SELECT * FROM commercial_resource_accounts WHERE tenant_id=${tenant}::uuid AND resource=${resource} AND period_key=${period} FOR UPDATE`);
        if (!account || new Date(account.starts_at as string) > new Date() || new Date(account.expires_at as string) <= new Date())
            throw Error('Presupuesto no configurado o vencido');
        const weight = (account.config as any)?.operations?.[operation];
        if (!weight || !Number.isSafeInteger(weight.units) || weight.units <= 0 || !Number.isSafeInteger(weight.cost_minor) || weight.cost_minor < 0)
            throw Error('Costo/peso desconocido');
        const [old] = await tx.execute(sql `SELECT * FROM commercial_usage WHERE tenant_id=${tenant}::uuid AND resource=${resource} AND period_key=${period} AND operation_key=${key}`);
        if (old) {
            if (old.operation_type !== operation)
                throw Error('Clave usada para otra operación');
            return old;
        }
        if (account.budget_minor === null)
            throw Error('Presupuesto monetario desconocido');
        if (BigInt(String(account.reserved)) + BigInt(String(account.consumed)) + BigInt(weight.units) > BigInt(String(account.hard_limit)) || BigInt(String(account.spent_minor)) + BigInt(weight.cost_minor) > BigInt(String(account.budget_minor)))
            throw Error('Cupo agotado');
        await tx.execute(sql `UPDATE commercial_resource_accounts SET reserved=reserved+${weight.units},spent_minor=spent_minor+${weight.cost_minor} WHERE tenant_id=${tenant}::uuid AND resource=${resource} AND period_key=${period}`);
        const [entry] = await tx.execute(sql `INSERT INTO commercial_usage(tenant_id,resource,period_key,operation_key,operation_type,units,cost_minor,state) VALUES(${tenant}::uuid,${resource},${period},${key},${operation},${weight.units},${weight.cost_minor},'reserved') RETURNING *`);
        await tx.execute(sql `INSERT INTO commercial_usage_events(tenant_id,resource,period_key,operation_key,state) VALUES(${tenant}::uuid,${resource},${period},${key},'reserved')`);
        return entry;
    });
}
export async function transitionCommercialUsage(tenant: string, resource: string, period: string, key: string, target: 'sent' | 'accepted' | 'rejected' | 'annulled') {
    return db.transaction(async (tx) => {
        await tx.execute(sql `SELECT 1 FROM commercial_resource_accounts WHERE tenant_id=${tenant}::uuid AND resource=${resource} AND period_key=${period} FOR UPDATE`);
        const [entry] = await tx.execute(sql `SELECT * FROM commercial_usage WHERE tenant_id=${tenant}::uuid AND resource=${resource} AND period_key=${period} AND operation_key=${key} FOR UPDATE`);
        if (!entry)
            throw Error('Reserva no encontrada');
        if (entry.state === target)
            return entry;
        const allowed: Record<string, string[]> = { reserved: ['sent', 'accepted', 'rejected'], sent: ['accepted', 'rejected'], accepted: ['annulled'] };
        if (!allowed[String(entry.state)]?.includes(target))
            throw Error('Transición no válida');
        if (target === 'accepted')
            await tx.execute(sql `UPDATE commercial_resource_accounts SET reserved=reserved-${entry.units},consumed=consumed+${entry.units} WHERE tenant_id=${tenant}::uuid AND resource=${resource} AND period_key=${period}`);
        if (target === 'rejected') {
            if (entry.state === 'reserved')
                await tx.execute(sql `UPDATE commercial_resource_accounts SET reserved=reserved-${entry.units},spent_minor=spent_minor-${entry.cost_minor} WHERE tenant_id=${tenant}::uuid AND resource=${resource} AND period_key=${period}`);
            else
                await tx.execute(sql `UPDATE commercial_resource_accounts SET reserved=reserved-${entry.units},consumed=consumed+${entry.units} WHERE tenant_id=${tenant}::uuid AND resource=${resource} AND period_key=${period}`);
        }
        // Annulment never refunds accepted consumption automatically: provider cost may remain.
        const [updated] = await tx.execute(sql `UPDATE commercial_usage SET state=${target} WHERE tenant_id=${tenant}::uuid AND resource=${resource} AND period_key=${period} AND operation_key=${key} RETURNING *`);
        await tx.execute(sql `INSERT INTO commercial_usage_events(tenant_id,resource,period_key,operation_key,state) VALUES(${tenant}::uuid,${resource},${period},${key},${target})`);
        return updated;
    });
}
