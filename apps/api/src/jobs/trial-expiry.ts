import cron from "node-cron";
import { reconcileSubscriptions } from "../services/subscription-lifecycle.service.js";
/** One centralized per-product lifecycle; never toggles administrative activo. */
export function iniciarCronTrialExpiry() {
    cron.schedule("*/5 * * * *", () => { void reconcileSubscriptions().catch(() => console.error("[SUB001] Lifecycle reconciliation failed; next run retries persisted state.")); });
}
