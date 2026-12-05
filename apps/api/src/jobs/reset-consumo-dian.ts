import{blockedCron}from'../ops/jobs.js';
/** Legacy counter has no authoritative period binding. A retry cannot safely reset it.
 * COM002 period accounts remain authoritative and unchanged. */
export async function resetConsumoDian():Promise<void>{throw Error('FISCAL_QUOTA_PERIOD_REVIEW_REQUIRED');}
export function iniciarCronResetConsumoDian(){return blockedCron('legacy_dian_counter');}
