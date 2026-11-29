import { requireSyntheticAI } from '../../services/ai/registry.js';
requireSyntheticAI();
const { processAI } = await import('../../services/ai/worker.js');
await processAI(process.argv[2], process.argv[3], { afterProviderResult: async () => { process.exit(88); } });
process.exit(1);
