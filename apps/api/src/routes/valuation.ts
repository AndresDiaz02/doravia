import {receiveMerchandise} from '../services/merchandise.service.js';
import {publicErrorMessage} from '../lib/safe-router.js';
import { Router } from "../lib/safe-router.js";
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { openValuation, executeValuation } from '../services/valuation.service.js';
import { financialProtocol } from '../middleware/financial-protocol.js';
import { requireContableOperativo } from '../middleware/require-plan-feature.js';
const router = Router();
router.use(requireContableOperativo);
router.get('/', async (req, res) => res.json(await db.execute(sql `SELECT tenant_id,method,stage,negative_allowed,created_at FROM fin002_policies WHERE tenant_id=${req.tenantId}::uuid`)));
router.post('/apertura', financialProtocol, async (req, res) => {
    try {
        if (req.body.ledger_entry_id && req.body.authorized !== true)
            return res.status(409).json({error:'Confirma la revisión del asiento antes de abrir.'});
        if (!req.body.evidence?.trim()) return res.status(409).json({error:'Se requiere evidencia de apertura.'});
        return res.status(201).json(await openValuation(req.tenantId, {...req.body, evidence:req.userId+' · '+req.body.evidence.trim()},  req.header('Idempotency-Key')!));
    }
    catch (err) {
        return res.status(409).json({ error: publicErrorMessage(err, 'Revisión de apertura requerida') });
    }
});
router.post('/operacion', financialProtocol, async (req, res) => {
    try {
        if (req.body.kind === 'receipt') return res.status(409).json({error:'Usa la recepción con proveedor y documento.',code:'SUPPLIER_DOCUMENT_REQUIRED'});
        if (req.body.kind === 'issue')
            return res.status(409).json({ error: 'DOCUMENT_TRANSACTION_REQUIRED', detail: 'La salida de venta solo se aplica dentro de la transacción del documento comercial.' });
        return res.status(201).json(await executeValuation(req.tenantId, req.body, req.header('Idempotency-Key')!));
    }
    catch (err) {
        return res.status(409).json({ error: publicErrorMessage(err, 'Revisión de política requerida') });
    }
});
router.post('/recepcion', financialProtocol, async (req,res)=>{
    try {
        res.status(201).json(await receiveMerchandise(req.tenantId,req.userId,req.header('Idempotency-Key')!,req.body));
    } catch (err) {
        res.status(409).json({error:publicErrorMessage(err,'Revisa el documento, el proveedor y la apertura.')});
    }
});
export default router;
