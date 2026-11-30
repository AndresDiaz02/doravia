import { businessIntelligence } from './service.js';
import { reportNarrative } from './recommendations.js';
import { safeCSV } from './contracts.js';
import { exactObject } from '../ai/contracts.js';
export async function exportIntelligence(t: string, u: string, body: unknown) {
    exactObject(body, ['request', 'format']);
    if (!['json', 'csv'].includes(String(body.format)))
        throw Error('AI_REPORT_FORMAT_INVALID');
    const report = await businessIntelligence(t, u, body.request);
    const narrative = reportNarrative(report);
    if (body.format === 'json')
        return { filename: 'doravia-analisis-' + report.period.to + '.json', media_type: 'application/json', content: JSON.stringify({ report, narrative, warning: 'Datos registrados no certificados; sin envío a terceros' }, null, 2) };
    const rows = [['indicator', 'value', 'unit', 'currency', 'from', 'to', 'as_of', 'quality', 'source', 'formula', 'limitations'], ...Object.entries(report.metrics).map(([k, v]: any) => [k, v.value, v.unit, v.currency, v.period.from, v.period.to, v.as_of, v.quality, v.source.join(';'), v.formula, v.limitations.join(';')])];
    return { filename: 'doravia-analisis-' + report.period.to + '.csv', media_type: 'text/csv', content: rows.map(r => r.map(safeCSV).join(',')).join('\r\n') };
}
