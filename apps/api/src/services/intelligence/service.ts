import { valuationPolicy, requireValuationPolicy } from '../valuation.service.js';
import { approvedValuationEvidence } from './contracts.js';
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { authorizeAI } from '../ai/authorization.js';
import { financialAnalysisWithin } from '../financial-query.service.js';
import { scaled, decimal, rounded } from '../../lib/valuation-decimal.js';
import { parseAnalysis, metric, compareValues, ratioPercent, TIMEZONE, amount, type Period } from './contracts.js';
import type { Product } from '../subscription-lifecycle.service.js';
export async function analysisAccess(tx: any, tenant: string, actor: string, product: Product) {
    if (product === 'nomina')
        throw Error('AI_ANALYSIS_NOM001_REQUIRED');
    const a = await authorizeAI(tx, tenant, actor, product, 'financial_analysis');
    if (product === 'erp' && a.entitlement.plan.accounting_level < 2)
        throw Error('AI_ACCOUNTING_LEVEL_REQUIRED');
    return a;
}
async function periodFacts(tx: any, tenant: string, p: Period, product: string, expenses: boolean, posAllowed: boolean) {
    const lo = sql `${p.from}::date::timestamp AT TIME ZONE ${TIMEZONE}`, hi = sql `(${p.to}::date+1)::timestamp AT TIME ZONE ${TIMEZONE}`;
    const [invoice] = product === 'pos' ? [{ count: '0', total: '0', discounts: '0', invalid: '0' }] : await tx.execute(sql `SELECT count(*)::text count,coalesce(sum(total),0)::text total,coalesce(sum(descuento_total),0)::text discounts,count(*) FILTER(WHERE total<0 OR descuento_total<0)::text invalid FROM facturas WHERE tenant_id=${tenant}::uuid AND estado='aceptada' AND fecha_emision>=${lo} AND fecha_emision<${hi} AND fecha_emision<=transaction_timestamp()`);
    if (product === 'facturacion')
        return { invoice, pos: { count: '0', total: '0', discounts: '0', invalid: '0' }, returned: { count: '0', total: '0' }, receipts: { total: '0' }, expense: { count: '0', registered: '0' }, paid: { total: '0' } };
    const [pos] = !posAllowed ? [{ count: '0', total: '0', discounts: '0', invalid: '0' }] : await tx.execute(sql `SELECT count(*)::text count,coalesce(sum(total),0)::text total,coalesce(sum(descuento_total),0)::text discounts,count(*) FILTER(WHERE total<0 OR descuento_total<0)::text invalid FROM ventas_pos WHERE tenant_id=${tenant}::uuid AND estado='completada' AND created_at>=${lo} AND created_at<${hi} AND created_at<=transaction_timestamp()`);
    const [returned] = !posAllowed ? [{ count: '0', total: '0' }] : await tx.execute(sql `SELECT count(*)::text count,coalesce(sum(monto_devuelto),0)::text total FROM devoluciones_pos WHERE tenant_id=${tenant}::uuid AND created_at>=${lo} AND created_at<${hi} AND created_at<=transaction_timestamp()`);
    const [receipts] = !posAllowed ? [{ total: '0' }] : await tx.execute(sql `SELECT coalesce(sum(p.monto),0)::text total FROM pagos_venta_pos p JOIN ventas_pos v ON v.id=p.venta_id WHERE v.tenant_id=${tenant}::uuid AND p.created_at>=${lo} AND p.created_at<${hi} AND p.created_at<=transaction_timestamp()`);
    const [expense] = product !== 'erp' || !expenses ? [{ count: '0', registered: '0' }] : await tx.execute(sql `SELECT count(*)::text count,coalesce(sum(total) FILTER(WHERE estado IN ('aprobado','pagado')),0)::text registered FROM gastos WHERE tenant_id=${tenant}::uuid AND fecha BETWEEN ${p.from}::date AND ${p.to}::date`);
    const [paid] = product !== 'erp' || !expenses ? [{ total: '0' }] : await tx.execute(sql `SELECT coalesce(sum(total),0)::text total FROM gastos WHERE tenant_id=${tenant}::uuid AND estado='pagado' AND pagado_at>=${lo} AND pagado_at<${hi} AND pagado_at<=transaction_timestamp()`);
    return { invoice, pos, returned, receipts, expense, paid };
}
export async function businessIntelligence(tenant: string, actor: string, input: unknown) {
    const start = process.hrtime.bigint();
    let product = 'unknown';
    try {
        const report = await db.transaction(async (tx) => {
            await tx.execute(sql `SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`);
            await tx.execute(sql `SET LOCAL statement_timeout='8000ms'`);
            await tx.execute(sql `SET LOCAL lock_timeout='2000ms'`);
            const [clock] = await tx.execute(sql `SELECT transaction_timestamp()::text observed_at,to_char(transaction_timestamp() AT TIME ZONE ${TIMEZONE},'YYYY-MM-DD') today`);
            const c = parseAnalysis(input, String(clock.today));
            product = c.product;
            const a = await analysisAccess(tx, tenant, actor, c.product as Product), p = c.period, posAllowed = c.product === 'pos' || c.product === 'erp' && !!a.entitlement.plan.features?.pos, cur = await periodFacts(tx, tenant, p, c.product, !!a.entitlement.plan.features?.gastos, posAllowed), prev = c.comparison ? await periodFacts(tx, tenant, c.comparison, c.product, !!a.entitlement.plan.features?.gastos, posAllowed) : null;
            const observed = String(clock.observed_at), today = String(clock.today);
            const m = (v: string | null, source: string[], formula: string, quality: any = 'partial', limits: string[] = [], unit = 'COP') => metric(v, unit, p, source, 'authorized_tenant_only', quality, formula, limits);
            const metrics: Record<string, ReturnType<typeof metric>> = {};
            const invoiceScope = ['Registro local aceptada no equivale a aceptación fiscal verificada; no se suma con POS.'];
            if (c.product !== 'pos')
                metrics.invoice_total = m(Number(cur.invoice.invalid) ? null : amount(cur.invoice.total), ['facturas'], 'SUM(total) WHERE estado=aceptada', Number(cur.invoice.invalid) ? 'inconsistent' : 'partial', invoiceScope);
            if (posAllowed) {
                metrics.pos_total = m(Number(cur.pos.invalid) ? null : amount(cur.pos.total), ['ventas_pos'], 'SUM(total) WHERE estado=completada', Number(cur.pos.invalid) ? 'inconsistent' : 'complete', ['Ventas POS registradas al corte; no ingreso contable ni cobro.']);
                metrics.pos_transactions = m(String(cur.pos.count), ['ventas_pos'], 'COUNT ventas completadas', 'complete', [], 'count');
                metrics.pos_ticket = m(!Number(cur.pos.invalid) && BigInt(String(cur.pos.count)) ? decimal(rounded(scaled(String(cur.pos.total), 2), BigInt(String(cur.pos.count)))) : null, ['ventas_pos'], 'SUM(total)/COUNT ventas', Number(cur.pos.invalid) ? 'inconsistent' : 'complete', ['Sin transacciones:NULL.']);
                metrics.pos_returns = m(amount(cur.returned.total), ['devoluciones_pos'], 'SUM(monto_devuelto) por fecha de devolución', 'partial', ['Puede corresponder a ventas de períodos anteriores; no disminuye automáticamente el ingreso contable del período.']);
                metrics.pos_discounts = m(Number(cur.pos.invalid) ? null : amount(cur.pos.discounts), ['ventas_pos'], 'SUM(descuento_total)', Number(cur.pos.invalid) ? 'inconsistent' : 'complete', ['No se reasignan descuentos por ítem ni canal.']);
                metrics.pos_receipts = m(amount(cur.receipts.total), ['pagos_venta_pos', 'ventas_pos'], 'SUM(pagos.monto) por fecha de registro', 'partial', ['Cobros registrados, no saldo de caja ni conciliación bancaria; no se suman con fiados o extractos.']);
            }
            if (c.product === 'erp' && a.entitlement.plan.features?.gastos) {
                metrics.registered_expenses = m(amount(cur.expense.registered), ['gastos'], 'SUM(total) WHERE aprobado/pagado por fecha del gasto', 'partial', ['No equivale a gasto causado en el libro.']);
                metrics.reported_paid_expenses = m(amount(cur.paid.total), ['gastos'], 'SUM(total) WHERE pagado por pagado_at', 'partial', ['Indicador de estado registrado, no auxiliar completo de pagos parciales.']);
            }
            const book = c.product === 'erp' ? await financialAnalysisWithin(tx, tenant, p.from, p.to) : null;
            const policy = book ? await valuationPolicy(tx, tenant) : null;
            let valuationValidated = false;
            if (approvedValuationEvidence(policy)) {
                try {
                    await requireValuationPolicy(tx, tenant);
                    valuationValidated = true;
                }
                catch (error) {
                    if (!(error instanceof Error) || !['VALUATION_OPENING_REQUIRED', 'ACCOUNTING_POLICY_REVIEW_REQUIRED', 'Configuración de cuentas de inventario/costo inválida o ajena'].includes(error.message))
                        throw error;
                }
            }
            if (book) {
                for (const [key, field] of [['ledger_income', 'ingresos'], ['ledger_costs', 'costos'], ['ledger_expenses', 'gastos']] as const)
                    metrics[key] = m(String(book.totals[field]), ['financial-query.service', 'financial-reports.service', 'asientos_contables', 'lineas_asiento'], 'FIN reportFromAccounts: ' + field, book.quality.status as any, ['Importes del libro registrado; no certificación de integridad empresarial.']);
                metrics.gross_result = m(null, ['FIN001/FIN002'], 'Ingreso contable − costos contables', 'unknown', ['No existe clasificación comercial/operativa completa aprobada; costos e ingresos del libro no equivalen automáticamente a margen bruto empresarial.']);
                metrics.operating_result = m(null, ['FIN001/FIN002'], 'Ingreso contable − costos − gastos registrados', 'unknown', ['Falta separación operativa/no operativa e impuestos; no convertir el resultado aritmético del libro en utilidad operativa.']);
                metrics.gross_margin = m(null, ['FIN001/FIN002'], '100×resultado_bruto/ingreso_contable', 'partial', ['Clasificación empresarial no aprobada, ingreso no positivo o costo no fiable:NULL.'], 'percent');
                metrics.operating_margin = m(null, ['FIN001/FIN002'], '100×resultado_operativo_registrado/ingreso_contable', 'partial', ['No es margen neto, aporte marginal ni asignación de gastos indirectos.'], 'percent');
                metrics.recorded_period_result = m(book.totals.utilidad_neta, ['FIN001/FIN002'], 'Ingresos − costos − gastos del libro registrado', book.quality.status as any, ['Resultado aritmético del alcance registrado, no utilidad bruta, operativa o neta empresarial verificada.']);
            }
            for (const [id, reason] of Object.entries({ registered_purchases: 'Recepciones y órdenes no acreditan un auxiliar completo de compras; requiere alcance validado', verified_net_profit: 'Impuestos, alcance y revisión especializada no verificados', contribution_margin: 'Costos variables y asignación no suficientemente especificados', product_profitability: 'Asignación de ingresos, descuentos, devoluciones y costos por ítem no aprobada', accounts_payable: 'Herramienta bloqueada por alcance financiero incompleto', available_cash: 'Libro, bancos y efectivo no son un único saldo conciliado', commercial_receivables: 'Retenciones, anticipos y pagos parciales requieren auxiliares conciliados', payroll_costs: 'NOM001 pendiente' }))
                metrics[id] = m(null, ['capability_audit'], 'Not calculable', 'blocked', [reason]);
            const inventoryEnabled = !!a.entitlement.plan.features?.inventario && c.product !== 'facturacion';
            const inventory = inventoryEnabled ? await tx.execute(sql `SELECT p.id,p.codigo,p.nombre,p.stock_actual::text stock,coalesce(k.quantity,0)::text warehouse_kardex,k.last_movement::text,last_sale::text FROM (SELECT * FROM productos WHERE tenant_id=${tenant}::uuid AND activo AND tipo='producto' ORDER BY stock_actual ASC NULLS LAST,id LIMIT 25) p LEFT JOIN LATERAL(SELECT sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END) quantity,max(m.created_at) last_movement FROM movimientos_inventario m WHERE m.tenant_id=p.tenant_id AND m.producto_id=p.id AND m.created_at<=transaction_timestamp())k ON true LEFT JOIN LATERAL(SELECT max(v.created_at) last_sale FROM items_venta_pos i JOIN ventas_pos v ON v.id=i.venta_id WHERE v.tenant_id=p.tenant_id AND i.producto_id=p.id AND v.estado='completada' AND v.created_at<=transaction_timestamp()) s ON true WHERE p.tenant_id=${tenant}::uuid AND p.activo AND p.tipo='producto' ORDER BY p.stock_actual ASC NULLS LAST,p.id LIMIT 25`) : [];
            const warehouses = inventoryEnabled ? await tx.execute(sql `SELECT m.producto_id,m.bodega_id,sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END)::text quantity FROM movimientos_inventario m JOIN productos p ON p.id=m.producto_id AND p.tenant_id=m.tenant_id JOIN bodegas b ON b.id=m.bodega_id AND b.tenant_id=m.tenant_id WHERE m.tenant_id=${tenant}::uuid AND m.created_at<=transaction_timestamp() GROUP BY m.producto_id,m.bodega_id ORDER BY m.producto_id,m.bodega_id LIMIT 25`) : [];
            const top = c.product === 'facturacion' || !posAllowed ? await tx.execute(sql `SELECT prod.id AS id,coalesce(sum(i.cantidad),0)::text quantity,coalesce(sum(i.total),0)::text sales FROM items_factura i JOIN facturas f ON f.id=i.factura_id LEFT JOIN productos prod ON prod.id=i.producto_id AND prod.tenant_id=f.tenant_id WHERE f.tenant_id=${tenant}::uuid AND f.estado='aceptada' AND f.fecha_emision>=${p.from}::date::timestamp AT TIME ZONE ${TIMEZONE} AND f.fecha_emision<(${p.to}::date+1)::timestamp AT TIME ZONE ${TIMEZONE} AND f.fecha_emision<=transaction_timestamp() GROUP BY prod.id ORDER BY sum(i.total) DESC,prod.id LIMIT 25`) : await tx.execute(sql `SELECT prod.id AS id,sum(i.cantidad)::text quantity,sum(i.total)::text sales FROM items_venta_pos i JOIN ventas_pos v ON v.id=i.venta_id LEFT JOIN productos prod ON prod.id=i.producto_id AND prod.tenant_id=v.tenant_id WHERE v.tenant_id=${tenant}::uuid AND v.estado='completada' AND v.created_at>=${p.from}::date::timestamp AT TIME ZONE ${TIMEZONE} AND v.created_at<(${p.to}::date+1)::timestamp AT TIME ZONE ${TIMEZONE} AND v.created_at<=transaction_timestamp() GROUP BY prod.id ORDER BY sum(i.total) DESC,prod.id LIMIT 25`);
            const customers = c.product === 'facturacion' || !posAllowed ? await tx.execute(sql `SELECT c.id,count(*)::text transactions,sum(f.total)::text sales FROM facturas f JOIN clientes c ON c.id=f.cliente_id AND c.tenant_id=f.tenant_id WHERE f.tenant_id=${tenant}::uuid AND f.estado='aceptada' AND f.fecha_emision>=${p.from}::date::timestamp AT TIME ZONE ${TIMEZONE} AND f.fecha_emision<(${p.to}::date+1)::timestamp AT TIME ZONE ${TIMEZONE} AND f.fecha_emision<=transaction_timestamp() GROUP BY c.id ORDER BY sum(f.total) DESC,c.id LIMIT 25`) : await tx.execute(sql `SELECT c.id,count(*)::text transactions,sum(v.total)::text sales FROM ventas_pos v JOIN clientes c ON c.id=v.cliente_id AND c.tenant_id=v.tenant_id WHERE v.tenant_id=${tenant}::uuid AND v.estado='completada' AND v.created_at>=${p.from}::date::timestamp AT TIME ZONE ${TIMEZONE} AND v.created_at<(${p.to}::date+1)::timestamp AT TIME ZONE ${TIMEZONE} AND v.created_at<=transaction_timestamp() GROUP BY c.id ORDER BY sum(v.total) DESC,c.id LIMIT 25`);
            const categories = !posAllowed ? [] : await tx.execute(sql `SELECT p.categoria,sum(i.total)::text sales,sum(i.cantidad)::text quantity FROM items_venta_pos i JOIN ventas_pos v ON v.id=i.venta_id LEFT JOIN productos p ON p.id=i.producto_id AND p.tenant_id=v.tenant_id WHERE v.tenant_id=${tenant}::uuid AND v.estado='completada' AND v.created_at>=${p.from}::date::timestamp AT TIME ZONE ${TIMEZONE} AND v.created_at<(${p.to}::date+1)::timestamp AT TIME ZONE ${TIMEZONE} AND v.created_at<=transaction_timestamp() GROUP BY p.categoria ORDER BY sum(i.total) DESC,p.categoria LIMIT 25`);
            const aiBudgets = await tx.execute(sql `SELECT period_key,limit_minor::text,reserved_minor::text,spent_minor::text,expires_at::text FROM ai001_budget_accounts WHERE tenant_id=${tenant}::uuid AND scope_key=${'tenant:' + tenant} AND starts_at<=transaction_timestamp() AND expires_at>transaction_timestamp() ORDER BY period_key LIMIT 12`);
            const [fiados] = !posAllowed ? [{ balance: '0', unknown_due: '0', inconsistent: '0', overdue: '0', aging: [] }] : await tx.execute(sql `WITH paid AS (
 SELECT a.fiado_id,coalesce(sum(a.monto) FILTER(WHERE a.created_at<(${p.to}::date+1)::timestamp AT TIME ZONE ${TIMEZONE}),0) amount,sum(a.monto) current_paid FROM abonos_fiado a JOIN fiados f ON f.id=a.fiado_id WHERE f.tenant_id=${tenant}::uuid AND a.created_at<=transaction_timestamp() GROUP BY a.fiado_id), balances AS (
 SELECT f.id,f.monto_total-coalesce(paid.amount,0) balance,f.monto_pagado,coalesce(paid.amount,0) paid,coalesce(paid.current_paid,0) current_paid,
 CASE WHEN f.fecha_vencimiento ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND pg_input_is_valid(f.fecha_vencimiento,'date') THEN f.fecha_vencimiento::date ELSE NULL END due
 FROM fiados f LEFT JOIN paid ON paid.fiado_id=f.id WHERE f.tenant_id=${tenant}::uuid AND f.created_at<(${p.to}::date+1)::timestamp AT TIME ZONE ${TIMEZONE} AND f.created_at<=transaction_timestamp())
 SELECT coalesce(sum(balance),0)::text balance,count(*) FILTER(WHERE due IS NULL)::text unknown_due,count(*) FILTER(WHERE balance<0 OR monto_pagado<>current_paid)::text inconsistent,
 coalesce(sum(balance) FILTER(WHERE due<${p.to}::date),0)::text overdue,
 jsonb_build_object('not_due',coalesce(sum(balance) FILTER(WHERE due>=${p.to}::date),0)::text,'1_30',coalesce(sum(balance) FILTER(WHERE ${p.to}::date-due BETWEEN 1 AND 30),0)::text,'31_60',coalesce(sum(balance) FILTER(WHERE ${p.to}::date-due BETWEEN 31 AND 60),0)::text,'61_90',coalesce(sum(balance) FILTER(WHERE ${p.to}::date-due BETWEEN 61 AND 90),0)::text,'over_90',coalesce(sum(balance) FILTER(WHERE ${p.to}::date-due>90),0)::text,'unknown_due',coalesce(sum(balance) FILTER(WHERE due IS NULL),0)::text) aging FROM balances`);
            if (posAllowed) {
                metrics.fiado_balance = m(Number(fiados.inconsistent) ? null : amount(fiados.balance), ['fiados', 'abonos_fiado'], 'Monto original − abonos registrados hasta corte', Number(fiados.inconsistent) ? 'inconsistent' : 'partial', ['No se suma con cartera comercial o contable. Devoluciones/obligaciones fuera de este módulo no se infieren.']);
                metrics.overdue_fiados = m(Number(fiados.inconsistent) ? null : amount(fiados.overdue), ['fiados', 'abonos_fiado'], 'Saldo de fiados con fecha válida anterior al corte', 'partial', [`${fiados.unknown_due} obligaciones sin vencimiento verificable; no se inventa antigüedad.`]);
            }
            const fiscal = await tx.execute(sql `SELECT kind,state,fiscal_status,simulated,count(*)::text count FROM fe001_documents WHERE tenant_id=${tenant}::uuid AND product=${c.product} AND created_at<=transaction_timestamp() GROUP BY kind,state,fiscal_status,simulated ORDER BY kind,state LIMIT 25`);
            const resolutions = await tx.execute(sql `SELECT kind,prefix,valid_to::text,range_to-next_number+1 AS remaining,simulated FROM fe001_scopes WHERE tenant_id=${tenant}::uuid AND kind IN ('factura_electronica','nota_credito','nota_debito','equivalente_pos','documento_soporte') ORDER BY valid_to,id LIMIT 25`);
            const quotas = await tx.execute(sql `SELECT resource,period_key,hard_limit::text,reserved::text,consumed::text,expires_at::text FROM commercial_resource_accounts WHERE tenant_id=${tenant}::uuid AND starts_at<=transaction_timestamp() AND expires_at>transaction_timestamp() AND resource IN ('ai_credits','factura_electronica','nota_credito','nota_debito','equivalente_pos','documento_soporte') ORDER BY resource,period_key LIMIT 25`);
            const diagnostics = book ? await tx.execute(sql `SELECT a.id,a.numero,a.integrity_version,count(l.id)::int lines,coalesce(sum(l.debito-l.credito),0)::text difference FROM asientos_contables a LEFT JOIN lineas_asiento l ON l.asiento_id=a.id WHERE a.tenant_id=${tenant}::uuid AND a.fecha<=${p.to}::date GROUP BY a.id HAVING count(l.id)<2 OR coalesce(sum(l.debito),0)<>coalesce(sum(l.credito),0) ORDER BY a.fecha,a.numero LIMIT 25`) : [];
            const periods = book ? await tx.execute(sql `SELECT id,nombre,tipo,fecha_inicio::text,fecha_fin::text,estado FROM periodos_contables WHERE tenant_id=${tenant}::uuid AND fecha_inicio<=${p.to}::date ORDER BY fecha_inicio DESC,id LIMIT 25`) : [];
            const duplicates = book ? await tx.execute(sql `SELECT source_type,count(*)::int count FROM asientos_contables WHERE tenant_id=${tenant}::uuid AND fecha<=${p.to}::date AND source_type IS NOT NULL AND referencia_id IS NOT NULL GROUP BY source_type,referencia_id HAVING count(*)>1 ORDER BY count(*) DESC LIMIT 25`) : [];
            const [bank] = book ? await tx.execute(sql `SELECT coalesce(sum(m.monto) FILTER(WHERE m.monto>0),0)::text inflows,coalesce(sum(-m.monto) FILTER(WHERE m.monto<0),0)::text outflows,count(*) FILTER(WHERE m.estado='conciliado')::text reconciled,count(*) FILTER(WHERE m.estado<>'conciliado')::text unreconciled FROM movimientos_banco m JOIN conciliaciones c ON c.id=m.conciliacion_id WHERE c.tenant_id=${tenant}::uuid AND m.fecha BETWEEN ${p.from}::date AND ${p.to}::date`) : [null];
            const comparison: Record<string, unknown> = {};
            if (prev) {
                if (metrics.invoice_total)
                    comparison.invoice_total = compareValues(Number(cur.invoice.invalid) ? null : amount(cur.invoice.total), Number(prev.invoice.invalid) ? null : amount(prev.invoice.total));
                if (metrics.pos_total)
                    comparison.pos_total = compareValues(Number(cur.pos.invalid) ? null : amount(cur.pos.total), Number(prev.pos.invalid) ? null : amount(prev.pos.total));
                if (metrics.registered_expenses)
                    comparison.registered_expenses = compareValues(amount(cur.expense.registered), amount(prev.expense.registered));
            }
            const quality = Number(cur.invoice.invalid) || Number(cur.pos.invalid) ? 'inconsistent' : book?.quality.status ?? 'partial';
            return { version: 'ai003-report-v1', product: c.product, period: p, comparison_period: c.comparison, timezone: c.timezone, timezone_basis: c.timezone_basis, observed_at: observed, partial_period: c.partial_period, comparison_warning: c.comparison_warning, metrics, comparison, inventory: { available: inventoryEnabled, as_of: today, requested_as_of: p.to, quality: p.to === today ? 'partial' : 'unknown', positions: inventory.map(r => ({ ...r, last_sale: posAllowed ? r.last_sale : null })), warehouse_kardex: warehouses, low_stock_scope: 'first25orderedstock; not global exhaustive', valuation_approved: valuationValidated === true, financial_turnover: null, coverage_days: null, limitations: ['Stock operativo actual; no apertura histórica reconstruida. Sin coste aprobado no hay rotación financiera; cobertura/reposición requiere demanda y plazo aprobados.'] }, sales: { channel: c.product === 'facturacion' || !posAllowed ? 'invoice_register' : 'local_POS', top_products: top, top_customers: customers, by_category: categories, customer_concentration: customers.length && scaled(String((c.product === 'facturacion' || !posAllowed ? cur.invoice : cur.pos).total), 2) > 0n ? ratioPercent(String(customers[0].sales), String((c.product === 'facturacion' || !posAllowed ? cur.invoice : cur.pos).total)) : null, limit: 25, quality: 'partial', customer_profitability: null, category_profitability: null, vendor_analysis: null, limitations: ['Totales por ítem sin reasignar descuentos/devoluciones. No se suman canales sin relación inequívoca. No causalidad.'] }, fiscal: { documents: fiscal, resolutions, as_of: today, requested_as_of: p.to, scope: 'current_observed_queue_and_configuration; not historical fiscal states', real_provider_enabled: false, limitations: ['Estados persistentes FE001; HTTP200 no prueba aceptación. Simulado no es aceptación DIAN. No se envía ni recupera desde un análisis.'] }, receivables: { available: posAllowed, scope: 'fiados_only; not added to commercial or book receivables', aging: fiados.aging, quality: Number(fiados.inconsistent) ? 'inconsistent' : 'partial', inconsistency_candidates: String(fiados.inconsistent), unknown_due_count: String(fiados.unknown_due) }, resources: quotas, ai_budgets: aiBudgets, accounting: book ? { ...book, periods, diagnostics, duplicate_candidates: duplicates } : null, bank: bank ? { ...bank, quality: 'partial', scope: 'imported_statement_rows_only', actual_cash_balance: null, limitations: ['Extractos pueden solaparse; no es flujo de caja completo ni proyección.'] } : null, data_consistency: { invalid_invoice_headers: Number(cur.invoice.invalid), invalid_POS_headers: Number(cur.pos.invalid) }, quality, certified: false, external_AI_called: false, AI_credits_consumed: '0', tool_limit: 2, policy_stamp: a.entitlement_stamp, scope: 'authorized_tenant_only', limitations: ['Costos desconocidos no son cero. Ningún dato faltante se completa por IA.', 'Diagnósticos no reparan históricos ni prueban fraude.', 'Sin nómina individual; cuentas por pagar bloqueadas. POS se consulta en su propio producto o en ERP con derecho POS incluido; no se habilita por contratar otro producto independientemente.', 'Vistas empresarial/contable usan los mismos permisos y cálculos.'] };
        });
        const telemetry = await recordQuery(tenant, product, 'report', 'ok', String(report.quality), start);
        return { ...report, telemetry_recorded: telemetry };
    }
    catch (e) {
        await recordQuery(tenant, product, 'report', 'blocked', null, start);
        throw e;
    }
}
async function recordQuery(tenant: string, product: string, kind: string, status: string, quality: string | null, start: bigint) {
    try {
        await db.execute(sql `INSERT INTO ai003_queries(tenant_id,product,kind,status,quality,duration_ms) VALUES(${tenant}::uuid,${product},${kind},${status},${quality},${Math.floor(Number(process.hrtime.bigint() - start) / 1000000)})`);
        return true;
    }
    catch {
        return false; /* Telemetry contains no financial payload; read error is never converted to success. */
    }
}
