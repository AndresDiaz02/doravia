import {createHash} from 'node:crypto';
import type {Sql} from 'postgres';
export function sha256(value:string){return createHash('sha256').update(value).digest('hex');}
// PostgreSQL dump/reparse distributes a text[] cast over varchar literal arrays.
export function canonicalCheck(value:string){return value.replace(/\(\(ARRAY\[((?:'[A-Z_]+'::character varying)(?:, '[A-Z_]+'::character varying)*)\]\)::text\[\]\)/g,(_all,literals:string)=>'(ARRAY['+literals.split(', ').map(x=>'('+x+')::text').join(', ')+'])');}
export async function schemaEvidence(db:Sql){
 const columns=await db`SELECT table_name,column_name,ordinal_position,data_type,udt_name,is_nullable,column_default FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position`;
 const constraints=(await db`SELECT c.relname table_name,k.conname,k.contype,k.convalidated,k.condeferrable,k.condeferred,pg_get_constraintdef(k.oid) definition FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' ORDER BY c.relname,k.conname`).map(r=>({...r,definition:canonicalCheck(String(r.definition))}));
 const indexes=await db`SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY tablename,indexname`;
 const functions=await db`SELECT p.proname,pg_get_function_identity_arguments(p.oid) arguments,pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind IN('f','p') ORDER BY p.proname,pg_get_function_identity_arguments(p.oid)`;
 const triggers=await db`SELECT c.relname table_name,t.tgname,pg_get_triggerdef(t.oid) definition,t.tgenabled FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT t.tgisinternal ORDER BY c.relname,t.tgname`;
 const enums=await db`SELECT t.typname,e.enumlabel,e.enumsortorder FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' ORDER BY t.typname,e.enumsortorder`;
 const sequences=await db`SELECT sequencename,data_type,start_value,min_value,max_value,increment_by,cycle,cache_size FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename`;
 const snapshot={columns,constraints,indexes,functions,triggers,enums,sequences};return {digest:sha256(JSON.stringify(snapshot)),snapshot};
}
export async function hasPublicData(db:Sql){const tables=await db`SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`;for(const {tablename}of tables){const [r]=await db.unsafe('SELECT EXISTS(SELECT 1 FROM public."'+String(tablename).replaceAll('"','""')+'") present');if(r.present)return true;}return false;}
