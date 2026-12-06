import{describe,it,expect}from'vitest';
import{additionalSchemaMigrations,catalogIndexSQL}from'../../../../packages/db/src/migrations/performance.js';
import{bootstrapChecksum}from'../../../../packages/db/src/migrations/bootstrap.js';
import{sha256}from'../../../../packages/db/src/migrations/schema-evidence.js';
describe('SCALE002 additive migration',()=>{
it('preserves the frozen OPS002 bootstrap',()=>expect(bootstrapChecksum()).toBe('b25f92813ecc783f09563547bba9c33faa19d791ef96126d00a007076810fc56'));
it('registers one stable checksummed structural version',()=>{expect(additionalSchemaMigrations).toHaveLength(1);expect(additionalSchemaMigrations[0].id).toBe('scale002/0002-active-catalog-order');expect(additionalSchemaMigrations[0].kind).toBe('schema');expect(additionalSchemaMigrations[0].checksum).toBe(sha256(catalogIndexSQL));});
it('indexes only active tenant catalog ordering without data transforms',()=>{expect(catalogIndexSQL.match(/CREATE INDEX/g)).toHaveLength(2);expect(catalogIndexSQL).not.toMatch(/UPDATE|DELETE|INSERT|DROP|ALTER/i);expect(catalogIndexSQL.match(/\(tenant_id,nombre\) WHERE activo/g)).toHaveLength(2);});
});
