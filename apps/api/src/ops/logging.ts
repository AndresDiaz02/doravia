import {AsyncLocalStorage} from 'node:async_hooks';import{randomUUID}from'node:crypto';import type{RequestHandler}from'express';
export const correlation=new AsyncLocalStorage<string>();
const events=new Set(['http','failure','startup','shutdown','job','legacy_log','readiness','storage','worker']);
const components=new Set(['api','database','subscriptions','payments','notifications','payroll','fiscal','ai','storage','legacy_recurrentes','legacy_alertas-cobro','legacy_dian_counter']);
const outcomes=new Set(['completed','failed','listening','draining','deadline_exceeded','batch_finished','blocked_policy_review','blocked_configuration','log','warn','error','info','debug']);
const logGroups=new Set(['auth','ai','ia','fiscal','bold','nomina','pos','contabilidad','fundador','clientes','productos','facturas','gastos','reportes','other']);
const methods=new Set(['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS','OTHER']);
const codes=new Set(['57014','53300','08006','40P01','55P03','23505','23514','ETIMEDOUT','ECONNREFUSED','ABORT_ERR']);
export function errorCode(error:unknown):string{const e=error as any;return codes.has(e?.code)?e.code:codes.has(e?.cause?.code)?e.cause.code:'OPERATION_FAILED';}
export function safeRecord(event:string,fields:Record<string,unknown>={}){const out:Record<string,unknown>={ts:new Date().toISOString(),event:events.has(event)?event:'failure'};const id=correlation.getStore();if(id)out.request_id=id;for(const k of ['status','duration_ms','count','active','limit','rss_bytes','attempts'])if(typeof fields[k]==='number'&&Number.isFinite(fields[k] as number))out[k]=fields[k];for(const k of ['component','outcome','code','group','method'])if(typeof fields[k]==='string'&&/^[a-zA-Z0-9_.:-]{1,60}$/.test(fields[k] as string)&&(k!=='component'||components.has(fields[k] as string))&&(k!=='outcome'||outcomes.has(fields[k] as string))&&(k!=='code'||codes.has(fields[k] as string)||fields[k]==='OPERATION_FAILED')&&(k!=='group'||logGroups.has(fields[k] as string))&&(k!=='method'||methods.has(fields[k] as string)))out[k]=fields[k];return out;}
const stdout=process.stdout.write.bind(process.stdout);
export function logEvent(event:string,fields:Record<string,unknown>={}){stdout(JSON.stringify(safeRecord(event,fields))+'\n');}
/** Legacy arguments are deliberately never interpolated: they may contain SQL params or PII. */
export function installConsolePrivacyGuard(){for(const key of ['log','warn','error','info','debug']as const)console[key]=(..._args:unknown[])=>logEvent('legacy_log',{component:'api',outcome:key});}
export const requestContext:RequestHandler=(_q,s,next)=>{const id=randomUUID();s.setHeader('X-Request-ID',id);correlation.run(id,next);};
function sentryIdentity(e:any){return{event_id:typeof e.event_id==='string'&&/^[0-9a-f]{32}$/i.test(e.event_id)?e.event_id:undefined,timestamp:typeof e.timestamp==='number'&&Number.isFinite(e.timestamp)?e.timestamp:undefined};}
export function safeSentryEvent(e:any){return {type:undefined,...sentryIdentity(e),platform:'node',level:(["fatal","error","warning","info","debug","log"].includes(e.level)?e.level:'error'),message:'Doravia operational failure',tags:{component:'api',...(correlation.getStore()?{request_id:correlation.getStore()}: {})}};}
export function safeSentryTransaction(e:any){return {...sentryIdentity(e),type:'transaction' as const,transaction:'api',platform:'node',start_timestamp:typeof e.start_timestamp==='number'?e.start_timestamp:undefined,spans:[]};}
