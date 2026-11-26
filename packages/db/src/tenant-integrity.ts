import type { Sql } from "postgres";
import { createHash } from "node:crypto";

type Link = { column: string; target: string; shared?: boolean };
type Ownership = { owner?: [string, string]; links?: Link[]; same?: [string, string, string, string]; actors?: string[] };
const link = (column: string, target: string, shared = false): Link => ({ column, target, shared });

/** Explicit business relationships, not RLS. User identities are intentionally
 * not constrained to their primary tenant: authorized external accountants exist.
 * Accounts with tenant_id NULL are system accounts and are allowed only where
 * shared is explicit. Children derive ownership through their document parent.
 */
export const tenantRelationships: Record<string, Ownership> = {
  clientes: {}, proveedores: {}, productos: {}, bodegas: {}, resoluciones_dian: {}, centros_costos: {},
  cuentas_contables: { links: [link("padre_id", "cuentas_contables", true)] },
  asientos_contables: {}, periodos_contables: {}, cajas_pos: {},
  facturas: { links: [link("cliente_id", "clientes"), link("resolucion_id", "resoluciones_dian"), link("bodega_id", "bodegas"), link("asiento_id", "asientos_contables")] },
  items_factura: { owner: ["factura_id", "facturas"], links: [link("producto_id", "productos")] },
  retenciones_config: {},
  retenciones_factura: { owner: ["factura_id", "facturas"], links: [link("config_id", "retenciones_config")] },
  notas_credito: { links: [link("factura_id", "facturas"), link("cliente_id", "clientes"), link("asiento_id", "asientos_contables")], same: ["factura_id", "facturas", "cliente_id", "cliente_id"] },
  notas_debito: { links: [link("factura_id", "facturas"), link("cliente_id", "clientes"), link("asiento_id", "asientos_contables")], same: ["factura_id", "facturas", "cliente_id", "cliente_id"] },
  items_nota_credito: { owner: ["nota_credito_id", "notas_credito"] },
  items_nota_debito: { owner: ["nota_debito_id", "notas_debito"] },
  componentes_producto: { links: [link("producto_id", "productos"), link("componente_id", "productos")] },
  movimientos_inventario: { links: [link("producto_id", "productos"), link("bodega_id", "bodegas")] },
  turnos_pos: { links: [link("caja_id", "cajas_pos"), link("bodega_id", "bodegas")], actors: ["usuario_id"] },
  ventas_pos: { links: [link("turno_id", "turnos_pos"), link("caja_id", "cajas_pos"), link("cliente_id", "clientes"), link("asiento_id", "asientos_contables")], same: ["turno_id", "turnos_pos", "caja_id", "caja_id"] },
  items_venta_pos: { owner: ["venta_id", "ventas_pos"], links: [link("producto_id", "productos")] },
  pagos_venta_pos: { owner: ["venta_id", "ventas_pos"] },
  fiados: { links: [link("caja_id", "cajas_pos"), link("cliente_id", "clientes"), link("asiento_id", "asientos_contables")] },
  items_fiado: { owner: ["fiado_id", "fiados"], links: [link("producto_id", "productos")] },
  abonos_fiado: { owner: ["fiado_id", "fiados"], actors: ["usuario_id"] },
  gastos_caja_pos: { links: [link("turno_id", "turnos_pos"), link("caja_id", "cajas_pos"), link("asiento_id", "asientos_contables")], same: ["turno_id", "turnos_pos", "caja_id", "caja_id"], actors: ["usuario_id"] },
  devoluciones_pos: { links: [link("venta_id", "ventas_pos"), link("turno_id", "turnos_pos"), link("asiento_id", "asientos_contables")], actors: ["usuario_id"] },
  gastos: { links: [link("proveedor_id", "proveedores"), link("centro_costo_id", "centros_costos"), link("asiento_id", "asientos_contables")] },
  lineas_asiento: { owner: ["asiento_id", "asientos_contables"], links: [link("cuenta_id", "cuentas_contables", true), link("centro_costo_id", "centros_costos"), link("movimiento_banco_id", "movimientos_banco")] },
  empleados: { links: [link("centro_costos_id", "centros_costos")] },
  contratos_empleado: { owner: ["empleado_id", "empleados"] },
  nominas_periodo: { links: [link("asiento_id", "asientos_contables")] },
  nominas_detalle: { owner: ["nomina_periodo_id", "nominas_periodo"], links: [link("empleado_id", "empleados"), link("documento_soporte_id", "documentos_soporte_nomina")] },
  documentos_soporte_nomina: { links: [link("nomina_detalle_id", "nominas_detalle")] },
  cuentas_bancarias: { links: [link("cuenta_contable_id", "cuentas_contables", true)] },
  conciliaciones: { links: [link("cuenta_bancaria_id", "cuentas_bancarias")] },
  movimientos_banco: { owner: ["conciliacion_id", "conciliaciones"], links: [link("linea_asiento_id", "lineas_asiento")] },
  cotizaciones: { links: [link("cliente_id", "clientes"), link("factura_id", "facturas")] },
  items_cotizacion: { owner: ["cotizacion_id", "cotizaciones"], links: [link("producto_id", "productos")] },
  retenciones_proveedor: { links: [link("proveedor_id", "proveedores")] },
  remisiones: { links: [link("cliente_id", "clientes")] },
  items_remision: { owner: ["remision_id", "remisiones"], links: [link("producto_id", "productos")] },
  activos_fijos: {}, depreciaciones_activo: { links: [link("activo_id", "activos_fijos"), link("asiento_id", "asientos_contables")] },
};

const quoted = (s: string) => `"${s.replaceAll('"', '""')}"`;
const literal = (s: string) => `'${s.replaceAll("'", "''")}'`;

/** Atomic, bounded install; stops on historical inconsistencies, never repairs
 * or deletes business data. The definition fingerprint avoids rescanning history
 * on every API restart while checking that installed objects are still present.
 */
export async function installTenantIntegrity(sql: Sql) {
  const config = literal(JSON.stringify(tenantRelationships));
  const fingerprint = createHash("sha256").update(JSON.stringify(tenantRelationships) + ":v4").digest("hex");
  await sql.begin(async (tx) => {
    await tx.unsafe("SET LOCAL lock_timeout = '5s'");
    await tx.unsafe("SET LOCAL statement_timeout = '60s'");
    await tx`SELECT pg_advisory_xact_lock(hashtext('doravia:sec004-integrity-install'))`;
    await tx.unsafe("CREATE TABLE IF NOT EXISTS sec004_integrity_installation (id integer PRIMARY KEY CHECK(id=1), definition_hash text NOT NULL, installed_at timestamptz NOT NULL DEFAULT now())");
    await tx.unsafe("ALTER TABLE sec004_integrity_installation ADD COLUMN IF NOT EXISTS catalog_hash text");
    const [installed] = await tx`SELECT definition_hash, catalog_hash FROM sec004_integrity_installation WHERE id=1`;
    const tables = Object.keys(tenantRelationships);
    const catalogHash = async () => {
      const [row] = await tx`SELECT md5(COALESCE(string_agg(definition,'|' ORDER BY definition),'')) AS hash FROM (
        SELECT conrelid::text || conname || pg_get_constraintdef(oid) || convalidated::text AS definition
        FROM pg_constraint WHERE contype='f' AND conrelid IN (SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace AND relname=ANY(${tables}::text[]))
        UNION ALL SELECT tgrelid::text || pg_get_triggerdef(oid) || tgenabled::text FROM pg_trigger WHERE tgname='sec004_tenant_guard'
        UNION ALL SELECT indexdef FROM pg_indexes WHERE schemaname='public' AND indexname LIKE 'sec004_%'
        UNION ALL SELECT pg_get_functiondef(oid) FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('sec004_tenant_of','sec004_validate','sec004_guard')
      ) definitions`;
      return row.hash as string;
    };
    const [objects] = await tx`SELECT count(*)::int AS n FROM pg_trigger WHERE tgname='sec004_tenant_guard' AND NOT tgisinternal`;
    if (installed?.definition_hash === fingerprint && installed.catalog_hash === await catalogHash() && objects.n === tables.length) {
      const [bad] = await tx`SELECT count(*)::int AS n FROM pg_constraint WHERE conname LIKE 'sec004_%' AND NOT convalidated`;
      if (bad.n === 0) return;
    }
    // Block writes during the historical scan and DDL: no record can enter
    // between preflight and trigger installation. Fast-path restarts skip this.
    await tx.unsafe(`LOCK TABLE ${tables.map((table) => `public.${quoted(table)}`).join(",")} IN SHARE ROW EXCLUSIVE MODE`);
    await tx.unsafe(`CREATE OR REPLACE FUNCTION sec004_tenant_of(tbl text, rid uuid) RETURNS uuid LANGUAGE plpgsql AS $$
      DECLARE cfg jsonb := ${config}::jsonb; spec jsonb; data jsonb;
      BEGIN
        spec := cfg->tbl;
        IF spec IS NULL THEN RAISE EXCEPTION 'SEC004 unknown ownership table' USING ERRCODE='23514'; END IF;
        EXECUTE format('SELECT to_jsonb(t) FROM public.%I t WHERE id=$1 FOR KEY SHARE',tbl) INTO data USING rid;
        IF data IS NULL THEN RAISE EXCEPTION 'SEC004 related record not found (%)',tbl USING ERRCODE='23503'; END IF;
        IF spec ? 'owner' THEN RETURN sec004_tenant_of(spec->'owner'->>1,(data->>(spec->'owner'->>0))::uuid); END IF;
        RETURN (data->>'tenant_id')::uuid;
      END $$`);
    await tx.unsafe(`CREATE OR REPLACE FUNCTION sec004_validate(tbl text, data jsonb, previous jsonb, historical boolean DEFAULT false) RETURNS boolean LANGUAGE plpgsql AS $$
      DECLARE cfg jsonb := ${config}::jsonb; spec jsonb; own uuid; oldown uuid; target uuid; rel jsonb; actor text; valid boolean; samevalue text; childspec jsonb; childtable text;
      BEGIN
        spec := cfg->tbl;
        IF spec IS NULL THEN RAISE EXCEPTION 'SEC004 unknown ownership table' USING ERRCODE='23514'; END IF;
        IF spec ? 'owner' THEN own := sec004_tenant_of(spec->'owner'->>1,(data->>(spec->'owner'->>0))::uuid);
        ELSE own := (data->>'tenant_id')::uuid; END IF;
        IF previous IS NOT NULL THEN
          IF spec ? 'owner' THEN oldown := sec004_tenant_of(spec->'owner'->>1,(previous->>(spec->'owner'->>0))::uuid);
          ELSE oldown := (previous->>'tenant_id')::uuid; END IF;
          IF own IS DISTINCT FROM oldown THEN RAISE EXCEPTION 'SEC004 ownership is immutable (%)',tbl USING ERRCODE='23514'; END IF;
        END IF;
        FOR rel IN SELECT value FROM jsonb_array_elements(COALESCE(spec->'links','[]'::jsonb)) LOOP
          IF data->>(rel->>'column') IS NULL THEN CONTINUE; END IF;
          target := sec004_tenant_of(rel->>'target',(data->>(rel->>'column'))::uuid);
          IF target IS DISTINCT FROM own AND NOT (COALESCE((rel->>'shared')::boolean,false) AND target IS NULL) THEN
            RAISE EXCEPTION 'SEC004 tenant mismatch (%.%)',tbl,rel->>'column' USING ERRCODE='23514';
          END IF;
        END LOOP;
        IF spec ? 'same' THEN
          EXECUTE format('SELECT %I::text FROM public.%I WHERE id=$1 FOR SHARE',spec->'same'->>2,spec->'same'->>1)
            INTO samevalue USING (data->>(spec->'same'->>0))::uuid;
          IF samevalue IS DISTINCT FROM data->>(spec->'same'->>3) THEN
            RAISE EXCEPTION 'SEC004 inconsistent document relationship (%)',tbl USING ERRCODE='23514';
          END IF;
        END IF;
        -- Preserve the reverse side when a referenced document changes its client/cash register.
        IF previous IS NOT NULL THEN
          FOR childtable,childspec IN SELECT key,value FROM jsonb_each(cfg) LOOP
            IF childspec->'same'->>1 = tbl AND data->>(childspec->'same'->>2) IS DISTINCT FROM previous->>(childspec->'same'->>2) THEN
              EXECUTE format('SELECT EXISTS(SELECT 1 FROM public.%I WHERE %I=$1 AND %I::text IS DISTINCT FROM $2)',childtable,childspec->'same'->>0,childspec->'same'->>3)
                INTO valid USING (data->>'id')::uuid,data->>(childspec->'same'->>2);
              IF valid THEN RAISE EXCEPTION 'SEC004 referenced document relationship in use (%)',tbl USING ERRCODE='23514'; END IF;
            END IF;
          END LOOP;
        END IF;
        -- Historical actors may since have lost access; do not invalidate their audit history.
        IF NOT historical THEN
          FOR actor IN SELECT jsonb_array_elements_text(COALESCE(spec->'actors','[]'::jsonb)) LOOP
            IF previous IS NOT NULL AND data->>actor IS NOT DISTINCT FROM previous->>actor THEN CONTINUE; END IF;
            SELECT EXISTS(SELECT 1 FROM users u WHERE u.id=(data->>actor)::uuid AND u.activo
              AND (u.tenant_id=own OR EXISTS(SELECT 1 FROM user_accesos a WHERE a.user_id=u.id AND a.tenant_id=own AND a.activo))) INTO valid;
            IF NOT valid THEN RAISE EXCEPTION 'SEC004 unauthorized document actor (%.%)',tbl,actor USING ERRCODE='23514'; END IF;
          END LOOP;
        END IF;
        RETURN true;
      END $$`);
    await tx.unsafe(`CREATE OR REPLACE FUNCTION sec004_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      PERFORM sec004_validate(TG_TABLE_NAME,to_jsonb(NEW),CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD) ELSE NULL END,false);
      RETURN NEW; END $$`);
    // Preflight is read-only. Any mismatch rolls back this entire installation.
    for (const table of tables) {
      await tx.unsafe(`SELECT count(*) FROM public.${quoted(table)} t WHERE sec004_validate(${literal(table)},to_jsonb(t),NULL,true)`);
    }
    for (const [table, spec] of Object.entries(tenantRelationships)) {
      const links = [...(spec.links ?? []), ...(spec.owner ? [link(spec.owner[0], spec.owner[1])] : [])];
      for (const rel of links) {
        const scoped = !spec.owner && !tenantRelationships[rel.target].owner && !rel.shared && rel.target !== "cuentas_contables";
        const name = `sec004_${table}_${rel.column}_fk`;
        // FK checks on parent changes must not scan an entire child table.
        const columns = scoped ? ["tenant_id", rel.column] : [rel.column];
        const [indexed] = await tx`SELECT count(*)::int AS n FROM pg_index i WHERE i.indrelid=${`public.${table}`}::regclass AND i.indisvalid AND i.indpred IS NULL AND
          (SELECT array_agg(a.attname::text ORDER BY k.ordinality) FROM unnest(i.indkey::smallint[]) WITH ORDINALITY k(attnum,ordinality)
            JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum WHERE k.ordinality<=${columns.length})=${columns}::text[]`;
        if (!indexed.n) await tx.unsafe(`CREATE INDEX IF NOT EXISTS ${quoted(`sec004_${table}_${rel.column}_idx`)} ON public.${quoted(table)}(${columns.map(quoted).join(",")})`);

        if (scoped) await tx.unsafe(`CREATE UNIQUE INDEX IF NOT EXISTS ${quoted(`sec004_${rel.target}_tenant_id_uq`)} ON public.${quoted(rel.target)}(tenant_id,id)`);
        const [exists] = await tx`SELECT count(*)::int AS n FROM pg_constraint WHERE conrelid=${`public.${table}`}::regclass AND contype='f' AND (
          conname=${name} OR (${!scoped} AND confrelid=${`public.${rel.target}`}::regclass AND conkey=ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid=${`public.${table}`}::regclass AND attname=${rel.column})]::smallint[]))`;
        if (!exists.n) {
          await tx.unsafe(`ALTER TABLE public.${quoted(table)} ADD CONSTRAINT ${quoted(name)} FOREIGN KEY (${scoped ? 'tenant_id,' : ''}${quoted(rel.column)}) REFERENCES public.${quoted(rel.target)}(${scoped ? 'tenant_id,' : ''}id) NOT VALID`);
        }
        const [pending] = await tx`SELECT count(*)::int AS n FROM pg_constraint WHERE conrelid=${`public.${table}`}::regclass AND conname=${name} AND NOT convalidated`;
        if (pending.n) await tx.unsafe(`ALTER TABLE public.${quoted(table)} VALIDATE CONSTRAINT ${quoted(name)}`);
      }
      await tx.unsafe(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid=${literal(`public.${table}`)}::regclass AND tgname='sec004_tenant_guard') THEN
        CREATE TRIGGER sec004_tenant_guard BEFORE INSERT OR UPDATE ON public.${quoted(table)} FOR EACH ROW EXECUTE FUNCTION sec004_guard(); END IF; END $$`);
      await tx.unsafe(`ALTER TABLE public.${quoted(table)} ENABLE TRIGGER sec004_tenant_guard`);
    }
    const catalog = await catalogHash();
    await tx`INSERT INTO sec004_integrity_installation(id,definition_hash,catalog_hash) VALUES(1,${fingerprint},${catalog}) ON CONFLICT(id) DO UPDATE SET definition_hash=EXCLUDED.definition_hash,catalog_hash=EXCLUDED.catalog_hash,installed_at=now()`;
    console.log(`SEC004: ${tables.length} ownership tables validated; tenant relationships installed`);
  });
}
