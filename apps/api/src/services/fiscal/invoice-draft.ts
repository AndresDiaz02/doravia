import { validFinancialDate } from '../financial-reports.service.js';
import { facturas, items_factura, clientes, resoluciones_dian, productos } from '@workspace/db';
import { eq, and, sql, inArray } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { financialOperation } from '../financial-operation.service.js';
import { requireFiscalMode } from './safety.js';
import { requireFiscalActor, fiscalEntitlement } from './authority.js';
import { scaled, decimal, rounded } from '../../lib/valuation-decimal.js';
import type { Product } from '../subscription-lifecycle.service.js';
export interface FiscalDraftInput {
    product: 'facturacion' | 'erp';
    cliente_id: string;
    resolution_id: string;
    bodega_id?: string;
    date: string;
    items: {
        producto_id?: string;
        descripcion: string;
        cantidad: string;
        precio_unitario: string;
        iva_pct: string;
    }[];
}
/** Captures a new business draft, not a fiscal acceptance or a quota purchase. */
export async function createFiscalInvoiceDraft(tenant: string, actor: string, input: FiscalDraftInput, key: string) {
    if (!key || !input.items?.length || input.items.length > 100 || !['facturacion', 'erp'].includes(input.product) || !/^\d{4}-\d{2}-\d{2}$/.test(input.date))
        throw Error('INVALID_FISCAL_DRAFT');
    validFinancialDate(input.date);
    return financialOperation(tenant, 'fe001.draft', key, input, async (tx) => {
        await requireFiscalMode(tx, tenant);
        await requireFiscalActor(tx, tenant, actor);
        await fiscalEntitlement(tx, tenant, input.product);
        const [client] = await tx.select().from(clientes).where(and(eq(clientes.id, input.cliente_id), eq(clientes.tenant_id, tenant), eq(clientes.activo, true)));
        const [resolution] = await tx.select().from(resoluciones_dian).where(and(eq(resoluciones_dian.id, input.resolution_id), eq(resoluciones_dian.tenant_id, tenant)));
        if (!client || !resolution)
            throw Error('FISCAL_DRAFT_REFERENCE_NOT_OWNED');
        if (input.bodega_id) {
            const [warehouse] = await tx.execute(sql `SELECT id FROM bodegas WHERE id=${input.bodega_id}::uuid AND tenant_id=${tenant}::uuid AND activo`);
            if (!warehouse)
                throw Error('WAREHOUSE_NOT_OWNED');
        }
        const ids = [...new Set(input.items.map(l => l.producto_id).filter((x): x is string => Boolean(x)))];
        const owned = ids.length ? await tx.select().from(productos).where(and(eq(productos.tenant_id, tenant), inArray(productos.id, ids), eq(productos.activo, true))) : [];
        if (owned.length !== ids.length)
            throw Error('PRODUCT_NOT_OWNED');
        let base = 0n, tax = 0n;
        const lines = input.items.map(l => {
            const q = scaled(l.cantidad, 4), p = scaled(l.precio_unitario, 4), rate = scaled(l.iva_pct, 2);
            if (q <= 0n || p <= 0n || ![0n, 500n, 1900n].includes(rate) || !l.descripcion?.trim())
                throw Error('DRAFT_VALIDATION_REQUIRED');
            const sub = rounded(q * p, 1000000n), iva = rounded(sub * rate, 10000n);
            if (sub <= 0n)
                throw Error('DRAFT_ROUNDING_REVIEW_REQUIRED');
            base += sub;
            tax += iva;
            return { ...l, cantidad: decimal(q, 4), precio_unitario: decimal(p, 4), subtotal: decimal(sub), iva_valor: decimal(iva), total: decimal(sub + iva) };
        });
        const id = randomUUID();
        await tx.execute(sql `INSERT INTO fe001_draft_origins(tenant_id,business_id) VALUES(${tenant}::uuid,${id}::uuid)`);
        const [invoice] = await tx.insert(facturas).values({ id, tenant_id: tenant, cliente_id: client.id, resolucion_id: resolution.id, bodega_id: input.bodega_id ?? null, prefijo: 'DRAFT', consecutivo: 0, numero: 'DRAFT-' + id.slice(0, 12), fecha_emision: new Date(input.date + 'T12:00:00Z'), subtotal: decimal(base), iva_total: decimal(tax), total: decimal(base + tax), neto_a_pagar: decimal(base + tax), estado: 'borrador', estado_dian: 'pendiente' }).returning();
        await tx.insert(items_factura).values(lines.map(l => ({ factura_id: id, producto_id: l.producto_id ?? null, descripcion: l.descripcion, cantidad: l.cantidad, precio_unitario: l.precio_unitario, iva_pct: l.iva_pct, subtotal: l.subtotal, iva_valor: l.iva_valor, total: l.total })));
        return invoice;
    });
}
