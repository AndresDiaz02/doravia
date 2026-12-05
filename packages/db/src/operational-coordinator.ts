import postgres from 'postgres';
export function createJobCoordinator(){return postgres(process.env.DATABASE_COORDINATION_URL??process.env.DATABASE_URL!,{max:2,prepare:false,connect_timeout:3,idle_timeout:30,max_lifetime:0,connection:{application_name:'doravia-job-coordination',statement_timeout:5000}});}
