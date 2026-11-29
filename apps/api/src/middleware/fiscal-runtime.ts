import type { Request, Response, NextFunction } from 'express';
import { allowLegacyFiscalFixture } from '../services/fiscal/safety.js';
/** Old HTTP-success emission paths are retained for historical mocked fixtures
 * only. No environment flag enables them against a remote/production database. */
export async function legacyFiscalBoundary(req: Request, res: Response, next: NextFunction) {
    try {
        if (await allowLegacyFiscalFixture(req.tenantId))
            return next();
        return res.status(409).json({ error: 'La emisión directa está restringida. Consulta el estado fiscal y completa la validación del proveedor.', code: 'FE001_FISCAL_RECOVERY_REQUIRED' });
    }
    catch (error) {
        return next(error);
    }
}
