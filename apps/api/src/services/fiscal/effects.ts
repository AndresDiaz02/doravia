import { facturas, items_factura, ventas_pos } from '@workspace/db';
import { eq, and, sql } from 'drizzle-orm';
import type { FinancialTx } from '../financial-operation.service.js';
import type { FiscalDocument } from './contracts.js';
import { crearAsientoFactura } from '../contabilidad.service.js';
import { registrarSalidaFactura } from '../inventario.service.js';
/** Only local database effects. Acceptance/evidence was committed separately. */
export async function applyFiscalLocalEffects(tx: FinancialTx, d: FiscalDocument) {
    const [done] = await tx.execute(sql `SELECT * FROM fe001_effects WHERE tenant_id=${d.tenant_id}::uuid AND document_id=${d.id}::uuid`);
    if (done)
        return done.result;
    if (d.fiscal_status !== 'accepted')
        throw Error('FISCAL_ACCEPTANCE_REQUIRED');
    let journal: string | null = null;
    if (d.local_policy === 'nova_document' || d.local_policy === 'erp_invoice') {
        const [invoice] = await tx.select().from(facturas).where(and(eq(facturas.id, d.business_id), eq(facturas.tenant_id, d.tenant_id))).for('update');
        if (!invoice)
            throw Error('BUSINESS_DOCUMENT_MISSING');
        const lines = await tx.select().from(items_factura).where(eq(items_factura.factura_id, invoice.id));
        if (d.local_policy === 'erp_invoice') {
            journal = await crearAsientoFactura(d.tenant_id, invoice, '4135', 0, tx);
            const physical = await tx.execute(sql `SELECT 1 FROM items_factura i JOIN productos p ON p.id=i.producto_id WHERE i.factura_id=${invoice.id}::uuid AND p.tenant_id=${d.tenant_id}::uuid AND p.tipo='producto' LIMIT 1`);
            if (physical.length)
                await registrarSalidaFactura(d.tenant_id, invoice, lines, invoice.bodega_id, tx);
        }
        // Simulated evidence is NEVER projected into CUFE/DIAN accepted legacy fields.
        await tx.execute(sql `UPDATE facturas SET estado='aceptada',asiento_id=${journal}::uuid,estado_dian=${d.simulated ? 'simulado' : 'emitida'},error_dian=NULL WHERE tenant_id=${d.tenant_id}::uuid AND id=${d.business_id}::uuid`);
    }
    else if (d.local_policy === 'pos_existing') {
        const [sale] = await tx.select().from(ventas_pos).where(and(eq(ventas_pos.id, d.business_id), eq(ventas_pos.tenant_id, d.tenant_id))).for('update');
        if (!sale || sale.estado !== 'completada' || !sale.asiento_id)
            throw Error('POS_LOCAL_EFFECTS_REVIEW_REQUIRED');
        journal = sale.asiento_id;
        // A local sale was already posted/despatched. No new revenue, stock or COGS.
        await tx.execute(sql `UPDATE ventas_pos SET estado_dian=${d.simulated ? 'simulado' : 'enviado'},error_dian=NULL WHERE tenant_id=${d.tenant_id}::uuid AND id=${d.business_id}::uuid`);
    }
    else if(d.local_policy==='nom004_existing' && d.simulated && ['nomina_electronica','ajuste_nomina'].includes(d.kind)){
        const {payrollFiscalSource}=await import('../payroll/electronic.js');
        const source=await payrollFiscalSource(tx,d.tenant_id,d.business_id,d.kind);journal=String(source.asiento_id);
        // Fiscal simulation records completion only; no new payroll, payment, reversal or accounting.
    }
    else if(d.local_policy==='nom001_existing' && d.simulated && d.kind==='nomina_electronica'){
        const [run]=await tx.execute(sql`SELECT r.id,r.asiento_id FROM nom001_runs r JOIN nominas_detalle l ON l.nomina_periodo_id=r.period_id JOIN nom001_calculations c ON c.run_id=r.id AND c.employee_id=l.empleado_id AND c.tenant_id=r.tenant_id JOIN asientos_contables a ON a.id=r.asiento_id AND a.tenant_id=r.tenant_id WHERE r.tenant_id=${d.tenant_id}::uuid AND l.id=${d.business_id}::uuid AND r.state='posted' AND a.integrity_version=1 AND a.source_type='nomina' FOR SHARE OF r`);
        if(!run)throw Error('PAYROLL_LOCAL_ACCOUNTING_REVIEW_REQUIRED');journal=String(run.asiento_id);
        // Existing causation/provisions are not posted twice. No real DIAN flag is written.
    }
    else
        throw Error('DOCUMENT_LOCAL_POLICY_REVIEW_REQUIRED');
    await tx.execute(sql `UPDATE fe001_stock_holds SET state='consumed' WHERE tenant_id=${d.tenant_id}::uuid AND document_id=${d.id}::uuid AND state='held'`);
    const result = { document_id: d.id, asiento_id: journal, policy: d.local_policy, simulated: d.simulated, quota: 'confirmed_in_acceptance_transaction' };
    await tx.execute(sql `INSERT INTO fe001_effects(tenant_id,document_id,asiento_id,result) VALUES(${d.tenant_id}::uuid,${d.id}::uuid,${journal}::uuid,${JSON.stringify(result)}::jsonb)`);
    return result;
}
