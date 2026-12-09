/** Explicit synthetic operator command; never executed automatically by API or migration. */
import{loadSyntheticStaging}from'../runtime/fixture.js';import{readProvisioningPermit}from'../runtime/provisioning.js';
const args=process.argv.slice(2);let directory:string,authorization:{file:string;trustedPublicKeyFile:string}|undefined;let origins={api:'http://127.0.0.1:8997',erp:'http://127.0.0.1:8987',pos:'http://127.0.0.1:8988',landing:'http://127.0.0.1:8989'};
if(args.length===2&&args[0]==='--local-directory')directory=args[1];
else if(args.length===6&&args[0]==='--approved-authorization'&&args[2]==='--trusted-public-key'&&args[4]==='--private-directory'){authorization={file:args[1],trustedPublicKeyFile:args[3]};directory=args[5];origins=readProvisioningPermit(authorization.file,authorization.trustedPublicKeyFile).origins;}
else throw Error('STAGING_EXPLICIT_OPERATOR_COMMAND_REQUIRED');
if(!process.env.DATABASE_URL)throw Error('STAGING_OPERATOR_DATABASE_REQUIRED');
const{queryClient}=await import('@workspace/db');
try{const result=await loadSyntheticStaging(queryClient,{url:process.env.DATABASE_URL,directory,origins,authorization});console.log(JSON.stringify(result));}catch(e){const error=e as any;console.error(JSON.stringify({code:/^STAGING_/.test(error.message??'')?error.message:'STAGING_FIXTURE_FAILED_REVIEW_REQUIRED',database_code:error.code,constraint:error.constraint_name,table:error.table_name,secrets_omitted:true}));process.exitCode=1;}finally{await queryClient.end();}
