import { scaled } from '../../lib/valuation-decimal.js';
export function recommendations(report: any) {
    const rows: any[] = [];
    const add = (id: string, fact: string, source: string[], suggestion: string, missing: string) => rows.push({ id, kind: 'deterministic_suggestion', fact, inference: 'Atención sugerida, no causalidad ni fraude confirmado', source, period: report.period, as_of: report.observed_at, suggestion, missing, guaranteed_outcome: false, execution_enabled: false });
    if (report.metrics.verified_net_profit?.value === null)
        add('profit_unknown', 'No hay utilidad neta verificable', ['FIN001', 'FIN002'], 'Revisar costos, impuestos, auxiliares y calidad antes de tomar decisiones de rentabilidad.', 'Validación especializada y fuentes completas.');
    const depleted = report.inventory.positions.filter((p: any) => p.stock !== null && scaled(String(p.stock), 4) <= 0n);
    if (depleted.length)
        add('stock_observed', `${depleted.length} productos de la muestra con existencia no positiva`, ['productos'], 'Revisar movimientos, aperturas y demanda antes de proponer reposición.', 'La muestra no es inventario exhaustivo; no se fija compra ni costo.');
    if (report.metrics.overdue_fiados?.value && scaled(report.metrics.overdue_fiados.value, 2) > 0n)
        add('overdue_observed', 'Existen saldos de fiados con vencimiento registrado anterior al corte', ['fiados', 'abonos_fiado'], 'Preparar un borrador de seguimiento y confirmar el saldo con el cliente.', 'Vencimientos desconocidos y cartera contable no conciliada; no enviar automáticamente.');
    if (report.accounting?.diagnostics.length)
        add('ledger_inconsistent', 'Se observaron asientos vacíos o desequilibrados', ['asientos_contables', 'lineas_asiento'], 'Revisión por contador autorizado; conservar evidencias y aplicar ajustes aprobados.', 'No reparar históricos automáticamente ni asumir fraude.');
    if (report.fiscal.documents.some((d: any) => ['unknown', 'effects_pending', 'manual_review'].includes(d.state)))
        add('fiscal_recovery', 'Existen documentos con resultado ambiguo o efectos pendientes', ['fe001_documents'], 'Revisar cola y evidencias FE001 mediante los flujos autorizados.', 'No reenviar ni considerar aceptado por HTTP200; FE002 pendiente.');
    return rows.slice(0, 5);
}
export function reportNarrative(report: any) { return { title: 'Resumen empresarial de datos registrados', period: report.period, as_of: report.observed_at, quality: report.quality, facts: Object.entries(report.metrics).slice(0, 25).map(([id, m]: any) => ({ id, value: m.value, unit: m.unit, quality: m.quality, source: m.source, limitation: m.limitations[0] ?? null })), recommendations: recommendations(report), limitations: report.limitations, model_generated: false, certified: false }; }
