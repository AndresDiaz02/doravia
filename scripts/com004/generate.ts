import{writeFileSync}from'node:fs';import{LAUNCH_CATALOG,LAUNCH_CATALOG_VERSION,COMMERCIAL_CATALOG,launchMatrix,launchScenario,PLEMSI_PREPAID_2026}from'../../packages/shared/src/index.js';
const out='/workspace/com-004-evidence';
writeFileSync('/workspace/doravia-audit/apps/landing/assets/commercial-launch.js','/* Generated from the versioned shared catalog; never edit prices here. */\nwindow.DORAVIA_LAUNCH_CATALOG = '+JSON.stringify(LAUNCH_CATALOG)+';\n');
const rows=launchMatrix();writeFileSync(out+'/RENTABILIDAD.json',JSON.stringify(rows,null,2));
writeFileSync(out+'/CATALOGO.json',JSON.stringify(LAUNCH_CATALOG,null,2));
writeFileSync(out+'/PRECIOS-HISTORICOS-CANDIDATOS.json',JSON.stringify(LAUNCH_CATALOG.offers.map((p:any)=>({sku:p.sku,historical_monthly:COMMERCIAL_CATALOG.offers.find(x=>x.sku===p.sku)?.monthly_cop,candidate_monthly:p.monthly_cop,candidate_annual:p.annual_cop,limits:p.limits,features:p.features,availability:p.availability})),null,2));
const tariff=PLEMSI_PREPAID_2026.flatMap(t=>LAUNCH_CATALOG.offers.filter((p:any)=>p.sku!=='origen').map((p:any)=>({...launchScenario({sku:p.sku,cycle:'anual',tax_mode:'included',fiscal_unit_cop:String(t.unit_cop)}),historical_pack_documents:t.documents,historical_unit_cop:t.unit_cop,historical_cash_commitment_cop:t.documents*t.unit_cop})));
writeFileSync(out+'/CUPOS-POR-TARIFA.json',JSON.stringify(tariff,null,2));
writeFileSync(out+'/PROYECCIONES.json',JSON.stringify(['included','additional','none','unknown'].flatMap(tax_mode=>['mensual','anual'].flatMap(cycle=>[false,true].map(commission=>launchScenario({sku:'raiz',cycle,tax_mode,commission}as any)))),null,2));
