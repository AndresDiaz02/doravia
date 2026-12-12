import{readFileSync}from'node:fs';import{sha256}from'./schema-evidence.js';import type{Migration}from'./registry.js';
/** Extension of the AI001 registry. No policy, credit, tariff or credential is activated. */
export const aiProviderMigrations:Migration[]=[{id:'ai004/0011-provider-integration',kind:'schema',checksum:sha256(readFileSync(new URL('./ai-provider-integration.ts',import.meta.url),'utf8')),captureSchema:true,run:async tx=>{await tx.unsafe(`
CREATE TABLE ai004_provider_revisions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),provider text NOT NULL CHECK(provider IN('openai','gemini','anthropic','deepseek','mistral')),version integer NOT NULL CHECK(version>0),environment text NOT NULL CHECK(environment='authorized_synthetic_lab'),credential_encrypted text NOT NULL,review jsonb NOT NULL,expires_at timestamptz NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(tenant_id,provider,version),UNIQUE(tenant_id,id));
CREATE TABLE ai004_provider_events(id bigserial PRIMARY KEY,tenant_id uuid NOT NULL,revision_id uuid NOT NULL,state text NOT NULL CHECK(state IN('disabled','approved_lab','revoked')),evidence_hash text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),FOREIGN KEY(tenant_id,revision_id) REFERENCES ai004_provider_revisions(tenant_id,id));
CREATE INDEX ai004_provider_event_lookup ON ai004_provider_events(tenant_id,revision_id,id DESC);
CREATE FUNCTION ai004_revision_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'AI004_REVISION_IMMUTABLE' USING ERRCODE='23514';END $$;
CREATE TRIGGER ai004_revisions_immutable BEFORE UPDATE OR DELETE ON ai004_provider_revisions FOR EACH ROW EXECUTE FUNCTION ai004_revision_immutable();
CREATE TRIGGER ai004_events_immutable BEFORE UPDATE OR DELETE ON ai004_provider_events FOR EACH ROW EXECUTE FUNCTION ai004_revision_immutable();
`);}}];
