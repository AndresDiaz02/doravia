import {merchandiseMigrations} from './merchandise.js';
import{aiProviderMigrations}from'./ai-provider-integration.js';
import{commercialLaunchMigrations}from'./commercial-launch.js';
import{electronicPayrollMigrations}from'./electronic-payroll.js';
import{monetizationMigrations}from'./commercial-monetization.js';
import{fiscalProviderMigrations}from'./fiscal-providers.js';
import{stagingRuntimeMigrations}from'./staging-runtime.js';
import{additionalSchemaMigrations}from'./performance.js';
import{payrollSchemaMigrations}from'./payroll.js';
import{payrollPaymentMigrations}from'./payroll-payment.js';
import{payrollClosureMigrations}from'./payroll-closure.js';
const schemaMigrations=[...additionalSchemaMigrations,...payrollSchemaMigrations,...payrollPaymentMigrations,...payrollClosureMigrations,...stagingRuntimeMigrations,...fiscalProviderMigrations,...monetizationMigrations,...electronicPayrollMigrations,...commercialLaunchMigrations,...aiProviderMigrations,...merchandiseMigrations];
import type{Sql}from'postgres';import{readFileSync}from'node:fs';
import{BASE_SHA,BOOTSTRAP_ID,bootstrapChecksum,bootstrap}from'./bootstrap.js';import{hasPublicData,schemaEvidence,sha256}from'./schema-evidence.js';import{installRegistry,applyVersioned,appliedEntry}from'./registry.js';import{assertSchema}from'./drift.js';
const deferred=JSON.parse(readFileSync(new URL('./deferred-transformations.json',import.meta.url),'utf8')) as {id:string;checksum:string}[];
const reference=JSON.parse(readFileSync(new URL('./ops001-schema-reference.json',import.meta.url),'utf8'));
export function validateAdoption(value:any,actualDigest:string){const keys=['version','base_sha','schema_digest','reviewer_id','approval','acknowledge_deferred'];if(!value||Object.keys(value).some(k=>!keys.includes(k))||value.version!==1||value.base_sha!==BASE_SHA||value.schema_digest!==reference.schema_digest||value.schema_digest!==actualDigest||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.reviewer_id??''))||value.approval!=='schema_only_no_data_transforms'||value.acknowledge_deferred!==true)throw Error('HISTORICAL_ADOPTION_EVIDENCE_REQUIRED');return sha256(JSON.stringify(value));}
async function deferredRecords(db:Sql){for(const d of deferred)await db`INSERT INTO doravia_migrations.deferred(id,checksum,reason) VALUES(${d.id},${d.checksum},'Historical business or repair operation requires separately approved evidence; not executed') ON CONFLICT(id) DO NOTHING`;}
/** Verify the latest registered schema, then append new immutable versions. Never alter baseline definitions. */
async function advanceSchema(db:Sql,result:Record<string,unknown>){
 const base=await appliedEntry(db,{id:BOOTSTRAP_ID,checksum:bootstrapChecksum()});if(!base?.schema_digest)throw Error('MIGRATION_BASELINE_REVIEW_REQUIRED');let expected=base.schema_digest;
 for(const m of schemaMigrations){const row=await appliedEntry(db,m);if(row){if(!row.schema_digest)throw Error('SCHEMA_DRIFT_REVIEW_REQUIRED');expected=row.schema_digest;}}
 await assertSchema(db);if((await schemaEvidence(db)).digest!==expected)throw Error('SCHEMA_DRIFT_REVIEW_REQUIRED');let applied=0;
 for(const m of schemaMigrations)if(await applyVersioned(db,m)==='applied')applied++;
 return {...result,schema_migrations_applied:applied};
}
/** Session advisory lock must cover this whole call, including adoption and drift checks. */
export async function migrateDatabase(db:Sql,adoption?:unknown){const descriptor={id:BOOTSTRAP_ID,checksum:bootstrapChecksum(),kind:'initial_bootstrap' as const,captureSchema:true,run:bootstrap};const [exists]=await db`SELECT to_regclass('doravia_migrations.entries') present`;
 if(exists.present){const entry=await appliedEntry(db,descriptor);if(entry){return advanceSchema(db,{outcome:'already_applied',historical_transformations_executed:false});}}
 const populated=await hasPublicData(db);
 if(populated){if(!adoption)throw Error('MIGRATION_BASELINE_REVIEW_REQUIRED');const evidence=await schemaEvidence(db);const hash=validateAdoption(adoption,evidence.digest);await installRegistry(db);await db.begin(async tx=>{await tx`INSERT INTO doravia_migrations.entries(id,checksum,kind,state,evidence_hash,schema_digest) VALUES(${descriptor.id},${descriptor.checksum},'schema_baseline','adopted_structure',${hash},${evidence.digest})`;await deferredRecords(tx as unknown as Sql);});return advanceSchema(db,{outcome:'adopted_structure_only',historical_transformations_executed:false});}
 if(adoption)throw Error('ADOPTION_NOT_APPLICABLE_TO_EMPTY_DATABASE');await installRegistry(db);const outcome=await applyVersioned(db,{...descriptor,run:async tx=>{await bootstrap(tx);await deferredRecords(tx);}});return advanceSchema(db,{outcome,historical_transformations_executed:false,initial_defaults_only:true});
}
