/** NOM004 immutable fiscal source bindings; no historical payroll transformations. */
import {sha256} from './schema-evidence.js';
import type {Migration} from './registry.js';
export const electronicPayrollSQL=`
CREATE TABLE public.nom004_sources(
 id uuid PRIMARY KEY REFERENCES public.fe001_drafts(id),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 run_id uuid NOT NULL,period_id uuid NOT NULL,employee_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN('nomina_electronica','ajuste_nomina')),
 mode text NOT NULL CHECK(mode IN('original','replace','delete')),
 original_document_id uuid,
 payload_hash text NOT NULL CHECK(length(payload_hash)=64),
 created_by uuid NOT NULL REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,id),
 FOREIGN KEY(tenant_id,run_id) REFERENCES public.nom001_runs(tenant_id,id),
 FOREIGN KEY(tenant_id,period_id) REFERENCES public.nominas_periodo(tenant_id,id),
 FOREIGN KEY(tenant_id,employee_id) REFERENCES public.empleados(tenant_id,id),
 FOREIGN KEY(tenant_id,original_document_id) REFERENCES public.fe001_documents(tenant_id,id),
 CHECK((kind='nomina_electronica' AND mode='original' AND original_document_id IS NULL) OR (kind='ajuste_nomina' AND mode IN('replace','delete') AND original_document_id IS NOT NULL))
);
CREATE UNIQUE INDEX nom004_original_once ON public.nom004_sources(tenant_id,period_id,employee_id) WHERE kind='nomina_electronica';
CREATE UNIQUE INDEX nom004_adjustment_once ON public.nom004_sources(tenant_id,original_document_id) WHERE kind='ajuste_nomina';
CREATE INDEX nom004_run_lookup ON public.nom004_sources(tenant_id,run_id,created_at);
CREATE FUNCTION public.nom004_source_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'NOM004_SOURCE_IMMUTABLE' USING ERRCODE='23514'; END $$;
CREATE TRIGGER nom004_source_immutable BEFORE UPDATE OR DELETE ON public.nom004_sources FOR EACH ROW EXECUTE FUNCTION public.nom004_source_immutable();
CREATE FUNCTION public.nom004_draft_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF EXISTS(SELECT 1 FROM public.nom004_sources WHERE id=OLD.id) THEN RAISE EXCEPTION 'NOM004_SOURCE_IMMUTABLE' USING ERRCODE='23514'; END IF; RETURN OLD; END $$;
CREATE TRIGGER nom004_draft_immutable BEFORE UPDATE OR DELETE ON public.fe001_drafts FOR EACH ROW EXECUTE FUNCTION public.nom004_draft_immutable();
CREATE OR REPLACE FUNCTION public.fe001_document_guard()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$ DECLARE target text;owned uuid;BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Fiscal identity is durable' USING ERRCODE='23514';END IF;
 IF TG_OP='UPDATE' THEN
 IF (to_jsonb(NEW)-ARRAY['state','fiscal_status','external_reference','normalized_result','error_code','next_attempt_at','updated_at','send_started_at'])<>(to_jsonb(OLD)-ARRAY['state','fiscal_status','external_reference','normalized_result','error_code','next_attempt_at','updated_at','send_started_at']) THEN RAISE EXCEPTION 'Fiscal content identity immutable' USING ERRCODE='23514';END IF;
 IF OLD.send_started_at IS NOT NULL AND NEW.send_started_at IS DISTINCT FROM OLD.send_started_at THEN RAISE EXCEPTION 'Fiscal dispatch marker cannot be reset' USING ERRCODE='23514';END IF;
 IF NEW.state<>OLD.state AND NOT EXISTS(SELECT 1 FROM fe001_transitions WHERE from_state=OLD.state AND to_state=NEW.state) THEN RAISE EXCEPTION 'Invalid fiscal transition' USING ERRCODE='23514';END IF;
 IF OLD.fiscal_status IN ('accepted','rejected') AND NEW.fiscal_status<>OLD.fiscal_status THEN RAISE EXCEPTION 'Fiscal decision cannot be overwritten' USING ERRCODE='23514';END IF;
 RETURN NEW;END IF;
 IF NOT EXISTS(SELECT 1 FROM fe001_scopes WHERE id=NEW.scope_id AND tenant_id=NEW.tenant_id AND kind=NEW.kind AND prefix=NEW.prefix AND NEW.number BETWEEN range_from AND range_to) THEN RAISE EXCEPTION 'Fiscal numbering mismatch' USING ERRCODE='23514';END IF;
 target:=CASE NEW.business_type WHEN 'factura' THEN 'facturas' WHEN 'venta_pos' THEN 'ventas_pos' WHEN 'nota_credito' THEN 'notas_credito' WHEN 'nota_debito' THEN 'notas_debito' WHEN 'fiscal_draft' THEN 'fe001_drafts' ELSE NULL END;
 IF NEW.business_type='nomina_detalle' THEN SELECT d.id INTO owned FROM nominas_detalle d JOIN nominas_periodo p ON p.id=d.nomina_periodo_id WHERE d.id=NEW.business_id AND p.tenant_id=NEW.tenant_id;
 ELSIF NEW.business_type='payroll_snapshot' AND NEW.local_policy='nom004_existing' AND NEW.product='nomina' AND NEW.simulated THEN SELECT s.id INTO owned FROM nom004_sources s WHERE s.id=NEW.business_id AND s.tenant_id=NEW.tenant_id AND s.kind=NEW.kind;
 ELSIF target IS NOT NULL THEN EXECUTE format('SELECT id FROM %I WHERE id=$1 AND tenant_id=$2',target) INTO owned USING NEW.business_id,NEW.tenant_id;END IF;
 IF owned IS NULL THEN RAISE EXCEPTION 'Fiscal business source/company mismatch' USING ERRCODE='23514';END IF;RETURN NEW;END $function$


`;
export const electronicPayrollMigrations:Migration[]=[{id:'nom004/0009-electronic-payroll-sources',kind:'schema',checksum:sha256(electronicPayrollSQL),captureSchema:true,run:async tx=>{await tx.unsafe(electronicPayrollSQL);}}];
