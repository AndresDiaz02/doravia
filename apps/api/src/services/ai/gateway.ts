import{selectAuthorizedAIRoute}from'./routing.js';
import{externalRevision,minimizeExternalContext}from'./external-policy.js';
import {navigationContext} from './knowledge.js';
import {ownedAIConversation} from './assistant-access.js';
import { randomUUID } from 'node:crypto';
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { encrypt, decrypt } from '../encryption.js';
import { payloadHash } from '../fiscal/persistence.js';
import type { Product } from '../subscription-lifecycle.service.js';
import { authorizeAI, assertAIContextStamp } from './authorization.js';
import { syntheticTokenCount, AI_TASKS, exactObject, positiveInt, type AITask } from './contracts.js';
import { validateAIInput, minimizeAI } from './privacy.js';
import { ensureAIRegistry, requireSyntheticAI } from './registry.js';
import { externalTextWorstCase,worstCaseCost, type AITariff } from './economics.js';
import { reserveAIEconomy } from './ledger.js';
import { runAITool } from './tools.js';
export interface AIInput {
    product: Product;
    task: AITask;
    input: unknown;
    conversation_id?: string;
    tools?: {
        name: string;
        arguments: unknown;
    }[];
}
export async function enqueueAI(tenant: string, actor: string, body: AIInput, key: string) {
    exactObject(body, ['product', 'task', 'input', 'conversation_id', 'tools']);
    if (typeof key !== 'string' || key.length < 8 || key.length > 200 || !AI_TASKS.includes(body.task))
        throw Error('AI_IDEMPOTENT_INTENT_REQUIRED');
    const input = validateAIInput(body.input);
    if ((input as any).document && !['image', 'extraction'].includes(body.task))
        throw Error('AI_DOCUMENT_TASK_REQUIRED');
    if (body.tools && (!Array.isArray(body.tools) || body.tools.length > 2))
        throw Error('AI_TOOL_LOOP_LIMIT');
    for (const t of body.tools ?? [])
        exactObject(t, ['name', 'arguments']);
    const requestHash = payloadHash(body);
    await ensureAIRegistry();
    // Fast idempotent reads precede expensive context building but always revalidate authority.
    const prior = await db.transaction(async (tx) => {
        await authorizeAI(tx, tenant, actor, body.product, body.task);
        const [old] = await tx.execute(sql `SELECT * FROM ai001_operations WHERE tenant_id=${tenant}::uuid AND key=${key}`);
        if (old) {
            if (old.user_id !== actor || old.request_hash !== requestHash)
                throw Error('AI_IDENTITY_CONFLICT');
            return old;
        }
        return null;
    });
    if (prior)
        return publicAIOperation(prior);
    const context: any[] = [];
    const guide=await navigationContext(tenant,actor,body.product,String((input as any).navigation??''));
    if(guide)context.push(guide);
    if (body.conversation_id) {
        await db.transaction(tx=>ownedAIConversation(tx,tenant,actor,body.conversation_id!,true));
        const [owned] = await db.execute(sql `SELECT id FROM ai001_conversations WHERE tenant_id=${tenant}::uuid AND user_id=${actor}::uuid AND id=${body.conversation_id}::uuid AND product=${body.product} AND expires_at>clock_timestamp()`);
        if (!owned)
            throw Error('AI_CONVERSATION_NOT_OWNED');
        const history = await db.execute(sql `SELECT m.role,m.content_encrypted,o.task,o.auth_stamp,o.context_encrypted FROM ai001_messages m JOIN ai001_operations o ON o.tenant_id=m.tenant_id AND o.id=m.operation_id WHERE m.tenant_id=${tenant}::uuid AND m.conversation_id=${body.conversation_id}::uuid AND o.user_id=${actor}::uuid AND m.expires_at>clock_timestamp() ORDER BY m.created_at DESC,m.id DESC LIMIT 4`);
        for (const h of history.reverse()) {
            const authority = await db.transaction(tx => authorizeAI(tx, tenant, actor, body.product, h.task as AITask));
            assertAIContextStamp(h.auth_stamp, authority);
            const data = JSON.parse(decrypt(String(h.content_encrypted)));
            const historicalContext=JSON.parse(decrypt(String(h.context_encrypted)));
            const historicalFinancial=Array.isArray(historicalContext)&&historicalContext.some(c=>c?.data_classification==='financial'||['orbita.financial_snapshot','orbita.expenses','orbita.receivables','pos.turns'].includes(c?.tool));
            context.push({ data_classification:historicalFinancial||['financial_analysis','accounting_reasoning','report'].includes(String(h.task))?'financial':'business',source: 'own_conversation', role: h.role, untrusted_text: typeof data.text === 'string' ? data.text : '', quality: 'untrusted_model_or_user_content' });
        }
    }
    for (const t of body.tools ?? [])
        context.push(await runAITool(tenant, actor, body.product, t.name, t.arguments));
    const minimized = minimizeAI(context);
    if (JSON.stringify(minimized).length > 12000)
        throw Error('AI_CONTEXT_LIMIT');
    return db.transaction(async (tx) => {
        const a = await authorizeAI(tx, tenant, actor, body.product, body.task);
        const [control] = await tx.execute(sql `SELECT * FROM ai001_control WHERE id=1 FOR UPDATE`);
        const [old] = await tx.execute(sql `SELECT * FROM ai001_operations WHERE tenant_id=${tenant}::uuid AND key=${key} FOR UPDATE`);
        if (old) {
            if (old.user_id !== actor || old.request_hash !== requestHash)
                throw Error('AI_IDENTITY_CONFLICT');
            return publicAIOperation(old);
        }
        requireSyntheticAI();
        const global = control?.config as any, policy = a.policy, task = policy.tasks[body.task];
        if (!control?.enabled || global.kill_tasks?.includes(body.task) || task.fallback_enabled)
            throw Error('AI_DISABLED_OR_FALLBACK_UNAPPROVED');
        if (policy.privacy_reviewed !== true || !Array.isArray(policy.allowed_data) || !policy.allowed_data.includes('business'))
            throw Error('AI_PRIVACY_REVIEW_REQUIRED');
        if ((['financial_analysis', 'accounting_reasoning', 'report'].includes(body.task) || (minimized as any[]).some(c=>c?.data_classification==='financial')) && !policy.allowed_data.includes('financial'))
            throw Error('AI_FINANCIAL_DATA_RESTRICTED');
        const retention = positiveInt(policy.retention_seconds, 31536000), units = positiveInt(task.credit_units), timeout = positiveInt(policy.timeout_ms, 30000);
        let selectedModel=task.model_id,selectedTariff=task.tariff_id;
        if(task.authorized_routes!==undefined){
          if(!Array.isArray(task.authorized_routes)||task.authorized_routes.length>5||!task.authorized_routes.length)throw Error('AI004_ROUTE_POLICY_INVALID');
          const candidates=[];for(const candidate of task.authorized_routes){exactObject(candidate,['model_id','tariff_id']);const[m]=await tx.execute(sql`SELECT * FROM ai001_models WHERE id=${candidate.model_id}`);const[t]=await tx.execute(sql`SELECT definition FROM ai001_tariffs WHERE id=${candidate.tariff_id}::uuid AND model_id=${candidate.model_id} AND provider=${String(m?.provider??'')} AND valid_from<=clock_timestamp() AND valid_to>clock_timestamp()`);if(!m||!t)continue;
          let privacy=(m.definition as any).privacy_classes??[];let approved=(m.definition as any).verified===true;if(m.provider!=='simulated'){try{const r=await externalRevision(tx,tenant,String(m.provider),String(m.name),body.task,String(policy.external_revision??''));privacy=r.review.allowed_data;}catch{approved=false;}}
          candidates.push({model_id:String(m.id),provider:String(m.provider),max_cost_minor:(m.provider==='simulated'?worstCaseCost(t.definition as unknown as AITariff):externalTextWorstCase(t.definition as unknown as AITariff))?.toString()??null,quality_level:Number((m.definition as any).quality_level??0),privacy_classes:privacy,approved});}
          const chosen=selectAuthorizedAIRoute(candidates,{max_cost_minor:String(policy.max_operation_minor),quality_floor:Number(task.quality_floor??1),data_classes:['business',...((minimized as any[]).some(c=>c?.data_classification==='financial')||['financial_analysis','accounting_reasoning','report'].includes(body.task)?['financial']:[])],allowed_model_ids:task.authorized_routes.map((r:any)=>r.model_id),kill_providers:global.kill_providers??[],kill_models:global.kill_models??[]});selectedModel=chosen.model_id;selectedTariff=task.authorized_routes.find((r:any)=>r.model_id===selectedModel).tariff_id;
        }
        const [model] = await tx.execute(sql `SELECT * FROM ai001_models WHERE id=${selectedModel}`);
        if (!model || (model.definition as any).verified !== true || global.kill_providers?.includes(model.provider) || global.kill_models?.includes(model.id))
            throw Error('AI_MODEL_NOT_VALIDATED');
        if(model.provider!=='simulated'){const review=await externalRevision(tx,tenant,String(model.provider),String(model.name),body.task,String(policy.external_revision??''));minimizeExternalContext(input,minimized,review.review.allowed_data);if((input as any).document||(model.definition as any).billable_output_bound!==256||Buffer.byteLength(JSON.stringify({input,context:minimized}))+2048>4096)throw Error('AI004_TOKEN_OR_IMAGE_COST_BOUND_PENDING');}
        const [prompt] = await tx.execute(sql `SELECT * FROM ai001_prompts WHERE task=${body.task} AND version=${task.prompt_version}`);
        const [tariff] = await tx.execute(sql `SELECT * FROM ai001_tariffs WHERE id=${selectedTariff}::uuid AND model_id=${model.id} AND provider=${model.provider} AND simulated=${model.provider==='simulated'} AND valid_from<=clock_timestamp() AND valid_to>clock_timestamp()`);
        if (!prompt || !tariff)
            throw Error('AI_VERSION_OR_TARIFF_UNAVAILABLE');
        if (syntheticTokenCount(input, minimized, String(prompt.system_text)) + 256 > 4096)
            throw Error('AI_CONTEXT_LIMIT');
        const max = model.provider==='simulated'?worstCaseCost(tariff.definition as unknown as AITariff):externalTextWorstCase(tariff.definition as unknown as AITariff);
        if(model.provider!=='simulated'){const review=await externalRevision(tx,tenant,String(model.provider),String(model.name),body.task,String(policy.external_revision??''));if(max!==null&&max>BigInt(review.review.max_operation_minor))throw Error('AI004_EXTERNAL_BUDGET_EXCEEDED');}
        if (max === null || max <= 0n || !/^\d+$/.test(String(policy.max_operation_minor)) || max > BigInt(policy.max_operation_minor))
            throw Error('AI_MAX_COST_UNKNOWN_OR_EXCEEDED');
        if (global.period_key !== policy.period_key)
            throw Error('AI_BUDGET_WINDOW_MISMATCH');
        const [rate] = await tx.execute(sql `SELECT count(*) FILTER(WHERE tenant_id=${tenant}::uuid AND user_id=${actor}::uuid)::int user_count,count(*) FILTER(WHERE tenant_id=${tenant}::uuid)::int tenant_count FROM ai001_operations WHERE created_at>clock_timestamp()-interval '60 seconds'`);
        if (Number(rate.user_count) >= positiveInt(policy.requests_per_user_minute) || Number(rate.tenant_count) >= positiveInt(policy.requests_per_tenant_minute))
            throw Error('AI_RATE_LIMIT');
        const [active] = await tx.execute(sql `SELECT count(*)::int total,count(*) FILTER(WHERE tenant_id=${tenant}::uuid)::int tenant_count FROM ai001_operations WHERE state='reserved' OR state='dispatched' AND lease_until>clock_timestamp()`);
        if (Number(active.total) >= positiveInt(global.max_concurrency, 100) || Number(active.tenant_count) >= positiveInt(policy.max_concurrency, 20))
            throw Error('AI_CONCURRENCY_LIMIT');
        let conversation = body.conversation_id;
        const [clock] = await tx.execute(sql `SELECT clock_timestamp()::text AS stamp`);
        const expires = new Date(new Date(String(clock.stamp)).getTime() + retention * 1000);
        if (conversation) {
            await ownedAIConversation(tx,tenant,actor,conversation,true);
            const [c] = await tx.execute(sql `SELECT * FROM ai001_conversations WHERE tenant_id=${tenant}::uuid AND id=${conversation}::uuid AND user_id=${actor}::uuid AND product=${body.product} AND expires_at>clock_timestamp() FOR SHARE`);
            if (!c)
                throw Error('AI_CONVERSATION_NOT_OWNED');
        }
        else {
            conversation = randomUUID();
            await tx.execute(sql `INSERT INTO ai001_conversations(id,tenant_id,user_id,product,expires_at) VALUES(${conversation}::uuid,${tenant}::uuid,${actor}::uuid,${body.product},${expires.toISOString()})`);
            if (!/^\d+$/.test(String(policy.max_conversation_minor)))
                throw Error('AI_CONVERSATION_BUDGET_REQUIRED');
            await tx.execute(sql `INSERT INTO ai001_budget_accounts(scope_key,period_key,tenant_id,limit_minor,starts_at,expires_at) VALUES(${'conversation:' + conversation},${policy.period_key},${tenant}::uuid,${String(policy.max_conversation_minor)}::numeric,clock_timestamp(),${expires.toISOString()})`);
        }
        let legacyUsage: string | null = null;
        if (['extraction', 'image', 'classification'].includes(body.task)) {
            if (a.entitlement.plan.max_ia_docs_mes === 0)
                throw Error('AI_LEGACY_DOCUMENT_LIMIT');
            const [usage] = await tx.execute(sql `INSERT INTO uso_ia(tenant_id,tipo,status) VALUES(${tenant}::uuid,'analizar_documento','reserved') RETURNING id`);
            legacyUsage = String(usage.id);
        }
        const o = { id: randomUUID(), tenant_id: tenant, user_id: actor, product: body.product, task: body.task, conversation_id: conversation, period_key: policy.period_key, credit_units: units, max_cost_minor: max.toString() };
        await reserveAIEconomy(tx, o);
        const [row] = await tx.execute(sql `INSERT INTO ai001_operations(id,tenant_id,user_id,product,task,conversation_id,key,request_hash,input_encrypted,context_encrypted,model_id,provider,model_name,prompt_version,tariff_id,policy,legacy_usage_id,auth_stamp,period_key,credit_units,max_cost_minor,expires_at) VALUES(${o.id}::uuid,${tenant}::uuid,${actor}::uuid,${body.product},${body.task},${conversation}::uuid,${key},${requestHash},${encrypt(JSON.stringify(input))},${encrypt(JSON.stringify(minimized))},${model.id},${model.provider},${model.name},${task.prompt_version},${tariff.id}::uuid,${JSON.stringify({ ...policy, timeout_ms: timeout })}::jsonb,${legacyUsage}::uuid,${JSON.stringify({ ...a.access.stamp, entitlement_stamp: a.entitlement_stamp })}::jsonb,${o.period_key},${units},${o.max_cost_minor}::numeric,${expires.toISOString()}) RETURNING *`);
        await tx.execute(sql `INSERT INTO ai001_messages(tenant_id,conversation_id,operation_id,role,content_encrypted,expires_at) VALUES(${tenant}::uuid,${conversation}::uuid,${o.id}::uuid,'user',${encrypt(JSON.stringify(input))},${expires.toISOString()})`);
        await aiEvent(tx, row, 'reserved', { model: model.id, prompt: task.prompt_version, simulated: model.provider==='simulated' });
        return publicAIOperation(row);
    });
}
export async function aiEvent(tx: any, o: any, event: string, metadata: unknown = {}) { await tx.execute(sql `INSERT INTO ai001_events(tenant_id,operation_id,event,metadata) VALUES(${o.tenant_id}::uuid,${o.id}::uuid,${event},${JSON.stringify(metadata)}::jsonb)`); }
export function publicAIOperation(o: any) { return { id: o.id, conversation_id: o.conversation_id, product: o.product, task: o.task, state: o.state, model_id: o.model_id, provider: o.provider, model_name: o.model_name, credit_units: String(o.credit_units), reserved_max_minor: String(o.max_cost_minor), actual_cost_minor: o.actual_cost_minor === null ? null : String(o.actual_cost_minor), cost_status: o.cost_status, error_code: o.error_code, usage: o.usage, duration_ms: o.duration_ms, simulated: o.provider==='simulated', review_required: true, certified: false, created_at: o.created_at }; }
export async function readAIOperation(tenant: string, actor: string, id: string) {
    return db.transaction(async (tx) => {
        const [o] = await tx.execute(sql `SELECT *,expires_at>clock_timestamp() AS retention_current FROM ai001_operations WHERE tenant_id=${tenant}::uuid AND id=${id}::uuid AND user_id=${actor}::uuid`);
        if (!o)
            return null;
        const authority = await authorizeAI(tx, tenant, actor, o.product as Product, o.task as AITask);
        assertAIContextStamp(o.auth_stamp, authority);
        if (o.retention_current !== true)
            throw Error('AI_RETENTION_EXPIRED');
        return { ...publicAIOperation(o), result: o.state === 'succeeded' && o.result_encrypted ? JSON.parse(decrypt(String(o.result_encrypted))) : null };
    });
}
