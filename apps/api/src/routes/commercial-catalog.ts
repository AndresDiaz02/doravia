import { Router } from "../lib/safe-router.js";
import { COMMERCIAL_CATALOG, commercialPrice, commercialOffer, commercialPackage, simulateProfitability } from '@workspace/shared';
import { authenticate } from '../middleware/auth.js';
import { requireFundador } from '../middleware/fundador.js';
const router = Router();
router.get('/', (_req, res) => res.json(COMMERCIAL_CATALOG));
router.get('/quote', (req, res) => { try {
    const sku = String(req.query.sku ?? ''), cycle = String(req.query.cycle ?? 'anual');
    const item = commercialOffer(sku) ?? commercialPackage(sku);
    const amount = commercialPrice(sku, cycle);
    return res.json({ catalog_version: COMMERCIAL_CATALOG.version, sku, cycle, amount_cop: amount, currency: 'COP', name: item!.name, provisional: true, purchasable: false, reason: 'Validaciones comerciales, fiscales y Bold pendientes' });
}
catch {
    return res.status(422).json({ error: 'SKU o modalidad no disponible' });
} });
router.post('/simulate', authenticate, requireFundador, (req, res) => { try {
    return res.json(simulateProfitability(req.body));
}
catch {
    return res.status(422).json({ error: 'Escenario inválido' });
} });
export default router;
