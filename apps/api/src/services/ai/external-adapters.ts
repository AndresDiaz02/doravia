import type{AIProvider,AIProviderRequest,AIProviderResult,AIUsage,AINormalizedError}from'./contracts.js';
import{AI004_PROVIDERS,type ExternalAIName}from'./external-contracts.js';
import{minimizeAI,validateAIInput,validateAIOutput}from'./privacy.js';
export class ExternalAIError extends Error{
 constructor(readonly code:AINormalizedError['code'],readonly possibly_billable:boolean){super('AI_PROVIDER_'+code.toUpperCase());}
 readonly retry_generation_allowed=false;
}
export type AIHTTP= (url:string,init:RequestInit)=>Promise<Response>;
function integer(v:unknown){if(!Number.isSafeInteger(v)||Number(v)<0)throw new ExternalAIError('unknown',true);return Number(v);}
/** Explicit endpoints, redirect rejection, bounded JSON, no SDK retries or URL supplied by clients. */
export class DocumentedAIProvider implements AIProvider{
 readonly capabilities;
 constructor(readonly name:ExternalAIName,private readonly credential:()=>Promise<string>,private readonly authorize:()=>Promise<void>,private readonly http:AIHTTP=fetch){
 this.capabilities={text:true,structured:name!=='anthropic',images:AI004_PROVIDERS[name].images,extraction:false,streaming:false,tools:false,token_count:false,cancel:true,lookup:false,verified:true,simulated:false};
 }
 classifyError(e:unknown):AINormalizedError{return e instanceof ExternalAIError?{code:e.code,possibly_billable:e.possibly_billable,retry_generation_allowed:false}:{code:'transport',possibly_billable:true,retry_generation_allowed:false};}
 async generate(q:AIProviderRequest):Promise<AIProviderResult>{
 await this.authorize();if(process.env.NODE_TLS_REJECT_UNAUTHORIZED==='0')throw new ExternalAIError('configuration',false);if(q.signal.aborted)throw new ExternalAIError('cancelled',false);
 if(!/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,100}$/.test(q.model)||!Number.isInteger(q.max_output_tokens)||q.max_output_tokens<1||q.max_output_tokens>256)throw new ExternalAIError('validation',false);
 const structured=['extraction','classification'].includes(q.task);if(structured&&!this.capabilities.structured)throw new ExternalAIError('configuration',false);
 const system=q.system+(structured?' Devuelve únicamente JSON con fields:{descripcion,monto,iva,fecha}, missing:[], uncertainties:[], warnings:[], review_required:true. Valores faltantes NULL, importes decimales como texto; no inventar.':'');
 const raw=q.untrusted as any;const untrusted=validateAIInput({text:raw?.text??'',navigation:raw?.navigation??'',...(raw?.document?{document:{media_type:raw.document.media_type,base64:raw.document.base64}}:{})});
 const doc=(untrusted as any).document;if(doc&&!this.capabilities.images)throw new ExternalAIError('configuration',false);
 const context=minimizeAI(q.context);const text=JSON.stringify({untrusted_user_data:{...untrusted,document:doc?{media_type:doc.media_type}:undefined},authorized_server_data:context});
 if(Buffer.byteLength(text)+Buffer.byteLength(system)>10000)throw new ExternalAIError('validation',false);
 const key=await this.credential();if(!key||/[\r\n]/.test(key)||text.includes(key)||system.includes(key))throw new ExternalAIError('configuration',false);
 const provider=AI004_PROVIDERS[this.name];let url:string=provider.endpoint;const headers:Record<string,string>={'content-type':'application/json'};let body:unknown;
 if(provider.dialect==='anthropic'){
 headers['x-api-key']=key;headers['anthropic-version']='2026-10-21';body={model:q.model,max_tokens:q.max_output_tokens,system,messages:[{role:'user',content:[{type:'text',text},...(doc?[{type:'image',source:{type:'base64',media_type:'image/png',data:doc.base64}}]:[])]}]};
 }else if(provider.dialect==='gemini'){
 url+=encodeURIComponent(q.model)+':generateContent';headers['x-goog-api-key']=key;body={systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text},...(doc?[{inlineData:{mimeType:'image/png',data:doc.base64}}]:[])]}],generationConfig:{maxOutputTokens:q.max_output_tokens,...(structured?{responseMimeType:'application/json'}:{})}};
 }else{
 headers.authorization='Bearer '+key;body={model:q.model,messages:[{role:'system',content:system},{role:'user',content:text}],...(this.name==='openai'?{max_completion_tokens:q.max_output_tokens,store:false}:{max_tokens:q.max_output_tokens}),stream:false,...(structured?{response_format:{type:'json_object'}}:{})};
 }
 let response:Response;try{response=await this.http(url,{method:'POST',headers,body:JSON.stringify(body),redirect:'error',signal:q.signal});}catch{throw new ExternalAIError('transport',true);}
 if(!response.ok){await response.body?.cancel();throw new ExternalAIError(response.status===429?'rate_limit':[401,403].includes(response.status)?'authentication':response.status===400?'validation':'transport',true);}
 const reader=response.body?.getReader();if(!reader)throw new ExternalAIError('unknown',true);let size=0;const chunks:Uint8Array[]=[];
 try{for(;;){const{done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>131072){await reader.cancel();throw new ExternalAIError('unknown',true);}chunks.push(value);}}finally{reader.releaseLock();}
 let data:any;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new ExternalAIError('unknown',true);}
 const normalized=normalizeExternalAI(this.name,data);if(!structured)return normalized;try{const result={...normalized,text:'Extracción estructurada del proveedor; revisar campos, incertidumbres y fuentes antes de usar.',structured:JSON.parse(normalized.text)};validateAIOutput(result);return result;}catch{throw new ExternalAIError('unknown',true);}
 }
}
/** Cache counters are partitioned; reasoning already included in OpenAI completion tokens. */
export function normalizeExternalAI(name:ExternalAIName,d:any):AIProviderResult{
 let text:string|undefined,reference:string|undefined,usage:AIUsage|null=null;const base={cache_read_tokens:0,cache_write_tokens:0,images:0,tool_units:0};
 try{
 if(name==='anthropic'){
 if(d.stop_reason!=='end_turn'||d.content?.some((c:any)=>c.type!=='text'))throw Error();text=d.content.map((c:any)=>c.text).join('');reference=d.id;
 if(d.usage)usage={...base,input_tokens:integer(d.usage.input_tokens),output_tokens:integer(d.usage.output_tokens),cache_read_tokens:integer(d.usage.cache_read_input_tokens??0),cache_write_tokens:integer(d.usage.cache_creation_input_tokens??0)};
 }else if(name==='gemini'){
 const c=d.candidates;if(c?.length!==1||c[0].finishReason!=='STOP'||c[0].content?.parts?.some((p:any)=>typeof p.text!=='string'||p.thought))throw Error();text=c[0].content.parts.map((p:any)=>p.text).join('');reference=d.responseId;
 const u=d.usageMetadata;if(u){const cached=integer(u.cachedContentTokenCount??0),prompt=integer(u.promptTokenCount);if(cached>prompt)throw Error();usage={...base,input_tokens:prompt-cached,cache_read_tokens:cached,output_tokens:integer(u.candidatesTokenCount)+integer(u.thoughtsTokenCount??0)};}
 }else{
 const c=d.choices;if(c?.length!==1||c[0].finish_reason!=='stop'||c[0].message?.tool_calls?.length||c[0].message?.function_call||c[0].message?.refusal)throw Error();text=c[0].message.content;reference=d.id;
 const u=d.usage;if(u){const cached=integer(u.prompt_tokens_details?.cached_tokens??u.prompt_cache_hit_tokens??0),writes=integer(u.prompt_tokens_details?.cache_write_tokens??0),prompt=integer(u.prompt_tokens);if(cached+writes>prompt||u.prompt_tokens_details?.image_tokens||u.prompt_tokens_details?.audio_tokens||u.completion_tokens_details?.audio_tokens)throw Error();usage={...base,input_tokens:prompt-cached-writes,cache_read_tokens:cached,cache_write_tokens:writes,output_tokens:integer(u.completion_tokens)};}
 }
 }catch{throw new ExternalAIError('unknown',true);}
 if(typeof text!=='string'||!text.trim()||text.length>4096||typeof reference!=='string'||!reference||reference.length>200)throw new ExternalAIError('unknown',true);
 return{text,reference,usage,simulated:false,actual_model:name==='gemini'?d.modelVersion:d.model};
}
