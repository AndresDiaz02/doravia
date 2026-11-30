import type { Sql } from 'postgres';
export async function installFinancialIntelligence(db: Sql) {
    await db.begin(async (tx) => {
        await tx `SELECT pg_advisory_xact_lock(hashtext('doravia:ai003:migration'))`;
        await tx.unsafe(`
CREATE TABLE IF NOT EXISTS ai003_rules(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),product text NOT NULL,type text NOT NULL,threshold numeric(12,2) NOT NULL CHECK(threshold>=0),enabled boolean NOT NULL DEFAULT false,version integer NOT NULL DEFAULT 1 CHECK(version>0),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(tenant_id,product,type),UNIQUE(tenant_id,id));
CREATE TABLE IF NOT EXISTS ai003_alerts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,product text NOT NULL,rule_id uuid NOT NULL,rule_version integer NOT NULL,period_key text NOT NULL,dedup_key text NOT NULL,entitlement_stamp text NOT NULL,evidence_encrypted text NOT NULL,expires_at timestamptz NOT NULL,state text NOT NULL DEFAULT 'open' CHECK(state IN ('open','acknowledged','resolved')),severity text NOT NULL DEFAULT 'warning' CHECK(severity IN ('warning','critical')),version integer NOT NULL DEFAULT 1,created_at timestamptz NOT NULL DEFAULT now(),resolved_at timestamptz,UNIQUE(tenant_id,dedup_key),UNIQUE(tenant_id,id),FOREIGN KEY(tenant_id,rule_id) REFERENCES ai003_rules(tenant_id,id));
ALTER TABLE ai003_alerts ADD COLUMN IF NOT EXISTS expires_at timestamptz;
CREATE INDEX IF NOT EXISTS ai003_alert_page ON ai003_alerts(tenant_id,product,created_at DESC,id DESC);
CREATE TABLE IF NOT EXISTS ai003_events(id bigserial PRIMARY KEY,tenant_id uuid NOT NULL,user_id uuid NOT NULL REFERENCES users(id),subject_id uuid,event text NOT NULL,metadata jsonb NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS ai003_mutations(tenant_id uuid NOT NULL,user_id uuid NOT NULL,key text NOT NULL,request_hash text NOT NULL,response jsonb NOT NULL,PRIMARY KEY(tenant_id,user_id,key));
CREATE TABLE IF NOT EXISTS ai003_queries(id bigserial PRIMARY KEY,tenant_id uuid NOT NULL,product text NOT NULL,kind text NOT NULL,status text NOT NULL,quality text,duration_ms integer NOT NULL CHECK(duration_ms>=0),created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS ai003_query_metrics ON ai003_queries(created_at,product,kind,status);
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='ai003_event_immutable') THEN CREATE TRIGGER ai003_event_immutable BEFORE UPDATE OR DELETE ON ai003_events FOR EACH ROW EXECUTE FUNCTION ai001_immutable();END IF;IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='ai003_receipt_immutable') THEN CREATE TRIGGER ai003_receipt_immutable BEFORE UPDATE OR DELETE ON ai003_mutations FOR EACH ROW EXECUTE FUNCTION ai001_immutable();END IF;END $$;
CREATE INDEX IF NOT EXISTS ai003_pos_period ON ventas_pos(tenant_id,created_at,id);
CREATE INDEX IF NOT EXISTS ai003_pos_item_join ON items_venta_pos(venta_id,producto_id);
CREATE INDEX IF NOT EXISTS ai003_fiados_period ON fiados(tenant_id,created_at,id);
CREATE INDEX IF NOT EXISTS ai003_gastos_period ON gastos(tenant_id,fecha,id);
CREATE INDEX IF NOT EXISTS ai003_abono_cutoff ON abonos_fiado(fiado_id,created_at);
CREATE INDEX IF NOT EXISTS ai003_stock_dimensions ON movimientos_inventario(tenant_id,producto_id,bodega_id,created_at);
`);
    });
}
