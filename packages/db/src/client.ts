import {connectionOptions} from './connection-options.js';
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema/index.js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

if(process.env.DORAVIA_ENV==='staging'&&!process.env.DATABASE_URL)throw Error('STAGING_DATABASE_CONFIGURATION_REQUIRED');
// Carga .env si DATABASE_URL no está en el entorno
if (!process.env.DATABASE_URL) {
  const roots = [
    resolve(process.cwd(), ".env"),
    resolve(process.cwd(), "../../.env"),
    resolve(process.cwd(), "../../../.env"),
  ];
  for (const p of roots) {
    try {
      const env = readFileSync(p, "utf-8");
      for (const line of env.split("\n")) {
        const m = line.match(/^([^#][^=\s][^=]*)=(.*)/);
        if (m) process.env[m[1].trim()] = m[2].trim();
      }
      break;
    } catch { /* intentar siguiente ruta */ }
  }
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL no está definida");

try{const u=new URL(connectionString);if(!['postgres:','postgresql:'].includes(u.protocol)||!u.hostname)throw Error();}catch{throw Error('INVALID_DATABASE_CONFIGURATION');}

export const queryClient = postgres(connectionString, connectionOptions());
// Independent, coalesced readiness budget: never enqueue probes in a saturated business pool.
const probeClient=postgres(connectionString,{max:1,prepare:false,connect_timeout:2,idle_timeout:10,connection:{application_name:'doravia-readiness',statement_timeout:2000,lock_timeout:500}});
let probing:Promise<boolean>|null=null;
export async function probeDatabase(timeoutMs=2500){
 if(!probing){const query=probeClient`SELECT to_regclass('public.ops001_job_runs') IS NOT NULL AND to_regclass('public.fe001_documents') IS NOT NULL AND to_regclass('public.nom001_runs') IS NOT NULL AS ready`;
 const work=Promise.resolve(query).then(r=>r[0]?.ready===true);probing=work;void work.finally(()=>{if(probing===work)probing=null;}).catch(()=>{});}
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([probing,new Promise<boolean>((_,reject)=>{timer=setTimeout(()=>reject(Error('READINESS_TIMEOUT')),timeoutMs);})]);}finally{if(timer)clearTimeout(timer);}
}
export async function closeDatabase(timeout=5){await Promise.all([queryClient.end({timeout}),probeClient.end({timeout})]);}
export const db = drizzle(queryClient, { schema });

export type DB = typeof db;
