import { sql } from 'drizzle-orm';
import { authorizeAI, assertAIContextStamp } from './authorization.js';
import type { Product } from '../subscription-lifecycle.service.js';
import type { AITask } from './contracts.js';
import { uuid } from './assistant-contracts.js';
export async function ownedAIConversation(tx:any,tenant:string,actor:string,id:string,write=false){
 uuid(id);const [c]=await tx.execute(sql`SELECT c.*,p.state AS profile_state FROM ai001_conversations c LEFT JOIN ai002_profiles p ON p.tenant_id=c.tenant_id AND p.conversation_id=c.id WHERE c.tenant_id=${tenant}::uuid AND c.user_id=${actor}::uuid AND c.id=${id}::uuid AND c.expires_at>clock_timestamp() FOR SHARE OF c`);
 if(!c)throw Error('AI_CONVERSATION_NOT_OWNED');if(write&&c.profile_state==='archived')throw Error('AI_CONVERSATION_ARCHIVED');
 const a=await authorizeAI(tx,tenant,actor,c.product as Product,'conversation');
 const stamps=await tx.execute(sql`SELECT DISTINCT task,auth_stamp FROM ai001_operations WHERE tenant_id=${tenant}::uuid AND user_id=${actor}::uuid AND conversation_id=${id}::uuid LIMIT 101`);
 if(stamps.length>100)throw Error('AI_CONTEXT_REVIEW_REQUIRED');
 for(const o of stamps){const auth=o.task==='conversation'?a:await authorizeAI(tx,tenant,actor,c.product as Product,o.task as AITask);assertAIContextStamp(o.auth_stamp,auth);}
 return {conversation:c,authority:a};
}
