import {readFileSync} from 'node:fs';
import {sha256} from './schema-evidence.js';
import type {Migration} from './registry.js';

export const merchandiseMigrations: Migration[] = [{
  id:'qa002/0012-merchandise-payables',kind:'schema',captureSchema:true,
  checksum:sha256(readFileSync(new URL('./merchandise.ts',import.meta.url),'utf8')),
  async run(tx) {
    await tx.unsafe(`
      CREATE TABLE merchandise_due (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id),
        supplier uuid NOT NULL REFERENCES proveedores(id),
        document varchar(120) NOT NULL CHECK (btrim(document)<>''),
        receipt uuid NOT NULL UNIQUE REFERENCES fin002_stock_operations(id),
        liability uuid NOT NULL REFERENCES cuentas_contables(id),
        total numeric(14,2) NOT NULL CHECK(total>0),
        actor uuid NOT NULL REFERENCES users(id),
        UNIQUE(tenant_id,id)
      );
      CREATE UNIQUE INDEX merchandise_document ON merchandise_due(tenant_id,supplier,upper(btrim(document)));
      CREATE TABLE merchandise_payments (
        id uuid PRIMARY KEY, tenant_id uuid NOT NULL, due_id uuid NOT NULL,
        actor uuid NOT NULL REFERENCES users(id), posted date NOT NULL,
        journal uuid NOT NULL UNIQUE REFERENCES asientos_contables(id) DEFERRABLE INITIALLY DEFERRED,
        bank uuid NOT NULL REFERENCES cuentas_contables(id),
        delta numeric(14,2) NOT NULL, reason text,
        reversal_of uuid UNIQUE,
        UNIQUE(tenant_id,due_id,id),
        FOREIGN KEY(tenant_id,due_id) REFERENCES merchandise_due(tenant_id,id),
        FOREIGN KEY(tenant_id,due_id,reversal_of) REFERENCES merchandise_payments(tenant_id,due_id,id),
        CHECK((delta>0 AND reversal_of IS NULL) OR
              (delta<0 AND reversal_of IS NOT NULL AND coalesce(length(trim(reason)),0)>0))
      );
      CREATE FUNCTION merchandise_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'MERCHANDISE_APPEND_ONLY' USING ERRCODE='23514'; END $$;
      CREATE TRIGGER merchandise_locked BEFORE UPDATE OR DELETE ON merchandise_due
        FOR EACH ROW EXECUTE FUNCTION merchandise_immutable();
      CREATE TRIGGER merchandise_locked BEFORE UPDATE OR DELETE ON merchandise_payments
        FOR EACH ROW EXECUTE FUNCTION merchandise_immutable();
      CREATE VIEW merchandise_balances AS
        SELECT d.*, (d.total-coalesce((SELECT sum(p.delta) FROM merchandise_payments p
          WHERE p.tenant_id=d.tenant_id AND p.due_id=d.id),0))::numeric(14,2) AS balance
        FROM merchandise_due d;
      -- Extend the existing source allowlist without replacing any earlier validation.
      DO $migration$
      DECLARE guard text:=pg_get_functiondef('public.fin001_entry_guard()'::regprocedure);
              marker text:='WHEN ''inventory_valuation'' THEN ''fin002_stock_operations''';
      BEGIN
        IF strpos(guard,marker)=0 THEN RAISE EXCEPTION 'FIN001_GUARD_REVIEW_REQUIRED'; END IF;
        EXECUTE replace(guard,marker,marker || ' WHEN ''merchandise_payment'' THEN ''merchandise_payments''');
      END $migration$;
    `);
  }
}];
