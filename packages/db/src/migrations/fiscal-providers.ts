/** Additive provider configuration; does not activate FE001 or migrate legacy credentials. */
import{sha256}from'./schema-evidence.js';import type{Migration}from'./registry.js';
export const fiscalProviderConfigSQL=`CREATE TABLE IF NOT EXISTS public.fe002_provider_configs(
 tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id),provider text NOT NULL CHECK(provider IN('simulated','plemsi','dataico','yabi','matias','aliaddo')),
 environment text NOT NULL CHECK(environment IN('test','production')),version integer NOT NULL CHECK(version>0),enabled boolean NOT NULL DEFAULT false CHECK(enabled=false),
 api_key_encrypted text,credential_version integer NOT NULL DEFAULT 0 CHECK(credential_version>=0),updated_by uuid NOT NULL REFERENCES public.users(id),
 updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS public.fe002_config_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.fe002_provider_configs(tenant_id),version integer NOT NULL,
 actor_id uuid NOT NULL REFERENCES public.users(id),event text NOT NULL CHECK(event IN('candidate_configured','synthetic_credential_rotated')),created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,version));`;
export const fiscalProviderMigrations:Migration[]=[{id:'fe002/0007-provider-config-candidates',kind:'schema',checksum:sha256(fiscalProviderConfigSQL),captureSchema:true,run:async tx=>{await tx.unsafe(fiscalProviderConfigSQL);}}];
