import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { applyValuation, valuationPolicy, type ValuationCommand } from './valuation.service.js';
import type { FinancialTx } from './financial-operation.service.js';
export async function valuedDocumentIssue(tx: FinancialTx, tenant: string, type: 'venta_pos' | 'fiado' | 'factura', id: string, warehouse: string, date: string, lines: {
    product_id: string;
    quantity: string;
}[]) {
    const p = await valuationPolicy(tx, tenant);
    if (!p) {
        const legacy = await tx.execute(sql `SELECT tenant_id FROM fin002_legacy_compat WHERE tenant_id=${tenant}::uuid AND enabled=true AND length(trim(evidence))>0`);
        if (!legacy.length)
            throw Error('VALUATION_OPENING_REQUIRED');
        return false;
    }
    await applyValuation(tx, tenant, { kind: 'issue', reference_type: type, reference_id: id, date, lines: lines.map(l => ({ ...l, warehouse_id: warehouse })) });
    return true;
}
export async function reverseValuedSale(tx: FinancialTx, tenant: string, sale: string, date: string) {
    const [op] = await tx.execute(sql `SELECT * FROM fin002_stock_operations WHERE tenant_id=${tenant}::uuid AND reference_type='venta_pos' AND reference_id=${sale}::uuid AND kind='issue'`);
    if (!op)
        return false;
    const events = await tx.execute(sql `SELECT * FROM fin002_stock_events WHERE operation_id=${String(op.id)}::uuid AND tenant_id=${tenant}::uuid ORDER BY id FOR UPDATE`);
    for (const e of events) {
        const returned = await tx.execute(sql `SELECT id FROM fin002_stock_events WHERE tenant_id=${tenant}::uuid AND original_event_id=${String(e.id)}::uuid`);
        if (returned.length)
            throw Error('La salida ya tiene devoluciones físicas; requiere conciliación');
    }
    await applyValuation(tx, tenant, { kind: 'physical_return', date, lines: events.map(e => ({ product_id: String(e.product_id), warehouse_id: String(e.warehouse_id), quantity: String(e.quantity_delta).replace('-', ''), original_event_id: String(e.id) })) });
    return true;
}
