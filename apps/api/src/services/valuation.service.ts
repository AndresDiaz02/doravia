import { db, productos, bodegas, movimientos_inventario, componentes_producto, cuentas_contables } from '@workspace/db';
import { sql, and, eq, inArray } from 'drizzle-orm';
import type { FinancialTx } from './financial-operation.service.js';
import { financialOperation } from './financial-operation.service.js';
import { postFinancialEntry } from './financial-entry.service.js';
import { verificarPeriodoAbierto } from './contabilidad.service.js';
import { scaled, decimal, receiveValue, issueValue, averageCost, rounded } from '../lib/valuation-decimal.js';
export type StockLine = {
    product_id: string;
    warehouse_id: string;
    quantity: string;
    unit_cost?: string;
    original_event_id?: string;
};
export type ValuationCommand = {
    kind: 'receipt' | 'issue' | 'physical_return' | 'transfer' | 'adjustment_gain' | 'adjustment_loss' | 'assembly';
    date: string;
    reference_type?: 'venta_pos' | 'fiado' | 'factura';
    reference_id?: string;
    lines: StockLine[];
    destination_warehouse_id?: string;
    evidence?: string;
    output_product_id?: string;
    output_quantity?: string;
    scope?: 'materials_only';
};
export async function valuationPolicy(tx: FinancialTx, tenant: string) { const [p] = await tx.execute(sql `SELECT * FROM fin002_policies WHERE tenant_id=${tenant}::uuid FOR SHARE`); return p; }
function candidateAllowed() {
    try {
        const u = new URL(process.env.DATABASE_URL ?? '');
        return process.env.FIN002_ALLOW_SYNTHETIC_POLICY === 'true' && ['127.0.0.1', 'localhost', '::1'].includes(u.hostname) && u.pathname.startsWith('/doravia_test_');
    }
    catch {
        return false;
    }
}
export async function requireValuationPolicy(tx: FinancialTx, tenant: string) {
    const p = await valuationPolicy(tx, tenant);
    if (!p || p.method !== 'moving_weighted_average_candidate' || p.negative_allowed)
        throw Error('VALUATION_OPENING_REQUIRED');
    if (p.stage !== 'approved' || !p.founder_approval || !p.accountant_approval) {
        if (!(p.stage === 'candidate' && candidateAllowed()))
            throw Error('ACCOUNTING_POLICY_REVIEW_REQUIRED');
    }
    const accounts = await tx.select().from(cuentas_contables).where(inArray(cuentas_contables.id, [String(p.stock_account_id), String(p.cogs_account_id)]));
    if (accounts.length !== 2 || accounts.some(a => !a.activo || (a.tenant_id !== null && a.tenant_id !== tenant)) || accounts.find(a => a.id === p.stock_account_id)?.tipo !== 'activo' || accounts.find(a => a.id === p.cogs_account_id)?.tipo !== 'costo')
        throw Error('Configuración de cuentas de inventario/costo inválida o ajena');
    return p;
}
async function lockProducts(tx: FinancialTx, tenant: string, ids: string[]) {
    for (const id of [...new Set(ids)].sort()) {
        const [p] = await tx.select().from(productos).where(and(eq(productos.id, id), eq(productos.tenant_id, tenant))).for('update');
        if (!p || !p.activo || p.tipo !== 'producto')
            throw Error('Producto físico ajeno o inexistente');
    }
}
async function balance(tx: FinancialTx, tenant: string, product: string, warehouse: string) {
    const [b] = await tx.execute(sql `SELECT * FROM fin002_stock WHERE tenant_id=${tenant}::uuid AND product_id=${product}::uuid AND warehouse_id=${warehouse}::uuid FOR UPDATE`);
    if (!b)
        throw Error('COST_UNKNOWN_OPENING_REQUIRED');
    return b;
}
async function coherent(tx: FinancialTx, tenant: string, product: string) {
    const [r] = await tx.execute(sql `SELECT p.stock_actual::text global,coalesce(sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END),0)::text kardex FROM productos p LEFT JOIN movimientos_inventario m ON m.producto_id=p.id AND m.tenant_id=p.tenant_id WHERE p.id=${product}::uuid AND p.tenant_id=${tenant}::uuid GROUP BY p.id`);
    if (!r || scaled(String(r.global), 4) < 0n || scaled(String(r.global), 4) !== scaled(String(r.kardex), 4))
        throw Error('STOCK_KARDEX_RECONCILIATION_REQUIRED');
}
/** Opening never changes historical stock or infers value from selling prices.
 * Nonzero openings consume a unique explicit balanced protected ledger opening. */
export async function openValuation(tenant: string, input: {
    product_id: string;
    warehouse_id: string;
    quantity: string;
    value_cop: string;
    date: string;
    ledger_entry_id?: string;
    evidence: string;
}, key: string) {
    return financialOperation(tenant, 'fin002.open', key, input, async (tx) => {
        if (!key)
            throw Error('Idempotency-Key requerida');
        const policy = await requireValuationPolicy(tx, tenant);
        await verificarPeriodoAbierto(tenant, input.date, tx);
        await lockProducts(tx, tenant, [input.product_id]);
        const [w] = await tx.select().from(bodegas).where(and(eq(bodegas.id, input.warehouse_id), eq(bodegas.tenant_id, tenant)));
        if (!w || !w.activo)
            throw Error('Bodega ajena o inactiva');
        if (!input.evidence?.trim())
            throw Error('Evidencia de apertura requerida');
        await coherent(tx, tenant, input.product_id);
        const q = scaled(input.quantity, 4), v = scaled(input.value_cop, 2);
        if (q < 0n || v < 0n || (q > 0n && v === 0n) || (q === 0n && v !== 0n))
            throw Error('Apertura sin costo fiable');
        const [k] = await tx.execute(sql `SELECT coalesce(sum(CASE WHEN tipo='salida' THEN -cantidad ELSE cantidad END),0)::text q FROM movimientos_inventario WHERE tenant_id=${tenant}::uuid AND producto_id=${input.product_id}::uuid AND bodega_id=${input.warehouse_id}::uuid`);
        if (scaled(String(k.q), 4) !== q)
            throw Error('Apertura no coincide con kardex');
        if (q === 0n && input.ledger_entry_id) throw Error('Apertura cero sin asiento');
        if (q > 0n) {
            if (!input.ledger_entry_id)
                throw Error('Conciliación contable explícita requerida');
            const [authorized] = await tx.execute(sql`SELECT id FROM asientos_contables
              WHERE tenant_id=${tenant} AND id=${input.ledger_entry_id} AND source_type IS NULL
              AND reverses_id IS NULL AND integrity_version=1 FOR UPDATE`);
            if (!authorized) throw Error('Se requiere un asiento manual revisado de la empresa.');
            const [book] = await tx.execute(sql `SELECT a.id,coalesce(sum(l.debito-l.credito),0)::text value FROM asientos_contables a JOIN lineas_asiento l ON l.asiento_id=a.id WHERE a.id=${input.ledger_entry_id}::uuid AND a.tenant_id=${tenant}::uuid AND a.integrity_version=1 AND NOT EXISTS(SELECT 1 FROM asientos_contables r WHERE r.reverses_id=a.id) AND a.fecha<=${input.date}::date AND l.cuenta_id=${String(policy.stock_account_id)}::uuid GROUP BY a.id`);
            if (!book || scaled(String(book.value), 2) !== v)
                throw Error('Apertura no coincide con asiento de inventario revisado');
        }
        const rows = await tx.execute(sql `INSERT INTO fin002_stock(tenant_id,product_id,warehouse_id,quantity,value_minor,opening_quantity,opening_value_minor,opening_entry_id,opening_evidence,opened_at) VALUES(${tenant}::uuid,${input.product_id}::uuid,${input.warehouse_id}::uuid,${input.quantity},${v.toString()},${input.quantity},${v.toString()},${input.ledger_entry_id ?? null}::uuid,${input.evidence},${input.date}::date) RETURNING *`);
        return rows[0];
    });
}
/** Each command runs in its caller's document transaction; no provider HTTP. */
export async function applyValuation(tx: FinancialTx, tenant: string, command: ValuationCommand) {
    if (!['receipt', 'issue', 'physical_return', 'transfer', 'adjustment_gain', 'adjustment_loss', 'assembly'].includes(command.kind) || !Array.isArray(command.lines) || command.lines.length > 200)
        throw Error('Operación de inventario inválida');
    const policy = await requireValuationPolicy(tx, tenant);
    await verificarPeriodoAbierto(tenant, command.date, tx);
    const permitted = new Set(['kind', 'date', 'reference_type', 'reference_id', 'lines', 'destination_warehouse_id', 'evidence', 'output_product_id', 'output_quantity', 'scope']);
    if (Object.keys(command).some(k => !permitted.has(k)))
        throw Error('Campos ajenos a la valorización física; efecto monetario no autorizado');
    if ((command.reference_id && !command.reference_type) || (command.reference_type && command.kind !== 'issue'))
        throw Error('Referencia tipada no compatible; conciliación de compras pendiente');
    if (command.reference_id)
        await tx.execute(sql `SELECT pg_advisory_xact_lock(hashtext(${'fin002:source:' + tenant + ':' + command.kind + ':' + command.reference_type + ':' + command.reference_id}))`);
    if (command.reference_id) {
        const table = command.reference_type === 'venta_pos' ? 'ventas_pos' : command.reference_type === 'fiado' ? 'fiados' : command.reference_type === 'factura' ? 'facturas' : null;
        if (table) {
            const rows = await tx.execute(sql `SELECT id FROM ${sql.identifier(table)} WHERE id=${command.reference_id}::uuid AND tenant_id=${tenant}::uuid`);
            if (!rows.length)
                throw Error('Documento comercial ajeno');
        }
    }
    if (command.reference_id) {
        const [previous] = await tx.execute(sql `SELECT * FROM fin002_stock_operations WHERE tenant_id=${tenant}::uuid AND kind=${command.kind} AND reference_type=${command.reference_type ?? null} AND reference_id=${command.reference_id}::uuid`);
        if (previous) {
            const { hashIdempotencyPayload } = await import('./idempotency.service.js');
            if (hashIdempotencyPayload(previous.details) !== hashIdempotencyPayload(command))
                throw Error('Documento ya valorizado con otro contenido');
            const events = await tx.execute(sql `SELECT * FROM fin002_stock_events WHERE operation_id=${String(previous.id)}::uuid AND tenant_id=${tenant}::uuid ORDER BY id`);
            return { ...previous, events, cost_cop: decimal(-events.reduce((n, e) => n + BigInt(String(e.value_delta_minor)), 0n)) };
        }
    }
    if (!command.lines.length)
        throw Error('Se requieren líneas');
    if (command.kind === 'issue') {
        const config = command.reference_type === 'venta_pos' ? ['items_venta_pos', 'venta_id'] : command.reference_type === 'fiado' ? ['items_fiado', 'fiado_id'] : command.reference_type === 'factura' ? ['items_factura', 'factura_id'] : null;
        if (!config || !command.reference_id)
            throw Error('Documento de venta verificable requerido');
        const expected = await tx.execute(sql `SELECT i.producto_id, sum(i.cantidad)::text quantity FROM ${sql.identifier(config[0])} i JOIN productos p ON p.id=i.producto_id WHERE ${sql.identifier(config[1])}=${command.reference_id}::uuid AND p.tenant_id=${tenant}::uuid AND p.tipo='producto' GROUP BY i.producto_id`);
        const requested = new Map<string, bigint>();
        for (const line of command.lines)
            requested.set(line.product_id, (requested.get(line.product_id) ?? 0n) + scaled(line.quantity, 4));
        if (expected.length !== requested.size || expected.some(r => requested.get(String(r.producto_id)) !== scaled(String(r.quantity), 4)))
            throw Error('Cantidades no corresponden al documento');
    }
    await lockProducts(tx, tenant, [...command.lines.map(l => l.product_id), ...(command.output_product_id ? [command.output_product_id] : [])]);
    if (command.kind === 'assembly') {
        if (command.scope !== 'materials_only' || !policy.assembly_materials_only || !command.output_product_id || !command.output_quantity)
            throw Error('ASSEMBLY_POLICY_REVIEW_REQUIRED');
        if (command.lines.some(l => l.product_id === command.output_product_id || l.warehouse_id !== command.lines[0].warehouse_id))
            throw Error('Ensamble circular o entre bodegas no permitido');
        const recipe = await tx.select().from(componentes_producto).where(and(eq(componentes_producto.tenant_id, tenant), eq(componentes_producto.producto_id, command.output_product_id))).for('share');
        const requested = new Map<string, bigint>();
        for (const l of command.lines)
            requested.set(l.product_id, (requested.get(l.product_id) ?? 0n) + scaled(l.quantity, 4));
        if (!recipe.length || recipe.length !== requested.size || recipe.some(c => { const numerator = scaled(String(c.cantidad), 4) * scaled(command.output_quantity!, 4); return numerator % 10000n !== 0n || requested.get(c.componente_id) !== numerator / 10000n; }))
            throw Error('Consumo no corresponde a la receta exacta');
    }
    for (const id of [...new Set(command.lines.map(l => l.product_id))])
        await coherent(tx, tenant, id);
    const [op] = await tx.execute(sql `INSERT INTO fin002_stock_operations(tenant_id,kind,reference_type,reference_id,operation_date,details) VALUES(${tenant}::uuid,${command.kind},${command.reference_type ?? null},${command.reference_id ?? null}::uuid,${command.date}::date,${JSON.stringify(command)}::jsonb) RETURNING *`);
    await tx.execute(sql `SELECT set_config('doravia.fin002_operation',${String(op.id)},true)`);
    let book = 0n;
    const events: any[] = [];
    async function move(line: StockLine, delta: bigint, value: bigint, original?: string) {
        const b = await balance(tx, tenant, line.product_id, line.warehouse_id);
        const oldQ = scaled(String(b.quantity), 4), oldV = BigInt(String(b.value_minor));
        if (command.date < String(b.opened_at))
            throw Error('BACKDATED_VALUATION_REVIEW_REQUIRED');
        const [last] = await tx.execute(sql `SELECT max(o.operation_date)::text date FROM fin002_stock_events e JOIN fin002_stock_operations o ON o.id=e.operation_id WHERE e.tenant_id=${tenant}::uuid AND e.product_id=${line.product_id}::uuid AND e.warehouse_id=${line.warehouse_id}::uuid`);
        if (last.date && command.date < String(last.date))
            throw Error('BACKDATED_VALUATION_REVIEW_REQUIRED');
        if (oldQ + delta < 0n || oldV + value < 0n)
            throw Error('Stock o valor insuficiente');
        if (oldQ + delta > 0n && oldV + value === 0n)
            throw Error('ROUNDING_POLICY_REVIEW_REQUIRED');
        const [w] = await tx.select().from(bodegas).where(and(eq(bodegas.id, line.warehouse_id), eq(bodegas.tenant_id, tenant)));
        if (!w || !w.activo)
            throw Error('Bodega ajena o inactiva');
        await tx.execute(sql `UPDATE fin002_stock SET quantity=${decimal(oldQ + delta, 4)},value_minor=${(oldV + value).toString()} WHERE tenant_id=${tenant}::uuid AND product_id=${line.product_id}::uuid AND warehouse_id=${line.warehouse_id}::uuid`);
        const unit = delta === 0n ? null : decimal(rounded((value < 0n ? -value : value) * 100000000n, delta < 0n ? -delta : delta), 6);
        const [m] = await tx.insert(movimientos_inventario).values({ tenant_id: tenant, producto_id: line.product_id, bodega_id: line.warehouse_id, tipo: delta < 0n ? 'salida' : 'entrada', cantidad: decimal(delta < 0n ? -delta : delta, 4), costo_unitario: unit, referencia_tipo: 'fin002', referencia_id: String(op.id), observaciones: 'Valorización explícita; política candidata/revisada' }).returning();
        await tx.update(productos).set({ stock_actual: sql `coalesce(${productos.stock_actual},0)+${decimal(delta, 4)}::numeric` }).where(and(eq(productos.id, line.product_id), eq(productos.tenant_id, tenant)));
        const [e] = await tx.execute(sql `INSERT INTO fin002_stock_events(operation_id,tenant_id,product_id,warehouse_id,movement_id,quantity_delta,value_delta_minor,acquisition_unit_cost,original_event_id) VALUES(${String(op.id)}::uuid,${tenant}::uuid,${line.product_id}::uuid,${line.warehouse_id}::uuid,${m.id}::uuid,${decimal(delta, 4)},${value.toString()},${line.unit_cost ?? null},${original ?? null}::uuid) RETURNING *`);
        events.push(e);
        return e;
    }
    for (const line of command.lines) {
        const q = scaled(line.quantity, 4);
        if (q <= 0n)
            throw Error('Cantidad positiva requerida');
        const b = await balance(tx, tenant, line.product_id, line.warehouse_id);
        const qty = scaled(String(b.quantity), 4), value = BigInt(String(b.value_minor));
        if (command.kind === 'receipt' || command.kind === 'adjustment_gain') {
            if (!line.unit_cost)
                throw Error('Costo de adquisición desconocido');
            const v = receiveValue(q, scaled(line.unit_cost, 6));
            if (v <= 0n)
                throw Error('Valor de recepción inferior al centavo; revisión requerida');
            await move(line, q, v);
            book += v;
            await tx.update(productos).set({ costo_adquisicion: line.unit_cost }).where(and(eq(productos.id, line.product_id), eq(productos.tenant_id, tenant)));
        }
        else if (command.kind === 'issue' || command.kind === 'adjustment_loss' || command.kind === 'transfer' || command.kind === 'assembly') {
            const [holds]=await tx.execute(sql`SELECT coalesce(sum(h.quantity),0)::text q FROM fe001_stock_holds h JOIN fe001_documents d ON d.id=h.document_id AND d.tenant_id=h.tenant_id WHERE h.tenant_id=${tenant}::uuid AND h.product_id=${line.product_id}::uuid AND h.warehouse_id=${line.warehouse_id}::uuid AND h.state='held' AND NOT (${command.reference_type??''}='factura' AND d.business_type='factura' AND d.business_id=${command.reference_id??null}::uuid)`);if(scaled(String(holds.q),4)>0n&&q>qty-scaled(String(holds.q),4))throw Error('FISCAL_STOCK_RESERVED');
            const v = issueValue(q, qty, value);
            await move(line, -q, -v);
            book += v;
            if (command.kind === 'transfer') {
                if (!command.destination_warehouse_id || command.destination_warehouse_id === line.warehouse_id)
                    throw Error('Destino de traslado inválido');
                await move({ ...line, warehouse_id: command.destination_warehouse_id }, q, v);
            }
        }
        else if (command.kind === 'physical_return') {
            if (!line.original_event_id)
                throw Error('Movimiento original requerido');
            const [origin] = await tx.execute(sql `SELECT * FROM fin002_stock_events WHERE id=${line.original_event_id}::uuid AND tenant_id=${tenant}::uuid FOR UPDATE`);
            if (!origin || String(origin.product_id) !== line.product_id || String(origin.warehouse_id) !== line.warehouse_id || scaled(String(origin.quantity_delta), 4) >= 0n)
                throw Error('Origen de devolución inválido');
            const [source] = await tx.execute(sql `SELECT * FROM fin002_stock_operations WHERE id=${String(origin.operation_id)}::uuid AND tenant_id=${tenant}::uuid`);
            if (!source || source.kind !== 'issue')
                throw Error('Solo se revierten salidas de venta con costo original');
            if (source.reference_type === 'factura')
                throw Error('FE001_FISCAL_RETURN_REVIEW_REQUIRED');
            if (source.reference_type === 'venta_pos') {
                const [sale] = await tx.execute(sql `SELECT estado_dian FROM ventas_pos WHERE id=${String(source.reference_id)}::uuid AND tenant_id=${tenant}::uuid`);
                if (sale?.estado_dian === 'enviado')
                    throw Error('FE001_FISCAL_RETURN_REVIEW_REQUIRED');
            }
            const [returned] = await tx.execute(sql `SELECT coalesce(sum(quantity_delta),0)::text q,coalesce(sum(value_delta_minor),0)::text v FROM fin002_stock_events WHERE tenant_id=${tenant}::uuid AND original_event_id=${line.original_event_id}::uuid`);
            const originalQ = -scaled(String(origin.quantity_delta), 4), already = scaled(String(returned.q), 4), originalValue = -BigInt(String(origin.value_delta_minor));
            if (already + q > originalQ)
                throw Error('Devolución excede unidades originales');
            const v = already + q === originalQ ? originalValue - BigInt(String(returned.v)) : rounded(originalValue * q, originalQ);
            await move(line, q, v, line.original_event_id);
            book += v;
        }
    }
    if (command.kind === 'assembly') {
        if (command.scope !== 'materials_only' || !(policy as any).assembly_materials_only)
            throw Error('ASSEMBLY_POLICY_REVIEW_REQUIRED');
        if (!command.output_product_id || !command.output_quantity)
            throw Error('Salida de ensamble requerida');
        const outputQ = scaled(command.output_quantity, 4);
        if (outputQ <= 0n)
            throw Error('Cantidad de ensamble inválida');
        await move({ product_id: command.output_product_id, warehouse_id: command.lines[0].warehouse_id, quantity: command.output_quantity }, outputQ, book);
    }
    let journal: string | null = null;
    if (book > 0n && !['transfer', 'assembly'].includes(command.kind)) {
        const stock = String(policy.stock_account_id);
        const expense = command.kind === 'adjustment_loss' || command.kind === 'adjustment_gain' ? String((policy as any).adjustment_account_id ?? '') : command.kind === 'receipt' ? String(policy.purchase_account_id ?? '') : String(policy.cogs_account_id);
        if (!expense)
            throw Error('Configuración contable pendiente');
        const incoming = ['receipt', 'adjustment_gain', 'physical_return'].includes(command.kind);
        journal = await postFinancialEntry(tx, tenant, 'inventory_valuation', String(op.id), command.date, 'Inventario / costo explícito ' + command.kind, [{ account_id: incoming ? stock : expense, debit: decimal(book) }, { account_id: incoming ? expense : stock, credit: decimal(book) }]);
    }
    await tx.execute(sql `UPDATE fin002_stock_operations SET asiento_id=${journal}::uuid WHERE id=${String(op.id)}::uuid`);
    for (const id of [...new Set(events.map(e => String(e.product_id)))])
        await coherent(tx, tenant, id);
    return { ...op, asiento_id: journal, events, cost_cop: decimal(book) };
}
export async function executeValuation(tenant: string, command: ValuationCommand, key: string) {
    if (!key)
        throw Error('Idempotency-Key requerida');
    return financialOperation(tenant, 'fin002.stock', key, command, tx => applyValuation(tx, tenant, command));
}
