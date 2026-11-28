import { db } from '../client.js';
import { plans, plan_features } from '../schema/index.js';
import { inArray } from 'drizzle-orm';
import { PLAN_SEEDS } from './plans.js';
/** Same insert-only behavior in general/production seeds. Never reprice or rewrite
 * existing rights; a subsequent catalog uses distinct immutable physical rows. */
export async function seedCommercialPlans() {
    return db.transaction(async (tx) => {
        await tx.insert(plans).values(PLAN_SEEDS).onConflictDoNothing({ target: plans.slug });
        const rows = await tx.select().from(plans).where(inArray(plans.slug, PLAN_SEEDS.map(p => p.slug!)));
        for (const plan of rows)
            for (const [feature_key, enabled] of Object.entries(plan.features))
                await tx.insert(plan_features).values({ plan_id: plan.id, feature_key, enabled }).onConflictDoNothing({ target: [plan_features.plan_id, plan_features.feature_key] });
        return rows;
    });
}
