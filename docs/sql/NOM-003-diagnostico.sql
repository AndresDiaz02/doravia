-- SYNTHETIC ONLY. No credential/salary decoding, no UPDATE/DELETE/repair.
-- A later staging procedure requires separate authorization, scoped permissions and approval.
DO $$ BEGIN
 IF current_database() NOT LIKE 'doravia_test_nom003%' OR host(inet_server_addr()) NOT IN('127.0.0.1','::1') THEN
 RAISE EXCEPTION 'NOM003_EXCLUSIVE_SYNTHETIC_DATABASE_REQUIRED'; END IF;
END $$;
SELECT 'versioned_revisions' AS diagnostic,count(*) AS records FROM nom003_period_revisions;
SELECT 'superseded_history' AS diagnostic,count(*) AS records FROM nom003_supersessions;
SELECT 'posted_versioned_without_owned_journal' AS diagnostic,count(*) AS anomalies
 FROM nom001_runs r JOIN nom003_run_context x ON x.run_id=r.id AND x.tenant_id=r.tenant_id
 LEFT JOIN asientos_contables a ON a.id=r.asiento_id AND a.tenant_id=r.tenant_id AND a.source_type='nomina_revision' AND a.referencia_id=r.id AND a.integrity_version=1
 WHERE r.state='posted' AND a.id IS NULL;
SELECT 'payroll_journal_imbalance' AS diagnostic,count(*) AS anomalies FROM(
 SELECT a.id FROM asientos_contables a LEFT JOIN lineas_asiento l ON l.asiento_id=a.id
 WHERE a.source_type IN('nomina','nomina_revision','pago_nomina')
 GROUP BY a.id HAVING count(l.id)<2 OR coalesce(sum(l.debito-l.credito),0)<>0) s;
SELECT 'reversed_payment_missing_owned_reversal' AS diagnostic,count(*) AS anomalies
 FROM nom003_payment_reversals x JOIN nom002_payment_postings p ON p.payment_id=x.payment_id AND p.tenant_id=x.tenant_id
 LEFT JOIN asientos_contables a ON a.id=x.journal_id AND a.tenant_id=x.tenant_id AND a.source_type='reversion' AND a.referencia_id=p.journal_id AND a.integrity_version=1
 WHERE a.id IS NULL;
SELECT 'legacy_numeric_salary_records_not_rewritten' AS diagnostic,count(*) AS records FROM empleados;
SELECT 'encrypted_shadow_candidates_not_master_migration' AS diagnostic,count(*) AS records FROM nom003_salary_protection_candidates;
