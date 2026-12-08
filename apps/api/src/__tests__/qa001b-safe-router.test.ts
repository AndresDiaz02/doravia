import express from 'express';const requireJSON=()=>express.json();
import {describe,it,expect,vi} from 'vitest';
import {Router,safeApplication,safeHandler,requestErrorHandler,publicErrorMessage,isDatabaseFailure} from '../lib/safe-router.js';
import type {Server} from 'node:http';
async function serve(register:(app:ReturnType<typeof safeApplication>)=>void,check:(base:string)=>Promise<void>){const app=safeApplication();register(app);app.use(requestErrorHandler);app.use((e:any,_q:any,s:any,n:any)=>s.headersSent?n(e):s.status(500).json({error:'Controlled error'}));const server:Server=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s));});try{await check('http://127.0.0.1:'+(server.address()as any).port);}finally{await new Promise<void>(r=>server.close(()=>r()));}}
describe('QA001B Express4 request boundaries',()=>{
 it('forwards an async rejection and keeps the next request available',()=>serve(app=>{const r=Router();r.get('/fail',async()=>{await Promise.resolve();throw Error('PRIVATE_SQL');});r.get('/ok',(_q,s)=>s.json({ok:true}));app.use(r);},async b=>{expect((await fetch(b+'/fail')).status).toBe(500);expect(await(await fetch(b+'/ok')).json()).toEqual({ok:true});}));
 it('catches synchronous route exceptions',()=>serve(a=>a.get('/x',()=>{throw Error('bad');}),async b=>expect((await fetch(b+'/x')).status).toBe(500)));
 it.each([undefined,null,false,0,''])('forwards even a falsy rejected reason without hanging',reason=>serve(a=>a.get('/x',()=>Promise.reject(reason)),async b=>expect((await fetch(b+'/x')).status).toBe(500)));
 it('observes returned promises from non-async functions',()=>serve(a=>a.get('/x',()=>Promise.reject(Error('bad'))),async b=>expect((await fetch(b+'/x')).status).toBe(500)));
 it('preserves nested middleware arrays and order',()=>serve(a=>{const r=Router();r.get('/x',[(_q,_s,n)=>n(),[async(_q,_s,n)=>{await Promise.resolve();n();}]],(_q,s)=>s.json({ordered:true}));a.use('/nested',r);},async b=>expect(await(await fetch(b+'/nested/x')).json()).toEqual({ordered:true})));
 it('protects application-level async middleware',()=>serve(a=>a.use(async()=>{throw Error('middleware');}),async b=>expect((await fetch(b+'/x')).status).toBe(500)));
 it('preserves error-middleware arity and rejection propagation',()=>serve(a=>{a.use((_q,_s,n)=>n(Error('first')));a.use(async(_e:any,_q:any,_s:any,_n:any)=>{throw Error('second');});},async b=>expect((await fetch(b+'/x')).status).toBe(500)));
 it('supports route-builder registration',()=>serve(a=>{a.route('/x').get(async()=>{throw Error('route-builder');});},async b=>expect((await fetch(b+'/x')).status).toBe(500)));
 it('delegates headers-sent failures without a second response',async()=>{const next=vi.fn(),res={headersSent:true};requestErrorHandler(Error('late'),{}as any,res as any,next);expect(next).toHaveBeenCalledOnce();});
 it('does not call next twice after a late rejected promise',async()=>{const next=vi.fn();safeHandler((_q:any,_s:any,n:any)=>{n();return Promise.reject(Error('late'));})({},{},next);await new Promise(r=>setImmediate(r));expect(next).toHaveBeenCalledOnce();});
 it('does not rewrap a previously protected handler during route-builder registration',()=>{const wrapped=safeHandler(async()=>{});expect(safeHandler(wrapped)).toBe(wrapped);});
 it('keeps four arguments for error handlers',()=>expect(safeHandler((_e:any,_q:any,_s:any,_n:any)=>{}).length).toBe(4));
 it('handles malformed JSON without returning its original body',()=>serve(a=>a.use(requireJSON()),async b=>{const r=await fetch(b+'/x',{method:'POST',headers:{'Content-Type':'application/json'},body:'{secret-value'});expect(r.status).toBe(400);expect(await r.text()).not.toContain('secret-value');}));
 it('retains application setting get semantics',()=>{const a=safeApplication();a.set('qa_setting','retained');expect(a.get('qa_setting')).toBe('retained');});
 it.each(['22001','22P02','23502'])('classifies recoverable PostgreSQL input error %s',async code=>{const status=vi.fn().mockReturnThis(),json=vi.fn();requestErrorHandler({cause:{code,query:'secret'}},{}as any,{headersSent:false,status,json}as any,vi.fn());expect(status).toHaveBeenCalledWith(400);expect(JSON.stringify(json.mock.calls)).not.toContain('secret');});
 it.each(['23503','23505'])('classifies a record conflict %s',code=>{const status=vi.fn().mockReturnThis(),json=vi.fn();requestErrorHandler({code},{}as any,{headersSent:false,status,json}as any,vi.fn());expect(status).toHaveBeenCalledWith(409);});
 it('redacts PostgreSQL errors even when wrapped',()=>{const e=Object.assign(Error('Failed query SELECT salary'),{cause:{code:'42P01'}});expect(isDatabaseFailure(e)).toBe(true);expect(publicErrorMessage(e,'No se pudo consultar')).toBe('No se pudo consultar');});
 it.each([{type:'entity.too.large'},{code:'LIMIT_FILE_SIZE'}])('bounds request/upload size errors',error=>{const status=vi.fn().mockReturnThis(),json=vi.fn();requestErrorHandler(error,{}as any,{headersSent:false,status,json}as any,vi.fn());expect(status).toHaveBeenCalledWith(413);});
 it('retains an existing safe business explanation',()=>expect(publicErrorMessage(Error('El período está cerrado.'),'Error')).toBe('El período está cerrado.'));
 it('does not reveal credential-like exception messages',()=>expect(publicErrorMessage(Error('Bearer secret-token'),'Operación fallida')).toBe('Operación fallida'));
});
