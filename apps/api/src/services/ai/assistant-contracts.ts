import { exactObject } from './contracts.js';
export const ARTIFACT_TYPES = ['quotation','product_description','customer_communication','expense_concept','administrative_document','commercial_form','basic_report','replenishment','scale_configuration'] as const;
export const FORMATS = [{type:'image/png',status:'validated_local',max_bytes:1048576,max_width:2048,max_height:2048,pages:1},{type:'image/jpeg',status:'blocked_parser_unverified'},{type:'image/webp',status:'blocked_parser_unverified'},{type:'application/pdf',status:'blocked_parser_unverified'},{type:'audio/*',status:'blocked_provider_privacy_budget_consent'}] as const;
export function safeText(v:unknown,max=4000) { if(typeof v!=='string'||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)||/<\/?(?:script|iframe|object|embed)\b|javascript:|data:text\/html|(?:sk-(?:ant-)?[A-Za-z0-9_-]{12,}|Bearer\s+\S+|-----BEGIN .*PRIVATE KEY|(?:password|api[_ -]?key|client_secret)\s*[:=]\s*\S+)/i.test(v))throw Error('AI_REVIEW_TEXT_INVALID');return v; }
export function uuid(v:unknown){if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))throw Error('AI_RESOURCE_ID_INVALID');return v;}
export function minor(v:unknown):bigint|null{if(v===null)return null;if(typeof v!=='string'||!/^\d{1,14}(?:\.\d{1,2})?$/.test(v))throw Error('AI_REVIEW_DECIMAL_INVALID');const [a,b='']=v.split('.');return BigInt(a)*100n+BigInt(b.padEnd(2,'0'));}
export function quantity(v:unknown):bigint|null{if(v===null)return null;if(typeof v!=='string'||!/^\d{1,9}(?:\.\d{1,6})?$/.test(v)||Number(v)<=0)throw Error('AI_REVIEW_QUANTITY_INVALID');const [a,b='']=v.split('.');return BigInt(a)*1000000n+BigInt(b.padEnd(6,'0'));}
export function money(v:bigint){return `${v/100n}.${String(v%100n).padStart(2,'0')}`;}
export function validateReview(v:unknown){
 exactObject(v,['supplier','identification','date','number','currency','items','subtotal','tax','total','warnings']);
 for(const k of ['supplier','identification','number'] as const)if(v[k]!==null)safeText(v[k],200);
 if(v.date!==null&&(typeof v.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v.date)||!Number.isFinite(Date.parse(v.date))||new Date(v.date).toISOString().slice(0,10)!==v.date))throw Error('AI_REVIEW_DATE_INVALID');
 if(v.currency!==null&&v.currency!=='COP')throw Error('AI_REVIEW_CURRENCY_PENDING');
 if(!Array.isArray(v.items)||v.items.length>20||!Array.isArray(v.warnings)||v.warnings.length>10)throw Error('AI_REVIEW_SCHEMA');
 let known=v.items.length>0,total=0n;for(const item of v.items){exactObject(item,['description','quantity','unit_price','subtotal']);if(item.description!==null)safeText(item.description,500);const q=quantity(item.quantity),p=minor(item.unit_price),s=minor(item.subtotal);if(q===null||p===null||s===null)known=false;else {const calc=(q*p+500000n)/1000000n;if(calc!==s)throw Error('AI_REVIEW_ARITHMETIC_MISMATCH');total+=s;}}
 const sub=minor(v.subtotal),tax=minor(v.tax),sum=minor(v.total);if(known&&sub!==null&&sub!==total)throw Error('AI_REVIEW_ARITHMETIC_MISMATCH');if(sub!==null&&tax!==null&&sum!==null&&sub+tax!==sum)throw Error('AI_REVIEW_ARITHMETIC_MISMATCH');for(const w of v.warnings)safeText(w,500);
 return {payload:v,calculated:{items_subtotal:known?money(total):null,expected_total:sub!==null&&tax!==null?money(sub+tax):null},quality:known&&sub!==null&&tax!==null&&sum!==null&&v.currency==='COP'?'complete_arithmetic_only':'partial',certified:false,review_required:true};
}
export function validateArtifact(kind:unknown,type:unknown,payload:unknown){
 if(kind==='document_review'){if(type!=='document')throw Error('AI_REVIEW_SCHEMA');return validateReview(payload);}
 if(!['draft','proposal'].includes(String(kind))||!ARTIFACT_TYPES.includes(type as any))throw Error('AI_DRAFT_TYPE_INVALID');
 if(type==='replenishment'){exactObject(payload,['items']);if(!Array.isArray(payload.items)||!payload.items.length||payload.items.length>20)throw Error('AI_DRAFT_SCHEMA');for(const i of payload.items){exactObject(i,['product_id','quantity']);uuid(i.product_id);if(quantity(i.quantity)===null)throw Error('AI_DRAFT_SCHEMA');}}
 else if(type==='scale_configuration'){exactObject(payload,['suggestion','protocol']);safeText(payload.suggestion,1000);if(!['unknown','manual_review'].includes(String(payload.protocol)))throw Error('AI_HARDWARE_UNVERIFIED');}
 else if(type==='quotation'){exactObject(payload,['currency','items','subtotal','tax','total']);return validateReview({supplier:null,identification:null,date:null,number:null,...payload,warnings:['Borrador: no cotización registrada ni aprobación fiscal']});}
 else {exactObject(payload,['text']);safeText(payload.text);}
 return {payload,quality:'untrusted_draft',review_required:true,execution_enabled:false};
}
export function pageInput(limit:unknown,cursor:unknown){const n=limit===undefined?20:Number(limit);if(!Number.isInteger(n)||n<1||n>50)throw Error('AI_PAGE_INVALID');if(cursor===undefined||cursor===null||cursor==='')return {limit:n,cursor:null};if(typeof cursor!=='string'||cursor.length>400)throw Error('AI_PAGE_INVALID');try{const c=JSON.parse(Buffer.from(cursor,'base64url').toString());exactObject(c,['at','id']);uuid(c.id);if(typeof c.at!=='string'||!Number.isFinite(Date.parse(c.at)))throw Error();return {limit:n,cursor:{at:new Date(c.at).toISOString(),id:c.id}};}catch{throw Error('AI_PAGE_INVALID');}}
export const cursorFor=(row:any)=>Buffer.from(JSON.stringify({at:new Date(row.created_at).toISOString(),id:row.id})).toString('base64url');
export const DISPLAY_STATES:Record<string,string>={reserved:'Pendiente de procesamiento',dispatched:'En procesamiento',succeeded:'Respuesta completa · simulación',unknown:'Resultado desconocido · reservas conservadas',failed:'No se completó',cancelled:'Cancelada antes del envío'};
