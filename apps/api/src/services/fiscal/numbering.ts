import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import type { FiscalKind } from '@workspace/shared';
import type { FinancialTx } from '../financial-operation.service.js';
import { payloadHash } from './persistence.js';
import { requireFiscalMode } from './safety.js';
function sourceTerms(r: Record<string, unknown>) { return { id: r.id, tenant_id: r.tenant_id, numero_resolucion: r.numero_resolucion, prefijo: r.prefijo, consecutivo_desde: r.consecutivo_desde, consecutivo_hasta: r.consecutivo_hasta, fecha_desde: r.fecha_desde, fecha_hasta: r.fecha_hasta }; }
/** Initial next value is explicit because historical docs disagree on current vs next.
 * No endpoint automatically approves/rebinds a numbering scope. */
export async function bindFiscalScope(tenant: string, kind: FiscalKind, resolution: string, next: number, evidence: string) {
    return db.transaction(async (tx) => {
        await requireFiscalMode(tx, tenant);
        const [r] = await tx.execute(sql `SELECT * FROM resoluciones_dian WHERE id=${resolution}::uuid AND tenant_id=${tenant}::uuid FOR UPDATE`);
        if (!r || !r.activa || !evidence.trim() || !Number.isSafeInteger(next) || next < Number(r.consecutivo_desde) || next > Number(r.consecutivo_hasta))
            throw Error('RESOLUTION_BINDING_REVIEW_REQUIRED');
        const [max] = await tx.execute(sql `SELECT coalesce(max(consecutivo),0)::int n FROM facturas WHERE tenant_id=${tenant}::uuid AND resolucion_id=${resolution}::uuid AND prefijo=${String(r.prefijo)}`);
        if (kind === 'factura_electronica' && next <= Number(max.n))
            throw Error('NUMBER_ALREADY_USED');
        const [scope] = await tx.execute(sql `INSERT INTO fe001_scopes(tenant_id,kind,source_resolution_id,source_digest,prefix,range_from,range_to,valid_from,valid_to,next_number,evidence,simulated) VALUES(${tenant}::uuid,${kind},${resolution}::uuid,${payloadHash(sourceTerms(r))},${String(r.prefijo)},${Number(r.consecutivo_desde)},${Number(r.consecutivo_hasta)},${String(r.fecha_desde)}::date,${String(r.fecha_hasta)}::date,${next},${evidence},true) RETURNING *`);
        return scope;
    });
}
export async function reserveFiscalNumber(tx: FinancialTx, tenant: string, kind: FiscalKind, id: string, date: string) {
    const [s] = await tx.execute(sql `SELECT * FROM fe001_scopes WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid AND kind=${kind} FOR UPDATE`);
    if (!s)
        throw Error('RESOLUTION_NOT_OWNED');
    const [r] = await tx.execute(sql `SELECT * FROM resoluciones_dian WHERE id=${String(s.source_resolution_id)}::uuid AND tenant_id=${tenant}::uuid FOR SHARE`);
    if (!r || !r.activa || payloadHash(sourceTerms(r)) !== s.source_digest || date < String(s.valid_from) || date > String(s.valid_to) || Number(s.next_number) > Number(s.range_to))
        throw Error('RESOLUTION_EXPIRED_CHANGED_OR_EXHAUSTED');
    const n = Number(s.next_number);
    await tx.execute(sql `UPDATE fe001_scopes SET next_number=next_number+1 WHERE id=${id}::uuid AND tenant_id=${tenant}::uuid`);
    return { scope: s, number: n };
}
