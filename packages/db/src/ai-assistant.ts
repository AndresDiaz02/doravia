import type { Sql } from 'postgres';
/** Additive: private metadata and review artifacts; no change to AI001 or business ledgers. */
export async function installAIAssistant(db: Sql) {
 await db.begin(async tx => {
  await tx`SELECT pg_advisory_xact_lock(hashtext('doravia:ai002:migration'))`;
  await tx.unsafe(`
CREATE TABLE IF NOT EXISTS ai002_profiles(tenant_id uuid NOT NULL,conversation_id uuid NOT NULL,title_encrypted text NOT NULL,state text NOT NULL DEFAULT 'open' CHECK(state IN ('open','archived')),version integer NOT NULL DEFAULT 1 CHECK(version>0),updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(tenant_id,conversation_id),FOREIGN KEY(tenant_id,conversation_id) REFERENCES ai001_conversations(tenant_id,id));
CREATE TABLE IF NOT EXISTS ai002_artifacts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,user_id uuid NOT NULL,conversation_id uuid NOT NULL,product text NOT NULL,kind text NOT NULL CHECK(kind IN ('draft','proposal','document_review')),type text NOT NULL,payload_encrypted text NOT NULL,payload_hash text NOT NULL,auth_stamp jsonb NOT NULL,state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','reviewed','approved','discarded')),version integer NOT NULL DEFAULT 1 CHECK(version>0),approved_hash text,approved_by uuid,source_operation_id uuid,expires_at timestamptz NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(tenant_id,id),FOREIGN KEY(tenant_id,conversation_id) REFERENCES ai001_conversations(tenant_id,id),FOREIGN KEY(tenant_id,source_operation_id) REFERENCES ai001_operations(tenant_id,id),FOREIGN KEY(user_id) REFERENCES users(id));
CREATE INDEX IF NOT EXISTS ai002_private_artifacts ON ai002_artifacts(tenant_id,user_id,conversation_id,created_at,id);
CREATE INDEX IF NOT EXISTS ai002_private_history ON ai001_conversations(tenant_id,user_id,product,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS ai002_messages_page ON ai001_messages(tenant_id,conversation_id,created_at DESC,id DESC);
CREATE TABLE IF NOT EXISTS ai002_mutations(tenant_id uuid NOT NULL,user_id uuid NOT NULL,key text NOT NULL,request_hash text NOT NULL,response_encrypted text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(tenant_id,user_id,key));
CREATE TABLE IF NOT EXISTS ai002_audit(id bigserial PRIMARY KEY,tenant_id uuid NOT NULL,user_id uuid NOT NULL,conversation_id uuid,artifact_id uuid,event text NOT NULL,metadata jsonb NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now(),FOREIGN KEY(tenant_id,conversation_id) REFERENCES ai001_conversations(tenant_id,id),FOREIGN KEY(tenant_id,artifact_id) REFERENCES ai002_artifacts(tenant_id,id));
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='ai002_immutable' AND tgrelid='ai002_audit'::regclass) THEN CREATE TRIGGER ai002_immutable BEFORE UPDATE OR DELETE ON ai002_audit FOR EACH ROW EXECUTE FUNCTION ai001_immutable();END IF;IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='ai002_immutable' AND tgrelid='ai002_mutations'::regclass) THEN CREATE TRIGGER ai002_immutable BEFORE UPDATE OR DELETE ON ai002_mutations FOR EACH ROW EXECUTE FUNCTION ai001_immutable();END IF;END $$;
CREATE OR REPLACE FUNCTION ai002_artifact_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
IF TG_OP='DELETE' THEN RAISE EXCEPTION 'AI review history retained' USING ERRCODE='23514';END IF;
IF (NEW.tenant_id,NEW.user_id,NEW.conversation_id,NEW.product,NEW.kind,NEW.type,NEW.auth_stamp,NEW.created_at,NEW.expires_at,NEW.source_operation_id) IS DISTINCT FROM (OLD.tenant_id,OLD.user_id,OLD.conversation_id,OLD.product,OLD.kind,OLD.type,OLD.auth_stamp,OLD.created_at,OLD.expires_at,OLD.source_operation_id) THEN RAISE EXCEPTION 'AI review identity immutable' USING ERRCODE='23514';END IF;
IF NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'AI review version required' USING ERRCODE='23514';END IF;
IF OLD.state='discarded' THEN RAISE EXCEPTION 'AI discarded artifact immutable' USING ERRCODE='23514';END IF;
IF NEW.state='approved' AND (OLD.state<>'reviewed' OR NEW.payload_hash<>OLD.payload_hash OR NEW.approved_hash IS DISTINCT FROM NEW.payload_hash OR NEW.approved_by IS DISTINCT FROM NEW.user_id) THEN RAISE EXCEPTION 'AI approval requires unchanged reviewed payload' USING ERRCODE='23514';END IF;
IF NEW.state<>'approved' AND (NEW.approved_hash IS NOT NULL OR NEW.approved_by IS NOT NULL) THEN RAISE EXCEPTION 'AI stale approval forbidden' USING ERRCODE='23514';END IF;
IF NEW.payload_hash<>OLD.payload_hash AND NEW.state<>'draft' THEN RAISE EXCEPTION 'AI changes invalidate review' USING ERRCODE='23514';END IF;RETURN NEW;END $$;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='ai002_artifact_guard') THEN CREATE TRIGGER ai002_artifact_guard BEFORE UPDATE OR DELETE ON ai002_artifacts FOR EACH ROW EXECUTE FUNCTION ai002_artifact_guard();END IF;END $$;
`);
 });
}
