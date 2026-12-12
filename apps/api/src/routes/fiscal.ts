import{plemsiReadiness}from'../services/fiscal/plemsi-readiness.js';
import{fiscalProviderCatalogue,providerConfiguration,configureProviderCandidate,fiscalQuotaSummary}from'../services/fiscal/provider-config.js';
import {payrollAccess} from '../services/payroll/service.js';
import { type Request, type Response, type NextFunction } from "express";
import { Router } from "../lib/safe-router.js";
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { fiscalPublicLabel } from '@workspace/shared';
import { financialProtocol } from '../middleware/financial-protocol.js';
import { prepareFiscalDocument } from '../services/fiscal/prepare.js';
import { createFiscalInvoiceDraft } from '../services/fiscal/invoice-draft.js';
import { listFiscalDocuments, fiscalDocumentDetail, fiscalEvidenceContent, requestFiscalRecovery, cancelBeforeFiscalSend, fiscalOperationsMetrics, publicFiscalDocument } from '../services/fiscal/queries.js';
import PDFDocument from 'pdfkit';
const router = Router();
function reader(req: Request, res: Response, next: NextFunction) {
    if (!['admin', 'vendedor', 'contador'].includes(req.userRole))
        return res.status(403).json({ code: 'FISCAL_PERMISSION_REQUIRED', error: 'No tienes permisos de consulta fiscal.' });
    next();
}
function writer(req: Request, res: Response, next: NextFunction) {
    if (!['admin', 'vendedor'].includes(req.userRole))
        return res.status(403).json({ code: 'FISCAL_PERMISSION_REQUIRED', error: 'La preparación requiere un operador autorizado.' });
    next();
}
function error(res: Response) { return res.status(409).json({ error: 'La operación fiscal requiere revisión de configuración, permisos, cupos o política. No se confirmó otra emisión.', code: 'FISCAL_ACTION_REVIEW_REQUIRED' }); }
router.use(reader);
router.use('/documentos/:id',async(req,res,next)=>{if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(req.params.id)))return next();try{const [d]=await db.execute(sql`SELECT kind FROM fe001_documents WHERE tenant_id=${req.tenantId}::uuid AND id=${req.params.id}::uuid`);if(['nomina_electronica','ajuste_nomina'].includes(String(d?.kind)))await db.transaction(tx=>payrollAccess(tx,req.tenantId,req.userId));return next();}catch{return res.status(403).json({code:'PAYROLL_FISCAL_PERMISSION_REQUIRED'});}});

// New fiscal mutations never inherit legacy clients' missing-key exception.
router.use((req, res, next) => {
    const key = req.header('Idempotency-Key');
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && (!key || key.length < 8 || key.length > 200))
        return res.status(428).json({ code: 'FISCAL_INTENT_REQUIRED', error: 'Conserva una clave idempotente por intención fiscal.' });
    next();
});
router.get('/plemsi/habilitacion',async(req,res)=>{try{return res.json(await plemsiReadiness(req.tenantId,req.userId));}catch{return res.status(403).json({code:'FISCAL_CONFIG_PERMISSION_REQUIRED'});}});
router.get('/proveedores',(_req,res)=>res.json({providers:fiscalProviderCatalogue(),real_emission_enabled:false}));
router.get('/proveedores/configuracion',async(req,res,next)=>{try{return res.json(await providerConfiguration(req.tenantId,req.userId));}catch{return res.status(403).json({code:'FISCAL_CONFIG_PERMISSION_REQUIRED'});}});
router.post('/proveedores/configuracion',financialProtocol,async(req,res)=>{try{return res.json(await configureProviderCandidate(req.tenantId,req.userId,req.body));}catch{return res.status(409).json({code:'FISCAL_PROVIDER_CONFIG_REVIEW_REQUIRED',error:'Revisa permisos, versión y configuración candidata. No se habilitó emisión real.'});}});
router.get('/cupos',async(req,res,next)=>{try{return res.json(await fiscalQuotaSummary(req.tenantId));}catch(e){next(e);}});
router.get('/configuracion', async (req, res, next) => {
    try {
        const [s] = await db.execute(sql `SELECT provider,enabled,simulated FROM fe001_settings WHERE tenant_id=${req.tenantId}::uuid`);
        const scopes = await db.execute(sql `SELECT id,kind,prefix,range_from,range_to,valid_from,valid_to,next_number,simulated FROM fe001_scopes WHERE tenant_id=${req.tenantId}::uuid ORDER BY kind,created_at`);
        return res.json({ provider: s?.provider ?? 'plemsi', enabled: s?.enabled === true, simulated: s?.simulated === true, real_provider_validated: false, commercial_activation: false, scopes });
    }
    catch (e) {
        next(e);
    }
});
router.get('/documentos', async (req, res, next) => {
    try {
        return res.json({ data: (await listFiscalDocuments(req.tenantId, Number(req.query.limit ?? 50))).filter(d=>!['nomina_electronica','ajuste_nomina'].includes(String(d.kind))) });
    }
    catch (e) {
        next(e);
    }
});
router.get('/metricas', async (req, res, next) => {
    try {
        return res.json(await fiscalOperationsMetrics(req.tenantId));
    }
    catch (e) {
        next(e);
    }
});
router.get('/documentos/:id', async (req, res, next) => {
    try {
        const d = await fiscalDocumentDetail(req.tenantId, req.params.id as string);
        return d ? res.json(d) : res.status(404).json({ error: 'Documento no encontrado.' });
    }
    catch (e) {
        next(e);
    }
});
router.post('/facturas/borrador', writer, financialProtocol, async (req, res) => {
    try {
        const d = await createFiscalInvoiceDraft(req.tenantId, req.userId, req.body, req.header('Idempotency-Key')!);
        return res.status(201).json({ id: d.id, estado: 'borrador', message: 'Borrador local; no equivale a aceptación fiscal.', simulated: true });
    }
    catch {
        return error(res);
    }
});
router.post('/documentos/preparar', writer, financialProtocol, async (req, res) => {
    try {
        const d = await prepareFiscalDocument(req.tenantId, req.userId, req.body, req.header('Idempotency-Key')!);
        return res.status(202).json(publicFiscalDocument(d));
    }
    catch {
        return error(res);
    }
});
router.post('/documentos/:id/recuperar', financialProtocol, async (req, res) => {
    try {
        return res.status(202).json(await requestFiscalRecovery(req.tenantId, req.params.id as string, req.userId, String(req.body.motivo ?? ''), req.header('Idempotency-Key')!));
    }
    catch {
        return error(res);
    }
});
router.post('/documentos/:id/cancelar-antes-envio', writer, financialProtocol, async (req, res) => {
    try {
        return res.json(await cancelBeforeFiscalSend(req.tenantId, req.params.id as string, req.userId, req.header('Idempotency-Key')!));
    }
    catch {
        return error(res);
    }
});
router.get('/documentos/:id/evidencias/:evidence', async (req, res, next) => {
    try {
        const e = await fiscalEvidenceContent(req.tenantId, req.params.id as string, req.params.evidence as string);
        if (!e)
            return res.status(404).json({ error: 'Evidencia no encontrada.' });
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('Content-Disposition', 'attachment; filename="evidencia-fiscal' + (e.simulated ? '-SIMULADA' : '') + '.txt"');
        return res.type('text/plain').send(e.content);
    }
    catch (e) {
        next(e);
    }
});
router.get('/documentos/:id/representacion.pdf', async (req, res, next) => {
    try {
        const d = await fiscalDocumentDetail(req.tenantId, req.params.id as string);
        if (!d)
            return res.status(404).json({ error: 'Documento no encontrado.' });
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('Content-Disposition', 'attachment; filename="representacion-fiscal.pdf"');
        res.type('application/pdf');
        const pdf = new PDFDocument({ size: 'A4' });
        pdf.pipe(res);
        pdf.fontSize(18).text(d.simulated ? 'SIMULACIÓN — SIN VALIDEZ FISCAL' : 'Representación de seguimiento fiscal');
        pdf.fontSize(12).moveDown().text('Doravia · ' + d.kind).text(d.prefix + ' ' + d.number).text(d.label).text('Identidad interna: ' + d.id).text('Consultar evidencia y estado; esta representación no certifica cumplimiento DIAN.');
        pdf.end();
    }
    catch (e) {
        next(e);
    }
});
// No live webhook contract is registered; this endpoint cannot receive confirmations.
router.post('/webhooks/:provider', (_req, res) => res.status(409).json({ code: 'FISCAL_WEBHOOK_CONTRACT_UNVERIFIED' }));
export default router;
