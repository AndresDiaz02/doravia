import{readFileSync}from'node:fs';
/** COM004: candidate metadata, immutable quotes and routing into the existing ledger. */
import{sha256}from'./schema-evidence.js';import type{Migration}from'./registry.js';import{LAUNCH_CATALOG,LAUNCH_CATALOG_VERSION}from'../../../shared/src/commercial-launch-catalog.js';
export const commercialLaunchSQL=`CREATE FUNCTION public.com004_seat_counts(tid uuid,excluded uuid) RETURNS TABLE(ordinary bigint,accountants bigint) LANGUAGE sql AS $$
 WITH candidates AS(SELECT id user_id,role,0 priority FROM users WHERE tenant_id=tid AND activo AND id<>excluded UNION ALL SELECT a.user_id,a.role,1 FROM user_accesos a JOIN users u ON u.id=a.user_id AND u.activo WHERE a.tenant_id=tid AND a.activo AND a.user_id<>excluded),effective AS(SELECT DISTINCT ON(user_id) user_id,role FROM candidates ORDER BY user_id,priority DESC) SELECT count(*) FILTER(WHERE role<>'contador'),count(*) FILTER(WHERE role='contador') FROM effective
$$;
CREATE FUNCTION public.com004_member_seat_guard() RETURNS trigger LANGUAGE plpgsql AS $$ DECLARE pid uuid;lim integer;seats record; BEGIN
 IF NOT NEW.activo OR (TG_OP='UPDATE' AND OLD.activo AND OLD.role=NEW.role AND OLD.tenant_id=NEW.tenant_id AND OLD.user_id=NEW.user_id) THEN RETURN NEW;END IF;
 PERFORM 1 FROM tenants WHERE id=NEW.tenant_id FOR SHARE;
 PERFORM pg_advisory_xact_lock(hashtext('sub001:limit:'||NEW.tenant_id::text||':users'));
 pid:=COALESCE(sub001_plan_for(NEW.tenant_id,'erp'),sub001_plan_for(NEW.tenant_id,'pos'),sub001_plan_for(NEW.tenant_id,'facturacion'),sub001_plan_for(NEW.tenant_id,'nomina'));
 IF pid IS NULL THEN SELECT plan_id INTO pid FROM tenants WHERE id=NEW.tenant_id;END IF;
 IF pid IS NULL THEN RAISE EXCEPTION 'Company not found' USING ERRCODE='23514';END IF;
 SELECT max_usuarios INTO lim FROM plans WHERE id=pid;IF lim IS NULL THEN RETURN NEW;END IF;
 SELECT * INTO seats FROM com004_seat_counts(NEW.tenant_id,NEW.user_id);
 IF (seats.ordinary+(CASE WHEN NEW.role<>'contador' THEN 1 ELSE 0 END)+greatest(seats.accountants+(CASE WHEN NEW.role='contador' THEN 1 ELSE 0 END)-1,0))>lim THEN RAISE EXCEPTION 'User seat limit reached' USING ERRCODE='23514',CONSTRAINT='sub001_limit_exceeded';END IF;RETURN NEW;END $$;
CREATE TRIGGER com004_member_seat_guard BEFORE INSERT OR UPDATE ON public.user_accesos FOR EACH ROW EXECUTE FUNCTION public.com004_member_seat_guard();

CREATE TABLE public.com004_catalog_events(id bigserial PRIMARY KEY,version text NOT NULL REFERENCES commercial_catalog_versions(version),state text NOT NULL CHECK(state IN('draft','candidate','approved','active','retired')),actor_id uuid REFERENCES users(id),evidence_hash text,created_at timestamptz NOT NULL DEFAULT now(),CHECK(state IN('draft','candidate') OR evidence_hash IS NOT NULL));
CREATE TABLE public.com004_quotes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),actor_id uuid NOT NULL REFERENCES users(id),request_key text NOT NULL,request_hash text NOT NULL,catalog_version text NOT NULL REFERENCES commercial_catalog_versions(version),snapshot jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(tenant_id,request_key),UNIQUE(tenant_id,id));
CREATE TABLE public.com004_pool_bindings(tenant_id uuid NOT NULL,resource text NOT NULL,period_key text NOT NULL,pool_resource text NOT NULL,pool_period text NOT NULL,issuer_nit_hash text NOT NULL,allowed_products jsonb NOT NULL,terms jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(tenant_id,resource,period_key),FOREIGN KEY(tenant_id,resource,period_key) REFERENCES commercial_resource_accounts(tenant_id,resource,period_key),FOREIGN KEY(tenant_id,pool_resource,pool_period) REFERENCES commercial_resource_accounts(tenant_id,resource,period_key));
CREATE FUNCTION public.com004_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'COM004_RECORD_IMMUTABLE' USING ERRCODE='23514'; END $$;
CREATE TRIGGER com004_quotes_immutable BEFORE UPDATE OR DELETE ON public.com004_quotes FOR EACH ROW EXECUTE FUNCTION public.com004_immutable();
CREATE TRIGGER com004_bindings_immutable BEFORE UPDATE OR DELETE ON public.com004_pool_bindings FOR EACH ROW EXECUTE FUNCTION public.com004_immutable();
CREATE TRIGGER com004_catalog_events_immutable BEFORE UPDATE OR DELETE ON public.com004_catalog_events FOR EACH ROW EXECUTE FUNCTION public.com004_immutable();
`;
export const commercialLaunchMigrations:Migration[]=[{id:'com004/0010-commercial-launch',kind:'schema',checksum:sha256(readFileSync(new URL('./commercial-launch.ts',import.meta.url),'utf8')+JSON.stringify(LAUNCH_CATALOG)),captureSchema:true,run:async tx=>{await tx.unsafe(commercialLaunchSQL);
const [g]=await tx`SELECT pg_get_functiondef('public.sub001_limit_guard()'::regprocedure) definition`;let body=String(g.definition);
const early="previous->>'activo'='true' AND previous->>'tenant_id'=data->>'tenant_id'";
const marker="IF TG_TABLE_NAME IN ('users','bodegas','empleados') THEN";
if(!body.includes(early)||!body.includes(marker))throw Error('COM004_LEGACY_GUARD_REVIEW_REQUIRED');
body=body.replace(early,early+" AND (TG_TABLE_NAME<>'users' OR previous->>'role'=data->>'role')");
body=body.replace(marker,`IF TG_TABLE_NAME='users' THEN
 lim:=p.max_usuarios;IF lim IS NULL THEN RETURN NEW;END IF;
 SELECT ordinary+CASE WHEN data->>'role'<>'contador' THEN 1 ELSE 0 END+greatest(accountants+CASE WHEN data->>'role'='contador' THEN 1 ELSE 0 END-1,0) INTO used FROM com004_seat_counts(tid,(data->>'id')::uuid);
 IF used>lim THEN RAISE EXCEPTION 'User seat limit reached' USING ERRCODE='23514',CONSTRAINT='sub001_limit_exceeded';END IF;RETURN NEW;END IF;
`+marker);
await tx.unsafe(body);await tx`INSERT INTO commercial_catalog_versions(version,digest,payload) VALUES(${LAUNCH_CATALOG_VERSION},${sha256(JSON.stringify(LAUNCH_CATALOG))},${tx.json(LAUNCH_CATALOG)})`;await tx`INSERT INTO com004_catalog_events(version,state,evidence_hash) VALUES(${LAUNCH_CATALOG_VERSION},'candidate',${sha256('Founder COM004 conditional prices; not activation')})`;}}];
