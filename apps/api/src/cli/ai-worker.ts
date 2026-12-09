import{bootstrapRuntime,requireSimulatedWorker}from'../runtime/bootstrap.js';
await bootstrapRuntime();requireSimulatedWorker('ai');
import {installConsolePrivacyGuard,logEvent}from'../ops/logging.js';
installConsolePrivacyGuard();
/** Bounded local simulator worker. No cron or productive provider is enabled here. */
import { requireSyntheticAI } from '../services/ai/registry.js';
requireSyntheticAI();
const { db } = await import('@workspace/db');
const { sql } = await import('drizzle-orm');
const { processAI, recoverAI } = await import('../services/ai/worker.js');
const rows = await db.execute(sql `SELECT tenant_id,id,state FROM ai001_operations WHERE state='reserved' OR state='unknown' AND recovery_attempts<3 AND (next_recovery_at IS NULL OR next_recovery_at<=clock_timestamp()) OR state='dispatched' AND lease_until<=clock_timestamp() ORDER BY created_at,id LIMIT 20`);
let processed = 0, reconciled = 0;
for (const o of rows) {
    if (o.state === 'reserved') {
        await processAI(String(o.tenant_id), String(o.id));
        processed++;
    }
    else if (await recoverAI(String(o.tenant_id), String(o.id)))
        reconciled++;
}
console.log(JSON.stringify({ simulated_only: true, processed, reconciled, batch_limit: 20 }));
await (await import('@workspace/db')).closeDatabase();
logEvent('worker',{component:'ai',outcome:'batch_finished'});
