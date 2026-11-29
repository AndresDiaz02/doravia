import type { Sql } from "postgres";
/** Additive, no inferred payments or deletion. v1 rows retain recorded dates and
 * zero grace; new onboarding explicitly creates v2 trials/contracts. */
export async function installSubscriptionLifecycle(sql: Sql) {
    await sql.begin(async (tx) => {
        await tx.unsafe("SET LOCAL lock_timeout='5s'");
        await tx.unsafe("SET LOCAL statement_timeout='60s'");
        await tx `select pg_advisory_xact_lock(hashtext('doravia:sub001:migration'))`;
        await tx.unsafe(`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS subscription_model_version integer NOT NULL DEFAULT 1, ADD COLUMN IF NOT EXISTS account_status varchar(20) NOT NULL DEFAULT 'active'`);
        await tx.unsafe(`ALTER TABLE product_subscriptions ADD COLUMN IF NOT EXISTS billing_cycle varchar(20) NOT NULL DEFAULT 'legacy_unknown', ADD COLUMN IF NOT EXISTS origin varchar(20) NOT NULL DEFAULT 'legacy', ADD COLUMN IF NOT EXISTS grace_days integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS suspension_reason varchar(100), ADD COLUMN IF NOT EXISTS recurring_amount_cop numeric(14,2), ADD COLUMN IF NOT EXISTS first_paid_at timestamptz`);
        await tx.unsafe(`CREATE TABLE IF NOT EXISTS subscription_transitions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),subscription_id uuid NOT NULL REFERENCES product_subscriptions(id),from_state varchar(20) NOT NULL,to_state varchar(20) NOT NULL,reason varchar(100) NOT NULL,payment_id uuid,created_at timestamptz NOT NULL DEFAULT now())`);
        await tx.unsafe("ALTER TABLE subscription_transitions ADD COLUMN IF NOT EXISTS actor_id uuid, ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}'::jsonb");
        await tx.unsafe("CREATE INDEX IF NOT EXISTS subscription_transitions_tenant_created_idx ON subscription_transitions(tenant_id,created_at)");
        await tx.unsafe("CREATE INDEX IF NOT EXISTS product_subscriptions_expiry_idx ON product_subscriptions(ends_at,status)");
        await tx.unsafe("CREATE UNIQUE INDEX IF NOT EXISTS sub001_subscription_tenant_unique ON product_subscriptions(tenant_id,id)");
        await tx.unsafe(`DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='subscription_transitions'::regclass AND conname='sub001_transition_tenant_fk') THEN ALTER TABLE subscription_transitions ADD CONSTRAINT sub001_transition_tenant_fk FOREIGN KEY(tenant_id,subscription_id) REFERENCES product_subscriptions(tenant_id,id); END IF; END $$`);
        await tx.unsafe("ALTER TABLE notification_queue ADD COLUMN IF NOT EXISTS lease_token uuid, ADD COLUMN IF NOT EXISTS lease_until timestamptz, ADD COLUMN IF NOT EXISTS provider_id varchar(100)");
        await tx.unsafe("CREATE INDEX IF NOT EXISTS sub001_notification_pending_idx ON notification_queue(status,scheduled_at,lease_until)");
        await tx.unsafe("ALTER TABLE uso_ia ADD COLUMN IF NOT EXISTS status varchar(20) NOT NULL DEFAULT 'completed'");
        await tx.unsafe("ALTER TABLE nominas_periodo ADD COLUMN IF NOT EXISTS quota_reserved_at timestamptz, ADD COLUMN IF NOT EXISTS quota_reserved_count integer NOT NULL DEFAULT 0");
        await tx.unsafe("CREATE INDEX IF NOT EXISTS sub001_facturas_usage_idx ON facturas(tenant_id,created_at)");
        await tx.unsafe("CREATE INDEX IF NOT EXISTS sub001_ia_usage_idx ON uso_ia(tenant_id,created_at)");
        await tx.unsafe(`CREATE OR REPLACE FUNCTION sub001_valid_subscription(s product_subscriptions,at_time timestamptz) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT s.status IN ('trial','active','grace') AND (s.suspension_reason IS NULL OR s.suspension_reason='period_expired') AND s.ends_at+make_interval(days=>s.grace_days)>at_time $$`);
        await tx.unsafe(`CREATE OR REPLACE FUNCTION sub001_plan_for(tid uuid,prd text) RETURNS uuid LANGUAGE plpgsql AS $$
   DECLARE t tenants; p plans; s product_subscriptions; main_s product_subscriptions; main_code text; valid boolean;
   BEGIN
    SELECT * INTO t FROM tenants WHERE id=tid;
    IF NOT t.activo OR t.account_status<>'active' THEN RETURN NULL; END IF;
    SELECT * INTO s FROM product_subscriptions WHERE tenant_id=tid AND product=prd;
    IF FOUND AND sub001_valid_subscription(s,statement_timestamp()) AND EXISTS(SELECT 1 FROM plans WHERE id=s.plan_id AND CASE WHEN product='origen' THEN 'facturacion' ELSE product END=prd) THEN RETURN s.plan_id; END IF;
    SELECT * INTO p FROM plans WHERE id=t.plan_id;
    main_code:=CASE WHEN p.product='origen' THEN 'facturacion' ELSE p.product END;
    SELECT * INTO main_s FROM product_subscriptions WHERE tenant_id=tid AND product=main_code;
    IF FOUND THEN valid:=sub001_valid_subscription(main_s,statement_timestamp()); SELECT * INTO p FROM plans WHERE id=main_s.plan_id; IF (CASE WHEN p.product='origen' THEN 'facturacion' ELSE p.product END)<>main_code THEN RETURN NULL; END IF;
    ELSE valid:=COALESCE(CASE WHEN t.trial_ends_at IS NOT NULL AND t.ultimo_pago_confirmado_at IS NULL THEN t.trial_ends_at ELSE t.plan_ends_at END>statement_timestamp(),false); END IF;
    IF NOT valid THEN RETURN NULL; END IF;
    IF main_code=prd OR (prd='facturacion' AND (main_code='erp' OR COALESCE((SELECT enabled FROM plan_features WHERE plan_id=p.id AND feature_key='facturacion_ilimitada'),(p.features->>'facturacion_ilimitada')::boolean,false))) OR (prd='pos' AND COALESCE((SELECT enabled FROM plan_features WHERE plan_id=p.id AND feature_key='pos'),(p.features->>'pos')::boolean,false)) THEN RETURN p.id; END IF;
    RETURN NULL;
   END $$`);
        await tx.unsafe(`CREATE OR REPLACE FUNCTION sub001_limit_guard() RETURNS trigger LANGUAGE plpgsql AS $$
   DECLARE data jsonb:=to_jsonb(NEW);previous jsonb;tid uuid;pid uuid;p plans;lim integer;used bigint;kind text;period_start timestamptz;period_end timestamptz;stamp timestamptz;enabled boolean;
   BEGIN
    tid:=(data->>'tenant_id')::uuid;
    IF current_setting('transaction_isolation')='repeatable read' THEN RAISE EXCEPTION 'Quota writes require READ COMMITTED or SERIALIZABLE' USING ERRCODE='0A000'; END IF;
    IF TG_TABLE_NAME='uso_ia' AND data->>'tipo'='soporte_chat' THEN RETURN NEW; END IF;
    IF TG_OP='UPDATE' THEN previous:=to_jsonb(OLD); END IF;
    IF TG_TABLE_NAME IN ('users','bodegas') THEN
     enabled:=COALESCE((data->>'activo')::boolean,false);
     IF NOT enabled OR (previous IS NOT NULL AND previous->>'activo'='true' AND previous->>'tenant_id'=data->>'tenant_id') THEN RETURN NEW; END IF;
    ELSIF TG_TABLE_NAME='empleados' THEN
     IF data->>'estado'<>'activo' OR (previous IS NOT NULL AND previous->>'estado'='activo' AND previous->>'tenant_id'=data->>'tenant_id') THEN RETURN NEW; END IF;
    ELSIF TG_OP='UPDATE' THEN RETURN NEW; END IF;
    -- Fence managed transitions: company locks precede product/quota locks.
    PERFORM 1 FROM tenants WHERE id=tid FOR SHARE;
    IF TG_TABLE_NAME='facturas' THEN pid:=sub001_plan_for(tid,'facturacion');
    ELSIF TG_TABLE_NAME='empleados' THEN pid:=sub001_plan_for(tid,'nomina');
    ELSE pid:=COALESCE(sub001_plan_for(tid,'erp'),sub001_plan_for(tid,'pos'),sub001_plan_for(tid,'facturacion'),sub001_plan_for(tid,'nomina')); END IF;
    IF pid IS NULL THEN
      -- Legacy direct writers are unchanged. Managed operations fail closed.
      IF EXISTS(SELECT 1 FROM tenants WHERE id=tid AND subscription_model_version=2) THEN RAISE EXCEPTION 'Subscription unavailable' USING ERRCODE='23514',CONSTRAINT='sub001_limit_exceeded'; END IF;
      RETURN NEW;
    END IF;
    SELECT * INTO p FROM plans WHERE id=pid;
    PERFORM pg_advisory_xact_lock(hashtext('sub001:limit:'||tid::text||':'||TG_TABLE_NAME));
    IF TG_TABLE_NAME IN ('users','bodegas','empleados') THEN
      lim:=CASE TG_TABLE_NAME WHEN 'users' THEN p.max_usuarios WHEN 'bodegas' THEN p.max_bodegas ELSE p.max_empleados END;
      IF lim IS NULL THEN RETURN NEW; END IF;
      EXECUTE format('SELECT count(*) FROM %I WHERE tenant_id=$1 AND id<>$2 AND %s',TG_TABLE_NAME,CASE WHEN TG_TABLE_NAME='empleados' THEN 'estado=''activo''' ELSE 'activo=true' END) INTO used USING tid,(data->>'id')::uuid;
      IF used>=lim THEN RAISE EXCEPTION 'Plan limit reached' USING ERRCODE='23514',CONSTRAINT='sub001_limit_exceeded'; END IF;
      RETURN NEW;
    END IF;
    IF TG_TABLE_NAME='uso_ia' AND (data->>'tipo'='soporte_chat' OR data->>'status'='released') THEN RETURN NEW; END IF;
    -- FE001 registered drafts adopt the COM002 fiscal ledger at preparation.
    -- Active product checks above remain mandatory; ordinary legacy writes retain their limits.
    IF TG_TABLE_NAME='facturas' AND EXISTS(SELECT 1 FROM fe001_draft_origins WHERE tenant_id=tid AND business_id=(data->>'id')::uuid) THEN RETURN NEW; END IF;
    stamp:=COALESCE((data->>'created_at')::timestamptz,statement_timestamp());
    FOREACH kind IN ARRAY (CASE WHEN TG_TABLE_NAME='facturas' THEN ARRAY['month','year'] ELSE ARRAY['month'] END) LOOP
      lim:=CASE WHEN TG_TABLE_NAME='uso_ia' THEN p.max_ia_docs_mes WHEN kind='month' THEN p.max_facturas_mes ELSE p.max_facturas_ano END;
      IF lim IS NULL THEN CONTINUE; END IF;
      period_start:=date_trunc(kind,stamp AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
      period_end:=period_start+CASE WHEN kind='month' THEN interval '1 month' ELSE interval '1 year' END;
      EXECUTE format('SELECT count(*) FROM %I WHERE tenant_id=$1 AND created_at>=$2 AND created_at<$3 %s',TG_TABLE_NAME,CASE WHEN TG_TABLE_NAME='uso_ia' THEN 'AND status<>''released'' AND tipo<>''soporte_chat''' ELSE '' END) INTO used USING tid,period_start,period_end;
      IF used>=lim THEN RAISE EXCEPTION 'Plan consumption limit reached' USING ERRCODE='23514',CONSTRAINT='sub001_limit_exceeded'; END IF;
    END LOOP;
    RETURN NEW;
   END $$`);
        for (const table of ['users', 'bodegas', 'empleados', 'facturas', 'uso_ia'])
            await tx.unsafe(`DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='${table}'::regclass AND tgname='sub001_limit_guard') THEN CREATE TRIGGER sub001_limit_guard BEFORE INSERT OR UPDATE ON ${table} FOR EACH ROW EXECUTE FUNCTION sub001_limit_guard(); END IF; END $$`);
    });
}
