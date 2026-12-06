/** NOM002 typed simulated payments. All pre-existing guard branches preserved verbatim. */
import{sha256}from'./schema-evidence.js';import type{Migration}from'./registry.js';
export const payrollPaymentSQL=`CREATE OR REPLACE FUNCTION fin001_entry_guard() RETURNS trigger LANGUAGE plpgsql AS $$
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
      target_table:=CASE NEW.source_type WHEN 'inventory_valuation' THEN 'fin002_stock_operations' WHEN 'depreciacion' THEN 'depreciaciones_activo' WHEN 'nota_credito' THEN 'notas_credito' WHEN 'nota_debito' THEN 'notas_debito' WHEN 'factura' THEN 'facturas' WHEN 'pago_factura' THEN 'facturas' WHEN 'costo_factura' THEN 'facturas' WHEN 'venta_pos' THEN 'ventas_pos' WHEN 'anulacion_pos' THEN 'ventas_pos' WHEN 'fiado' THEN 'fiados' WHEN 'gasto' THEN 'gastos' WHEN 'pago_gasto' THEN 'gastos' WHEN 'gasto_caja' THEN 'gastos_caja_pos' WHEN 'devolucion_pos' THEN 'devoluciones_pos' WHEN 'pago_nomina' THEN 'nom001_payments' WHEN 'nomina' THEN 'nominas_periodo' WHEN 'reversion' THEN 'asientos_contables' ELSE NULL END;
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
CREATE TABLE public.nom002_payment_postings(tenant_id uuid NOT NULL REFERENCES tenants(id),payment_id uuid PRIMARY KEY REFERENCES nom001_payments(id),journal_id uuid NOT NULL UNIQUE REFERENCES asientos_contables(id),created_at timestamptz NOT NULL DEFAULT now());
CREATE FUNCTION public.nom002_payment_link_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM nom001_payments p JOIN asientos_contables a ON a.id=NEW.journal_id WHERE p.id=NEW.payment_id AND p.tenant_id=NEW.tenant_id AND a.tenant_id=NEW.tenant_id AND a.source_type='pago_nomina' AND a.referencia_id=p.id AND a.integrity_version=1) THEN RAISE EXCEPTION 'NOM002_PAYMENT_JOURNAL_NOT_OWNED' USING ERRCODE='23514'; END IF; RETURN NEW; END $$;
CREATE TRIGGER nom002_payment_link_guard BEFORE INSERT ON public.nom002_payment_postings FOR EACH ROW EXECUTE FUNCTION public.nom002_payment_link_guard();
CREATE TRIGGER nom002_payment_postings_immutable BEFORE UPDATE OR DELETE ON public.nom002_payment_postings FOR EACH ROW EXECUTE FUNCTION public.nom002_config_immutable();
`;
export const payrollPaymentMigrations:Migration[]=[{id:'nom002/0004-simulated-payment-postings',kind:'schema',checksum:sha256(payrollPaymentSQL),captureSchema:true,run:async tx=>{await tx.unsafe(payrollPaymentSQL);}}];
