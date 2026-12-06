/** NOM003 additive versions/reversals. No historical transformation or business activation. */
import{sha256}from'./schema-evidence.js';import type{Migration}from'./registry.js';
export const payrollClosureSQL=`CREATE TABLE public.nom003_period_revisions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,period_id uuid NOT NULL,revision integer NOT NULL CHECK(revision>=2),definition_encrypted text NOT NULL,actor_id uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(tenant_id,id),UNIQUE(tenant_id,period_id,revision),FOREIGN KEY(tenant_id,period_id) REFERENCES nominas_periodo(tenant_id,id));
CREATE TABLE public.nom003_run_context(tenant_id uuid NOT NULL,run_id uuid PRIMARY KEY,revision_id uuid NOT NULL,FOREIGN KEY(tenant_id,run_id) REFERENCES nom001_runs(tenant_id,id),FOREIGN KEY(tenant_id,revision_id) REFERENCES nom003_period_revisions(tenant_id,id));
CREATE TABLE public.nom003_supersessions(tenant_id uuid NOT NULL,run_id uuid PRIMARY KEY,revision_id uuid NOT NULL,actor_id uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now(),FOREIGN KEY(tenant_id,run_id) REFERENCES nom001_runs(tenant_id,id),FOREIGN KEY(tenant_id,revision_id) REFERENCES nom003_period_revisions(tenant_id,id));
CREATE TABLE public.nom003_payment_reversals(tenant_id uuid NOT NULL REFERENCES tenants(id),payment_id uuid PRIMARY KEY REFERENCES nom001_payments(id),journal_id uuid UNIQUE REFERENCES asientos_contables(id),request_hash text NOT NULL,reason_encrypted text NOT NULL,actor_id uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.nom003_salary_protection_candidates(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,employee_id uuid NOT NULL,source_hmac text NOT NULL,payload_encrypted text NOT NULL,actor_id uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(tenant_id,employee_id,source_hmac),FOREIGN KEY(tenant_id,employee_id) REFERENCES empleados(tenant_id,id));
CREATE INDEX nom003_period_revision_lookup ON nom003_period_revisions(tenant_id,period_id,revision DESC);
CREATE FUNCTION public.nom003_context_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM nom001_runs r JOIN nom003_period_revisions v ON v.id=NEW.revision_id AND v.tenant_id=r.tenant_id AND v.period_id=r.period_id WHERE r.id=NEW.run_id AND r.tenant_id=NEW.tenant_id) THEN RAISE EXCEPTION 'NOM003_REVISION_CONTEXT_NOT_OWNED' USING ERRCODE='23514'; END IF; RETURN NEW;END $$;
CREATE TRIGGER nom003_context_guard BEFORE INSERT ON nom003_run_context FOR EACH ROW EXECUTE FUNCTION nom003_context_guard();
CREATE TRIGGER nom003_supersession_guard BEFORE INSERT ON nom003_supersessions FOR EACH ROW EXECUTE FUNCTION nom003_context_guard();
CREATE FUNCTION public.nom003_payment_reversal_guard() RETURNS trigger LANGUAGE plpgsql AS $$ DECLARE original_journal uuid; BEGIN
 IF NOT EXISTS(SELECT 1 FROM nom001_payments WHERE id=NEW.payment_id AND tenant_id=NEW.tenant_id AND simulated=true) THEN RAISE EXCEPTION 'NOM003_PAYMENT_NOT_OWNED' USING ERRCODE='23514'; END IF;
 SELECT journal_id INTO original_journal FROM nom002_payment_postings WHERE payment_id=NEW.payment_id AND tenant_id=NEW.tenant_id;
 IF original_journal IS NULL AND NEW.journal_id IS NOT NULL OR original_journal IS NOT NULL AND (NEW.journal_id IS NULL OR NOT EXISTS(SELECT 1 FROM asientos_contables a WHERE a.id=NEW.journal_id AND a.tenant_id=NEW.tenant_id AND a.source_type='reversion' AND a.referencia_id=original_journal AND a.integrity_version=1)) THEN RAISE EXCEPTION 'NOM003_PAYMENT_REVERSAL_JOURNAL_INVALID' USING ERRCODE='23514'; END IF;RETURN NEW;END $$;
CREATE TRIGGER nom003_payment_reversal_guard BEFORE INSERT ON nom003_payment_reversals FOR EACH ROW EXECUTE FUNCTION nom003_payment_reversal_guard();
CREATE TRIGGER nom003_immutable BEFORE UPDATE OR DELETE ON nom003_period_revisions FOR EACH ROW EXECUTE FUNCTION nom001_immutable();
CREATE TRIGGER nom003_immutable BEFORE UPDATE OR DELETE ON nom003_run_context FOR EACH ROW EXECUTE FUNCTION nom001_immutable();
CREATE TRIGGER nom003_immutable BEFORE UPDATE OR DELETE ON nom003_supersessions FOR EACH ROW EXECUTE FUNCTION nom001_immutable();
CREATE TRIGGER nom003_immutable BEFORE UPDATE OR DELETE ON nom003_payment_reversals FOR EACH ROW EXECUTE FUNCTION nom001_immutable();
CREATE TRIGGER nom003_immutable BEFORE UPDATE OR DELETE ON nom003_salary_protection_candidates FOR EACH ROW EXECUTE FUNCTION nom001_immutable();
CREATE OR REPLACE FUNCTION fin001_entry_guard() RETURNS trigger LANGUAGE plpgsql AS $$
   DECLARE tid uuid;entry asientos_contables;changed boolean;target_table text;found_id uuid;
   BEGIN
    IF TG_TABLE_NAME='cuentas_contables' THEN
     IF TG_OP<>'INSERT' AND (TG_OP='DELETE' OR (to_jsonb(NEW)-'nombre'-'activo')<>(to_jsonb(OLD)-'nombre'-'activo')) AND EXISTS(SELECT 1 FROM lineas_asiento WHERE cuenta_id=OLD.id) THEN
      RAISE EXCEPTION 'Account with posted movements cannot be reclassified or deleted' USING ERRCODE='23514',CONSTRAINT='fin001_account_immutable';
     END IF;
     IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
    END IF;
    IF TG_TABLE_NAME='periodos_contables' THEN
     tid:=CASE WHEN TG_OP='DELETE' THEN OLD.tenant_id ELSE NEW.tenant_id END;
     PERFORM pg_advisory_xact_lock(hashtext('fin001:periods:'||tid::text));
     IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
    END IF;
    IF TG_TABLE_NAME='asientos_contables' THEN
     IF TG_OP<>'INSERT' AND OLD.integrity_version=1 THEN
      RAISE EXCEPTION 'Posted entry is immutable; use a reversal' USING ERRCODE='23514',CONSTRAINT='fin001_posted_immutable';
     END IF;
     IF TG_OP='DELETE' THEN RETURN OLD; END IF;
     IF TG_OP='UPDATE' AND NEW.integrity_version<>OLD.integrity_version THEN RAISE EXCEPTION 'Legacy promotion requires reviewed migration' USING ERRCODE='23514'; END IF;
     IF NEW.integrity_version<>1 THEN RETURN NEW; END IF;
     PERFORM pg_advisory_xact_lock_shared(hashtext('fin001:periods:'||NEW.tenant_id::text));
     IF EXISTS(SELECT 1 FROM periodos_contables WHERE tenant_id=NEW.tenant_id AND estado='cerrado' AND NEW.fecha BETWEEN fecha_inicio AND fecha_fin) THEN
      RAISE EXCEPTION 'Accounting period closed' USING ERRCODE='23514',CONSTRAINT='fin001_period_closed';
     END IF;
     IF NEW.source_type IS NOT NULL THEN
      target_table:=CASE NEW.source_type WHEN 'inventory_valuation' THEN 'fin002_stock_operations' WHEN 'depreciacion' THEN 'depreciaciones_activo' WHEN 'nota_credito' THEN 'notas_credito' WHEN 'nota_debito' THEN 'notas_debito' WHEN 'factura' THEN 'facturas' WHEN 'pago_factura' THEN 'facturas' WHEN 'costo_factura' THEN 'facturas' WHEN 'venta_pos' THEN 'ventas_pos' WHEN 'anulacion_pos' THEN 'ventas_pos' WHEN 'fiado' THEN 'fiados' WHEN 'gasto' THEN 'gastos' WHEN 'pago_gasto' THEN 'gastos' WHEN 'gasto_caja' THEN 'gastos_caja_pos' WHEN 'devolucion_pos' THEN 'devoluciones_pos' WHEN 'nomina_revision' THEN 'nom001_runs' WHEN 'pago_nomina' THEN 'nom001_payments' WHEN 'nomina' THEN 'nominas_periodo' WHEN 'reversion' THEN 'asientos_contables' ELSE NULL END;
      IF NEW.source_type='abono_fiado' THEN
       SELECT a.id INTO found_id FROM abonos_fiado a JOIN fiados f ON f.id=a.fiado_id WHERE a.id=NEW.referencia_id AND f.tenant_id=NEW.tenant_id;
      ELSIF target_table IS NOT NULL THEN
       EXECUTE format('SELECT id FROM %I WHERE id=$1 AND tenant_id=$2',target_table) INTO found_id USING NEW.referencia_id,NEW.tenant_id;
      END IF;
      IF found_id IS NULL THEN RAISE EXCEPTION 'Invalid financial source or company' USING ERRCODE='23514',CONSTRAINT='fin001_source_tenant'; END IF;
     END IF;
     IF NEW.reverses_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM asientos_contables WHERE id=NEW.reverses_id AND tenant_id=NEW.tenant_id) THEN
      RAISE EXCEPTION 'Invalid reversal company' USING ERRCODE='23514',CONSTRAINT='fin001_reversal_tenant';
     END IF;
     RETURN NEW;
    END IF;
    IF TG_OP='UPDATE' AND NEW.asiento_id<>OLD.asiento_id AND EXISTS(SELECT 1 FROM asientos_contables WHERE id=NEW.asiento_id AND integrity_version=1) THEN RAISE EXCEPTION 'Cannot move lines into posted entry' USING ERRCODE='23514'; END IF;
    SELECT * INTO entry FROM asientos_contables WHERE id=CASE WHEN TG_OP='INSERT' THEN NEW.asiento_id ELSE OLD.asiento_id END;
    IF entry.integrity_version<>1 THEN IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF; END IF;
    IF TG_OP<>'INSERT' THEN
     IF TG_OP='UPDATE' AND (to_jsonb(NEW)-'movimiento_banco_id')=(to_jsonb(OLD)-'movimiento_banco_id') THEN RETURN NEW; END IF;
     RAISE EXCEPTION 'Posted lines are immutable; use a reversal' USING ERRCODE='23514',CONSTRAINT='fin001_posted_immutable';
    END IF;
    IF NOT EXISTS(SELECT 1 FROM asientos_contables WHERE id=entry.id AND xmin::text::bigint=mod(pg_current_xact_id()::text::numeric,4294967296)::bigint) THEN
     RAISE EXCEPTION 'Lines must be inserted in their entry transaction' USING ERRCODE='23514',CONSTRAINT='fin001_entry_atomic';
    END IF;
    IF NEW.debito::text='NaN' OR NEW.credito::text='NaN' OR NEW.debito<0 OR NEW.credito<0 OR (NEW.debito>0 AND NEW.credito>0) THEN
     RAISE EXCEPTION 'Invalid debit or credit' USING ERRCODE='23514',CONSTRAINT='fin001_line_amount';
    END IF;
    RETURN NEW;
   END $$;
CREATE OR REPLACE FUNCTION nom001_run_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP='DELETE' OR NEW.tenant_id<>OLD.tenant_id OR NEW.period_id<>OLD.period_id OR NEW.policy_id<>OLD.policy_id OR NEW.version<>OLD.version OR NEW.input_hash<>OLD.input_hash OR NEW.snapshot_encrypted<>OLD.snapshot_encrypted OR NEW.actor_id<>OLD.actor_id THEN RAISE EXCEPTION 'NOM001_IMMUTABLE_SNAPSHOT';END IF;
 IF NOT ((OLD.state='draft' AND NEW.state='reviewed') OR (OLD.state='reviewed' AND NEW.state='approved') OR (OLD.state='approved' AND NEW.state='posted') OR (OLD.state='posted' AND NEW.state='reversed')) THEN RAISE EXCEPTION 'NOM001_INVALID_TRANSITION';END IF;
 IF NEW.state='posted' AND NOT EXISTS(SELECT 1 FROM asientos_contables WHERE id=NEW.asiento_id AND tenant_id=NEW.tenant_id AND integrity_version=1 AND ((source_type='nomina' AND referencia_id=NEW.period_id) OR (source_type='nomina_revision' AND referencia_id=NEW.id AND EXISTS(SELECT 1 FROM nom003_run_context c WHERE c.tenant_id=NEW.tenant_id AND c.run_id=NEW.id)))) THEN RAISE EXCEPTION 'NOM001_POSTED_JOURNAL_REQUIRED';END IF;
 RETURN NEW;END $$;`;
export const payrollClosureMigrations:Migration[]=[{id:'nom003/0005-versioned-corrections',kind:'schema',checksum:sha256(payrollClosureSQL),captureSchema:true,run:async tx=>{await tx.unsafe(payrollClosureSQL);}}];
