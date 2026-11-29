import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { hashIdempotencyPayload } from "./idempotency.service.js";
export type FinancialTx = Parameters<Parameters<typeof db.transaction>[0]>[0];
/** Persistent identity is required; only explicitly reviewed legacy fixtures/tenants may omit it.
 * The result and business effects commit together; no provider HTTP is allowed. */
export async function financialOperation<T>(tenant: string, event: string, key: unknown, payload: unknown, run: (tx: FinancialTx) => Promise<T>): Promise<T> {
    if (key !== undefined && (typeof key !== "string" || key.length < 8 || key.length > 200))
        throw Error("Idempotency-Key inválida.");
    return db.transaction(async (tx) => {
        if (!key){const [compat]=await tx.execute(sql`SELECT enabled FROM fin002_legacy_compat WHERE tenant_id=${tenant}::uuid AND enabled=true AND length(trim(evidence))>0`);if(!compat)throw Error("FINANCIAL_INTENT_REQUIRED");return run(tx);}
        const hash = hashIdempotencyPayload(payload);
        await tx.execute(sql `SELECT pg_advisory_xact_lock(hashtext(${`fin001:op:${tenant}:${event}:${key}`}))`);
        const [old] = await tx.execute(sql `SELECT request_hash,response FROM fin001_operations WHERE tenant_id=${tenant}::uuid AND event=${event} AND operation_key=${key}`);
        if (old) {
            if (old.request_hash !== hash)
                throw Error("Idempotency-Key ya usada con otro contenido.");
            return old.response as T;
        }
        const result = await run(tx);
        await tx.execute(sql `INSERT INTO fin001_operations(tenant_id,event,operation_key,request_hash,response) VALUES(${tenant}::uuid,${event},${key},${hash},${JSON.stringify(result)}::jsonb)`);
        return result;
    });
}
