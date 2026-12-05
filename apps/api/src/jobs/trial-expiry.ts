import {registerOperationalCron} from '../ops/jobs.js';
import cron from "node-cron";
import { reconcileSubscriptions } from "../services/subscription-lifecycle.service.js";
/** One centralized per-product lifecycle; never toggles administrative activo. */
export function iniciarCronTrialExpiry(){return registerOperationalCron("subscriptions","*/5 * * * *",()=>reconcileSubscriptions());}
