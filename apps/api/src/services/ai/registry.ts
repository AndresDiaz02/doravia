import{AI004_MODEL_REFERENCES}from'./external-contracts.js';
import{executionEnvironment,boundStaging}from'../../runtime/config.js';
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { MODEL_CANDIDATES, PROMPTS } from './contracts.js';
export async function ensureAIRegistry() {
    await db.transaction(async (tx) => {
        for (const m of [...MODEL_CANDIDATES,...AI004_MODEL_REFERENCES.map(m=>({...m,id:`ai004-${m.provider}-documented`}))])
            await tx.execute(sql `INSERT INTO ai001_models(id,provider,name,version,definition) VALUES(${m.id},${m.provider},${m.name},${m.version},${JSON.stringify(m)}::jsonb) ON CONFLICT DO NOTHING`);
        for (const p of PROMPTS)
            await tx.execute(sql `INSERT INTO ai001_prompts(task,version,system_text,digest) VALUES(${p.task},${p.version},${p.system},${createHash('sha256').update(p.system).digest('hex')}) ON CONFLICT DO NOTHING`);
    });
}
export function requireSyntheticAI() {
    if(executionEnvironment()==='staging'){boundStaging();return;}
    if(process.env.DORAVIA_ENV==='production')throw Error('AI_REAL_MODELS_NOT_VALIDATED');
    let ok = false;
    try {
        const u = new URL(process.env.DATABASE_URL ?? '');
        ok = ['127.0.0.1', '[::1]'].includes(u.hostname) && /^\/doravia_test_[a-z0-9_]+$/i.test(u.pathname) && !u.search && ['postgres:', 'postgresql:'].includes(u.protocol);
    }
    catch { }
    if (!ok || process.env.AI001_ALLOW_SYNTHETIC !== 'true')
        throw Error('AI_REAL_MODELS_NOT_VALIDATED');
}
