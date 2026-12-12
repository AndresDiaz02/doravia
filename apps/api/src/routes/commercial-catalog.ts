import{LAUNCH_CATALOG,LAUNCH_CATALOG_VERSION,catalogHistory,launchScenario,launchMatrix}from'@workspace/shared';
import{sharedPoolSummary,quoteLaunch,readLaunchQuote,catalogLaunchHistory}from'../services/commercial-launch.service.js';
import{analyzeCommercialScenario,authorizedCommercialQuote}from'@workspace/shared';
import{commercialSubscriptions,commercialDashboard,requestCommercialChange,registerCommercialReferral,reviewCommercialCommission,reviewSimulatedRefund}from'../services/commercial-monetization.service.js';
import { Router } from "../lib/safe-router.js";
import { COMMERCIAL_CATALOG, catalogPrice as commercialPrice, catalogOffer as commercialOffer, catalogPackage as commercialPackage, simulateProfitability } from '@workspace/shared';
import { authenticate } from '../middleware/auth.js';
import { requireFundador } from '../middleware/fundador.js';
const router = Router();
router.get('/launch/pool',authenticate,async(q,s)=>{try{return s.json(await sharedPoolSummary(q.tenantId,q.userId));}catch{return s.status(403).json({code:'POOL_PERMISSION_REQUIRED'});}});
router.get('/launch',(_q,s)=>s.json({catalog:LAUNCH_CATALOG,history:catalogHistory()}));
router.post('/launch/scenario',requireFundador,(q,s)=>{try{return s.json(launchScenario(q.body));}catch{return s.status(422).json({code:'COM004_SCENARIO_INVALID'});}});
router.get('/launch/matrix',requireFundador,(_q,s)=>s.json(launchMatrix()));
router.get('/launch/history',requireFundador,async(_q,s,n)=>{try{s.json(await catalogLaunchHistory());}catch(e){n(e);}});
router.post('/launch/quotes',authenticate,async(q,s)=>{try{return s.json(await quoteLaunch(q.tenantId,q.userId,q.body,q.header('Idempotency-Key')??''));}catch{return s.status(409).json({code:'COM004_QUOTE_REVIEW_REQUIRED'});}});
router.get('/launch/quotes/:id',authenticate,async(q,s)=>{try{return s.json(await readLaunchQuote(q.tenantId,q.userId,q.params.id));}catch{return s.status(403).json({code:'QUOTE_NOT_OWNED'});}});
router.get('/', (_req, res) => res.json(COMMERCIAL_CATALOG));
router.get('/quote', (req, res) => { try {
    const sku = String(req.query.sku ?? ''), cycle = String(req.query.cycle ?? 'anual');
    const version=String(req.query.catalog_version??COMMERCIAL_CATALOG.version);
    const item = commercialOffer(sku,version) ?? commercialPackage(sku,version);
    const amount = commercialPrice(sku, cycle,version);
    return res.json({ ...authorizedCommercialQuote(sku,cycle),catalog_version: version, sku, cycle, amount_cop: amount, currency: 'COP', name: item!.name, provisional: true, purchasable: false, reason: 'Validaciones comerciales, fiscales y Bold pendientes' });
}
catch {
    return res.status(422).json({ error: 'SKU o modalidad no disponible' });
} });
router.get('/monetization/metrics',requireFundador,async(_req,res,next)=>{try{return res.json(await commercialDashboard());}catch(e){next(e);}});
router.post('/monetization/scenario',requireFundador,(req,res)=>{try{return res.json(analyzeCommercialScenario(req.body));}catch{return res.status(422).json({code:'COMMERCIAL_SCENARIO_INVALID'});}});
router.get('/subscriptions',authenticate,async(req,res,next)=>{try{return res.json(await commercialSubscriptions(req.tenantId,req.userId));}catch(e){next(e);}});
router.post('/subscription-request',authenticate,async(req,res)=>{try{return res.json(await requestCommercialChange(req.tenantId,req.userId,req.body,req.header('Idempotency-Key')??''));}catch{return res.status(409).json({code:'COMMERCIAL_CHANGE_REVIEW_REQUIRED'});}});
router.post('/monetization/referral',requireFundador,async(req,res)=>{try{return res.json(await registerCommercialReferral(req.body.tenant_id,req.userId,req.body.accountant_id,req.header('Idempotency-Key')??''));}catch{return res.status(409).json({code:'COMMERCIAL_REFERRAL_REVIEW_REQUIRED'});}});
router.post('/monetization/commission',requireFundador,async(req,res)=>{try{return res.json(await reviewCommercialCommission(req.body.tenant_id,req.userId,req.body.payment_id,req.body.indirect_tax_cop,req.header('Idempotency-Key')??''));}catch{return res.status(409).json({code:'COMMERCIAL_COMMISSION_REVIEW_REQUIRED'});}});
router.post('/monetization/refund',requireFundador,async(req,res)=>{try{return res.json(await reviewSimulatedRefund(req.body.tenant_id,req.userId,req.body.payment_id,req.body,req.header('Idempotency-Key')??''));}catch{return res.status(409).json({code:'COMMERCIAL_REFUND_REVIEW_REQUIRED'});}});
router.post('/simulate', authenticate, requireFundador, (req, res) => { try {
    return res.json(simulateProfitability(req.body));
}
catch {
    return res.status(422).json({ error: 'Escenario inválido' });
} });
export default router;
