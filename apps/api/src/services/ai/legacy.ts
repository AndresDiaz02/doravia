import { AsyncLocalStorage } from 'node:async_hooks';
import type { Request, Response, NextFunction } from 'express';
import type { Product } from '../subscription-lifecycle.service.js';
import type { AITask } from './contracts.js';
import { enqueueAI, readAIOperation } from './gateway.js';
import { processAI } from './worker.js';
const context = new AsyncLocalStorage<{
    tenant: string;
    actor: string;
    product: Product;
    task: AITask;
    key: string;
}>();
export function aiLegacyContext(req: Request, res: Response, next: NextFunction) {
    const path = req.originalUrl;
    let product = req.tenant.plan.product as string;
    if (product === 'origen')
        product = 'facturacion';
    const task: AITask = path.includes('analizar') ? 'extraction' : path.includes('parsear') ? 'classification' : path.includes('/soporte') ? 'support' : path.includes('/fundador') ? 'founder_marketing' : 'conversation';
    if (req.method === 'POST' && (/\/api\/(ia|soporte\/chat|fundador\/ia)/.test(path))) {
        const key = req.header('Idempotency-Key');
        if (!key || key.length < 8)
            return res.status(428).json({ code: 'AI_INTENT_REQUIRED' });
        context.run({ tenant: req.tenantId, actor: req.userId, product: product as Product, task, key }, next);
    }
    else
        next();
}
export const legacyAIClient = { messages: { async create(params: any, _options?: unknown): Promise<any> {
            const c = context.getStore();
            if (!c)
                throw Error('AI_GATEWAY_CONTEXT_REQUIRED');
            const messages = params.messages ?? [];
            let text = '';
            let document: any;
            for (const m of messages) {
                if (typeof m.content === 'string')
                    text += m.content + '\n';
                else if (Array.isArray(m.content))
                    for (const b of m.content) {
                        if (b.type === 'text')
                            text += String(b.text) + '\n';
                        else if (['image', 'document'].includes(b.type))
                            document = { media_type: b.source?.media_type, base64: b.source?.data };
                    }
            }
            const op = await enqueueAI(c.tenant, c.actor, { product: c.product, task: c.task, input: { text, ...(document ? { document } : {}) } }, c.key);
            await processAI(c.tenant, op.id);
            const done = await readAIOperation(c.tenant, c.actor, op.id);
            if (done?.state !== 'succeeded')
                throw Error('AI_REVIEW_REQUIRED');
            if (c.task === 'extraction')
                throw Error('AI_DOCUMENT_REVIEW_SCHEMA_REQUIRED: utiliza /api/ai para campos inciertos sin inventar ceros.');
            return { content: [{ type: 'text', text: done.result.text }], usage: done.usage, simulated: true };
        } } };
export function restrictedLegacyAIFeature(_req: Request, res: Response) { return res.status(409).json({ code: 'AI_GATEWAY_REVIEW_REQUIRED', error: 'Esta función requiere esquema seguro y revisión humana; no se llamó al proveedor.' }); }
