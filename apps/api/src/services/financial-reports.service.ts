import type { FinancialTx } from './financial-operation.service.js';
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { scaled, decimal } from '../lib/valuation-decimal.js';
import { createHash } from 'node:crypto';
export function addMoney(values: (string | number)[]) { return decimal(values.reduce<bigint>((n, v) => n + scaled(v, 2), 0n)); }
export function subtractMoney(a: string | number, b: string | number) { return decimal(scaled(a, 2) - scaled(b, 2)); }
export function validFinancialDate(date: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) !== date)
        throw Error('Fecha de corte inválida');
    return date;
}
export async function financialAccounts(tenant: string, from: string, to: string, executor: FinancialTx | typeof db = db) {
    validFinancialDate(from);
    validFinancialDate(to);
    if (from > to)
        throw Error('Rango de fechas inválido');
    return executor.execute(sql `SELECT c.id,c.codigo,c.nombre,c.tipo,c.naturaleza,coalesce(sum(l.debito),0)::text total_debito,coalesce(sum(l.credito),0)::text total_credito FROM asientos_contables a JOIN lineas_asiento l ON l.asiento_id=a.id JOIN cuentas_contables c ON c.id=l.cuenta_id WHERE a.tenant_id=${tenant}::uuid AND a.fecha BETWEEN ${from}::date AND ${to}::date AND (c.tenant_id IS NULL OR c.tenant_id=${tenant}::uuid) GROUP BY c.id ORDER BY c.codigo,c.id`);
}
export function reportFromAccounts(rows: Record<string, unknown>[], from: string, to: string) {
    const accounts = rows.map(r => ({ ...r, total_debito: String(r.total_debito), total_credito: String(r.total_credito), saldo: r.naturaleza === 'debito' ? subtractMoney(String(r.total_debito), String(r.total_credito)) : subtractMoney(String(r.total_credito), String(r.total_debito)) }));
    const group = (type: string) => accounts.filter(a => (a as Record<string, unknown>).tipo === type);
    const ingresos = group('ingreso'), costos = group('costo'), gastos = group('gasto'), activos = group('activo'), pasivos = group('pasivo'), patrimonio = group('patrimonio');
    const total = (list: typeof accounts) => addMoney(list.map(a => a.saldo));
    const income = total(ingresos), cost = total(costos), expense = total(gastos);
    const trial = accounts.map(a => { const net = scaled(a.total_debito, 2) - scaled(a.total_credito, 2); return { ...a, debitos: a.total_debito, creditos: a.total_credito, saldo_debito: decimal(net > 0n ? net : 0n), saldo_credito: decimal(net < 0n ? -net : 0n) }; });
    return { trial: { desde: from, hasta: to, cuentas: trial, totales: { debitos: addMoney(trial.map(a => a.debitos)), creditos: addMoney(trial.map(a => a.creditos)), saldo_debito: addMoney(trial.map(a => a.saldo_debito)), saldo_credito: addMoney(trial.map(a => a.saldo_credito)) } }, income: { periodo: { desde: from, hasta: to }, ingresos, costos, gastos, totales: { ingresos: income, costos: cost, gastos: expense, utilidad_bruta: subtractMoney(income, cost), utilidad_neta: subtractMoney(subtractMoney(income, cost), expense) } }, position: { corte: to, activos, pasivos, patrimonio, resultado_no_trasladado: subtractMoney(subtractMoney(income, cost), expense), totales: { activos: total(activos), pasivos: total(pasivos), patrimonio: total(patrimonio), obligaciones_y_patrimonio: addMoney([total(pasivos), total(patrimonio), subtractMoney(subtractMoney(income, cost), expense)]), patrimonio_mas_resultado: addMoney([total(patrimonio), subtractMoney(subtractMoney(income, cost), expense)]), diferencia: subtractMoney(total(activos), addMoney([total(pasivos), total(patrimonio), subtractMoney(subtractMoney(income, cost), expense)])) } } };
}
export async function financialQuality(tx: FinancialTx, tenant: string, to: string) {
    const [r] = await tx.execute(sql `SELECT
  (SELECT count(*)::int FROM productos p WHERE p.tenant_id=${tenant}::uuid AND p.tipo='producto' AND (NOT EXISTS(SELECT 1 FROM fin002_stock s WHERE s.tenant_id=p.tenant_id AND s.product_id=p.id AND s.opened_at<=${to}::date) OR EXISTS(SELECT 1 FROM movimientos_inventario m WHERE m.tenant_id=p.tenant_id AND m.producto_id=p.id AND m.created_at<${to}::date+interval '1 day' AND NOT EXISTS(SELECT 1 FROM fin002_stock s WHERE s.tenant_id=m.tenant_id AND s.product_id=m.producto_id AND s.warehouse_id=m.bodega_id AND s.opened_at<=${to}::date) GROUP BY m.bodega_id HAVING sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END)<>0))) unknown_costs,
  (SELECT count(*)::int FROM asientos_contables WHERE tenant_id=${tenant}::uuid AND fecha<=${to}::date AND integrity_version=0) legacy_entries,
  (SELECT count(*)::int FROM (SELECT a.id FROM asientos_contables a LEFT JOIN lineas_asiento l ON l.asiento_id=a.id WHERE a.tenant_id=${tenant}::uuid AND a.fecha<=${to}::date GROUP BY a.id HAVING count(l.id)<2 OR coalesce(sum(l.debito),0)<>coalesce(sum(l.credito),0)) b) inconsistencies,
  (SELECT count(*)::int FROM facturas WHERE tenant_id=${tenant}::uuid AND estado='aceptada' AND asiento_id IS NULL AND fecha_emision<${to}::date+interval '1 day')+
  (SELECT count(*)::int FROM ventas_pos WHERE tenant_id=${tenant}::uuid AND estado<>'anulada' AND asiento_id IS NULL AND created_at<${to}::date+interval '1 day')+
  (SELECT count(*)::int FROM fiados WHERE tenant_id=${tenant}::uuid AND asiento_id IS NULL AND created_at<${to}::date+interval '1 day') unposted_documents`);
    return { ...r, status: Number(r.inconsistencies) > 0 ? 'inconsistent' : Number(r.unknown_costs) > 0 ? 'unknown' : Number(r.legacy_entries) > 0 || Number(r.unposted_documents) > 0 ? 'partial' : 'complete' };
}
export async function financialReport(tenant: string, kind: 'trial' | 'income' | 'position', from: string, to: string) {
    return db.transaction(async (tx) => {
        await tx.execute(sql `SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`);
        const rows = await financialAccounts(tenant, from, to, tx), quality = await financialQuality(tx, tenant, to);
        const report = reportFromAccounts(rows, from, to);
        return { ...report[kind], precision: 'exact_decimal_strings', certified: false, quality, verified_profit: quality.status === 'complete' ? report.income.totales.utilidad_neta : null };
    });
}
/** Authorized tenant and explicit ranges only. No model, network or data mutation. */
export async function financialPeriodComparison(tenant: string, first: {
    from: string;
    to: string;
}, second: {
    from: string;
    to: string;
}) {
    return db.transaction(async (tx) => {
        await tx.execute(sql `SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`);
        const a = reportFromAccounts(await financialAccounts(tenant, first.from, first.to, tx), first.from, first.to).income;
        const b = reportFromAccounts(await financialAccounts(tenant, second.from, second.to, tx), second.from, second.to).income;
        const quality = [await financialQuality(tx, tenant, first.to), await financialQuality(tx, tenant, second.to)];
        const costs = await tx.execute(sql `SELECT e.product_id,(-sum(e.value_delta_minor)/100.0)::numeric(30,2)::text net_cogs_cop FROM fin002_stock_events e JOIN fin002_stock_operations o ON o.id=e.operation_id WHERE e.tenant_id=${tenant}::uuid AND o.kind IN ('issue','physical_return') AND o.operation_date BETWEEN ${first.from}::date AND ${first.to}::date GROUP BY e.product_id ORDER BY e.product_id`);
        return { tenant_id: tenant, origin: ['asientos_contables', 'lineas_asiento', 'fin002_stock_events'], first: a, second: b, quality, profit_difference: subtractMoney(a.totales.utilidad_neta, b.totales.utilidad_neta), precision: 'exact_decimal_strings', certified: false,
            product_profitability: { status: 'partial', verified_profit: null, costs, reason: 'Requiere política explícita de asignación de descuentos, ingresos y devoluciones por ítem; no se infiere del precio comercial.' } };
    });
}
export async function previewAnnualClose(tenant: string, year: number, equityAccount?: string) {
    if (!Number.isInteger(year) || year < 2000 || year > 9999)
        throw Error('Año inválido');
    const from = year + '-01-01', to = year + '-12-31';
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            return await db.transaction(async (tx) => {
                await tx.execute(sql `SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`);
                const rows = await tx.execute(sql `SELECT c.id,c.codigo,c.nombre,c.tipo,c.naturaleza,coalesce(sum(l.debito),0)::text total_debito,coalesce(sum(l.credito),0)::text total_credito FROM asientos_contables a JOIN lineas_asiento l ON l.asiento_id=a.id JOIN cuentas_contables c ON c.id=l.cuenta_id WHERE a.tenant_id=${tenant}::uuid AND a.fecha BETWEEN ${from}::date AND ${to}::date AND c.tipo IN ('ingreso','costo','gasto') AND (c.tenant_id=${tenant}::uuid OR c.tenant_id IS NULL) GROUP BY c.id ORDER BY c.codigo,c.id`);
                const result = reportFromAccounts(rows, from, to).income.totales;
                const lines = rows.map(r => { const delta = scaled(String(r.total_debito), 2) - scaled(String(r.total_credito), 2); return { account_id: String(r.id), codigo: r.codigo, debit: decimal(delta < 0n ? -delta : 0n), credit: decimal(delta > 0n ? delta : 0n) }; }).filter(r => r.debit !== '0.00' || r.credit !== '0.00');
                const profit = scaled(result.utilidad_neta, 2);
                const checks: string[] = ['ACCOUNTING_POLICY_REVIEW_REQUIRED'];
                if (equityAccount) {
                    const [eq] = await tx.execute(sql `SELECT id FROM cuentas_contables WHERE id=${equityAccount}::uuid AND (tenant_id=${tenant}::uuid OR tenant_id IS NULL) AND activo AND tipo='patrimonio'`);
                    if (!eq)
                        throw Error('Cuenta de patrimonio ajena o inválida');
                    if (profit !== 0n)
                        lines.push({ account_id: equityAccount, codigo: 'explicit-reviewed-equity', debit: decimal(profit < 0n ? -profit : 0n), credit: decimal(profit > 0n ? profit : 0n) });
                }
                else
                    checks.push('EQUITY_ACCOUNT_APPROVAL_REQUIRED');
                const [bad] = await tx.execute(sql `SELECT count(*)::integer n FROM (SELECT a.id FROM asientos_contables a LEFT JOIN lineas_asiento l ON l.asiento_id=a.id WHERE a.tenant_id=${tenant}::uuid AND a.fecha BETWEEN ${from}::date AND ${to}::date GROUP BY a.id HAVING count(l.id)<2 OR coalesce(sum(l.debito),0)<>coalesce(sum(l.credito),0)) x`);
                if (Number(bad.n))
                    checks.push('LEDGER_INCONSISTENCIES');
                const [source] = await tx.execute(sql `SELECT count(DISTINCT a.id)::int entries,md5(coalesce(string_agg(jsonb_build_array(a.id,a.numero,a.fecha,a.integrity_version,a.source_type,a.referencia_id,l.id,l.cuenta_id,l.debito,l.credito)::text,'|' ORDER BY a.id,l.id),'')) fingerprint FROM asientos_contables a LEFT JOIN lineas_asiento l ON l.asiento_id=a.id WHERE a.tenant_id=${tenant}::uuid AND a.fecha BETWEEN ${from}::date AND ${to}::date`);
                const snapshot = { source_fingerprint: source.fingerprint, source_entries: Number(source.entries), tenant_id: tenant, year, from, to, result, outcome: profit > 0n ? 'profit' : profit < 0n ? 'loss' : 'zero', lines, checks, execution_enabled: false, balanced: lines.reduce((n, l) => n + scaled(l.debit, 2) - scaled(l.credit, 2), 0n) === 0n };
                const digest = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
                const [p] = await tx.execute(sql `INSERT INTO fin002_close_previews(tenant_id,year,cutoff,digest,snapshot) VALUES(${tenant}::uuid,${year},${to}::date,${digest},${JSON.stringify(snapshot)}::jsonb) ON CONFLICT(tenant_id,year,digest) DO NOTHING RETURNING id`);
                const existing = p ?? (await tx.execute(sql `SELECT id FROM fin002_close_previews WHERE tenant_id=${tenant}::uuid AND year=${year} AND digest=${digest}`))[0];
                return { ...snapshot, preview_id: existing.id, digest };
            });
        }
        catch (error) {
            const e = error as any;
            if (attempt === 2 || !([e.code, e.cause?.code].includes("40001")))
                throw error;
        }
    }
    throw Error("CLOSE_PREVIEW_RETRY_REQUIRED");
}
