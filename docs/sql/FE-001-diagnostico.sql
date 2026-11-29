-- FE001: diagnóstico de SOLO LECTURA. Ejecutado únicamente en PostgreSQL sintético.
-- En staging requiere autorización, credencial de lectura y revisión previa de alcance.
BEGIN TRANSACTION READ ONLY;
SELECT tenant_id,provider,simulated,state,fiscal_status,count(*) AS documentos,min(created_at) AS mas_antiguo FROM fe001_documents GROUP BY 1,2,3,4,5;
SELECT tenant_id,document_id,action,attempts,max_attempts,lease_until FROM fe001_jobs WHERE state='leased' AND lease_until<clock_timestamp();
SELECT d.tenant_id,d.id,d.kind,d.state FROM fe001_documents d LEFT JOIN fe001_effects e ON e.tenant_id=d.tenant_id AND e.document_id=d.id WHERE d.fiscal_status='accepted' AND e.document_id IS NULL;
SELECT d.tenant_id,d.id FROM fe001_documents d WHERE d.state='completed' AND NOT EXISTS(SELECT 1 FROM fe001_effects e WHERE e.tenant_id=d.tenant_id AND e.document_id=d.id);
SELECT tenant_id,kind,business_type,business_id,count(*) FROM fe001_documents GROUP BY 1,2,3,4 HAVING count(*)>1;
SELECT tenant_id,kind,scope_id,number,count(*) FROM fe001_documents GROUP BY 1,2,3,4 HAVING count(*)>1;
SELECT d.tenant_id,d.id,d.number FROM fe001_documents d JOIN fe001_scopes s ON s.tenant_id=d.tenant_id AND s.id=d.scope_id WHERE d.number<s.range_from OR d.number>s.range_to OR d.prefix<>s.prefix OR d.kind<>s.kind;
SELECT d.tenant_id,d.id,d.state,u.state AS estado_cupo FROM fe001_documents d LEFT JOIN commercial_usage u ON u.tenant_id=d.tenant_id AND u.resource=d.quota_resource AND u.period_key=d.quota_period AND u.operation_key=d.id::text WHERE u.operation_key IS NULL OR (d.fiscal_status IN ('accepted','rejected') AND u.state NOT IN ('accepted','rejected'));
SELECT tenant_id,resource,state,count(*) AS costos_desconocidos FROM commercial_usage WHERE resource IN ('factura_electronica','nota_credito','nota_debito','equivalente_pos','documento_soporte','nomina_electronica','ajuste_nomina') AND cost_minor IS NULL GROUP BY 1,2,3;
SELECT tenant_id,document_id,source_key,sha256,simulated FROM fe001_evidence; -- No descifra XML ni respuestas.
SELECT tenant_id,document_id,send_calls FROM fe001_simulated_remote WHERE send_calls>1;
SELECT tenant_id,product_id,warehouse_id,sum(quantity) AS reservas FROM fe001_stock_holds WHERE state='held' GROUP BY 1,2,3;
SELECT tenant_id,id,numero FROM asientos_contables WHERE integrity_version=0; -- Heredado; no reparación automática.
ROLLBACK;
