import{COMMERCIAL_CATALOG,commercialPrice,type CommercialOffer,type CommercialPackage}from'./commercial-catalog.js';
/** COM004 appends a candidate; COM002 remains the immutable contract default. */
export const LAUNCH_CATALOG_VERSION='com004-2026-12-12-v1';
const launch=JSON.parse(JSON.stringify(COMMERCIAL_CATALOG));
launch.version=LAUNCH_CATALOG_VERSION;launch.lifecycle='candidate';launch.effective_from='2026-12-12';launch.approved_at=null;launch.active=false;
const launchPrices:Record<string,number>={origen_120:34900,origen_300:54900,punto:29900,nomina_raiz:24900,nomina_brote:44900,nomina_plus:79900,nomina_pro:129900};
for(const p of launch.offers){if(launchPrices[p.sku]!==undefined){p.monthly_cop=launchPrices[p.sku];p.annual_cop=p.monthly_cop*10;}p.catalog_state='candidate';}
for(const p of launch.packages){if(p.name==='Comercio')p.monthly_cop=84900;if(p.name==='Doravia 360')p.monthly_cop=229900;p.annual_cop=p.monthly_cop*10;p.catalog_state='candidate';}
for(const p of launch.offers){if(p.product==='origen'){p.historical_annual_documents=p.limits.max_facturas_ano;p.limits.max_facturas_ano=null;}if(p.product==='nomina')p.required_original_documents_annual=p.limits.max_empleados*12;for(const terms of Object.values(p.fiscal) as any[]){if(terms&&typeof terms==='object'){terms.historical_candidate=terms.candidate??terms.limit??null;terms.candidate=null;terms.limit=null;terms.recalculation_required=true;}}}
launch.document_policy.pooling_candidate_prepared=true;launch.basic_implementation={included_candidate:true,cost_status:'unknown'};
launch.accountant_policy.free_users_per_company=1;launch.accountant_policy.commission_confirmation_pending=true;
launch.free_company_cap=null;launch.free_signup_enabled=false;launch.free_documents_annual_candidate=10;
launch.read_only_after_expiry={candidate_days:30,start_anchor:null,enabled:false,no_automatic_deletion:true};
launch.ai_provider_candidates={principal:'OpenAI',visual:'Gemini',complex:'Claude',alternatives:['DeepSeek','Mistral'],enabled:false,definitive_credits:null};
launch.addons=[{sku:'user_additional',name:'Usuario adicional',monthly_cop:9900,kind:'recurring'},{sku:'warehouse_additional',name:'Bodega adicional',monthly_cop:7900,kind:'recurring'},{sku:'pos_register_additional',name:'Caja POS adicional',monthly_cop:14900,kind:'recurring'},{sku:'employee_additional',name:'Empleado adicional',monthly_cop:1990,kind:'recurring'},{sku:'training_hour',name:'Capacitación por hora',price_cop:49900,kind:'service'},{sku:'custom_migration',name:'Migración personalizada desde',price_cop:99900,kind:'service'},{sku:'fiscal_topup',name:'Recarga fiscal',price_cop:null,kind:'consumable'},{sku:'ai_topup',name:'Recarga IA',price_cop:null,kind:'consumable'},{sku:'custom_implementation',name:'Implementación personalizada',price_cop:null,kind:'service'},{sku:'extra_support',name:'Soporte adicional',price_cop:null,kind:'service'}].map(a=>({...a,state:'candidate',enabled:false,cost_status:'unknown'}));
function freezeCatalog<T>(o:T):T{if(o&&typeof o==='object'){for(const v of Object.values(o as any))freezeCatalog(v);Object.freeze(o);}return o;}
export const LAUNCH_CATALOG=freezeCatalog(launch) as typeof launch;
export function commercialCatalog(version:string=COMMERCIAL_CATALOG.version){if(version===COMMERCIAL_CATALOG.version)return COMMERCIAL_CATALOG;if(version===LAUNCH_CATALOG_VERSION)return LAUNCH_CATALOG;throw Error('CATALOG_VERSION_UNKNOWN');}
export const catalogHistory=()=>[{version:COMMERCIAL_CATALOG.version,state:'candidate',effective_from:'2026-11-27',historical_contracts_preserved:true},{version:LAUNCH_CATALOG_VERSION,state:'candidate',effective_from:'2026-12-12',approved:false,active:false}];

export function catalogOffer(sku:string,version:string=COMMERCIAL_CATALOG.version){return commercialCatalog(version).offers.find((p:CommercialOffer)=>p.sku===sku) as CommercialOffer|undefined;}
export function catalogPackage(sku:string,version:string=COMMERCIAL_CATALOG.version){return commercialCatalog(version).packages.find((p:CommercialPackage)=>p.sku===sku) as CommercialPackage|undefined;}
export function catalogPrice(sku:string,cycle:string,version:string=COMMERCIAL_CATALOG.version){if(version===COMMERCIAL_CATALOG.version)return commercialPrice(sku,cycle);const p=catalogOffer(sku,version)??catalogPackage(sku,version);if(!p)throw Error('SKU_UNKNOWN');if(!['mensual','anual'].includes(cycle))throw Error('CYCLE_NOT_APPROVED');return cycle==='mensual'?p.monthly_cop:p.annual_cop;}
