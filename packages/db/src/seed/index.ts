import {seedCommercialPlans} from "./commercial-plans.js";
import { sql } from "drizzle-orm";
import { db } from "../client.js";
import { plans, plan_features, cuentas_contables } from "../schema/index.js";
import { PLAN_SEEDS } from "./plans.js";
import { PUC_BASE } from "./cuentas_puc.js";
import { seedDemo } from "./demo.js";

async function seed() {
  await seedCommercialPlans();

  console.log("Sembrando PUC base...");
  await db
    .insert(cuentas_contables)
    .values(PUC_BASE.map((c) => ({ ...c, tenant_id: null })))
    .onConflictDoNothing(); // idempotente por código
  console.log(`✓ PUC: ${PUC_BASE.length} cuentas`);

  if (process.env.SEED_DEMO === "true") {
    console.log("Sembrando demo...");
    await seedDemo();
  } else {
    console.log("ℹ️  SEED_DEMO != 'true' — datos de simulación omitidos (seguro en producción).");
  }
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
