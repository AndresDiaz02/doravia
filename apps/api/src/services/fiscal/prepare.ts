import { db, productos } from '@workspace/db';
import { sql, eq, and, inArray } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { FISCAL_KINDS, type FiscalKind } from '@workspace/shared';
import { encrypt, decrypt } from '../encryption.js';
import type { FinancialTx } from '../financial-operation.service.js';
import { payloadHash, fiscalState, fiscalEvent, fiscalJob } from './persistence.js';
import { requireFiscalMode } from './safety.js';
import { fiscalEntitlement, requireFiscalActor } from './authority.js';
import { reserveFiscalNumber } from './numbering.js';
import { reserveFiscalQuota } from './quota.js';
import type { FiscalDocument } from './contracts.js';
import type { Product } from '../subscription-lifecycle.service.js';
import { requireValuationPolicy } from '../valuation.service.js';
import { scaled, decimal } from '../../lib/valuation-decimal.js';
export type PrepareFiscalInput = {
    kind: FiscalKind;
    product: Product;
    business_type: 'factura' | 'venta_pos' | 'nota_credito' | 'nota_debito' | 'nomina_detalle' | 'fiscal_draft' | 'payroll_snapshot';
    business_id: string;
    scope_id: string;
    quota_period: string;
    original_document_id?: string;
};
export async function prepareFiscalDocument(tenant: string, actor: string, input: PrepareFiscalInput, key: string, executor?: FinancialTx) {
    if (!key || key.length < 8 || key.length > 200 || !FISCAL_KINDS.includes(input.kind))
        throw Error('FISCAL_IDENTITY_REQUIRED');
    const requestHash = payloadHash(input);
    const work = async (tx: FinancialTx) => {
        await requireFiscalMode(tx, tenant);
        await requireFiscalActor(tx, tenant, actor,input.kind);
        const entitlement = await fiscalEntitlement(tx, tenant, input.product);
        await tx.execute(sql `SELECT pg_advisory_xact_lock(hashtext(${'fe001:prepare:' + tenant + ':quota-and-numbering'}))`);
        const [old] = await tx.execute(sql `SELECT * FROM fe001_documents WHERE tenant_id=${tenant}::uuid AND (request_key=${key} OR (kind=${input.kind} AND business_type=${input.business_type} AND business_id=${input.business_id}::uuid)) FOR UPDATE`);
        if (old) {
            if (old.request_hash !== requestHash)
                throw Error('FISCAL_IDENTITY_CONTENT_CONFLICT');
            return old as unknown as FiscalDocument;
        }
        const mapping: Record<string, string> = { factura_electronica: 'factura', equivalente_pos: 'venta_pos', nota_credito: 'nota_credito', nota_debito: 'nota_debito', nomina_electronica: 'nomina_detalle', documento_soporte: 'fiscal_draft', ajuste_nomina: 'fiscal_draft' };
        if (mapping[input.kind] !== input.business_type && !(input.business_type==='payroll_snapshot' && ['nomina_electronica','ajuste_nomina'].includes(input.kind)))
            throw Error('DOCUMENT_KIND_SOURCE_MISMATCH');
        if (input.kind === 'equivalente_pos' && input.product !== 'pos' || ['nomina_electronica', 'ajuste_nomina'].includes(input.kind) && input.product !== 'nomina')
            throw Error('DOCUMENT_PRODUCT_MISMATCH');
        const snapshot = await fiscalSnapshot(tx, tenant, input);
        const date = String(snapshot.date);
        let original: FiscalDocument | null = null;
        if (['nota_credito', 'nota_debito', 'ajuste_nomina'].includes(input.kind)) {
            const [o] = await tx.execute(sql `SELECT * FROM fe001_documents WHERE tenant_id=${tenant}::uuid AND id=${input.original_document_id ?? null}::uuid AND fiscal_status='accepted' FOR SHARE`);
            if (!o || input.kind === 'ajuste_nomina' && o.kind !== 'nomina_electronica' || input.kind !== 'ajuste_nomina' && o.kind !== 'factura_electronica' || o.product !== input.product)
                throw Error('ACCEPTED_ORIGINAL_NOT_OWNED');
            original = o as unknown as FiscalDocument;
            if (input.kind !== 'ajuste_nomina' && snapshot.factura_id !== original.business_id)
                throw Error('NOTE_ORIGINAL_MISMATCH');
        }
        const { scope, number } = await reserveFiscalNumber(tx, tenant, input.kind, input.scope_id, date);
        if (input.business_type === 'factura' && String(snapshot.resolucion_id) !== String(scope.source_resolution_id))
            throw Error('INVOICE_RESOLUTION_SCOPE_MISMATCH');
        const id = randomUUID();
        let policy = input.business_type === 'factura' ? (input.product === 'facturacion' ? 'nova_document' : 'erp_invoice') : input.business_type === 'venta_pos' ? 'pos_existing' : 'restricted';
        if (input.business_type === 'factura' && !['facturacion', 'erp'].includes(input.product))
            throw Error('POS_BUYER_INVOICE_POLICY_REQUIRED');
        if(input.business_type==='payroll_snapshot' && snapshot.integration==='NOM004_APPROVED_SNAPSHOT')policy='nom004_existing';
        if(input.business_type==='nomina_detalle' && snapshot.integration==='NOM001_POSTED_SYNTHETIC')policy='nom001_existing';
        const physical = (snapshot.physical as {
            product_id: string;
            quantity: string;
        }[] | undefined) ?? [];
        if (policy === 'erp_invoice' && physical.length) {
            if (!(entitlement.plan.features as any).inventario)
                throw Error('INVENTORY_ENTITLEMENT_REQUIRED');
            await requireValuationPolicy(tx, tenant);
            if (!snapshot.bodega_id)
                throw Error('WAREHOUSE_REQUIRED');
            await reserveStockHolds(tx, tenant, id, physical, String(snapshot.bodega_id), false);
        }
        if (policy === 'pos_existing') {
            if (snapshot.estado !== 'completada' || !snapshot.asiento_id)
                throw Error('POS_LOCAL_EFFECTS_NOT_COMPLETE');
            const [posted] = await tx.execute(sql `SELECT id FROM asientos_contables WHERE tenant_id=${tenant}::uuid AND id=${String(snapshot.asiento_id)}::uuid AND integrity_version=1 AND source_type='venta_pos'`);
            if (!posted)
                throw Error('POS_LOCAL_EFFECTS_NOT_COMPLETE');
            if (physical.length) {
                const [cost] = await tx.execute(sql `SELECT id FROM fin002_stock_operations WHERE tenant_id=${tenant}::uuid AND kind='issue' AND reference_type='venta_pos' AND reference_id=${input.business_id}::uuid`);
                if (!cost)
                    throw Error('POS_VALUATION_REVIEW_REQUIRED');
            }
        }
        const [issuer] = await tx.execute(sql `SELECT id,nit,nombre,direccion,ciudad,regimen,correo FROM tenants WHERE id=${tenant}::uuid`);
        if (!issuer?.nit || !issuer?.nombre)
            throw Error('FISCAL_COMPANY_CONFIGURATION_REQUIRED');
        const payload = { ...snapshot, issuer, prefix: scope.prefix, number, kind: input.kind, identity: id, original: original ? { id: original.id, reference: original.external_reference, payload_hash: original.payload_hash } : null };
        const period = input.quota_period;
        if (input.product === 'facturacion' && input.kind === 'factura_electronica')
            await adoptLegacyNovaQuota(tx, tenant, entitlement.plan.max_facturas_ano, period, input.business_id);
        await reserveFiscalQuota(tx, tenant, input.kind, period, id,input.product);
        if (input.business_type === 'factura')
            await tx.execute(sql `UPDATE facturas SET prefijo=${String(scope.prefix)},consecutivo=${number},numero=${String(scope.prefix) + number} WHERE tenant_id=${tenant}::uuid AND id=${input.business_id}::uuid`);
        const [row] = await tx.execute(sql `INSERT INTO fe001_documents(id,tenant_id,product,kind,business_type,business_id,actor_id,scope_id,prefix,number,request_key,request_hash,payload_hash,payload_encrypted,provider,simulated,original_document_id,local_policy,quota_resource,quota_period) VALUES(${id}::uuid,${tenant}::uuid,${input.product},${input.kind},${input.business_type},${input.business_id}::uuid,${actor}::uuid,${input.scope_id}::uuid,${String(scope.prefix)},${number},${key},${requestHash},${payloadHash(payload)},${encrypt(JSON.stringify(payload))},'simulated',true,${input.original_document_id ?? null}::uuid,${policy},${input.kind},${period}) RETURNING *`);
        const d = row as unknown as FiscalDocument;
        if (policy === 'erp_invoice' && physical.length)
            await reserveStockHolds(tx, tenant, id, physical, String(snapshot.bodega_id), true);
        for (const state of ['validation_pending', 'prepared', 'queued'] as const)
            await fiscalState(tx, d, state);
        await fiscalJob(tx, d, 'send');
        await fiscalEvent(tx, d, 'prepared', { simulated: true, cost_known: false });
        return d;
    };
    return executor ? work(executor) : db.transaction(work);
}
async function adoptLegacyNovaQuota(tx: FinancialTx, tenant: string, limit: number | null, period: string, business: string) {
    const year = new Date().getUTCFullYear();
    if (period !== `legacy-nova:${year}` || !Number.isSafeInteger(limit) || Number(limit) <= 0)
        throw Error('LEGACY_ANNUAL_QUOTA_REVIEW_REQUIRED');
    const [old] = await tx.execute(sql `SELECT tenant_id FROM commercial_resource_accounts WHERE tenant_id=${tenant}::uuid AND resource='factura_electronica' AND period_key=${period}`);
    if (old)
        return;
    await tx.execute(sql `SELECT pg_advisory_xact_lock(hashtext(${'fe001:legacyquota:' + tenant + ':' + year}))`);
    const [used] = await tx.execute(sql `SELECT count(*)::int n FROM facturas f WHERE f.tenant_id=${tenant}::uuid AND NOT EXISTS(SELECT 1 FROM fe001_draft_origins o WHERE o.tenant_id=f.tenant_id AND o.business_id=f.id) AND f.created_at>=${year + '-01-01'}::date AND f.created_at<${year + 1 + '-01-01'}::date AND NOT EXISTS(SELECT 1 FROM fe001_documents d WHERE d.tenant_id=f.tenant_id AND d.business_type='factura' AND d.business_id=f.id)`);
    if (Number(used.n) > Number(limit))
        throw Error('LEGACY_USAGE_RECONCILIATION_REQUIRED');
    await tx.execute(sql `INSERT INTO commercial_resource_accounts(tenant_id,resource,period_key,starts_at,expires_at,hard_limit,consumed,budget_minor,config) VALUES(${tenant}::uuid,'factura_electronica',${period},${year + '-01-01'}::date,${year + 1 + '-01-01'}::date,${limit},${Number(used.n)},NULL,'{"fe001_reviewed":true,"source":"legacy_annual_nova","cost_status":"unknown"}'::jsonb) ON CONFLICT DO NOTHING`);
}
async function fiscalSnapshot(tx: FinancialTx, tenant: string, i: PrepareFiscalInput): Promise<Record<string, any>> {
    if(i.business_type==='payroll_snapshot'){const {payrollFiscalSource}=await import('../payroll/electronic.js');return payrollFiscalSource(tx,tenant,i.business_id,i.kind);}
    if (i.business_type === 'factura') {
        const [f] = await tx.execute(sql `SELECT * FROM facturas WHERE tenant_id=${tenant}::uuid AND id=${i.business_id}::uuid FOR UPDATE`);
        const [origin] = await tx.execute(sql `SELECT business_id FROM fe001_draft_origins WHERE tenant_id=${tenant}::uuid AND business_id=${i.business_id}::uuid`);
        if (!origin)
            throw Error('LEGACY_DOCUMENT_IMPORT_REVIEW_REQUIRED');
        if (!f || f.estado !== 'borrador' || Number(f.total_retenciones) !== 0 || Number(f.descuento_total) !== 0)
            throw Error('INVOICE_VALIDATION_OR_TAX_POLICY_REQUIRED');
        const [c] = await tx.execute(sql `SELECT id,nombre,tipo_documento,numero_documento,tipo_persona,correo,direccion,municipio FROM clientes WHERE tenant_id=${tenant}::uuid AND id=${String(f.cliente_id)}::uuid AND activo`);
        if (!c || !c.numero_documento || !c.nombre)
            throw Error('CUSTOMER_NOT_OWNED_OR_INCOMPLETE');
        const items = await tx.execute(sql `SELECT i.*,p.tipo product_type,p.tenant_id product_tenant FROM items_factura i LEFT JOIN productos p ON p.id=i.producto_id WHERE i.factura_id=${i.business_id}::uuid ORDER BY i.id`);
        if (!items.length || items.some(r => r.producto_id && r.product_tenant !== tenant))
            throw Error('ITEM_NOT_OWNED');
        if (items.some(r => Number(r.impoconsumo_valor) > 0 || Number(r.descuento_pct) > 0))
            throw Error('TAX_POLICY_REVIEW_REQUIRED');
        return { ...f, date: new Date(String(f.fecha_emision)).toISOString().slice(0, 10), customer: c, items, physical: items.filter(r => r.product_type === 'producto').map(r => ({ product_id: String(r.producto_id), quantity: String(r.cantidad) })) };
    }
    if (i.business_type === 'venta_pos') {
        const [sale] = await tx.execute(sql `SELECT * FROM ventas_pos WHERE tenant_id=${tenant}::uuid AND id=${i.business_id}::uuid FOR UPDATE`);
        if (!sale || sale.tipo_documento === 'factura_electronica')
            throw Error('POS_BUYER_INVOICE_POLICY_REQUIRED');
        const items = await tx.execute(sql `SELECT i.*,p.tipo product_type,p.tenant_id product_tenant FROM items_venta_pos i LEFT JOIN productos p ON p.id=i.producto_id WHERE i.venta_id=${i.business_id}::uuid ORDER BY i.id`);
        if (!items.length || items.some(r => r.producto_id && r.product_tenant !== tenant))
            throw Error('ITEM_NOT_OWNED');
        return { ...sale, date: new Date(String(sale.created_at)).toISOString().slice(0, 10), items, physical: items.filter(r => r.product_type === 'producto').map(r => ({ product_id: String(r.producto_id), quantity: String(r.cantidad) })) };
    }
    if (i.business_type === 'nota_credito' || i.business_type === 'nota_debito') {
        const table = i.business_type === 'nota_credito' ? 'notas_credito' : 'notas_debito';
        const [n] = await tx.execute(sql `SELECT * FROM ${sql.identifier(table)} WHERE tenant_id=${tenant}::uuid AND id=${i.business_id}::uuid FOR UPDATE`);
        if (!n || n.estado !== 'borrador')
            throw Error('NOTE_NOT_OWNED_OR_PREPARED');
        const child = i.business_type === 'nota_credito' ? 'items_nota_credito' : 'items_nota_debito', column = i.business_type === 'nota_credito' ? 'nota_credito_id' : 'nota_debito_id';
        const items = await tx.execute(sql `SELECT * FROM ${sql.identifier(child)} WHERE ${sql.identifier(column)}=${i.business_id}::uuid ORDER BY id`);
        if (!items.length)
            throw Error('NOTE_ITEMS_REQUIRED');
        return { ...n, items, date: new Date(String(n.fecha_emision)).toISOString().slice(0, 10) };
    }
    if (i.business_type === 'nomina_detalle') {
        const [n] = await tx.execute(sql `SELECT d.*,p.tenant_id,p.ano,p.mes,p.estado period_state FROM nominas_detalle d JOIN nominas_periodo p ON p.id=d.nomina_periodo_id WHERE p.tenant_id=${tenant}::uuid AND d.id=${i.business_id}::uuid FOR SHARE`);
        if (!n || n.period_state !== 'aprobada')
            throw Error('PAYROLL_DOCUMENT_NOT_OWNED_OR_APPROVED');
        const [run]=await tx.execute(sql`SELECT r.id,r.state,r.asiento_id FROM nom001_runs r JOIN nom001_calculations c ON c.run_id=r.id AND c.tenant_id=r.tenant_id WHERE r.tenant_id=${tenant}::uuid AND r.period_id=${String(n.nomina_periodo_id)}::uuid AND c.employee_id=${String(n.empleado_id)}::uuid AND r.state='posted' FOR SHARE OF r`);
        return { ...n, date: new Date().toISOString().slice(0,10),integration:run?'NOM001_POSTED_SYNTHETIC':'NOM001_PENDING',run_id:run?.id,asiento_id:run?.asiento_id };
    }
    const [draft] = await tx.execute(sql `SELECT * FROM fe001_drafts WHERE tenant_id=${tenant}::uuid AND id=${i.business_id}::uuid AND kind=${i.kind}`);
    if (!draft)
        throw Error('DRAFT_NOT_OWNED');
    return { draft_id: draft.id, content: JSON.parse(decrypt(String(draft.content_encrypted))), date: new Date().toISOString().slice(0, 10), integration: 'POLICY_REQUIRED' };
}
async function reserveStockHolds(tx: FinancialTx, tenant: string, document: string, lines: {
    product_id: string;
    quantity: string;
}[], warehouse: string, insert: boolean) {
    const sums = new Map<string, bigint>();
    for (const l of lines)
        sums.set(l.product_id, (sums.get(l.product_id) ?? 0n) + scaled(l.quantity, 4));
    for (const [id, q] of [...sums].sort()) {
        await tx.select().from(productos).where(and(eq(productos.id, id), eq(productos.tenant_id, tenant))).for('update');
        const [b] = await tx.execute(sql `SELECT quantity::text,value_minor::text FROM fin002_stock WHERE tenant_id=${tenant}::uuid AND product_id=${id}::uuid AND warehouse_id=${warehouse}::uuid FOR UPDATE`);
        const [held] = await tx.execute(sql `SELECT coalesce(sum(quantity),0)::text q FROM fe001_stock_holds WHERE tenant_id=${tenant}::uuid AND product_id=${id}::uuid AND warehouse_id=${warehouse}::uuid AND state='held'`);
        if (!b || scaled(String(b.quantity), 4) - scaled(String(held.q), 4) < q || BigInt(String(b.value_minor)) <= 0n)
            throw Error('STOCK_OR_COST_RESERVATION_UNAVAILABLE');
        if (insert)
            await tx.execute(sql `INSERT INTO fe001_stock_holds(tenant_id,document_id,product_id,warehouse_id,quantity) VALUES(${tenant}::uuid,${document}::uuid,${id}::uuid,${warehouse}::uuid,${decimal(q, 4)})`);
    }
}
