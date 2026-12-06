/** SCALE002: measured hot-catalog ordering improvement. No business data changes.
 * Ordinary transactional CREATE INDEX requires a reviewed maintenance window on large databases. */
import{sha256}from'./schema-evidence.js';import type{Migration}from'./registry.js';
export const catalogIndexSQL=`CREATE INDEX IF NOT EXISTS scale002_products_active_name ON public.productos(tenant_id,nombre) WHERE activo;
CREATE INDEX IF NOT EXISTS scale002_clients_active_name ON public.clientes(tenant_id,nombre) WHERE activo;`;
export const additionalSchemaMigrations:Migration[]=[{id:'scale002/0002-active-catalog-order',kind:'schema',checksum:sha256(catalogIndexSQL),captureSchema:true,run:async tx=>{await tx.unsafe(catalogIndexSQL);}}];
