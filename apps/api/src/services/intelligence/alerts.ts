import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { encrypt, decrypt } from '../encryption.js';
import { payloadHash } from '../fiscal/persistence.js';
import { analysisAccess, businessIntelligence } from './service.js';
import { validateRule, RULE_TYPES } from './contracts.js';
import { exactObject, positiveInt } from '../ai/contracts.js';
import { pageInput, cursorFor, uuid } from '../ai/assistant-contracts.js';
import { scaled } from '../../lib/valuation-decimal.js';
import type { Product } from '../subscription-lifecycle.service.js';
async function event(tx: any, t: string, u: string, id: string | null, name: string, meta: any = {}) { await tx.execute(sql `INSERT INTO ai003_events(tenant_id,user_id,subject_id,event,metadata) VALUES(${t}::uuid,${u}::uuid,${id}::uuid,${name},${JSON.stringify(meta)}::jsonb)`); }
async function once(tx: any, t: string, u: string, key: string, input: any, fn: () => Promise<any>) {
    if (typeof key !== 'string' || key.length < 8 || key.length > 200)
        throw Error('AI_INTENT_REQUIRED');
    await tx.execute(sql `SELECT pg_advisory_xact_lock(hashtext(${'ai003:' + t + u + key}))`);
    const hash = payloadHash(input), [r] = await tx.execute(sql `SELECT * FROM ai003_mutations WHERE tenant_id=${t}::uuid AND user_id=${u}::uuid AND key=${key}`);
    if (r) {
        if (r.request_hash !== hash)
            throw Error('AI_IDENTITY_CONFLICT');
        return r.response;
    }
    const response = await fn();
    await tx.execute(sql `INSERT INTO ai003_mutations(tenant_id,user_id,key,request_hash,response) VALUES(${t}::uuid,${u}::uuid,${key},${hash},${JSON.stringify(response)}::jsonb)`);
    return response;
}
export async function configureRule(tenant: string, actor: string, body: unknown, key: string) {
    const r = validateRule(body);
    return db.transaction(async (tx) => {
        const a = await analysisAccess(tx, tenant, actor, r.product as Product);
        if (a.access.role !== 'admin')
            throw Error('AI_RULE_ADMIN_REQUIRED');
        await tx.execute(sql `SELECT pg_advisory_xact_lock(hashtext(${'ai003:rule:' + tenant + r.product + r.type}))`);
        return once(tx, tenant, actor, key, { action: 'rule', r }, async () => {
            const [old] = await tx.execute(sql `SELECT * FROM ai003_rules WHERE tenant_id=${tenant}::uuid AND product=${r.product} AND type=${r.type} FOR UPDATE`);
            if (Number(old?.version ?? 0) !== r.version)
                throw Error('AI_VERSION_CONFLICT');
            const [row] = await tx.execute(sql `INSERT INTO ai003_rules(tenant_id,product,type,threshold,enabled) VALUES(${tenant}::uuid,${r.product},${r.type},${r.threshold},${r.enabled}) ON CONFLICT(tenant_id,product,type) DO UPDATE SET threshold=EXCLUDED.threshold,enabled=EXCLUDED.enabled,version=ai003_rules.version+1,updated_at=transaction_timestamp() RETURNING id,product,type,threshold::text,enabled,version`);
            await event(tx, tenant, actor, String(row.id), 'rule_configured', { version: row.version, type: r.type });
            return { rule: row, policy: 'Candidate internal threshold; no external notifications or commercial policy approval' };
        });
    });
}
export async function listRules(t: string, u: string, p: Product) { return db.transaction(async (tx) => { await analysisAccess(tx, t, u, p); return { data: await tx.execute(sql `SELECT id,product,type,threshold::text,enabled,version FROM ai003_rules WHERE tenant_id=${t}::uuid AND product=${p} ORDER BY type`), types: RULE_TYPES, default_enabled: false }; }); }
export function candidateAlert(rule: any, report: any) {
    const threshold = String(rule.threshold), ev: any = { type: rule.type, threshold, period: report.period, as_of: report.observed_at, quality: report.quality, source: [], facts: null };
    let matched = false;
    switch (rule.type) {
        case 'low_stock': {
            const rows = report.inventory.positions.filter((p: any) => p.stock !== null && scaled(p.stock, 4) <= scaled(threshold, 4));
            matched = rows.length > 0;
            ev.source = ['productos'];
            ev.facts = { product_ids: rows.slice(0, 10).map((p: any) => p.id), count_in_sample: rows.length, scope: 'bounded_inventory_sample; not exhaustive' };
            break;
        }
        case 'overdue_fiados': {
            const m = report.metrics.overdue_fiados;
            matched = !!m?.value && scaled(m.value, 2) > scaled(threshold, 2);
            ev.source = m?.source ?? [];
            ev.facts = { amount: m?.value ?? null, limitations: m?.limitations ?? [] };
            break;
        }
        case 'sales_drop':
        case 'expense_rise': {
            const c = report.comparison[rule.type === 'sales_drop' ? 'pos_total' : 'registered_expenses'];
            matched = c?.percent !== null && c?.percent !== undefined && (rule.type === 'sales_drop' ? scaled(c.percent, 2) < -scaled(threshold, 2) : scaled(c.percent, 2) > scaled(threshold, 2));
            ev.source = ['bounded_period_comparison'];
            ev.facts = { comparison: c ?? null, warning: report.comparison_warning };
            break;
        }
        case 'fiscal_pending': {
            const count = report.fiscal.documents.filter((d: any) => !['completed', 'cancelled_before_send', 'rejected'].includes(d.state)).reduce((n: bigint, d: any) => n + BigInt(d.count), 0n);
            matched = count * 100n > scaled(threshold, 2);
            ev.source = ['fe001_documents'];
            ev.facts = { count: String(count), simulated_must_not_be_DIANA: true };
            break;
        }
        case 'resolution_expiry': {
            const rows = report.fiscal.resolutions.filter((s: any) => { const days = Math.round((Date.parse(s.valid_to) - Date.parse(report.period.to)) / 86400000); return days >= 0 && BigInt(days) * 100n <= scaled(threshold, 2); });
            matched = rows.length > 0;
            ev.source = ['fe001_scopes'];
            ev.facts = { count: rows.length, legal_deadline_claim: false };
            break;
        }
        case 'accounting_inconsistency': {
            const n = Number(report.accounting?.quality?.inconsistencies ?? 0);
            matched = BigInt(n) * 100n > scaled(threshold, 2);
            ev.source = ['FIN001/FIN002'];
            ev.facts = { count: n, count_in_sample: report.accounting?.diagnostics.length ?? 0 };
            break;
        }
        case 'ai_budget_percent': {
            const rows = (report.ai_budgets ?? []).filter((b: any) => BigInt(b.limit_minor) > 0n && (BigInt(b.reserved_minor) + BigInt(b.spent_minor)) * 10000n >= scaled(threshold, 2) * BigInt(b.limit_minor));
            matched = rows.length > 0;
            ev.source = ['ai001_budget_accounts'];
            ev.facts = { periods: rows.map((r: any) => r.period_key), scope: 'authorized tenant monetary budget; not credits or global provider costs' };
            break;
        }
        case 'quota_percent': {
            const rows = report.resources.filter((r: any) => rule.type === 'ai_budget_percent' ? r.resource === 'ai_credits' : r.resource !== 'ai_credits').filter((r: any) => r.hard_limit !== null && BigInt(r.hard_limit) > 0n && (BigInt(r.reserved) + BigInt(r.consumed)) * 10000n >= scaled(threshold, 2) * BigInt(r.hard_limit));
            matched = rows.length > 0;
            ev.source = ['commercial_resource_accounts'];
            ev.facts = { resources: rows.map((r: any) => r.resource), note: rule.type === 'ai_budget_percent' ? 'Credit quota, not monetary budget. Monetary budget warning is separate and not inferred.' : 'Unknown/unapproved quotas not treated as unlimited.' };
            break;
        }
    }
    return matched ? ev : null;
}
export async function evaluateAlerts(t: string, u: string, request: unknown, key: string) {
    const report = await businessIntelligence(t, u, request);
    if (!report.partial_period)
        throw Error('AI_ALERT_CURRENT_CUTOFF_REQUIRED');
    return db.transaction(async (tx) => {
        const a = await analysisAccess(tx, t, u, report.product as Product);
        if (a.entitlement_stamp !== report.policy_stamp)
            throw Error('AI_CONTEXT_AUTHORITY_CHANGED');
        return once(tx, t, u, key, { action: 'evaluate', request }, async () => {
            const rules = await tx.execute(sql `SELECT * FROM ai003_rules WHERE tenant_id=${t}::uuid AND product=${report.product} AND enabled ORDER BY id FOR SHARE`);
            const ids = [];
            for (const rule of rules) {
                const evidence = candidateAlert(rule, report);
                if (!evidence)
                    continue;
                const period = report.period.from + ':' + report.period.to, dedup = payloadHash({ tenant: t, product: report.product, rule: rule.id, version: rule.version, period });
                const [row] = await tx.execute(sql `INSERT INTO ai003_alerts(tenant_id,product,rule_id,rule_version,period_key,dedup_key,entitlement_stamp,evidence_encrypted,expires_at,severity) VALUES(${t}::uuid,${report.product},${rule.id}::uuid,${rule.version},${period},${dedup},${a.entitlement_stamp},${encrypt(JSON.stringify(evidence))},transaction_timestamp()+${positiveInt(a.policy.retention_seconds, 31536000)}*interval '1 second',${rule.type === 'accounting_inconsistency' ? 'critical' : 'warning'}) ON CONFLICT(tenant_id,dedup_key) DO NOTHING RETURNING id`);
                if (row) {
                    await event(tx, t, u, String(row.id), 'alert_created', { rule_id: rule.id });
                    ids.push(row.id);
                }
                else {
                    const [existing] = await tx.execute(sql `SELECT id FROM ai003_alerts WHERE tenant_id=${t}::uuid AND dedup_key=${dedup}`);
                    ids.push(existing.id);
                }
            }
            return { ids, period: report.period, external_notifications_sent: false, repeated_evaluation: 'one alert per rule version and period; manual resolution suppresses reopening for that key', execution_enabled: false };
        });
    });
}
export async function listAlerts(t: string, u: string, p: Product, query: any = {}) { exactObject(query, ['limit', 'cursor']); const page = pageInput(query.limit, query.cursor); return db.transaction(async (tx) => { const a = await analysisAccess(tx, t, u, p); const rows = await tx.execute(sql `SELECT * FROM ai003_alerts WHERE tenant_id=${t}::uuid AND product=${p} AND expires_at>transaction_timestamp() AND created_at+${positiveInt(a.policy.retention_seconds, 31536000)}*interval '1 second'>transaction_timestamp() AND (${page.cursor?.at ?? null}::timestamptz IS NULL OR (created_at,id)<(${page.cursor?.at ?? null}::timestamptz,${page.cursor?.id ?? null}::uuid)) ORDER BY created_at DESC,id DESC LIMIT ${page.limit + 1}`); const allowed = rows.slice(0, page.limit).filter(r => r.entitlement_stamp === a.entitlement_stamp); return { data: allowed.map(r => ({ ...r, evidence: JSON.parse(decrypt(String(r.evidence_encrypted))), evidence_encrypted: undefined })), next_cursor: rows.length > page.limit ? cursorFor(rows[page.limit - 1]) : null }; }); }
export async function changeAlert(t: string, u: string, id: string, body: unknown, key: string) {
    uuid(id);
    exactObject(body, ['action', 'version']);
    if (!['acknowledge', 'resolve'].includes(String(body.action)) || !Number.isInteger(body.version))
        throw Error('AI_ALERT_ACTION_INVALID');
    return db.transaction(async (tx) => {
        const [r] = await tx.execute(sql `SELECT * FROM ai003_alerts WHERE tenant_id=${t}::uuid AND id=${id}::uuid AND expires_at>transaction_timestamp() FOR UPDATE`);
        if (!r)
            throw Error('AI_RESOURCE_NOT_OWNED');
        const a = await analysisAccess(tx, t, u, r.product as Product);
        const [lifetime] = await tx.execute(sql `SELECT ${new Date(String(r.created_at)).toISOString()}::timestamptz+${positiveInt(a.policy.retention_seconds, 31536000)}*interval '1 second'>transaction_timestamp() AS valid`);
        if (!lifetime.valid)
            throw Error('AI_RETENTION_EXPIRED');
        if (r.entitlement_stamp !== a.entitlement_stamp)
            throw Error('AI_CONTEXT_AUTHORITY_CHANGED');
        return once(tx, t, u, key, { id, body }, async () => {
            if (r.state === 'resolved')
                throw Error('AI_ALERT_TERMINAL_STATE');
            if (r.version !== body.version)
                throw Error('AI_VERSION_CONFLICT');
            const state = body.action === 'resolve' ? 'resolved' : 'acknowledged';
            const [row] = await tx.execute(sql `UPDATE ai003_alerts SET state=${state},version=version+1,resolved_at=CASE WHEN ${state}='resolved' THEN transaction_timestamp() ELSE NULL END WHERE tenant_id=${t}::uuid AND id=${id}::uuid RETURNING id,state,version`);
            await event(tx, t, u, id, 'alert_' + state);
            return row;
        });
    });
}
