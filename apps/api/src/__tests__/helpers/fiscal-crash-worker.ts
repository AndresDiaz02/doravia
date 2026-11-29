/** Deliberate real process termination, only against explicitly synthetic QA. */
const u = new URL(process.env.DATABASE_URL!);
if (u.hostname !== '127.0.0.1' || !u.pathname.startsWith('/doravia_test_') || process.env.FE001_ALLOW_SYNTHETIC !== 'true')
    throw Error('Synthetic QA only');
const { claimFiscalJob, processFiscalClaim } = await import('../../services/fiscal/worker.js');
const c = await claimFiscalJob('synthetic-crash-worker', process.env.FE001_QA_TENANT);
if (!c)
    process.exit(3);
await processFiscalClaim(c, { afterProviderResult: async () => { process.exit(87); } });
process.exit(4);
