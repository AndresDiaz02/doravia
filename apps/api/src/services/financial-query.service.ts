import {averageCost,scaled} from '../lib/valuation-decimal.js';
import { db } from "@workspace/db";
import {reportFromAccounts,validFinancialDate} from "./financial-reports.service.js";
import { sql } from "drizzle-orm";
/** Read-only, reusable by reports and a future AI boundary. Caller must supply
 * the already-authorized tenant, never a model-selected company. Numeric values
 * stay decimal strings; this module never calls a model or modifies balances. */
export async function financialSnapshot(tenantId: string, asOf: string) {
    validFinancialDate(asOf);
    return db.transaction(async (tx) => {
        await tx.execute(sql `SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`);
        const accounts = await tx.execute(sql `SELECT c.id,c.codigo,c.nombre,c.tipo,c.naturaleza,
   COALESCE(sum(l.debito),0)::text AS debito,COALESCE(sum(l.credito),0)::text AS credito,
   (CASE WHEN c.naturaleza='debito' THEN COALESCE(sum(l.debito-l.credito),0) ELSE COALESCE(sum(l.credito-l.debito),0) END)::text AS saldo
   FROM cuentas_contables c JOIN lineas_asiento l ON l.cuenta_id=c.id JOIN asientos_contables a ON a.id=l.asiento_id
   WHERE a.tenant_id=${tenantId}::uuid AND a.fecha<=${asOf}::date AND (c.tenant_id IS NULL OR c.tenant_id=${tenantId}::uuid)
   GROUP BY c.id,c.codigo,c.nombre,c.tipo,c.naturaleza ORDER BY c.codigo,c.id`);
        const diagnostics = await tx.execute(sql `SELECT a.id,a.numero,a.integrity_version,count(l.id)::integer AS lineas,COALESCE(sum(l.debito),0)::text AS debito,COALESCE(sum(l.credito),0)::text AS credito
   FROM asientos_contables a LEFT JOIN lineas_asiento l ON l.asiento_id=a.id WHERE a.tenant_id=${tenantId}::uuid AND a.fecha<=${asOf}::date
   GROUP BY a.id HAVING count(l.id)<2 OR COALESCE(sum(l.debito),0)<>COALESCE(sum(l.credito),0) ORDER BY a.fecha,a.numero`);
        const inventory = await tx.execute(sql `SELECT p.id,p.codigo,COALESCE(p.stock_actual,0)::text AS stock_operativo,
   COALESCE(sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END),0)::text AS stock_kardex
   FROM productos p LEFT JOIN movimientos_inventario m ON m.producto_id=p.id AND m.tenant_id=p.tenant_id AND m.created_at<(${asOf}::date+interval '1 day')
   WHERE p.tenant_id=${tenantId}::uuid AND p.tipo='producto' GROUP BY p.id`);
        const valuedInventory=await tx.execute(sql`SELECT s.product_id,s.warehouse_id,s.opened_at,
         (s.opening_quantity+coalesce(sum(e.quantity_delta) FILTER(WHERE o.operation_date<=${asOf}::date),0))::text quantity,
         ((s.opening_value_minor+coalesce(sum(e.value_delta_minor) FILTER(WHERE o.operation_date<=${asOf}::date),0))/100.0)::numeric(20,2)::text value_cop
         FROM fin002_stock s LEFT JOIN fin002_stock_events e ON e.tenant_id=s.tenant_id AND e.product_id=s.product_id AND e.warehouse_id=s.warehouse_id
         LEFT JOIN fin002_stock_operations o ON o.id=e.operation_id WHERE s.tenant_id=${tenantId}::uuid AND s.opened_at<=${asOf}::date GROUP BY s.tenant_id,s.product_id,s.warehouse_id`);
        const unknownCosts=await tx.execute(sql`SELECT p.id,p.codigo FROM productos p WHERE p.tenant_id=${tenantId}::uuid AND p.tipo='producto' AND (NOT EXISTS(SELECT 1 FROM fin002_stock s WHERE s.tenant_id=p.tenant_id AND s.product_id=p.id AND s.opened_at<=${asOf}::date) OR EXISTS(SELECT 1 FROM movimientos_inventario m WHERE m.tenant_id=p.tenant_id AND m.producto_id=p.id AND m.created_at<${asOf}::date+interval '1 day' AND NOT EXISTS(SELECT 1 FROM fin002_stock s WHERE s.tenant_id=m.tenant_id AND s.product_id=m.producto_id AND s.warehouse_id=m.bodega_id AND s.opened_at<=${asOf}::date) GROUP BY m.bodega_id HAVING sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END)<>0))`);
        const legacy=await tx.execute(sql`SELECT count(*)::int entries FROM asientos_contables WHERE tenant_id=${tenantId}::uuid AND fecha<=${asOf}::date AND integrity_version=0`);
        const income=reportFromAccounts(accounts.map(a=>({...a,total_debito:a.debito,total_credito:a.credito})), '0001-01-01',asOf).income.totales;
        const [unposted]=await tx.execute(sql`SELECT
         (SELECT count(*) FROM facturas WHERE tenant_id=${tenantId}::uuid AND estado='aceptada' AND asiento_id IS NULL AND fecha_emision<${asOf}::date+interval '1 day')+
         (SELECT count(*) FROM ventas_pos WHERE tenant_id=${tenantId}::uuid AND estado<>'anulada' AND asiento_id IS NULL AND created_at<${asOf}::date+interval '1 day')+
         (SELECT count(*) FROM fiados WHERE tenant_id=${tenantId}::uuid AND asiento_id IS NULL AND created_at<${asOf}::date+interval '1 day') AS n`);
        const quality=diagnostics.length?'inconsistent':unknownCosts.length?'unknown':(Number(legacy[0].entries)>0||Number(unposted.n)>0)?'partial':'complete';
        const valuedQuality=unknownCosts.length?'partial':'complete';
        return { quality,certified:false,precision:'exact_decimal_strings',origin:['asientos_contables','lineas_asiento','fin002_stock','fin002_stock_events'],scope:'authorized_tenant_only',
         financial_totals:income,verified_profit:quality==='complete'?income.utilidad_neta:null,
         inventory_valuation:{quality:valuedQuality,cutoff:asOf,scope:'tenant_product_warehouse',positions:valuedInventory.map(r=>({...r,average_unit_cost:averageCost(scaled(String(r.quantity),4),scaled(String(r.value_cop),2))})),unknown_cost_products:unknownCosts},legacy_entries:Number(legacy[0].entries),unposted_documents:Number(unposted.n),
         limitations:['Cartera y proveedores se obtienen del libro; retenciones, anticipos y pagos parciales requieren auxiliares conciliados.','Rentabilidad por producto requiere asignación completa de ingresos, devoluciones y costos; no se infiere.'],
         tenant_id: tenantId, as_of: asOf, accounts, unbalanced_or_empty: diagnostics, inventory, warning: "Historical differences are diagnostic only. Current operational stock is not a reconstructed historical opening balance." };
    });
}

/** AI003: reuse FIN report primitives inside caller's authorized repeatable-read snapshot. */
export async function financialAnalysisWithin(tx:import('./financial-operation.service.js').FinancialTx,tenant:string,from:string,to:string){
 const {financialAccounts,financialQuality,reportFromAccounts}=await import('./financial-reports.service.js');
 const rows=await financialAccounts(tenant,from,to,tx),quality=await financialQuality(tx,tenant,to);
 const report=reportFromAccounts(rows,from,to);
 return {totals:report.income.totales,quality,account_count:rows.length,accounts:rows.slice(0,25),scope:'recorded_ledger_only; not certified comprehensive financial statements'};
}
