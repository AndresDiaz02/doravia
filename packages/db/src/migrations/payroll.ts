/** NOM002 additive configuration; historical runs/policies are never rewritten. */
import{sha256}from'./schema-evidence.js';import type{Migration}from'./registry.js';
export const payrollSQL=`CREATE TABLE public.nom002_period_config (
 tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 period_id uuid PRIMARY KEY,
 definition_encrypted text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,period_id) REFERENCES public.nominas_periodo(tenant_id,id)
);
CREATE FUNCTION public.nom002_config_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'NOM002_CONFIG_IMMUTABLE' USING ERRCODE='23514'; END $$;
CREATE TRIGGER nom002_config_immutable BEFORE UPDATE OR DELETE ON public.nom002_period_config FOR EACH ROW EXECUTE FUNCTION public.nom002_config_immutable();`;
export const payrollSchemaMigrations:Migration[]=[{id:'nom002/0003-reviewed-period-config',kind:'schema',checksum:sha256(payrollSQL),captureSchema:true,run:async tx=>{await tx.unsafe(payrollSQL);}}];
