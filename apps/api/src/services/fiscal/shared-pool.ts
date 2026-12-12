/** COM004 routes quota into COM002 accounts; not another ledger or commercial grant. */
import{sql}from'drizzle-orm';import type{FinancialTx}from'../financial-operation.service.js';import{payloadHash}from'./persistence.js';import{requireSyntheticFiscal}from'./safety.js';
export async function quotaAccount(tx:FinancialTx,t:string,resource:string,period:string,product?:string){
 const[b]=await tx.execute(sql`SELECT * FROM com004_pool_bindings WHERE tenant_id=${t}::uuid AND resource=${resource} AND period_key=${period}`);
 if(!b)return{resource,period,mapped:false};
 const[issuer]=await tx.execute(sql`SELECT nit FROM tenants WHERE id=${t}::uuid FOR SHARE`);
 if(!issuer||payloadHash(String(issuer.nit))!==b.issuer_nit_hash)throw Error('COM004_ISSUER_CHANGED_REVIEW_REQUIRED');
 if(product&&!(b.allowed_products as string[]).includes(product))throw Error('COM004_PRODUCT_NOT_AUTHORIZED_FOR_POOL');
 return{resource:String(b.pool_resource),period:String(b.pool_period),mapped:true};
}
/** Explicit synthetic operator fixture; no endpoint or startup grant. New periods only. */
export async function installSharedFiscalPool(tx:FinancialTx,t:string,period:string,limit:number,from:string,to:string,products:string[],evidence:string){
 requireSyntheticFiscal();if(!period.startsWith('COM004-SYNTHETIC-')||!Number.isSafeInteger(limit)||limit<0||!evidence.startsWith('SYNTHETIC-')||!products.length||products.some(p=>!['erp','pos','facturacion','nomina'].includes(p))||new Set(products).size!==products.length||!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)||from>=to)throw Error('COM004_POOL_REVIEW_REQUIRED');
 await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'com004:pool:'+t+':'+period}))`);const[issuer]=await tx.execute(sql`SELECT nit FROM tenants WHERE id=${t}::uuid FOR SHARE`);if(!issuer)throw Error('TENANT_NOT_OWNED');
 const existing=await tx.execute(sql`SELECT resource,terms FROM com004_pool_bindings WHERE tenant_id=${t}::uuid AND period_key=${period}`);const terms={limit,from,to,products,evidence_hash:payloadHash(evidence),synthetic:true,renewal:'new_explicit_period_only',topups:'require_explicit_review',rejections:'consume_existing_policy',ambiguous:'retain_reservation',no_package_quota_duplication:true};
 if(existing.length){if(existing.length!==7||existing.some(r=>payloadHash(r.terms)!==payloadHash(terms)))throw Error('COM004_POOL_CONTENT_CONFLICT');return;}
 if((await tx.execute(sql`SELECT resource FROM commercial_resource_accounts WHERE tenant_id=${t}::uuid AND period_key=${period}`)).length)throw Error('COM004_HISTORICAL_ACCOUNT_REVIEW_REQUIRED');
 for(const resource of ['factura_electronica','nota_credito','nota_debito','equivalente_pos','documento_soporte','nomina_electronica','ajuste_nomina'])await tx.execute(sql`INSERT INTO commercial_resource_accounts(tenant_id,resource,period_key,starts_at,expires_at,hard_limit,config) VALUES(${t}::uuid,${resource},${period},${from}::date,${to}::date,${resource==='factura_electronica'?limit:0},'{"synthetic":true,"fe001_reviewed":true,"com004_shared_pool":true}')`);
 for(const resource of ['factura_electronica','nota_credito','nota_debito','equivalente_pos','documento_soporte','nomina_electronica','ajuste_nomina'])await tx.execute(sql`INSERT INTO com004_pool_bindings(tenant_id,resource,period_key,pool_resource,pool_period,issuer_nit_hash,allowed_products,terms) VALUES(${t}::uuid,${resource},${period},'factura_electronica',${period},${payloadHash(String(issuer.nit))},${JSON.stringify(products)}::jsonb,${JSON.stringify(terms)}::jsonb)`);
}
