import type { Sql } from 'postgres';
import { createHash } from 'node:crypto';
import { COMMERCIAL_CATALOG } from '@workspace/shared';
export async function installCommercialCatalog(sql: Sql) {
    await sql.begin(async (tx) => {
        await tx.unsafe("SET LOCAL lock_timeout='5s'");
        await tx.unsafe("SET LOCAL statement_timeout='60s'");
        await tx `SELECT pg_advisory_xact_lock(hashtext('doravia:com002:migration'))`;
        await tx.unsafe("ALTER TABLE plans ALTER COLUMN slug TYPE varchar(80); ALTER TABLE pool_documentos_nomina_tenant ALTER COLUMN plan_slug TYPE varchar(80)");
        await tx.unsafe(`CREATE TABLE IF NOT EXISTS commercial_catalog_versions(version text PRIMARY KEY,digest text NOT NULL,payload jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
 CREATE TABLE IF NOT EXISTS commercial_readiness(key text PRIMARY KEY,enabled boolean NOT NULL DEFAULT false,evidence text);
 CREATE TABLE IF NOT EXISTS commercial_orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),payment_id uuid NOT NULL UNIQUE REFERENCES bold_payments(id),request_key text NOT NULL,request_hash text NOT NULL,catalog_version text NOT NULL REFERENCES commercial_catalog_versions(version),snapshot jsonb NOT NULL,state text NOT NULL DEFAULT 'pending',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(tenant_id,request_key));
 CREATE TABLE IF NOT EXISTS commercial_components(order_id uuid NOT NULL REFERENCES commercial_orders(id),product text NOT NULL,plan_id uuid NOT NULL REFERENCES plans(id),amount_cop numeric(14,2) NOT NULL,snapshot jsonb NOT NULL,PRIMARY KEY(order_id,product));
 CREATE TABLE IF NOT EXISTS commercial_resource_accounts(tenant_id uuid NOT NULL REFERENCES tenants(id),resource text NOT NULL,period_key text NOT NULL,starts_at timestamptz NOT NULL,expires_at timestamptz NOT NULL,hard_limit bigint NOT NULL CHECK(hard_limit>=0),reserved bigint NOT NULL DEFAULT 0 CHECK(reserved>=0),consumed bigint NOT NULL DEFAULT 0 CHECK(consumed>=0),budget_minor bigint,spent_minor bigint NOT NULL DEFAULT 0,config jsonb NOT NULL DEFAULT '{}',PRIMARY KEY(tenant_id,resource,period_key),CHECK(reserved+consumed<=hard_limit));
 CREATE TABLE IF NOT EXISTS commercial_usage(tenant_id uuid NOT NULL,resource text NOT NULL,period_key text NOT NULL,operation_key text NOT NULL,operation_type text NOT NULL,units bigint NOT NULL CHECK(units>0),cost_minor bigint NOT NULL CHECK(cost_minor>=0),state text NOT NULL CHECK(state IN ('reserved','sent','accepted','rejected','annulled')),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(tenant_id,resource,period_key,operation_key),FOREIGN KEY(tenant_id,resource,period_key) REFERENCES commercial_resource_accounts(tenant_id,resource,period_key));
 CREATE UNIQUE INDEX IF NOT EXISTS commercial_order_tenant_id ON commercial_orders(tenant_id,id);
 CREATE TABLE IF NOT EXISTS commercial_resource_grants(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,resource text NOT NULL,period_key text NOT NULL,source_key text NOT NULL,kind text NOT NULL CHECK(kind IN ('included','purchased')),units bigint NOT NULL CHECK(units>0),order_id uuid,expires_at timestamptz NOT NULL,terms jsonb NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(tenant_id,resource,period_key,source_key),FOREIGN KEY(tenant_id,resource,period_key) REFERENCES commercial_resource_accounts(tenant_id,resource,period_key),FOREIGN KEY(tenant_id,order_id) REFERENCES commercial_orders(tenant_id,id),CHECK(kind<>'purchased' OR order_id IS NOT NULL));
 CREATE TABLE IF NOT EXISTS commercial_usage_events(id bigserial PRIMARY KEY,tenant_id uuid NOT NULL,resource text NOT NULL,period_key text NOT NULL,operation_key text NOT NULL,state text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),FOREIGN KEY(tenant_id,resource,period_key,operation_key) REFERENCES commercial_usage(tenant_id,resource,period_key,operation_key));`);
        const payload = JSON.stringify(COMMERCIAL_CATALOG), digest = createHash('sha256').update(payload).digest('hex');
        await tx `INSERT INTO commercial_catalog_versions(version,digest,payload) VALUES(${COMMERCIAL_CATALOG.version},${digest},${tx.json(COMMERCIAL_CATALOG as any)}) ON CONFLICT(version) DO NOTHING`;
        const [old] = await tx `SELECT digest FROM commercial_catalog_versions WHERE version=${COMMERCIAL_CATALOG.version}`;
        if (old.digest !== digest)
            throw Error('Catalog version collision; create a new version');
        await tx.unsafe(`CREATE OR REPLACE FUNCTION commercial_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_TABLE_NAME='commercial_orders' AND TG_OP='UPDATE' AND (to_jsonb(NEW)-'state')=(to_jsonb(OLD)-'state') THEN RETURN NEW; END IF;
 RAISE EXCEPTION 'Commercial historical terms are immutable' USING ERRCODE='23514'; END $$;
 DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='com002_version_immutable') THEN CREATE TRIGGER com002_version_immutable BEFORE UPDATE OR DELETE ON commercial_catalog_versions FOR EACH ROW EXECUTE FUNCTION commercial_immutable(); END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='com002_order_immutable') THEN CREATE TRIGGER com002_order_immutable BEFORE UPDATE OR DELETE ON commercial_orders FOR EACH ROW EXECUTE FUNCTION commercial_immutable(); END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='com002_component_immutable') THEN CREATE TRIGGER com002_component_immutable BEFORE UPDATE OR DELETE ON commercial_components FOR EACH ROW EXECUTE FUNCTION commercial_immutable(); END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='com002_grant_immutable') THEN CREATE TRIGGER com002_grant_immutable BEFORE UPDATE OR DELETE ON commercial_resource_grants FOR EACH ROW EXECUTE FUNCTION commercial_immutable(); END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='com002_usage_audit_immutable') THEN CREATE TRIGGER com002_usage_audit_immutable BEFORE UPDATE OR DELETE ON commercial_usage_events FOR EACH ROW EXECUTE FUNCTION commercial_immutable(); END IF; END $$`);
        await tx.unsafe(`CREATE OR REPLACE FUNCTION com002_box_limit() RETURNS trigger LANGUAGE plpgsql AS $$
 DECLARE tid uuid;pid uuid;p plans;lim integer;used integer; BEGIN
 IF NOT NEW.activo OR (TG_OP='UPDATE' AND OLD.activo AND OLD.tenant_id=NEW.tenant_id) THEN RETURN NEW; END IF;
 tid:=NEW.tenant_id;PERFORM 1 FROM tenants WHERE id=tid FOR SHARE;PERFORM pg_advisory_xact_lock(hashtext('com002:boxes:'||tid::text));
 pid:=sub001_plan_for(tid,'pos');IF pid IS NULL THEN SELECT plan_id INTO pid FROM tenants WHERE id=tid;END IF;SELECT * INTO p FROM plans WHERE id=pid;
 IF strpos(p.slug,'__com')>0 THEN SELECT COALESCE(min(COALESCE((snapshot->'terms'->'limits'->>'cajas')::integer,0)),0) INTO lim FROM commercial_components WHERE plan_id=pid;
 ELSIF COALESCE((p.features->>'pos_multi_caja')::boolean,false) OR EXISTS(SELECT 1 FROM tenants WHERE id=tid AND (addons->>'pos_multi_caja')::boolean=true) THEN RETURN NEW;ELSE lim:=1;END IF;
 SELECT count(*) INTO used FROM cajas_pos WHERE tenant_id=tid AND activo AND id<>NEW.id;
 IF used>=lim THEN RAISE EXCEPTION 'Commercial cash register limit reached or pending approval' USING ERRCODE='23514';END IF;RETURN NEW;END $$;
 DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='com002_box_limit') THEN CREATE TRIGGER com002_box_limit BEFORE INSERT OR UPDATE ON cajas_pos FOR EACH ROW EXECUTE FUNCTION com002_box_limit(); END IF;END $$;
 CREATE OR REPLACE FUNCTION com002_plan_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ DECLARE slug text;BEGIN
 IF TG_TABLE_NAME='plans' THEN slug:=OLD.slug;ELSE SELECT p.slug INTO slug FROM plans p WHERE p.id=OLD.plan_id;END IF;
 IF strpos(slug,'__com')>0 THEN RAISE EXCEPTION 'Versioned commercial plan is immutable' USING ERRCODE='23514';END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;ELSE RETURN NEW;END IF;END $$;
 DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='com002_plan_immutable') THEN CREATE TRIGGER com002_plan_immutable BEFORE UPDATE OR DELETE ON plans FOR EACH ROW EXECUTE FUNCTION com002_plan_immutable();END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='com002_flags_immutable') THEN CREATE TRIGGER com002_flags_immutable BEFORE UPDATE OR DELETE ON plan_features FOR EACH ROW EXECUTE FUNCTION com002_plan_immutable();END IF;END $$`);
    });
}
