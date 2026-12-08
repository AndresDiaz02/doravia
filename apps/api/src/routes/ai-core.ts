import {publicErrorMessage} from '../lib/safe-router.js';
import intelligenceRouter from './ai-intelligence.js';
import assistantRouter from './ai-assistant.js';
import { authorizeAI } from '../services/ai/authorization.js';
import { Router } from "../lib/safe-router.js";
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { enqueueAI, readAIOperation, publicAIOperation } from '../services/ai/gateway.js';
import { cancelAI, recoverAI } from '../services/ai/worker.js';
import { aiAvailability } from '../services/ai/management.js';
import { runAITool, AI_TOOLS } from '../services/ai/tools.js';
import { exactObject } from '../services/ai/contracts.js';
import type { Product } from '../services/subscription-lifecycle.service.js';
const router = Router();
router.use((req, res, next) => {
    if (req.method !== 'GET' && (!req.header('Idempotency-Key') || req.header('Idempotency-Key')!.length < 8 || req.header('Idempotency-Key')!.length > 200))
        return res.status(428).json({ code: 'AI_INTENT_REQUIRED', error: 'Conserva una clave por intención de IA.' });
    next();
});
async function auditDenial(req: import('express').Request, error: unknown) {
    const message = publicErrorMessage(error, '');
    const code = /^AI_[A-Z0-9_]{3,75}$/.test(message) ? message : 'AI_INTERNAL_REVIEW_REQUIRED';
    try {
        await db.execute(sql `INSERT INTO ai001_events(tenant_id,event,metadata) VALUES(${req.tenantId}::uuid,'request_denied',${JSON.stringify({ actor: req.userId, code })}::jsonb)`);
    }
    catch { /* No payload or secret is logged when the audit database is unavailable. */ }
}
const fail = (res: any) => res.status(409).json({ code: 'AI_ACTION_REVIEW_REQUIRED', error: 'IA no disponible: revisa permisos, plan, privacidad, créditos o presupuesto. No se confirmó otra llamada.' });
router.use('/analisis',intelligenceRouter);
router.use(assistantRouter);
router.use((_req,res,next)=>{res.header('Cache-Control','private, no-store');next();});
router.get('/disponibilidad', async (req, res) => {
    try {
        return res.json(await aiAvailability(req.tenantId, req.userId, String(req.query.product ?? req.tenant.plan.product) as Product));
    }
    catch (error) {
        await auditDenial(req, error);
        return fail(res);
    }
});
router.get('/solicitudes', async (req, res) => {
    try {
        const rows = await db.execute(sql `SELECT id,conversation_id,product,task,state,model_id,provider,model_name,credit_units,max_cost_minor,actual_cost_minor,cost_status,error_code,usage,duration_ms,created_at FROM ai001_operations WHERE tenant_id=${req.tenantId}::uuid AND user_id=${req.userId}::uuid AND expires_at>clock_timestamp() ORDER BY created_at DESC,id DESC LIMIT 50`);
        const permitted = [];
        const checks = new Map<string, boolean>();
        for (const o of rows) {
            const k = o.product + ':' + o.task;
            if (!checks.has(k)) {
                try {
                    await db.transaction(tx => authorizeAI(tx, req.tenantId, req.userId, o.product as Product, o.task as any));
                    checks.set(k, true);
                }
                catch {
                    checks.set(k, false);
                }
            }
            if (checks.get(k))
                permitted.push(publicAIOperation(o));
        }
        return res.json({ data: permitted, simulated: true });
    }
    catch (error) {
        await auditDenial(req, error);
        return fail(res);
    }
});
router.post('/solicitudes', async (req, res) => {
    try {
        return res.status(202).json(await enqueueAI(req.tenantId, req.userId, req.body, req.header('Idempotency-Key')!));
    }
    catch (error) {
        await auditDenial(req, error);
        return fail(res);
    }
});
router.get('/solicitudes/:id', async (req, res) => {
    try {
        const o = await readAIOperation(req.tenantId, req.userId, req.params.id as string);
        return o ? res.json(o) : res.status(404).json({ error: 'Solicitud no encontrada.' });
    }
    catch (error) {
        await auditDenial(req, error);
        return fail(res);
    }
});
router.post('/solicitudes/:id/cancelar', async (req, res) => {
    try {
        return res.json(await cancelAI(req.tenantId, req.userId, req.params.id as string));
    }
    catch (error) {
        await auditDenial(req, error);
        return fail(res);
    }
});
router.post('/solicitudes/:id/recuperar', async (req, res) => {
    try {
        const o = await readAIOperation(req.tenantId, req.userId, req.params.id as string);
        if (!o)
            return res.status(404).json({ error: 'Solicitud no encontrada.' });
        return res.status(202).json({ recovered: await recoverAI(req.tenantId, req.params.id as string), repeated_generation: false });
    }
    catch (error) {
        await auditDenial(req, error);
        return fail(res);
    }
});
router.get('/herramientas', (_req, res) => res.json({ data: AI_TOOLS, execution: 'readonly; independent server permission validation required' }));
router.post('/herramientas/:name', async (req, res) => {
    try {
        exactObject(req.body, ['product', 'arguments']);
        return res.json(await runAITool(req.tenantId, req.userId, req.body.product as Product, req.params.name as string, req.body.arguments));
    }
    catch (error) {
        await auditDenial(req, error);
        return fail(res);
    }
});
router.get('/conversaciones/:id', async (req, res) => {
    try {
        const [c] = await db.execute(sql `SELECT id,product,expires_at FROM ai001_conversations WHERE tenant_id=${req.tenantId}::uuid AND user_id=${req.userId}::uuid AND id=${req.params.id}::uuid AND expires_at>clock_timestamp()`);
        if (!c)
            return res.status(404).json({ error: 'Conversación no encontrada.' });
        const rows = await db.execute(sql `SELECT id FROM ai001_operations WHERE tenant_id=${req.tenantId}::uuid AND conversation_id=${String(c.id)}::uuid AND user_id=${req.userId}::uuid ORDER BY created_at,id LIMIT 50`);
        const history = [];
        for (const o of rows)
            history.push(await readAIOperation(req.tenantId, req.userId, String(o.id)));
        return res.json({ id: c.id, expires_at: c.expires_at, history, memory: 'bounded by conversation and retention; no permanent cross-company memory' });
    }
    catch (error) {
        await auditDenial(req, error);
        return fail(res);
    }
});
router.post('/acciones', (_req, res) => res.status(409).json({ code: 'AI_AUTONOMOUS_ACTIONS_DISABLED' }));
router.post('/stream', (_req, res) => res.status(409).json({ code: 'AI_STREAMING_CAPABILITY_UNVERIFIED' }));
export default router;
