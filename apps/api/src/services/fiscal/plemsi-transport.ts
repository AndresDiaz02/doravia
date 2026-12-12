/** Hardens the inherited client. Hostnames are legacy candidates, NOT verified provider contracts. */
import {executionEnvironment} from '../../runtime/config.js';
const origins=new Set(['https://pruebas.plemsi.com','https://api.plemsi.com']);
export function plemsiDestination(value:string){
 let u:URL;try{u=new URL(value);}catch{throw Error('PLEMSI_DESTINATION_INVALID');}
 if(/(?:^|\/)\.\.?(?:\/|$|[?#])/.test(value))throw Error('PLEMSI_DESTINATION_FORBIDDEN');
 if(!origins.has(u.origin)||u.protocol!=='https:'||u.username||u.password||u.hash||!u.pathname.startsWith('/api/')||/\\|%2e|%2f|%5c|%25/i.test(value)||[...u.searchParams.keys()].some(k=>/token|key|password|secret|url|redirect/i.test(k)))throw Error('PLEMSI_DESTINATION_FORBIDDEN');
 return u.toString();
}
export async function plemsiHTTP(url:string,init:RequestInit){
 const environment=executionEnvironment();
 if(environment==='staging')throw Error('STAGING_EXTERNAL_FISCAL_FORBIDDEN');
 let localSynthetic=false;try{const dbURL=new URL(process.env.DATABASE_URL??'');localSynthetic=dbURL.hostname==='127.0.0.1'&&dbURL.pathname.startsWith('/doravia_test_')&&process.env.FE001_ALLOW_SYNTHETIC==='true';}catch{}
 if(environment!=='test'||!localSynthetic)throw Error('PLEMSI_OFFICIAL_CONTRACT_AND_SANDBOX_AUTHORIZATION_REQUIRED');
 if(process.env.NODE_TLS_REJECT_UNAUTHORIZED==='0')throw Error('PLEMSI_TLS_VERIFICATION_REQUIRED');
 const target=plemsiDestination(url);
 // One attempt only. Never follow redirects with credentials, never retry an ambiguous POST.
 return fetch(target,{...init,redirect:'error',signal:AbortSignal.any([AbortSignal.timeout(30000),...(init.signal?[init.signal]:[])])});
}
export async function plemsiResponseText(r:Response,limit=2*1024*1024){
 if(Number(r.headers?.get?.('content-length'))>limit)throw Error('PLEMSI_RESPONSE_TOO_LARGE');
 if(!r.body?.getReader){const t=await r.text();if(Buffer.byteLength(t)>limit)throw Error('PLEMSI_RESPONSE_TOO_LARGE');return t;}
 const reader=r.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const{done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit)throw Error('PLEMSI_RESPONSE_TOO_LARGE');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 return Buffer.concat(chunks).toString('utf8');
}
export function plemsiHTTPError(status:number){return status===401||status===403?'PLEMSI_AUTHORIZATION_REVIEW_REQUIRED':status===429?'PLEMSI_RATE_LIMIT_RECONCILE_BEFORE_RETRY':status>=500?'PLEMSI_TRANSPORT_RESULT_UNKNOWN':'PLEMSI_RESPONSE_REVIEW_REQUIRED';}
export function plemsiSafeError(_error:unknown){return 'PLEMSI_OPERATION_NOT_CONFIRMED_REVIEW_REQUIRED';}
