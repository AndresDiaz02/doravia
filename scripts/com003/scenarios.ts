/** Synthetic inputs, NOT supplier rates. Reproduce: pnpm --filter @workspace/api exec tsx ../../scripts/com003/scenarios.ts */
import{writeFileSync}from'node:fs';
import{COMMERCIAL_CATALOG,COST_CATEGORIES,analyzeCommercialScenario}from'../../packages/shared/src/index.js';
const outputs=[];
for(const cycle of ['mensual','anual']as const)for(const utilization of ['low','medium','high']as const){const months=cycle==='anual'?12:1;const amount=({low:100,medium:300,high:700}[utilization]*months).toFixed(2);const costs=Object.fromEntries(COST_CATEGORIES.map(k=>[k,{status:'estimated'as const,amount_cop:amount,evidence:'SYNTHETIC HYPOTHESIS; NOT A SUPPLIER RATE'}]));const input={sku:'semilla',cycle,utilization,indirect_tax_bps:0,costs,fixed_operating_monthly:{status:'estimated'as const,amount_cop:'200000.00',evidence:'SYNTHETIC HYPOTHESIS'},referred:true,elapsed_service_months:0};outputs.push({classification:'HYPOTHETICAL_NOT_COMMERCIAL_EVIDENCE',input,result:analyzeCommercialScenario(input)});}
writeFileSync('/workspace/com-003-evidence/SIMULACIONES.json',JSON.stringify({catalog_version:COMMERCIAL_CATALOG.version,outputs},null,2));
