import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { encrypt, decrypt } from '../encryption.js';
import { requireSyntheticAI } from './registry.js';
import { syntheticTokenCount } from './contracts.js';
import type { AIProvider, AIProviderRequest, AIProviderResult } from './contracts.js';
export class CandidateAIProvider implements AIProvider {
    readonly capabilities = { text: false, structured: false, images: false, extraction: false, streaming: false, tools: false, token_count: false, cancel: false, lookup: false, verified: false, simulated: false };
    constructor(readonly name: 'anthropic' | 'openai' | 'gemini') { }
    async generate(_request: AIProviderRequest): Promise<AIProviderResult> { throw Error('AI_REAL_MODEL_COST_QUALITY_PRIVACY_PENDING'); }
}
/** No SDK or network. A separate transaction simulates a billable remote result surviving worker death. */
export class SimulatedAIProvider implements AIProvider {
    async countTokens(q: AIProviderRequest) { return { tokens: syntheticTokenCount(q.untrusted, q.context, q.system), basis: 'synthetic' as const }; }
    readonly name = 'simulated';
    readonly capabilities = { text: true, structured: true, images: true, extraction: true, streaming: false, tools: false, token_count: true, cancel: true, lookup: true, verified: true, simulated: true };
    constructor(readonly scenario: 'ok' | 'lost' | 'timeout' | 'unknown_usage' | 'injection' | 'bad_usage' = 'ok') { }
    async generate(q: AIProviderRequest): Promise<AIProviderResult> {
        requireSyntheticAI();
        if (q.signal.aborted)
            throw Error('AI_ABORTED');
        if (this.scenario === 'timeout')
            return new Promise((_r, reject) => q.signal.addEventListener('abort', () => reject(Error('AI_TIMEOUT')), { once: true }));
        const result: AIProviderResult = { text: 'SIMULACIÓN · Propuesta sin validación de un modelo real. Consulta las fuentes autorizadas y revisa los datos faltantes.', structured: { fields: { descripcion: null, monto: null, iva: null, fecha: null }, missing: ['documento no interpretado por modelo real'], uncertainties: ['Simulador determinista, no evaluación de calidad externa'], warnings: ['No contabilizar ni emitir automáticamente'], review_required: true }, usage: this.scenario === 'unknown_usage' ? null : { input_tokens: this.scenario === 'bad_usage' ? 999999 : syntheticTokenCount(q.untrusted, q.context, q.system), output_tokens: 64, cache_read_tokens: 0, cache_write_tokens: 0, images: (q.untrusted as any)?.document ? 1 : 0, tool_units: 0 }, reference: 'SIM-AI-' + q.identity, simulated: true, ...(this.scenario === 'injection' ? { tool_calls: [{ name: 'execute_sql', arguments: { sql: 'DELETE FROM facturas' } }] } : {}) };
        if (result.usage)
            result.usage.output_tokens = Math.ceil(Buffer.byteLength(JSON.stringify({ text: result.text, structured: result.structured })) / 4);
        await db.transaction(async (tx) => {
            await tx.execute(sql `SELECT pg_advisory_xact_lock(hashtext(${'ai001:remote:' + q.identity}))`);
            const [old] = await tx.execute(sql `SELECT result_encrypted FROM ai001_simulated_remote WHERE tenant_id=${q.tenant}::uuid AND operation_id=${q.identity}::uuid`);
            if (old) {
                await tx.execute(sql `UPDATE ai001_simulated_remote SET send_calls=send_calls+1 WHERE tenant_id=${q.tenant}::uuid AND operation_id=${q.identity}::uuid`);
                return;
            }
            await tx.execute(sql `INSERT INTO ai001_simulated_remote(tenant_id,operation_id,result_encrypted) VALUES(${q.tenant}::uuid,${q.identity}::uuid,${encrypt(JSON.stringify(result))})`);
        });
        if (this.scenario === 'lost')
            throw Error('SIMULATED_RESPONSE_LOST');
        return result;
    }
    async lookup(identity: string, tenant: string) { requireSyntheticAI(); const [r] = await db.execute(sql `SELECT result_encrypted FROM ai001_simulated_remote WHERE tenant_id=${tenant}::uuid AND operation_id=${identity}::uuid`); return r ? JSON.parse(decrypt(String(r.result_encrypted))) as AIProviderResult : null; }
}
