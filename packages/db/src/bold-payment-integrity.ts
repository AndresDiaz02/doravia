import type { Sql } from "postgres";

/** Additive migration. Historical payments must be reviewed, never replayed:
 * APPROVED alone cannot prove whether the old non-atomic path applied effects.
 */
export async function installBoldPaymentIntegrity(sql: Sql) {
  await sql.begin(async tx => {
    await tx.unsafe("SET LOCAL lock_timeout='5s'");
    await tx.unsafe("SET LOCAL statement_timeout='60s'");
    await tx`SELECT pg_advisory_xact_lock(hashtext('doravia:pay002:migration'))`;
    await tx.unsafe(`ALTER TABLE bold_payments
      ADD COLUMN IF NOT EXISTS application_state varchar(30) NOT NULL DEFAULT 'LEGACY_REVIEW',
      ADD COLUMN IF NOT EXISTS purchase_snapshot jsonb,
      ADD COLUMN IF NOT EXISTS provider_confirmation jsonb,
      ADD COLUMN IF NOT EXISTS confirmed_at timestamptz,
      ADD COLUMN IF NOT EXISTS applied_at timestamptz,
      ADD COLUMN IF NOT EXISTS applied_result jsonb,
      ADD COLUMN IF NOT EXISTS attempt_count integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS check_attempts integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS last_error_code varchar(120),
      ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz NOT NULL DEFAULT now(),
      ADD COLUMN IF NOT EXISTS last_checked_at timestamptz,
      ADD COLUMN IF NOT EXISTS lease_token uuid,
      ADD COLUMN IF NOT EXISTS lease_until timestamptz`);
    await tx.unsafe("ALTER TABLE bold_payments ALTER COLUMN application_state SET DEFAULT 'PENDING'");
    await tx.unsafe(`CREATE TABLE IF NOT EXISTS bold_payment_events (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), payment_id uuid NOT NULL REFERENCES bold_payments(id),
      kind varchar(50) NOT NULL, provider_state varchar(30) NOT NULL, application_state varchar(30) NOT NULL,
      attempt integer NOT NULL DEFAULT 0, code varchar(120), details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now())`);
    await tx.unsafe("CREATE INDEX IF NOT EXISTS bold_payment_events_payment_created_idx ON bold_payment_events(payment_id,created_at)");
    await tx.unsafe("CREATE INDEX IF NOT EXISTS bold_payments_application_queue_idx ON bold_payments(application_state,next_attempt_at,lease_until)");
    await tx.unsafe("CREATE INDEX IF NOT EXISTS bold_payments_poll_queue_idx ON bold_payments(estado,next_attempt_at)");
    await tx.unsafe("CREATE UNIQUE INDEX IF NOT EXISTS bold_payments_tenant_id_unique ON bold_payments(tenant_id,id)");
    // Fail on duplicate historical transaction IDs; do not delete or rewrite them.
    await tx.unsafe("CREATE UNIQUE INDEX IF NOT EXISTS bold_payments_transaction_unique ON bold_payments(transaction_id) WHERE transaction_id IS NOT NULL");
    await tx.unsafe("ALTER TABLE comisiones_contador ADD COLUMN IF NOT EXISTS bold_payment_id uuid REFERENCES bold_payments(id)");
    await tx.unsafe("CREATE UNIQUE INDEX IF NOT EXISTS comisiones_contador_bold_payment_unique ON comisiones_contador(bold_payment_id)");
    await tx.unsafe(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='pay002_commission_tenant_fk' AND conrelid='comisiones_contador'::regclass) THEN
      ALTER TABLE comisiones_contador ADD CONSTRAINT pay002_commission_tenant_fk FOREIGN KEY(tenant_id,bold_payment_id) REFERENCES bold_payments(tenant_id,id) NOT VALID;
      ALTER TABLE comisiones_contador VALIDATE CONSTRAINT pay002_commission_tenant_fk;
    END IF; END $$`);
    await tx.unsafe(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='pay002_application_state_check' AND conrelid='bold_payments'::regclass) THEN
      ALTER TABLE bold_payments ADD CONSTRAINT pay002_application_state_check CHECK(application_state IN ('PENDING','LEGACY_REVIEW','BLOCKED','READY','RETRY','AWAITING_REGISTRATION','APPLIED') AND attempt_count>=0 AND check_attempts>=0 AND
      (application_state<>'APPLIED' OR (estado='APPROVED' AND tenant_id IS NOT NULL AND provider_confirmation IS NOT NULL AND confirmed_at IS NOT NULL AND applied_at IS NOT NULL AND applied_result IS NOT NULL))) NOT VALID;
      ALTER TABLE bold_payments VALIDATE CONSTRAINT pay002_application_state_check;
    END IF; END $$`);
    await tx.unsafe(`CREATE OR REPLACE FUNCTION pay002_immutable_purchase() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF (NEW.reference_id,NEW.plan_id,NEW.ciclo_pago,NEW.monto,NEW.moneda,NEW.purchase_snapshot,NEW.registro_email,NEW.registro_secret_hash)
        IS DISTINCT FROM (OLD.reference_id,OLD.plan_id,OLD.ciclo_pago,OLD.monto,OLD.moneda,OLD.purchase_snapshot,OLD.registro_email,OLD.registro_secret_hash)
        OR (OLD.tenant_id IS NOT NULL AND NEW.tenant_id IS DISTINCT FROM OLD.tenant_id)
        OR (OLD.provider_confirmation IS NOT NULL AND (NEW.provider_confirmation,NEW.transaction_id,NEW.confirmed_at) IS DISTINCT FROM (OLD.provider_confirmation,OLD.transaction_id,OLD.confirmed_at))
        OR (OLD.registro_secret_used_at IS NOT NULL AND NEW.registro_secret_used_at IS DISTINCT FROM OLD.registro_secret_used_at)
        OR (OLD.applied_at IS NOT NULL AND (NEW.applied_at,NEW.application_state,NEW.applied_result) IS DISTINCT FROM (OLD.applied_at,OLD.application_state,OLD.applied_result)) THEN
        RAISE EXCEPTION 'PAY002 immutable purchase or applied result' USING ERRCODE='23514'; END IF;
      RETURN NEW; END $$`);
    await tx.unsafe(`DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='bold_payments'::regclass AND tgname='pay002_immutable_purchase') THEN
      CREATE TRIGGER pay002_immutable_purchase BEFORE UPDATE ON bold_payments FOR EACH ROW EXECUTE FUNCTION pay002_immutable_purchase(); END IF; END $$`);
  });
}
