import {installConsolePrivacyGuard,logEvent}from'../ops/logging.js';
installConsolePrivacyGuard();
/** Local simulator worker only. FE002 must validate a real deployment contract. */
const u = new URL(process.env.DATABASE_URL ?? 'http://invalid');
if (!['127.0.0.1', '[::1]'].includes(u.hostname) || !u.pathname.startsWith('/doravia_test_') || process.env.FE001_ALLOW_SYNTHETIC !== 'true')
    throw Error('SYNTHETIC_FISCAL_WORKER_ONLY');
const { runFiscalWorkerBatch } = await import('../services/fiscal/worker.js');
const result = await runFiscalWorkerBatch(undefined, 20);
console.log(JSON.stringify(result));
await (await import('@workspace/db')).closeDatabase();
logEvent('worker',{component:'fiscal',outcome:'batch_finished'});
