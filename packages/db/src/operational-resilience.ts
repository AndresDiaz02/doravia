import type postgres from 'postgres';
export async function installOperationalResilience(sql:ReturnType<typeof postgres>){await sql.begin(async tx=>{await tx.unsafe(`
CREATE TABLE IF NOT EXISTS ops001_job_runs(job text NOT NULL,slot text NOT NULL,state text NOT NULL CHECK(state IN('running','completed','failed','interrupted')),token uuid NOT NULL,started_at timestamptz NOT NULL DEFAULT now(),lease_until timestamptz NOT NULL,finished_at timestamptz,error_code text,PRIMARY KEY(job,slot));
CREATE INDEX IF NOT EXISTS ops001_job_running ON ops001_job_runs(job,lease_until) WHERE state='running';
`);});}
