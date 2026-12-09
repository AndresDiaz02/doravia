/** INT002B: structural only; no company, credential, subscription or pricing changes. */
import{sha256}from'./schema-evidence.js';import type{Migration}from'./registry.js';
export const stagingRuntimeSQL=`CREATE SCHEMA IF NOT EXISTS doravia_runtime;
REVOKE ALL ON SCHEMA doravia_runtime FROM PUBLIC;
CREATE TABLE IF NOT EXISTS doravia_runtime.binding(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),instance_id uuid NOT NULL,database_nonce uuid NOT NULL,database_oid oid NOT NULL,app_role text NOT NULL,manifest_hash text NOT NULL CHECK(manifest_hash~'^[a-f0-9]{64}$'),public_key_hash text NOT NULL CHECK(public_key_hash~'^[a-f0-9]{64}$'),seeded boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS doravia_runtime.synthetic_tenants(tenant_id uuid PRIMARY KEY,fixture_kind text NOT NULL CHECK(fixture_kind IN('nova','orbita','satelite','nomina','ai','contador','fundador')));
REVOKE ALL ON ALL TABLES IN SCHEMA doravia_runtime FROM PUBLIC;`;
export const stagingRuntimeMigrations:Migration[]=[{id:'int002b/0006-staging-runtime-binding',kind:'schema',checksum:sha256(stagingRuntimeSQL),captureSchema:true,run:async tx=>{await tx.unsafe(stagingRuntimeSQL);}}];
