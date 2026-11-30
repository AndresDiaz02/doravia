-- QA/staging autorizado únicamente. Solo lectura. No incluye conversaciones privadas.
BEGIN TRANSACTION READ ONLY;
SELECT product,kind,state,count(*) FROM ai002_artifacts GROUP BY product,kind,state;
SELECT count(*) AS invalid_approvals FROM ai002_artifacts WHERE state='approved' AND (approved_hash IS DISTINCT FROM payload_hash OR approved_by IS DISTINCT FROM user_id);
SELECT count(*) AS stale_approval_markers FROM ai002_artifacts WHERE state<>'approved' AND (approved_hash IS NOT NULL OR approved_by IS NOT NULL);
SELECT count(*) AS cross_company_artifact_relationships FROM ai002_artifacts a JOIN ai001_conversations c ON c.id=a.conversation_id WHERE a.tenant_id<>c.tenant_id OR a.user_id<>c.user_id OR a.product<>c.product;
SELECT event,count(*) FROM ai002_audit GROUP BY event;
SELECT state,count(*) FROM ai001_operations GROUP BY state;
ROLLBACK;
