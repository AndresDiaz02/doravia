import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
/** Read-only, reusable by reports and a future AI boundary. Caller must supply
 * the already-authorized tenant, never a model-selected company. Numeric values
 * stay decimal strings; this module never calls a model or modifies balances. */
export async function financialSnapshot(tenantId: string, asOf: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf))
        throw Error("Fecha de corte inválida.");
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
        return { tenant_id: tenantId, as_of: asOf, accounts, unbalanced_or_empty: diagnostics, inventory, warning: "Historical differences are diagnostic only. Current operational stock is not a reconstructed historical opening balance." };
    });
}
