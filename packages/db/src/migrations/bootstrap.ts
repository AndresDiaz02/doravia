import type {Sql} from 'postgres';
import {readFileSync,readdirSync} from 'node:fs';
import {legacyStructure}from'./legacy-structure.js';import{initialSeeds}from'./initial-seeds.js';import{sha256,hasPublicData}from'./schema-evidence.js';
import{installTenantIntegrity}from'../tenant-integrity.js';import{installBoldPaymentIntegrity}from'../bold-payment-integrity.js';import{installSubscriptionLifecycle}from'../subscription-lifecycle.js';import{installFinancialIntegrity}from'../financial-integrity.js';import{installCommercialCatalog}from'../commercial-catalog.js';import{installAccountingCompletion}from'../accounting-completion.js';import{installFiscalIntegrity}from'../fiscal-integrity.js';import{installAIIntegrity}from'../ai-integrity.js';import{installAIAssistant}from'../ai-assistant.js';import{installFinancialIntelligence}from'../financial-intelligence.js';import{installPayrollIntegrity}from'../payroll-integrity.js';import{installOperationalResilience}from'../operational-resilience.js';
import{assertSchema}from'./drift.js';
export const BOOTSTRAP_ID='ops002/0001-initial-bootstrap';
export const BASE_SHA='67bcee0b7e8e3ced388312f37116a047ff0ac7bc';
export const bootstrapSources=['../../shared/src/commercial-catalog.ts','migrations/bootstrap.ts','migrations/legacy-structure.ts','migrations/initial-seeds.ts','tenant-integrity.ts','bold-payment-integrity.ts','subscription-lifecycle.ts','financial-integrity.ts','commercial-catalog.ts','accounting-completion.ts','fiscal-integrity.ts','ai-integrity.ts','ai-assistant.ts','financial-intelligence.ts','payroll-integrity.ts','operational-resilience.ts'];
export function bootstrapChecksum(){return sha256(JSON.stringify(bootstrapSources.map(file=>[file,sha256(readFileSync(new URL('../'+file,import.meta.url),'utf8'))]).concat([['initial-base.sql',sha256(readFileSync(new URL('../../migrations/0000_ops002_base.sql',import.meta.url),'utf8'))]])));}
async function recordUnit(db:Sql,id:string,kind:string,checksum:string){await db`INSERT INTO doravia_migrations.entries(id,checksum,kind,state,evidence_hash) VALUES(${id},${checksum},${kind},'applied',${sha256('initial_empty_database_at_locked_bootstrap')})`;}
export async function bootstrap(db:Sql){
 // Close the empty-database check/write race; all existing application tables stay locked until commit.
 for(const row of await db`SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`)await db.unsafe('LOCK TABLE public.\"'+String(row.tablename).replaceAll('\"','\"\"')+'\" IN ACCESS EXCLUSIVE MODE');
 if(await hasPublicData(db))throw Error('INITIAL_DATABASE_NOT_EMPTY');
 const [r]=await db`SELECT count(*)::int n FROM pg_tables WHERE schemaname='public'`;if(r.n===0){const base=readFileSync(new URL('../../migrations/0000_ops002_base.sql',import.meta.url),'utf8');await db.unsafe(base);await recordUnit(db,'ops002/schema/0000-base','initial_schema',sha256(base));}
 for(const unit of legacyStructure){await db.unsafe(unit.sql);await recordUnit(db,'ops002/schema/'+unit.id,'schema',sha256(unit.sql));}
 for(const unit of initialSeeds){await db.unsafe(unit.sql);await recordUnit(db,'ops002/initial-default/'+unit.id,'initial_default',sha256(unit.sql));}
 for(const installer of[installTenantIntegrity,installBoldPaymentIntegrity,installSubscriptionLifecycle,installFinancialIntegrity,installCommercialCatalog,installAccountingCompletion,installFiscalIntegrity,installAIIntegrity,installAIAssistant,installFinancialIntelligence,installPayrollIntegrity,installOperationalResilience]){await installer(db);await recordUnit(db,'ops002/initial-installer/'+installer.name.toLowerCase(),'initial_installer',sha256(bootstrapSources.map(file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')).join('\n')));}
 await assertSchema(db);
}
