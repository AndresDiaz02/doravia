import {AI_TOOLS} from './tools.js';
import { COMMERCIAL_CATALOG } from '@workspace/shared';
import type { Product } from '../subscription-lifecycle.service.js';
import { authorizeAI } from './authorization.js';
import { db } from '@workspace/db';
export const KNOWLEDGE_VERSION='ai002-guides-v1';
export const NAVIGATION = [
 {id:'dashboard',label:'Dashboard',products:['erp','facturacion','pos','nomina'],route:'/dashboard',source:'apps/web/src/pages/Dashboard.tsx',guide:'Consulta información autorizada con fecha de corte. Una simulación no es inteligencia validada.'},
 {id:'clientes',label:'Clientes',products:['erp','facturacion'],route:'/clientes',source:'apps/api/src/routes/clientes.ts',guide:'Revisa el listado de clientes de tu empresa. La IA no modifica ni crea registros automáticamente.'},
 {id:'productos',label:'Productos',products:['erp','facturacion','pos'],route:'/productos',source:'apps/api/src/routes/productos.ts',guide:'El precio de venta no equivale al costo. Revisa los datos de cualquier descripción propuesta antes de utilizarla.'},
 {id:'facturas',label:'Facturas',products:['erp','facturacion'],route:'/facturas',source:'apps/api/src/routes/facturas.ts',guide:'La preparación local, la aceptación fiscal y la contabilización son estados diferentes. FE-002 pendiente: no hay habilitación comercial fiscal.'},
 {id:'cotizaciones',label:'Cotizaciones',products:['erp'],route:'/cotizaciones',source:'apps/api/src/routes/cotizaciones.ts',guide:'Una propuesta del asistente es un borrador revisable, no una cotización registrada. No se anuncia cotización comercial para Nova.'},
 {id:'gastos',label:'Gastos',products:['erp'],feature:'gastos',route:'/gastos',source:'apps/api/src/routes/gastos.ts',guide:'La consulta IA de gastos es parcial. La extracción requiere revisión humana; no registra egresos ni asientos.'},
 {id:'compras',label:'Compras',products:['erp'],feature:'inventario',route:'/inventario',source:'apps/api/src/services/inventario.service.ts',guide:'No inferir costos iniciales del precio de venta. La apertura de costos requiere revisión; no se registran compras desde una respuesta.'},
 {id:'inventario',label:'Inventario',products:['erp','pos'],feature:'inventario',route:'/inventario',source:'apps/api/src/services/valuation.service.ts',guide:'Las existencias consultadas son operativas al corte observado. La valorización candidata sigue sujeta a aprobación. Una sugerencia de reposición no mueve stock.'},
 {id:'contabilidad',label:'Contabilidad',products:['erp'],accounting:true,route:'/contabilidad',source:'apps/api/src/services/financial-query.service.ts',guide:'Utilizar financialSnapshot determinista, con origen, corte, calidad y limitaciones. No certificar estados, utilidad desconocida ni cumplimiento normativo.'},
 {id:'cartera',label:'Cartera',products:['erp','pos'],route:'/fiados',source:'apps/api/src/services/ai/tools.ts',guide:'Fiados y cuentas por cobrar tienen alcances distintos. Las consultas son parciales; no sustituyen conciliación ni registran abonos.'},
 {id:'punto_venta',label:'Punto de venta',products:['pos'],route:'/ai',source:'apps/pos/src/pages/Venta.tsx',guide:'Consultar ventas y stock no registra otra venta ni emite un documento fiscal. Una respuesta perdida se consulta sin reenviar.'},
 {id:'cajas',label:'Cajas y turnos',products:['pos'],route:'/ai',source:'apps/api/src/routes/pos.ts',guide:'El asistente no abre, cierra o cuadra cajas. La consulta de turnos exige permiso contable independiente.'},
 {id:'configuracion',label:'Configuración',products:['erp','facturacion','pos','nomina'],route:'/configuracion',source:'apps/api/src/services/ai/contracts.ts',guide:'No suministres credenciales. Dictado y audio real requieren consentimiento, proveedor, privacidad y presupuesto aprobados. La gramera conserva configuración manual; hardware no validado.'},
 {id:'nomina',label:'Nómina',products:['nomina'],route:'/ai',source:'apps/api/src/services/ai/tools.ts',guide:'Las herramientas de nómina y acceso individual a empleados siguen bloqueados hasta NOM-001. Solo ayuda de uso sin datos de personal.'},
] as const;
export async function navigationContext(tenant:string,actor:string,product:Product,id:string){
 if(id==='')return null;const n=NAVIGATION.find(n=>n.id===id);if(!n||!(n.products as readonly string[]).includes(product))throw Error('AI_NAVIGATION_NOT_AUTHORIZED');
 const a=await db.transaction(tx=>authorizeAI(tx,tenant,actor,product,'conversation'));
 if('feature'in n&&!(a.entitlement.plan.features as any)[n.feature])throw Error('AI_NAVIGATION_FEATURE_REQUIRED');
 if('accounting'in n&&(a.entitlement.plan.accounting_level<2||a.access.role!=='admin'&&!(a.access.role==='contador'&&a.access.contable)))throw Error('AI_ACCOUNTING_PERMISSION_REQUIRED');
 return {source:'doravia_versioned_guide',guide_id:n.id,version:KNOWLEDGE_VERSION,label:n.label,text:n.guide,origin:[n.source],quality:'software_usage_only',commercial_available:false,certified:false};
}
export async function assistantKnowledge(tenant:string,actor:string,product:Product){
 const a=await db.transaction(tx=>authorizeAI(tx,tenant,actor,product,'conversation'));const guides=[];
 for(const n of NAVIGATION)if((n.products as readonly string[]).includes(product)){try{const ctx=await navigationContext(tenant,actor,product,n.id);guides.push({...ctx,route:n.route});}catch{}}
 return {version:KNOWLEDGE_VERSION,visibility:'authenticated_product_help',guides,catalog_version:COMMERCIAL_CATALOG.version,current_plan:{id:a.entitlement.plan.id,sku:a.entitlement.plan.slug,name:a.entitlement.plan.nombre,features:a.entitlement.plan.features,limits:{max_ia_docs_mes:a.entitlement.plan.max_ia_docs_mes}},knowledge_limitations:['No asesoría legal, tributaria ni contable certificada','Disponibilidad comercial sujeta a bloqueos de COM002, FE002 y NOM001'],tools:AI_TOOLS,tools_per_operation:2,context_messages:4};
}
