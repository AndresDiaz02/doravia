import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const resources = {
  clientes: "activo", proveedores: "activo", productos: "activo", bodegas: "activo", cajas_pos: "activo",
  facturas: null, retenciones_config: "activo", cuentas_contables: "activo", centros_costos: "activo",
} as const;
export class TenantReferenceError extends Error {
  readonly status = 422;
}

/** Closed table allowlist, parameterized identifiers, one lookup per batch.
 * DB constraints remain authoritative against races and non-HTTP writers.
 */
export async function assertOwnedIds(
  tenantId: string, resource: keyof typeof resources, input: (string | null | undefined)[],
  reader: Pick<typeof db, "execute"> = db, options: { active?: boolean; shared?: boolean } = {},
) {
  const ids = [...new Set(input.filter((id): id is string => id != null))];
  if (!ids.length) return;
  if (ids.some((id) => !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))) throw new TenantReferenceError(`Referencia inválida (${resource}).`);
  const active = options.active !== false && resources[resource] ? sql`AND ${sql.identifier(resources[resource]!)} = true` : sql``;
  const shared = resource === "cuentas_contables" && options.shared === true ? sql`OR tenant_id IS NULL` : sql``;
  const rows = await reader.execute(sql`SELECT id FROM ${sql.identifier(resource)} WHERE (tenant_id=${tenantId}::uuid ${shared}) AND id IN (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`,`)}) ${active} FOR KEY SHARE`);
  if (rows.length !== ids.length) throw new TenantReferenceError(`Una referencia no pertenece a la empresa o no está disponible (${resource}).`);
}
