import type { Request, Response, NextFunction } from 'express';
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
/** Explicitly approved compatibility for old clients; new installations fail closed.
 * Not a session/tenant selector: identity always comes from authenticated middleware. */
export async function financialProtocol(req: Request, res: Response, next: NextFunction) {
    if (!['POST', 'PATCH', 'DELETE'].includes(req.method))
        return next();
    const key = req.header('Idempotency-Key');
    if (key && key.length >= 8 && key.length <= 200)
        return next();
    try {
        const [compat] = await db.execute(sql `SELECT enabled FROM fin002_legacy_compat WHERE tenant_id=${req.tenantId}::uuid AND enabled=true AND length(trim(evidence))>0`);
        if (compat && req.header('X-Doravia-Financial-Protocol') !== '2')
            return next();
        return res.status(428).json({ error: 'Requiere una intención financiera persistente para reintentar de forma segura.', code: 'FINANCIAL_INTENT_REQUIRED' });
    }
    catch (error) {
        return next(error);
    }
}
