import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { authorizeAI } from './authorization.js';
import { exactObject } from './contracts.js';
import { financialSnapshot } from '../financial-query.service.js';
import type { Product } from '../subscription-lifecycle.service.js';
import { currentAccess, assertStamp } from '../session-access.service.js';
export const AI_TOOLS = [{ name: 'nova.customers', product: 'facturacion', status: 'readonly' }, { name: 'nova.invoices', product: 'facturacion', status: 'readonly' }, { name: 'nova.billed_income', product: 'facturacion', status: 'readonly' }, { name: 'nova.pending', product: 'facturacion', status: 'readonly' }, { name: 'nova.quota', product: 'facturacion', status: 'readonly' }, { name: 'orbita.financial_snapshot', product: 'erp', status: 'readonly' }, { name: 'orbita.inventory', product: 'erp', status: 'readonly' }, { name: 'orbita.sales', product: 'erp', status: 'readonly' }, { name: 'orbita.expenses', product: 'erp', status: 'partial' }, { name: 'orbita.receivables', product: 'erp', status: 'partial' }, { name: 'orbita.payables', product: 'erp', status: 'blocked' }, { name: 'pos.sold_products', product: 'pos', status: 'readonly' }, { name: 'pos.movements', product: 'pos', status: 'readonly' }, { name: 'pos.sales', product: 'pos', status: 'readonly' }, { name: 'pos.stock', product: 'pos', status: 'readonly' }, { name: 'pos.turns', product: 'pos', status: 'readonly' }, { name: 'pos.fiados', product: 'pos', status: 'readonly' }, { name: 'nomina.aggregate', product: 'nomina', status: 'blocked' }, { name: 'nomina.periods', product: 'nomina', status: 'blocked' }, { name: 'nomina.pending', product: 'nomina', status: 'blocked' }, {name:'nova.business_indicators',product:'facturacion',status:'readonly'}, {name:'orbita.business_indicators',product:'erp',status:'readonly'}, {name:'pos.business_indicators',product:'pos',status:'readonly'}] as const;
export async function runAITool(tenant: string, actor: string, product: Product, name: string, args: unknown) {
    const tool = AI_TOOLS.find(t => t.name === name);
    if (!tool || tool.product !== product || tool.status === 'blocked')
        throw Error('AI_TOOL_NOT_AUTHORIZED');
    if(name.endsWith('.business_indicators')){exactObject(args,['as_of','from']);const {businessIntelligence}=await import('../intelligence/service.js');const r=await businessIntelligence(tenant,actor,{product,period:{from:args.from??args.as_of,to:args.as_of}});return {tool:name,scope:'authorized_tenant_only',as_of:r.period.to,origin:['AI003','FIN001/2'],data_classification:'financial',quality:r.quality,certified:false,data:{period:r.period,metrics:Object.fromEntries(Object.entries(r.metrics).slice(0,8).map(([k,v])=>[k,{value:v.value,quality:v.quality,formula:v.formula,limitations:v.limitations.slice(0,1)}])),verified_net_profit:null},limitations:r.limitations};}
    exactObject(args, ['as_of']);
    if (typeof args.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(args.as_of) || new Date(args.as_of).toISOString().slice(0, 10) !== args.as_of)
        throw Error('AI_TOOL_ARGUMENTS_INVALID');
    const cutoff = args.as_of;
    const financial = name.includes('financial') || name.includes('expenses') || name.includes('receivables') || name === 'pos.turns';
    const authorized = await db.transaction(tx => authorizeAI(tx, tenant, actor, product, financial ? 'financial_analysis' : 'business_query'));
    const requiredFeature = name.includes('inventory') || name === 'pos.stock' || name === 'pos.movements' ? 'inventario' : name === 'orbita.expenses' ? 'gastos' : null;
    if (requiredFeature && !(authorized.entitlement.plan.features as any)[requiredFeature])
        throw Error('AI_PRODUCT_FEATURE_REQUIRED');
    if (name === 'orbita.financial_snapshot' && authorized.entitlement.plan.accounting_level < 2)
        throw Error('AI_ACCOUNTING_LEVEL_REQUIRED');
    if (financial && authorized.access.role !== 'admin' && !(authorized.access.role === 'contador' && authorized.access.contable))
        throw Error('AI_ACCOUNTING_PERMISSION_REQUIRED');
    let data: unknown, origin: string[] = [], quality = 'complete';
    if (name === 'orbita.financial_snapshot') {
        const snapshot=await financialSnapshot(tenant,cutoff);
        data={...snapshot,verified_profit:null,quality:snapshot.quality==='complete'?'partial':snapshot.quality,inventory_valuation:{...snapshot.inventory_valuation,approval_verified_by_this_tool:false},limitations:[...snapshot.limitations,'Totales aritméticos del libro, no utilidad neta verificada. Política de valorización y clasificación empresarial no acreditadas por esta herramienta.']};
        origin = ['financial-query.service', 'FIN001', 'FIN002'];
        quality = String((data as any).quality);
    }
    else
        data = await db.transaction(async (tx) => {
            await tx.execute(sql `SET TRANSACTION READ ONLY`);
            switch (name) {
                case 'nova.customers':
                    origin = ['clientes'];
                    return tx.execute(sql `SELECT id,nombre FROM clientes WHERE tenant_id=${tenant}::uuid AND activo ORDER BY id LIMIT 50`);
                case 'nova.invoices':
                    origin = ['facturas'];
                    return tx.execute(sql `SELECT id,numero,estado,total::text,fecha_emision FROM facturas WHERE tenant_id=${tenant}::uuid AND fecha_emision<${cutoff}::date+interval '1 day' ORDER BY fecha_emision DESC,id LIMIT 50`);
                case 'nova.pending':
                    origin = ['fe001_documents'];
                    return tx.execute(sql `SELECT id,kind,state,fiscal_status,simulated FROM fe001_documents WHERE tenant_id=${tenant}::uuid AND product='facturacion' AND state NOT IN ('completed','cancelled_before_send','rejected') ORDER BY created_at,id LIMIT 50`);
                case 'nova.quota':
                    origin = ['commercial_resource_accounts'];
                    return tx.execute(sql `SELECT resource,period_key,hard_limit::text,reserved::text,consumed::text,expires_at FROM commercial_resource_accounts WHERE tenant_id=${tenant}::uuid AND resource='factura_electronica' ORDER BY expires_at DESC LIMIT 12`);
                case 'orbita.inventory':
                case 'pos.stock':
                    origin = ['productos'];
                    return tx.execute(sql `SELECT id,codigo,nombre,stock_actual::text FROM productos WHERE tenant_id=${tenant}::uuid AND activo ORDER BY id LIMIT 50`);
                case 'nova.billed_income':
                case 'orbita.sales':
                    origin = ['facturas'];
                    return tx.execute(sql `SELECT coalesce(sum(total),0)::text total_facturado,count(*)::int documentos FROM facturas WHERE tenant_id=${tenant}::uuid AND estado='aceptada' AND fecha_emision<${cutoff}::date+interval '1 day'`);
                case 'orbita.expenses':
                    quality = 'partial';
                    origin = ['gastos'];
                    return tx.execute(sql `SELECT count(*)::int documentos FROM gastos WHERE tenant_id=${tenant}::uuid AND created_at<${cutoff}::date+interval '1 day'`);
                case 'pos.sold_products':
                    origin = ['ventas_pos', 'items_venta_pos', 'productos'];
                    return tx.execute(sql `SELECT p.id,p.codigo,sum(i.cantidad)::text cantidad,sum(i.total)::text total FROM items_venta_pos i JOIN ventas_pos v ON v.id=i.venta_id JOIN productos p ON p.id=i.producto_id AND p.tenant_id=v.tenant_id WHERE v.tenant_id=${tenant}::uuid AND v.estado='completada' AND v.created_at<${cutoff}::date+interval '1 day' GROUP BY p.id,p.codigo ORDER BY p.id LIMIT 50`);
                case 'pos.movements':
                    origin = ['movimientos_inventario'];
                    return tx.execute(sql `SELECT m.id,m.producto_id,m.tipo,m.cantidad::text,m.created_at FROM movimientos_inventario m JOIN productos p ON p.id=m.producto_id AND p.tenant_id=m.tenant_id WHERE m.tenant_id=${tenant}::uuid AND m.created_at<${cutoff}::date+interval '1 day' ORDER BY m.created_at DESC,m.id LIMIT 50`);
                case 'pos.sales':
                    origin = ['ventas_pos'];
                    return tx.execute(sql `SELECT count(*)::int ventas,coalesce(sum(total),0)::text total FROM ventas_pos WHERE tenant_id=${tenant}::uuid AND estado='completada' AND created_at<${cutoff}::date+interval '1 day'`);
                case 'pos.turns':
                    origin = ['turnos_pos'];
                    return tx.execute(sql `SELECT count(*)::int turnos FROM turnos_pos WHERE tenant_id=${tenant}::uuid AND apertura_at<${cutoff}::date+interval '1 day'`);
                case 'pos.fiados':
                    origin = ['fiados'];
                    return tx.execute(sql `SELECT count(*)::int fiados FROM fiados WHERE tenant_id=${tenant}::uuid AND created_at<${cutoff}::date+interval '1 day'`);
                default:
                    quality = 'partial';
                    origin = ['financialSnapshot'];
                    return { available: false, reason: 'Auxiliares y conciliación pendientes; no se infiere cartera.' };
            }
        });
    const current = await currentAccess(actor, tenant);
    assertStamp(authorized.access.stamp, current.stamp);
    const [clock] = await db.execute(sql `SELECT clock_timestamp()::text observed`);
    const liveResource = ['orbita.inventory', 'pos.stock', 'nova.customers', 'nova.quota'].includes(name);
    const actualCutoff = liveResource ? new Date(String(clock.observed)).toISOString().slice(0, 10) : cutoff;
    if (liveResource && actualCutoff !== cutoff)
        quality = 'partial';
    return { data_classification:financial?'financial':'business',tool: name, scope: 'authorized_tenant_only', as_of: actualCutoff, requested_as_of: cutoff, observed_at: clock.observed, origin, quality, certified: false, data, limitations: ['Solo lectura. Resultados acotados; stock es operativo actual, no reconstrucción histórica.', 'Importes facturados no equivalen a cobros ni utilidad.'] };
}
