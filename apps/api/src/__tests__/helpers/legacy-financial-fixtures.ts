import { afterAll } from 'vitest';
import { createRequire } from 'node:module';
const postgres = createRequire(new URL('../../../../../packages/db/package.json', import.meta.url))('postgres');
import { drizzle } from 'drizzle-orm/postgres-js';
import { db } from '@workspace/db';
import * as schema from '@workspace/db';
import { sql } from 'drizzle-orm';
/** These are historical-data arrangements, not ordinary application writers.
 * Never imported by runtime. The guarded QA runner alone provisions this NOLOGIN role. */
let client: any;
export function legacyFixtureDb() {
    const u = new URL(process.env.DATABASE_URL!);
    if (!['127.0.0.1', 'localhost'].includes(u.hostname) || !u.pathname.startsWith('/doravia_test_'))
        throw Error('Synthetic fixture database required');
    client ??= postgres(u.toString(), { max: 1, connection: { options: '-c role=fin002_legacy_loader' } });
    return drizzle(client, { schema });
}
export async function legacyTenantFixture<T extends {
    id: string;
}>(query: PromiseLike<T[]>): Promise<T[]> {
    const rows = await query;
    for (const row of rows)
        await db.execute(sql `INSERT INTO fin002_legacy_compat(tenant_id,enabled,evidence) VALUES(${row.id}::uuid,true,'Synthetic historical-client fixture; ordinary new protocol tested separately') ON CONFLICT(tenant_id) DO NOTHING`);
    return rows;
}
export function legacyEntries<T extends object>(value: T[]): (T & {
    integrity_version: number;
})[];
export function legacyEntries<T extends object>(value: T): (T & {
    integrity_version: number;
});
export function legacyEntries<T extends object>(value: T | T[]) { const fix = (v: T) => ({ ...v, integrity_version: 0 }); return Array.isArray(value) ? value.map(fix) : fix(value); }
afterAll(async () => {
    if (client)
        await client.end();
});
