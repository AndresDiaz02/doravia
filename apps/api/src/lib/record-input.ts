import {getTableColumns,type Table} from 'drizzle-orm';
import type {RequestHandler} from 'express';
export function recordInput(table:Table):RequestHandler{
 const columns=getTableColumns(table) as Record<string,any>;
 return(req,res,next)=>{
  if(!['POST','PUT','PATCH'].includes(req.method))return next();
  if(!req.body||typeof req.body!=='object'||Array.isArray(req.body))return res.status(400).json({error:'Se requiere un objeto de datos.',code:'INVALID_RECORD_INPUT'});
  for(const[key,value]of Object.entries(req.body)){
   const c=columns[key];if(!c||['id','tenant_id','created_at'].includes(key)||value===undefined||value===null)continue;
   if(c.columnType==='PgVarchar'&&(typeof value!=='string'||(c.length&&value.length>c.length)))return res.status(400).json({error:`${key} requiere texto${c.length?' de hasta '+c.length+' caracteres':''}.`,code:'INVALID_RECORD_INPUT'});
   if((c.dataType==='number'||c.columnType==='PgNumeric')&&(typeof value!=='number'&&typeof value!=='string'||typeof value==='string'&&!value.trim()||!Number.isFinite(Number(value))))return res.status(400).json({error:`${key} requiere un número válido.`,code:'INVALID_RECORD_INPUT'});
   if(c.dataType==='boolean'&&typeof value!=='boolean')return res.status(400).json({error:`${key} requiere verdadero o falso.`,code:'INVALID_RECORD_INPUT'});
  }next();
 };
}
export function searchPage(query:Record<string,unknown>,defaultLimit=100){
 const page=Number(query.page??1),limit=Math.min(200,Number(query.limit??defaultLimit));
 if(!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger(limit)||limit<1||!Number.isSafeInteger((page-1)*limit))throw Object.assign(Error('Paginación inválida'),{code:'QA_INVALID_PAGE'});
 if(query.q!==undefined&&typeof query.q!=='string')throw Object.assign(Error('Búsqueda inválida'),{code:'QA_INVALID_PAGE'});
 return{page,limit,offset:(page-1)*limit,q:String(query.q??'').trim().slice(0,100)};
}
