import express, { type Express, type RouterOptions, type Request, type Response, type NextFunction, type ErrorRequestHandler } from 'express';
import { logEvent } from '../ops/logging.js';

/** Express4 does not observe a handler's rejected promise. Use public registration
 * methods, preserving order, arrays, router identity and error-handler arity. */
const protectedHandlers=new WeakSet<Function>();
export function safeHandler<T extends Function>(handler:T):T {
  if ('stack' in handler||protectedHandlers.has(handler)) return handler; // Nested routers protect their own registrations.
  function invoke(self:unknown,args:unknown[],next:NextFunction,res:Response){
    let forwarded=false;
    const forward:NextFunction=(error?:unknown)=>{
      if(forwarded){if(error)logEvent('failure',{component:'api',code:'LATE_ROUTE_FAILURE'});return;}
      forwarded=true;next(error);
    };
    const fail=(error:unknown)=>{
      if(forwarded){logEvent('failure',{component:'api',code:'LATE_ROUTE_FAILURE'});return;}
      // The central handler delegates a headers-sent failure to Express, rather
      // than attempting a second JSON response. No global fatal handler is changed.
      forward(error || new Error('Request handler rejected without an error value.'));
    };
    try { const result=handler.apply(self,[...args,forward]); if(result&&typeof result.then==='function')void Promise.resolve(result).catch(fail);return result; }
    catch(error){fail(error);}
  }
  const wrapped=handler.length===4
    ?function(this:unknown,error:unknown,req:Request,res:Response,next:NextFunction){return invoke(this,[error,req,res],next,res);}
    :function(this:unknown,req:Request,res:Response,next:NextFunction){return invoke(this,[req,res],next,res);};
  protectedHandlers.add(wrapped);return wrapped as unknown as T;
}
const protectedTargets=new WeakSet<object>();
function registrations<T extends object>(target:T):T {
 if(protectedTargets.has(target))return target;protectedTargets.add(target);
 const map=(value:any):any=>Array.isArray(value)?value.map(map):typeof value==='function'?safeHandler(value):value;
 for(const name of ['use','all','get','post','put','patch','delete','head','options','connect','trace']){
  const original=(target as any)[name];if(typeof original!=='function')continue;
  (target as any)[name]=function(this:unknown,...args:any[]){return original.apply(this,args.map(map));};
 }
 const route=(target as any).route;if(typeof route==='function')(target as any).route=function(this:unknown,...args:any[]){return registrations(route.apply(this,args));};
 return target;
}
export function Router(options?:RouterOptions):express.Router{return registrations(express.Router(options));}
export function safeApplication():Express{return registrations(express());}
export function isDatabaseFailure(error:unknown):boolean {
 let value:any=error;for(let i=0;i<6&&value&&typeof value==='object';i++,value=value.cause){if(typeof value.query==='string'||Array.isArray(value.parameters)||/^(DrizzleQueryError|PostgresError|DatabaseError)$/.test(value.name??'')||/^[0-9A-Z]{5}$/.test(value.code??''))return true;}return false;
}
export function publicErrorMessage(error:unknown,fallback:string):string{
 if(isDatabaseFailure(error))return fallback;
 const message=error instanceof Error?error.message:'';
 if(!message||message.length>500||/\b(?:SELECT|INSERT INTO|UPDATE .+ SET|DELETE FROM|SQLSTATE|password|Bearer|api[_-]?key)\b|\n\s+at\s/i.test(message))return fallback;
 return message;
}
export const requestErrorHandler:ErrorRequestHandler=(error,_req,res,next)=>{
 if(res.headersSent)return next(error);
 if(error?.type==='entity.parse.failed')return void res.status(400).json({error:'El cuerpo de la petición no contiene JSON válido.',code:'INVALID_REQUEST_BODY'});
 if(error?.type==='entity.too.large'||error?.code==='LIMIT_FILE_SIZE')return void res.status(413).json({error:'El archivo o la petición excede el tamaño permitido.',code:'REQUEST_TOO_LARGE'});
 if(error?.name==='MulterError')return void res.status(400).json({error:'La carga de archivos no tiene el formato permitido.',code:'INVALID_UPLOAD'});
 let cause:any=error;for(let i=0;i<6&&cause;i++,cause=cause.cause){
  const code=cause.code;
  if(['22001','22003','22P02','22007','22008','23502','23514'].includes(code))return void res.status(400).json({error:'Datos incompatibles con el formato o los límites del registro.',code:'INVALID_RECORD_INPUT'});
  if(['23503','23505'].includes(code))return void res.status(409).json({error:'La operación entra en conflicto con registros existentes. Revisa los datos y reintenta.',code:'RECORD_CONFLICT'});
 }
 next(error);
};
