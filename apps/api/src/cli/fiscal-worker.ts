import{bootstrapRuntime,requireSimulatedWorker}from'../runtime/bootstrap.js';
await bootstrapRuntime();requireSimulatedWorker('fiscal');
import {installConsolePrivacyGuard,logEvent}from'../ops/logging.js';
installConsolePrivacyGuard();
/** Local simulator worker only. FE002 must validate a real deployment contract. */
const{requireSyntheticFiscal}=await import('../services/fiscal/safety.js');requireSyntheticFiscal();
const { runFiscalWorkerBatch } = await import('../services/fiscal/worker.js');
const result = await runFiscalWorkerBatch(undefined, 20);
console.log(JSON.stringify(result));
await (await import('@workspace/db')).closeDatabase();
logEvent('worker',{component:'fiscal',outcome:'batch_finished'});
