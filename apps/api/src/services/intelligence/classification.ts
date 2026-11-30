import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { analysisAccess } from './service.js';
import { exactObject } from '../ai/contracts.js';
import { safeText } from '../ai/assistant-contracts.js';
export async function classificationSuggestions(t: string, u: string, body: unknown) {
    exactObject(body, ['product', 'concept', 'document_type']);
    if (body.product !== 'erp')
        throw Error('AI_ACCOUNTING_PRODUCT_REQUIRED');
    const concept = safeText(body.concept, 200).trim();
    if (concept.length < 3 || !['expense', 'sale', 'purchase', 'payment', 'unknown'].includes(String(body.document_type)))
        throw Error('AI_CLASSIFICATION_INPUT_INVALID');
    return db.transaction(async (tx) => { await analysisAccess(tx, t, u, 'erp'); const types = body.document_type === 'expense' ? ['gasto'] : body.document_type === 'sale' ? ['ingreso'] : body.document_type === 'purchase' ? ['activo', 'costo'] : ['activo', 'pasivo', 'gasto', 'ingreso', 'costo']; const rows = await tx.execute(sql `SELECT id,codigo,nombre,tipo FROM cuentas_contables WHERE tenant_id=${t}::uuid AND activo AND tipo IN (${sql.join(types.map(t => sql `${t}`), sql `, `)}) AND position(lower(${concept}) in lower(nombre))>0 ORDER BY codigo,id LIMIT 5`); return { suggestions: rows.map(r => ({ ...r, justification: 'Coincidencia textual literal en cuenta propia activa y naturaleza candidata; no decisión contable', source: ['cuentas_contables'], alternatives: 'Otras cuentas requieren evaluación especializada', warnings: ['No inferir tratamiento tributario. Revisar naturaleza, documento y configuración empresarial.'] })), missing: rows.length ? [] : ['No hay coincidencia suficiente en cuentas propias. No se inventa una cuenta ni se adopta automáticamente una cuenta del sistema.'], source: 'authorized_chart_literal_match_v1', method: 'deterministic_search_not_model_reasoning', as_of: new Date().toISOString(), certified: false, review_required: true, execution_enabled: false, AI_credits_consumed: '0' }; });
}
