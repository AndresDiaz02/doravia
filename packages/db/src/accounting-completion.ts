import type { Sql } from 'postgres';
export async function installAccountingCompletion(sql: Sql) {
    await sql.begin(async (tx) => {
        await tx.unsafe("SET LOCAL lock_timeout='5s'");
        await tx.unsafe("SET LOCAL statement_timeout='60s'");
        await tx `SELECT pg_advisory_xact_lock(hashtext('doravia:fin002:migration'))`;
        await tx.unsafe(`ALTER TABLE productos ADD COLUMN IF NOT EXISTS costo_adquisicion numeric(18,6);
 CREATE TABLE IF NOT EXISTS fin002_legacy_compat(tenant_id uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,enabled boolean NOT NULL DEFAULT false,evidence text NOT NULL);
 CREATE TABLE IF NOT EXISTS fin002_policies(tenant_id uuid PRIMARY KEY REFERENCES tenants(id),method text NOT NULL DEFAULT 'moving_weighted_average_candidate',stage text NOT NULL DEFAULT 'candidate',founder_approval text,accountant_approval text,stock_account_id uuid NOT NULL REFERENCES cuentas_contables(id),cogs_account_id uuid NOT NULL REFERENCES cuentas_contables(id),purchase_account_id uuid REFERENCES cuentas_contables(id),negative_allowed boolean NOT NULL DEFAULT false,adjustment_account_id uuid REFERENCES cuentas_contables(id),assembly_materials_only boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now(),CHECK(negative_allowed=false));
 CREATE TABLE IF NOT EXISTS fin002_stock(tenant_id uuid NOT NULL REFERENCES tenants(id),product_id uuid NOT NULL REFERENCES productos(id),warehouse_id uuid NOT NULL REFERENCES bodegas(id),quantity numeric(18,4) NOT NULL CHECK(quantity>=0),value_minor bigint NOT NULL CHECK(value_minor>=0),opening_quantity numeric(18,4) NOT NULL,opening_value_minor bigint NOT NULL,opening_entry_id uuid UNIQUE REFERENCES asientos_contables(id),opening_evidence text NOT NULL,opened_at date NOT NULL,PRIMARY KEY(tenant_id,product_id,warehouse_id));
 CREATE TABLE IF NOT EXISTS fin002_stock_operations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),kind text NOT NULL,reference_type text,reference_id uuid,operation_date date NOT NULL,details jsonb NOT NULL,state text NOT NULL DEFAULT 'applied',asiento_id uuid REFERENCES asientos_contables(id),created_at timestamptz NOT NULL DEFAULT now());
 CREATE TABLE IF NOT EXISTS fin002_stock_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),operation_id uuid NOT NULL REFERENCES fin002_stock_operations(id),tenant_id uuid NOT NULL REFERENCES tenants(id),product_id uuid NOT NULL REFERENCES productos(id),warehouse_id uuid NOT NULL REFERENCES bodegas(id),movement_id uuid NOT NULL UNIQUE REFERENCES movimientos_inventario(id),quantity_delta numeric(18,4) NOT NULL,value_delta_minor bigint NOT NULL,acquisition_unit_cost numeric(18,6),original_event_id uuid REFERENCES fin002_stock_events(id),created_at timestamptz NOT NULL DEFAULT now());
 CREATE INDEX IF NOT EXISTS fin002_events_stock ON fin002_stock_events(tenant_id,product_id,warehouse_id,created_at);
 CREATE INDEX IF NOT EXISTS fin002_events_origin ON fin002_stock_events(tenant_id,original_event_id);
 CREATE UNIQUE INDEX IF NOT EXISTS fin002_document_effect ON fin002_stock_operations(tenant_id,kind,reference_type,reference_id) WHERE reference_id IS NOT NULL;
 CREATE TABLE IF NOT EXISTS fin002_close_previews(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),year integer NOT NULL,cutoff date NOT NULL,digest text NOT NULL,snapshot jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
 ALTER TABLE depreciaciones_activo ADD COLUMN IF NOT EXISTS integrity_version integer NOT NULL DEFAULT 0;
 ALTER TABLE depreciaciones_activo ALTER COLUMN integrity_version SET DEFAULT 1;
 CREATE UNIQUE INDEX IF NOT EXISTS fin002_depreciation_period ON depreciaciones_activo(tenant_id,activo_id,ano,mes) WHERE integrity_version=1;
 CREATE UNIQUE INDEX IF NOT EXISTS fin002_preview_once ON fin002_close_previews(tenant_id,year,digest);
 ALTER TABLE asientos_contables ALTER COLUMN integrity_version SET DEFAULT 1;`);
        await tx.unsafe(`CREATE OR REPLACE FUNCTION fin002_stock_guard() RETURNS trigger LANGUAGE plpgsql AS $$ DECLARE tid uuid;pid uuid;wid uuid;oid uuid;BEGIN
 IF TG_TABLE_NAME='productos' THEN IF NEW.stock_actual IS NOT DISTINCT FROM OLD.stock_actual THEN RETURN NEW;END IF;tid:=NEW.tenant_id;pid:=NEW.id;
 ELSIF TG_TABLE_NAME='movimientos_inventario' THEN tid:=NEW.tenant_id;pid:=NEW.producto_id;
 ELSIF TG_TABLE_NAME='fin002_stock' THEN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Valuation openings cannot be deleted' USING ERRCODE='23514';END IF;
  tid:=NEW.tenant_id;pid:=NEW.product_id;wid:=NEW.warehouse_id;
  IF TG_OP='UPDATE' AND (to_jsonb(NEW)-'quantity'-'value_minor')<>(to_jsonb(OLD)-'quantity'-'value_minor') THEN RAISE EXCEPTION 'Valuation opening immutable' USING ERRCODE='23514';END IF;
  IF NOT EXISTS(SELECT 1 FROM productos WHERE id=pid AND tenant_id=tid) OR NOT EXISTS(SELECT 1 FROM bodegas WHERE id=wid AND tenant_id=tid) THEN RAISE EXCEPTION 'Valuation company mismatch' USING ERRCODE='23514';END IF;
  IF TG_OP='INSERT' THEN RETURN NEW;END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM fin002_stock WHERE tenant_id=tid AND product_id=pid) THEN
  BEGIN oid:=nullif(current_setting('doravia.fin002_operation',true),'')::uuid;EXCEPTION WHEN others THEN oid:=NULL;END;
  IF oid IS NULL OR NOT EXISTS(SELECT 1 FROM fin002_stock_operations WHERE id=oid AND tenant_id=tid AND xmin::text::bigint=mod(pg_current_xact_id()::text::numeric,4294967296)::bigint) THEN RAISE EXCEPTION 'Managed stock requires its valuation transaction' USING ERRCODE='23514';END IF;
 END IF;RETURN NEW;END $$;
 CREATE OR REPLACE FUNCTION fin002_event_company() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM fin002_stock_operations WHERE id=NEW.operation_id AND tenant_id=NEW.tenant_id) OR NOT EXISTS(SELECT 1 FROM movimientos_inventario WHERE id=NEW.movement_id AND tenant_id=NEW.tenant_id AND producto_id=NEW.product_id AND bodega_id=NEW.warehouse_id) OR (NEW.original_event_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM fin002_stock_events WHERE id=NEW.original_event_id AND tenant_id=NEW.tenant_id)) THEN RAISE EXCEPTION 'Valuation event company mismatch' USING ERRCODE='23514';END IF;RETURN NEW;END $$;
 DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='fin002_managed_stock' AND tgrelid='productos'::regclass) THEN CREATE TRIGGER fin002_managed_stock BEFORE UPDATE ON productos FOR EACH ROW EXECUTE FUNCTION fin002_stock_guard();END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='fin002_managed_stock' AND tgrelid='movimientos_inventario'::regclass) THEN CREATE TRIGGER fin002_managed_stock BEFORE INSERT ON movimientos_inventario FOR EACH ROW EXECUTE FUNCTION fin002_stock_guard();END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='fin002_managed_stock' AND tgrelid='fin002_stock'::regclass) THEN CREATE TRIGGER fin002_managed_stock BEFORE INSERT OR UPDATE OR DELETE ON fin002_stock FOR EACH ROW EXECUTE FUNCTION fin002_stock_guard();END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='fin002_event_company') THEN CREATE TRIGGER fin002_event_company BEFORE INSERT ON fin002_stock_events FOR EACH ROW EXECUTE FUNCTION fin002_event_company();END IF;END $$;`);
        // No production importer role is created or granted. QA restores historical fixtures
        // using an explicit NOLOGIN role, distinct from the ordinary API execution role.
        await tx.unsafe(`CREATE OR REPLACE FUNCTION fin002_ordinary_ledger_guard() RETURNS trigger LANGUAGE plpgsql AS $$ DECLARE v integer; BEGIN
 IF TG_TABLE_NAME='asientos_contables' THEN
  IF TG_OP='INSERT' AND NEW.integrity_version<>1 AND current_user<>'fin002_legacy_loader' THEN RAISE EXCEPTION 'Ordinary new entries must use integrity version 1' USING ERRCODE='23514';END IF;
  IF TG_OP<>'INSERT' AND OLD.integrity_version=0 AND current_user<>'fin002_legacy_loader' THEN RAISE EXCEPTION 'Historical ledger is read-only; reviewed adjustment required' USING ERRCODE='23514';END IF;
 ELSE
  SELECT integrity_version INTO v FROM asientos_contables WHERE id=CASE WHEN TG_OP='INSERT' THEN NEW.asiento_id ELSE OLD.asiento_id END;
  IF v=0 AND TG_OP='UPDATE' AND (to_jsonb(NEW)-'movimiento_banco_id')=(to_jsonb(OLD)-'movimiento_banco_id') THEN RETURN NEW;END IF;
  IF v=0 AND current_user<>'fin002_legacy_loader' THEN RAISE EXCEPTION 'Historical lines require reviewed restore role' USING ERRCODE='23514';END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;ELSE RETURN NEW;END IF;END $$;
 DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='fin002_ordinary_guard' AND tgrelid='asientos_contables'::regclass) THEN CREATE TRIGGER fin002_ordinary_guard BEFORE INSERT OR UPDATE OR DELETE ON asientos_contables FOR EACH ROW EXECUTE FUNCTION fin002_ordinary_ledger_guard();END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='fin002_ordinary_guard' AND tgrelid='lineas_asiento'::regclass) THEN CREATE TRIGGER fin002_ordinary_guard BEFORE INSERT OR UPDATE OR DELETE ON lineas_asiento FOR EACH ROW EXECUTE FUNCTION fin002_ordinary_ledger_guard();END IF;END $$;
 CREATE OR REPLACE FUNCTION fin002_stock_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Valuation events are immutable; use reversal' USING ERRCODE='23514';END $$;`);
        await tx.unsafe(`CREATE OR REPLACE FUNCTION fin002_final_stock_guard() RETURNS trigger LANGUAGE plpgsql AS $$ DECLARE s fin002_stock;q numeric;v numeric;global_q numeric;kardex_q numeric;op fin002_stock_operations;entry_value numeric;BEGIN
 IF TG_TABLE_NAME='fin002_stock' THEN
  SELECT * INTO s FROM fin002_stock WHERE tenant_id=NEW.tenant_id AND product_id=NEW.product_id AND warehouse_id=NEW.warehouse_id;
  SELECT coalesce(sum(quantity_delta),0),coalesce(sum(value_delta_minor),0) INTO q,v FROM fin002_stock_events WHERE tenant_id=s.tenant_id AND product_id=s.product_id AND warehouse_id=s.warehouse_id;
  IF s.quantity<>s.opening_quantity+q OR s.value_minor<>s.opening_value_minor+v THEN RAISE EXCEPTION 'Valuation balance/event mismatch' USING ERRCODE='23514';END IF;
  SELECT coalesce(sum(CASE WHEN tipo='salida' THEN -cantidad ELSE cantidad END),0) INTO q FROM movimientos_inventario WHERE tenant_id=s.tenant_id AND producto_id=s.product_id AND bodega_id=s.warehouse_id;
  IF s.quantity<>q THEN RAISE EXCEPTION 'Valuation balance/warehouse kardex mismatch' USING ERRCODE='23514';END IF;
  SELECT stock_actual INTO global_q FROM productos WHERE id=s.product_id AND tenant_id=s.tenant_id;
  SELECT coalesce(sum(CASE WHEN tipo='salida' THEN -cantidad ELSE cantidad END),0) INTO kardex_q FROM movimientos_inventario WHERE tenant_id=s.tenant_id AND producto_id=s.product_id;
  IF global_q<>kardex_q OR global_q<0 THEN RAISE EXCEPTION 'Global stock/kardex mismatch' USING ERRCODE='23514';END IF;
 ELSE
  SELECT * INTO op FROM fin002_stock_operations WHERE id=NEW.id;
  SELECT count(*),coalesce(sum(value_delta_minor),0) INTO q,v FROM fin002_stock_events WHERE operation_id=op.id AND tenant_id=op.tenant_id;
  IF q=0 THEN RAISE EXCEPTION 'Empty valuation operation' USING ERRCODE='23514';END IF;
  IF op.kind IN ('transfer','assembly') THEN IF v<>0 THEN RAISE EXCEPTION 'Neutral inventory operation changed book value' USING ERRCODE='23514';END IF;
  ELSIF v<>0 THEN
   IF NOT EXISTS(SELECT 1 FROM asientos_contables WHERE id=op.asiento_id AND tenant_id=op.tenant_id AND integrity_version=1 AND source_type='inventory_valuation' AND referencia_id=op.id) THEN RAISE EXCEPTION 'Valuation journal missing or unrelated' USING ERRCODE='23514';END IF;
   SELECT coalesce(sum(l.debito-l.credito),0)*100 INTO entry_value FROM lineas_asiento l JOIN fin002_policies p ON p.stock_account_id=l.cuenta_id WHERE p.tenant_id=op.tenant_id AND l.asiento_id=op.asiento_id;
   IF entry_value<>v THEN RAISE EXCEPTION 'Valuation journal/value mismatch' USING ERRCODE='23514';END IF;
  END IF;
 END IF;RETURN NULL;END $$;
 CREATE OR REPLACE FUNCTION fin002_operation_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP='DELETE' OR NOT EXISTS(SELECT 1 FROM fin002_stock_operations WHERE id=OLD.id AND xmin::text::bigint=mod(pg_current_xact_id()::text::numeric,4294967296)::bigint) OR (to_jsonb(NEW)-'asiento_id')<>(to_jsonb(OLD)-'asiento_id') THEN RAISE EXCEPTION 'Applied valuation operation immutable' USING ERRCODE='23514';END IF;RETURN NEW;END $$;
 DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='fin002_final_stock' AND tgrelid='fin002_stock'::regclass) THEN CREATE CONSTRAINT TRIGGER fin002_final_stock AFTER INSERT OR UPDATE ON fin002_stock DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fin002_final_stock_guard();END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='fin002_final_stock' AND tgrelid='fin002_stock_operations'::regclass) THEN CREATE CONSTRAINT TRIGGER fin002_final_stock AFTER INSERT ON fin002_stock_operations DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fin002_final_stock_guard();END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='fin002_operation_immutable') THEN CREATE TRIGGER fin002_operation_immutable BEFORE UPDATE OR DELETE ON fin002_stock_operations FOR EACH ROW EXECUTE FUNCTION fin002_operation_immutable();END IF;END $$;`);
        for (const table of ['fin002_stock_events', 'fin002_close_previews'])
            await tx.unsafe(`DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='fin002_immutable' AND tgrelid='${table}'::regclass) THEN CREATE TRIGGER fin002_immutable BEFORE UPDATE OR DELETE ON ${table} FOR EACH ROW EXECUTE FUNCTION fin002_stock_immutable();END IF;END $$`);
    });
}
