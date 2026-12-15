/** Local synthetic runtime/browser proof; no remote requests, no credentials in evidence. */
import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import {spawn}from'node:child_process';import{chromium}from'playwright';
const root=process.cwd(),out=process.env.INT002_OUTPUT??'/workspace/int-002-evidence/isolated',privateDir=process.env.INT002_PRIVATE_DIR??'/dev/shm/int002-private';const env=JSON.parse(fs.readFileSync(privateDir+'/runtime-env.json'));const users=JSON.parse(fs.readFileSync(privateDir+'/synthetic-users.json'));const children=[],servers=[];let browser;
const results={synthetic:true,API_intercepted:false,external_requests_blocked:0,checks:[],screenshots:[]};function check(name,ok){results.checks.push({name,passed:!!ok});if(!ok)throw Error(name);}
const apiLog=fs.openSync(out+'/stage-api-final.log','a');const child=spawn(process.execPath,['--import',root+'/apps/api/node_modules/tsx/dist/loader.mjs',root+'/apps/api/src/cli/staging-start.ts'],{cwd:root+'/apps/api',env:{...env,PATH:process.env.PATH,PORT:'8997'},stdio:['ignore',apiLog,apiLog]});children.push(child);
function serve(port,dir){const s=http.createServer((req,res)=>{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let p=path.resolve(dir,'.'+pathname);if(!p.startsWith(dir+'/')&&p!==dir){res.writeHead(403);return res.end();}if(!fs.existsSync(p)||fs.statSync(p).isDirectory())p=dir+'/index.html';res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.svg')?'image/svg+xml':p.endsWith('.png')?'image/png':'text/html');fs.createReadStream(p).pipe(res)});s.listen(port,'127.0.0.1');servers.push(s);}
try{for(let i=0;i<600;i++){try{if((await fetch('http://127.0.0.1:8997/health')).ok)break}catch{}await new Promise(r=>setTimeout(r,100));}
let r=await fetch('http://127.0.0.1:8997/api/runtime/status',{headers:{Origin:env.APP_URL}});const status=await r.json();check('boot_NODE_ENV_production_with_verified_staging',r.ok&&status.simulated&&status.fiscal_authorized===false&&status.workers.length===0);check('explicit_CORS',r.headers.get('access-control-allow-origin')===env.APP_URL);r=await fetch('http://127.0.0.1:8997/api/runtime/status',{headers:{Origin:'https://app.doraviasoft.com'}});check('production_origin_rejected',!r.ok&&!r.headers.get('access-control-allow-origin'));
for(const route of ['/api/pagos/checkout','/api/pagos/webhook','/api/auth/register','/api/propuestas']){r=await fetch('http://127.0.0.1:8997'+route,{method:'POST',headers:{'content-type':'application/json'},body:'{}'});check('blocked_'+route,r.status===503)}
for(const kind of ['orbita','satelite','contador']){const u=users.users.find(x=>x.kind===kind);r=await fetch('http://127.0.0.1:8997/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:u.email,password:users.password})});const body=await r.json();if(kind==='orbita'&&body.accessToken){const other=users.users.find(x=>x.kind==='satelite');const own=await fetch('http://127.0.0.1:8997/api/clientes/'+u.client_id,{headers:{Authorization:'Bearer '+body.accessToken}});check('own_client_access',own.ok);const crossed=await fetch('http://127.0.0.1:8997/api/clientes/'+other.client_id,{headers:{Authorization:'Bearer '+body.accessToken}});check('cross_tenant_client_denied',[403,404].includes(crossed.status));}
check('legitimate_login_'+kind,r.ok&&(body.accessToken||body.requiresEmpresaSelect));if(kind==='contador')check('legitimate_multiempresa_selection',body.requiresEmpresaSelect&&body.empresas.length>=3);}
serve(8987,root+'/apps/web/dist');serve(8988,root+'/apps/pos/dist');serve(8989,out+'/landing-staging');browser=await chromium.launch({executablePath:process.env.INT002_BROWSER??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});fs.mkdirSync(out+'/screenshots',{recursive:true});
for(const app of ['web','pos','nomina'])for(const width of [1280,820,390]){const context=await browser.newContext({viewport:{width,height:900}});await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname==='127.0.0.1'&&['8997','8987','8988','8989'].includes(u.port))return route.continue();results.external_requests_blocked++;return route.abort()});const page=await context.newPage();await page.goto('http://127.0.0.1:'+(app==='pos'?8988:8987)+'/login');await page.getByRole('status').filter({hasText:'STAGING'}).waitFor();check(app+'_'+width+'_staging_banner',true);const u=users.users.find(x=>x.kind===(app==='web'?'orbita':app==='pos'?'satelite':'nomina'));await page.locator('input[type=email],#pos-login-identifier').first().fill(u.email);await page.locator('input[type=password]').fill(users.password);await page.locator('button[type=submit]').click();
const origin = new URL(page.url()).origin;
if (app === 'pos') {
  // POS changes the active view in place, without a router.
  await page.getByRole('button', {name:/Caja sintética|^Fiscal$/}).first().waitFor();
} else await page.waitForURL(url => url.origin === origin && !/^\/login(?:\/|$)/.test(url.pathname));
await page.locator('input[type=password]').waitFor({state:'hidden'});
check(app+'_'+width+'_login_navigates', true);

async function checkViewport(label) {
  const overflow = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.documentElement.scrollWidth - document.documentElement.clientWidth;
  });
  check(label+'_'+width+'_viewport', overflow <= 1);
}

const payroll = '/nomina/periodos';
if (app !== 'pos') {
  const response = page.waitForResponse(r => new URL(r.url()).pathname === '/api'+payroll && r.request().method() === 'GET');
  await page.goto(origin + payroll);
  const enabled = app === 'nomina';
  check(app+'_'+width+'_payroll_access', (await response).status() === (enabled ? 200 : 403));
  const marker = enabled ? page.locator('h1').filter({hasText:'Períodos de nómina'})
                         : page.getByText('Tu empresa no tiene nómina electrónica activa.', {exact:true});
  await marker.waitFor();
  if (!enabled) check(app+'_'+width+'_payroll_actions_hidden', (await page.getByRole('button',{name:'Calcular borrador sintético'}).count())===0);
  await checkViewport(app+'_payroll');
  if (enabled) {
    // Optional QA-002 fault injection stays separate from the unmodified API run.
    if (width === 390 && process.env.QA002_PAYROLL_FAULT === 'true') {
      results.API_intercepted = true;
      await page.route(origin.replace(':8987', ':8997')+'/api'+payroll,
        route => route.abort('connectionfailed'), {times:1});
      await page.reload();
      await page.getByRole('alert').filter({hasText:'No se pudieron cargar los períodos'}).waitFor();
      check('payroll_failure_blocks_creation', !(await page.locator('a[href="/nomina/periodos/nuevo"]').count()));
      await page.getByRole('button',{name:'Reintentar',exact:true}).click();
      await marker.waitFor();
  if (!enabled) check(app+'_'+width+'_payroll_actions_hidden', (await page.getByRole('button',{name:'Calcular borrador sintético'}).count())===0);
      check('payroll_retry_recovers', true);
    }
    await context.close();
    continue;
  }
}
if(app==='web'){
  if (width === 390 && process.env.QA002_SETUP_FAULT === 'true') {
    results.API_intercepted = true;
    await page.goto(origin + '/onboarding');
    await page.getByRole('button',{name:'Completar después'}).click();
    await page.getByRole('button',{name:'Configurar después'}).click();
    await page.getByRole('button',{name:'Agregar después'}).click();
    await checkViewport('onboarding');
    await page.route('http://127.0.0.1:8997/api/empresa/onboarding',
      route => route.abort('connectionfailed'), {times:1});
    const finish = page.getByRole('button',{name:/Ir al dashboard/});
    await finish.click();
    await page.getByRole('alert').filter({hasText:'No se pudo conectar'}).waitFor();
    check('setup_failure_preserves_step', await finish.isEnabled());
    await finish.click();
    await page.waitForURL(origin+'/dashboard');
    check('setup_retry_navigates', true);
  }
  for (const [route, title] of [
    ['/inventario', 'Inventario'],
    ['/facturas', 'Facturas'],
    ['/contabilidad', 'Contabilidad'],

  ]) {
    await page.goto(origin + route);
    await page.locator('h1').filter({hasText:title}).waitFor({timeout:8000});
    check(route+'_'+width+'_navigation', new URL(page.url()).pathname === route);
    await checkViewport(route);
  }
  await page.goto('http://127.0.0.1:8987/mi-plan');await page.getByRole('heading',{name:'Administrar suscripción — revisión comercial'}).waitFor();await page.getByRole('button',{name:'Registrar solicitud sin modificar vigencia'}).click();await page.getByRole('status').filter({hasText:'Solicitud registrada para revisión'}).waitFor();check('subscription_review_without_change_'+width,true);await page.getByRole('button',{name:'Preparar cotización sin contratar',exact:true}).click();await page.getByText('Cotización registrada:',{exact:false}).waitFor();check('server_candidate_quote_'+width,true);await page.goto('http://127.0.0.1:8987/planes?plan=semilla');await page.getByRole('heading',{name:'Catálogo Doravia',exact:true}).waitFor();check('catalog_visible_'+width,true);await page.goto('http://127.0.0.1:8987/fiscal');await page.getByText('Preparación con Plemsi y pasos pendientes',{exact:true}).waitFor();await page.getByText('Preparación con Plemsi y pasos pendientes',{exact:true}).click();check('plemsi_readiness_'+width,await page.getByText('Mandato y firma:',{exact:false}).isVisible());}else{const caja=page.getByRole('button').filter({hasText:'Caja sintética'});if(await caja.count()){await caja.first().click();const abrir=page.getByRole('button',{name:'Abrir turno',exact:true});if(await abrir.count())await abrir.click();}const fiscal=page.getByRole('button',{name:'Fiscal',exact:true});await fiscal.waitFor();await page.waitForTimeout(800);const skip=page.getByRole('button',{name:'Saltar tutorial',exact:true});if(await skip.isVisible())await skip.click();await page.waitForTimeout(300);await fiscal.click();await page.getByRole('heading',{name:'Seguimiento fiscal POS'}).waitFor();await page.getByText('Proveedores fiscales y disponibilidad',{exact:true}).click();check('pos_fiscal_provider_catalog_'+width,await page.getByText('dataico: contrato y habilitación pendientes',{exact:true}).isVisible()); } await checkViewport(app+'_fiscal'); const name=app+'-'+width+'.png';await page.screenshot({path:out+'/screenshots/'+name,fullPage:true});results.screenshots.push(name);await context.close();}
const founderContext=await browser.newContext({viewport:{width:1280,height:900}});const founderPage=await founderContext.newPage();await founderPage.goto('http://127.0.0.1:8987/login');await founderPage.locator('input[type=email]').fill(users.users.find(u=>u.kind==='fundador').email);await founderPage.locator('input[type=password]').fill(users.password);await founderPage.locator('button[type=submit]').click();await founderPage.waitForTimeout(1200);await founderPage.goto('http://127.0.0.1:8987/fundador/admin');const pin=founderPage.locator('input[inputmode=numeric]');await founderPage.waitForTimeout(800);if(await pin.count()){await pin.fill(env.FUNDADOR_PIN);await founderPage.locator('button[type=submit]').click();}await founderPage.getByRole('heading',{name:'Monetización y sostenibilidad'}).waitFor();await founderPage.getByRole('button',{name:'Calcular escenario',exact:true}).click();await founderPage.getByText('HIPÓTESIS 500 empresas:',{exact:false}).waitFor();check('founder_scenarios_with_unknown_costs',true);await founderPage.getByRole('button',{name:'Evaluar lanzamiento sin activar',exact:true}).click();await founderPage.getByText('HIPÓTESIS 75 clientes:',{exact:false}).waitFor();check('launch_unknown_costs_not_zero',await founderPage.getByText('Margen estimado completo: Desconocido',{exact:false}).isVisible());await founderPage.getByRole('heading',{name:'Proveedores y economía de Doravia AI',exact:true}).waitFor();await founderPage.getByRole('button',{name:'Actualizar proveedores IA',exact:true}).click();await founderPage.getByText('openai: contrato HTTP local preparado · validación externa pendiente.',{exact:true}).waitFor();check('provider_registry_local_not_external_acceptance',true);await founderPage.screenshot({path:out+'/screenshots/founder-scenario.png',fullPage:true});await founderContext.close();
const context=await browser.newContext();const page=await context.newPage();await page.goto('http://127.0.0.1:8989');await page.selectOption('#cycle','mensual');check('candidate_landing_price',await page.getByText('$29.900 / mes',{exact:true}).isVisible());check('candidate_landing_version',await page.getByText('Versión com004-2026-12-12-v1',{exact:true}).isVisible());check('landing_synthetic_banner',await page.getByRole('status').filter({hasText:'STAGING'}).isVisible());await page.screenshot({path:out+'/screenshots/landing.png',fullPage:false});await context.close();
}catch(e){results.failure=e.message;process.exitCode=1}finally{if(browser)await browser.close();for(const c of children)c.kill('SIGTERM');for(const s of servers)s.close();fs.writeFileSync(out+'/browser-runtime.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));}
