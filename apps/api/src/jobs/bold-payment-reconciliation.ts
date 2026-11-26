import cron from "node-cron";
import { reconcileBoldPayments } from "../services/bold-payment-integrity.service.js";

/** Each API replica may schedule this: database leases and row locks are the
 * cross-process authority, not this optional in-process overlap guard.
 * READY/RETRY payments are always locally recoverable without provider I/O.
 */
export function iniciarCronBoldPayments() {
  let running = false;
  cron.schedule("* * * * *", async () => {
    if (running) return;
    running = true;
    try { await reconcileBoldPayments({ poll: process.env.BOLD_PAYMENT_POLLING_ENABLED === "true" }); }
    catch { console.error("[PAY002] Reconciliation failed; persisted queue retained."); }
    finally { running = false; }
  });
}
