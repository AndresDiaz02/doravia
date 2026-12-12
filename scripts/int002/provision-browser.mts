/** Local-only empty synthetic staging fixture, uses INT002B official loader unchanged. */
import{queryClient as db,closeDatabase}from'../../packages/db/src/index.js';
import{loadSyntheticStaging}from'../../apps/api/src/runtime/fixture.js';
try{const u=new URL(process.env.DATABASE_URL!);if(u.hostname!=='127.0.0.1'||u.pathname!=='/doravia_stage_int002b_final')throw Error('EXCLUSIVE_LOCAL_DB_REQUIRED');console.log(JSON.stringify(await loadSyntheticStaging(db,{url:u.toString(),directory:process.env.INT002_PRIVATE_DIR??'/dev/shm/int002-private',origins:{api:'http://127.0.0.1:8997',erp:'http://127.0.0.1:8987',pos:'http://127.0.0.1:8988',landing:'http://127.0.0.1:8989'}})));}finally{await closeDatabase();}
