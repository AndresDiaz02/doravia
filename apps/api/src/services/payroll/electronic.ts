import {db} from '@workspace/db';
import {sql} from 'drizzle-orm';
import {randomUUID} from 'node:crypto';
import type {FinancialTx} from '../financial-operation.service.js';
import {mutate,payrollAccess,payrollSynthetic} from './service.js';
import {requireFiscalActor} from '../fiscal/authority.js';
import {prepareFiscalDocument} from '../fiscal/prepare.js';
import {payloadHash} from '../fiscal/persistence.js';
import {encrypt,decryptEncrypted} from '../encryption.js';
import {exactObject} from '../ai/contracts.js';
import {validFinancialDate} from '../financial-reports.service.js';
import {fiscalDocumentDetail,fiscalEvidenceContent,requestFiscalRecovery} from '../fiscal/queries.js';
import {providerConfiguration,fiscalQuotaSummary} from '../fiscal/provider-config.js';
import {ELECTRONIC_PAYROLL_VERSION,payrollDocumentTotals,payrollIdentity,adjustmentMode} from './electronic-contracts.js';
async function access(tx:FinancialTx,t:string,u:string,write=false){await payrollAccess(tx,t,u,write);await requireFiscalActor(tx,t,u,'nomina_electronica');}
export type ElectronicPayrollInput={employee_id:string;scope_id:string;quota_period:string;date:string;expected_input_hash:string;review:string;original_document_id?:string;mode?:'replace'|'delete'};
/** Read immutable source inside FE001's existing transaction. Never reads mutable legacy detail. */
export async function payrollFiscalSource(tx:FinancialTx,t:string,id:string,kind:string):Promise<Record<string,any>>{
 const[s]=await tx.execute(sql`SELECT s.*,d.content_encrypted,r.state,r.input_hash,r.asiento_id FROM nom004_sources s JOIN fe001_drafts d ON d.id=s.id AND d.tenant_id=s.tenant_id JOIN nom001_runs r ON r.id=s.run_id AND r.tenant_id=s.tenant_id AND r.period_id=s.period_id WHERE s.tenant_id=${t}::uuid AND s.id=${id}::uuid AND s.kind=${kind} FOR SHARE OF s,r,d`);
 if(!s||s.state!=='posted')throw Error('NOM004_POSTED_SOURCE_REQUIRED');
 const p=JSON.parse(decryptEncrypted(String(s.content_encrypted)));
 if(payloadHash(p)!==s.payload_hash||p.run_id!==s.run_id||p.employee_id!==s.employee_id||p.period_id!==s.period_id||p.input_hash!==s.input_hash||p.version!==ELECTRONIC_PAYROLL_VERSION||p.kind!==kind||!p.simulated)throw Error('NOM004_SOURCE_INTEGRITY_REQUIRED');
 const[a]=await tx.execute(sql`SELECT id FROM asientos_contables WHERE tenant_id=${t}::uuid AND id=${String(s.asiento_id)}::uuid AND integrity_version=1 AND source_type IN('nomina','nomina_revision') FOR SHARE`);
 if(!a)throw Error('NOM004_ACCOUNTING_SOURCE_REQUIRED');
 return{...p,integration:'NOM004_APPROVED_SNAPSHOT',asiento_id:a.id};
}
export async function prepareElectronicPayroll(t:string,u:string,run:string,body:ElectronicPayrollInput,key:string){
 exactObject(body,['employee_id','scope_id','quota_period','date','expected_input_hash','review','original_document_id','mode']);
 validFinancialDate(body.date);payrollSynthetic();payrollIdentity(body.review,'REVIEW');
 if(!/^[a-f0-9]{64}$/.test(body.expected_input_hash)||typeof body.quota_period!=='string'||!body.quota_period.trim()||body.quota_period.length>100)throw Error('NOM004_REVIEW_HASH_REQUIRED');
 const kind=body.original_document_id?'ajuste_nomina':'nomina_electronica';const mode=kind==='ajuste_nomina'?adjustmentMode(body.mode):'original';
 if(kind==='nomina_electronica'&&body.mode!==undefined)throw Error('NOM004_ORIGINAL_MODE_INVALID');
 await db.transaction(tx=>access(tx,t,u,true));
 return mutate(t,u,'nom004-prepare',key,{run,body},async tx=>{
  await access(tx,t,u,true);
  const[r]=await tx.execute(sql`SELECT r.*,p.ano,p.mes,p.quincena FROM nom001_runs r JOIN nominas_periodo p ON p.id=r.period_id AND p.tenant_id=r.tenant_id WHERE r.tenant_id=${t}::uuid AND r.id=${run}::uuid FOR UPDATE OF r`);
  if(!r||r.state!=='posted'||r.input_hash!==body.expected_input_hash)throw Error('NOM004_APPROVED_POSTED_VERSION_REQUIRED');
  if(r.quincena!==null)throw Error('NOM004_MONTHLY_CONSOLIDATION_POLICY_REQUIRED');
  const snap=JSON.parse(decryptEncrypted(String(r.snapshot_encrypted)));
  if(payloadHash(snap)!==r.input_hash)throw Error('NOM004_SOURCE_HASH_INVALID');
  const superseded=await tx.execute(sql`SELECT run_id FROM nom003_supersessions WHERE tenant_id=${t}::uuid AND run_id=${run}::uuid`);if(superseded.length)throw Error('NOM004_SUPERSEDED_SOURCE');
  const[c]=await tx.execute(sql`SELECT result_encrypted FROM nom001_calculations WHERE tenant_id=${t}::uuid AND run_id=${run}::uuid AND employee_id=${body.employee_id}::uuid FOR SHARE`);
  const employee=snap.staff.find((e:any)=>e.id===body.employee_id);if(!c||!employee)throw Error('NOM004_EMPLOYEE_NOT_OWNED');
  const[emp]=await tx.execute(sql`SELECT cedula,nombres,apellidos FROM empleados WHERE tenant_id=${t}::uuid AND id=${body.employee_id}::uuid FOR SHARE`);
  const[employer]=await tx.execute(sql`SELECT nit,nombre FROM tenants WHERE id=${t}::uuid FOR SHARE`);
  if(!emp||!employer)throw Error('NOM004_IDENTIFICATION_REQUIRED');
  const calc=JSON.parse(decryptEncrypted(String(c.result_encrypted))),totals=payrollDocumentTotals(calc);
  const previous=await tx.execute(sql`SELECT s.id,f.id document_id FROM nom004_sources s LEFT JOIN fe001_documents f ON f.business_id=s.id AND f.tenant_id=s.tenant_id AND f.business_type='payroll_snapshot' WHERE s.tenant_id=${t}::uuid AND (${kind}='nomina_electronica' AND s.kind='nomina_electronica' AND s.period_id=${String(r.period_id)}::uuid AND s.employee_id=${body.employee_id}::uuid OR ${kind}='ajuste_nomina' AND s.original_document_id=${body.original_document_id??null}::uuid)`);
  // Different intentions may not silently reuse old fiscal content or allocate another number.
  if(previous.length)throw Error('NOM004_IDENTITY_ALREADY_PREPARED_CONSULT_HISTORY');
  const legacy=await tx.execute(sql`SELECT f.id FROM fe001_documents f JOIN nominas_detalle d ON d.id=f.business_id WHERE f.tenant_id=${t}::uuid AND f.business_type='nomina_detalle' AND f.kind='nomina_electronica' AND d.nomina_periodo_id=${String(r.period_id)}::uuid AND d.empleado_id=${body.employee_id}::uuid LIMIT 1`);if(legacy.length)throw Error('NOM004_LEGACY_FISCAL_IDENTITY_REVIEW_REQUIRED');
  let original:any=null;
  if(kind==='ajuste_nomina'){
   const[o]=await tx.execute(sql`SELECT f.id,f.normalized_result,s.employee_id,s.period_id FROM fe001_documents f JOIN nom004_sources s ON s.id=f.business_id AND s.tenant_id=f.tenant_id WHERE f.tenant_id=${t}::uuid AND f.id=${body.original_document_id}::uuid AND f.kind='nomina_electronica' AND f.fiscal_status='accepted' AND f.state='completed' AND f.simulated FOR SHARE OF f`);
   if(!o||o.employee_id!==body.employee_id||o.period_id!==r.period_id||!(o.normalized_result as any)?.identifiers?.CUNE)throw Error('NOM004_ACCEPTED_ORIGINAL_REQUIRED');
   original={id:o.id,CUNE:(o.normalized_result as any).identifiers.CUNE};
  }
  const payload={version:ELECTRONIC_PAYROLL_VERSION,kind,mode,run_id:run,period_id:r.period_id,employee_id:body.employee_id,input_hash:r.input_hash,period:{year:r.ano,month:r.mes,from:snap.from,to:snap.to},date:body.date,employer:{identification:payrollIdentity(employer.nit,'EMPLOYER'),name:payrollIdentity(employer.nombre,'EMPLOYER')},employee:mode==='delete'?null:{identification:payrollIdentity(emp.cedula,'EMPLOYEE'),names:payrollIdentity(emp.nombres,'EMPLOYEE'),surnames:payrollIdentity(emp.apellidos,'EMPLOYEE')},totals:mode==='delete'?null:totals,calculation:mode==='delete'?null:calc,original,review:body.review,simulated:true,DIAN_schema_validated:false,commercial_approved:false,employee_payment_inferred:false,financial_effects_enabled:false};
  const id=randomUUID();await tx.execute(sql`INSERT INTO fe001_drafts(id,tenant_id,kind,content_encrypted) VALUES(${id}::uuid,${t}::uuid,${kind},${encrypt(JSON.stringify(payload))})`);
  await tx.execute(sql`INSERT INTO nom004_sources(id,tenant_id,run_id,period_id,employee_id,kind,mode,original_document_id,payload_hash,created_by) VALUES(${id}::uuid,${t}::uuid,${run}::uuid,${String(r.period_id)}::uuid,${body.employee_id}::uuid,${kind},${mode},${body.original_document_id??null}::uuid,${payloadHash(payload)},${u}::uuid)`);
  const doc=await prepareFiscalDocument(t,u,{kind,product:'nomina',business_type:'payroll_snapshot',business_id:id,scope_id:body.scope_id,quota_period:body.quota_period,...(body.original_document_id?{original_document_id:body.original_document_id}:{})},key,tx);
  await tx.execute(sql`INSERT INTO nom001_events(tenant_id,actor_id,subject_id,event) VALUES(${t}::uuid,${u}::uuid,${doc.id}::uuid,'nom004_snapshot_queued_simulation')`);
  return{id:doc.id,state:doc.state,simulated:true,real_transmission_enabled:false,local_financial_effects_enabled:false};
 });
}
export async function electronicPayrollStatus(t:string,u:string){
 const data=await db.transaction(async tx=>{const a=await payrollAccess(tx,t,u);await requireFiscalActor(tx,t,u,'nomina_electronica');const docs=await tx.execute(sql`SELECT f.id,f.state,f.kind,f.fiscal_status,f.prefix,f.number,f.simulated,f.created_at,s.run_id,s.mode FROM nom004_sources s JOIN fe001_documents f ON f.business_id=s.id AND f.tenant_id=s.tenant_id AND f.business_type='payroll_snapshot' WHERE s.tenant_id=${t}::uuid ORDER BY f.created_at DESC,f.id DESC LIMIT 50`);await tx.execute(sql`INSERT INTO nom001_events(tenant_id,actor_id,subject_id,event) VALUES(${t}::uuid,${u}::uuid,${t}::uuid,'nom004_private_status_read')`);return{documents:docs,can_prepare:a.a.role==='admin',employee_limit:a.e.plan.max_empleados??null};});
 return{...data,provider:await providerConfiguration(t,u),quota:await fiscalQuotaSummary(t),simulated:true,commercial_available:false,real_transmission_enabled:false,employee_quota_policy:'pending_approval',adjustment_charging_policy:'unknown',limitations:['Monthly approved and posted synthetic sources only.','No certified XML, legal calendar or real provider acceptance.','Adjustments do not reverse accounting or employee payments.']};
}
async function ownDocument(t:string,u:string,id:string){await db.transaction(async tx=>{await access(tx,t,u);const[r]=await tx.execute(sql`SELECT s.id FROM nom004_sources s JOIN fe001_documents f ON f.business_id=s.id AND f.tenant_id=s.tenant_id AND f.business_type='payroll_snapshot' WHERE s.tenant_id=${t}::uuid AND f.id=${id}::uuid`);if(!r)throw Error('NOM004_DOCUMENT_NOT_OWNED');await tx.execute(sql`INSERT INTO nom001_events(tenant_id,actor_id,subject_id,event) VALUES(${t}::uuid,${u}::uuid,${id}::uuid,'nom004_document_authorized_read')`);});}
export async function electronicPayrollDetail(t:string,u:string,id:string){await ownDocument(t,u,id);return fiscalDocumentDetail(t,id);}
export async function electronicPayrollEvidence(t:string,u:string,id:string,evidence:string){await ownDocument(t,u,id);const r=await fiscalEvidenceContent(t,id,evidence);await ownDocument(t,u,id);return r;}
export async function recoverElectronicPayroll(t:string,u:string,id:string,reason:string,key:string){await ownDocument(t,u,id);return requestFiscalRecovery(t,id,u,reason,key);}
