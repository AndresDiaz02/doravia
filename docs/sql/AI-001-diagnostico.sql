-- Solo lectura. Validado exclusivamente en PostgreSQL16 efímero sintético.
-- Antes de usar en staging: autorización, credencial de lectura y delimitación de alcance.
BEGIN TRANSACTION READ ONLY;
SELECT product,task,model_id,state,cost_status,count(*) FROM ai001_operations GROUP BY 1,2,3,4,5;
SELECT tenant_id,id,model_id,error_code,recovery_attempts FROM ai001_operations WHERE state='unknown';
SELECT tenant_id,id,lease_until FROM ai001_operations WHERE state='dispatched' AND lease_until<=clock_timestamp();
SELECT scope_key,period_key,limit_minor,reserved_minor,spent_minor FROM ai001_budget_accounts WHERE limit_minor<reserved_minor+spent_minor OR reserved_minor<0 OR spent_minor<0;
SELECT a.tenant_id,a.period_key,a.reserved,coalesce(sum(u.units) FILTER(WHERE u.state IN ('reserved','sent')),0) AS ledger_reserved FROM commercial_resource_accounts a LEFT JOIN commercial_usage u ON u.tenant_id=a.tenant_id AND u.resource=a.resource AND u.period_key=a.period_key WHERE a.resource='ai_credits' GROUP BY a.tenant_id,a.period_key,a.reserved HAVING a.reserved<>coalesce(sum(u.units) FILTER(WHERE u.state IN ('reserved','sent')),0);
SELECT a.tenant_id,a.period_key,a.consumed,coalesce(sum(u.units) FILTER(WHERE u.state='accepted'),0) AS ledger_consumed FROM commercial_resource_accounts a LEFT JOIN commercial_usage u ON u.tenant_id=a.tenant_id AND u.resource=a.resource AND u.period_key=a.period_key WHERE a.resource='ai_credits' GROUP BY a.tenant_id,a.period_key,a.consumed HAVING a.consumed<>coalesce(sum(u.units) FILTER(WHERE u.state='accepted'),0);
SELECT o.tenant_id,o.id,o.state FROM ai001_operations o LEFT JOIN commercial_usage u ON u.tenant_id=o.tenant_id AND u.resource='ai_credits' AND u.operation_key=o.id::text AND u.period_key=o.period_key WHERE u.operation_key IS NULL OR o.state='succeeded' AND u.state<>'accepted';
SELECT tenant_id,operation_id,send_calls FROM ai001_simulated_remote WHERE send_calls>1;
SELECT tenant_id,key,count(*) FROM ai001_operations GROUP BY 1,2 HAVING count(*)>1;
SELECT tenant_id,model_id,count(*) AS costs_unknown FROM ai001_operations WHERE actual_cost_minor IS NULL GROUP BY 1,2;
SELECT metadata->>'code' AS code,count(*) FROM ai001_events WHERE event='request_denied' GROUP BY 1;
SELECT count(*) AS expired_private_content_not_returned FROM ai001_operations WHERE expires_at<=clock_timestamp();
ROLLBACK;
