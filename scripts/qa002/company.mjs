// Run only inside the isolated QA namespace, against a disposable migrated DB and local test API.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {chromium} from 'playwright';
import {createRequire} from 'node:module';
const postgres=createRequire(new URL('../../packages/db/package.json',import.meta.url))('postgres');

const url = new URL(process.env.DATABASE_URL);
assert.equal(process.env.NODE_ENV,'test');
assert.equal(url.hostname,'127.0.0.1');
assert.match(url.pathname,/^\/doravia_test_[a-z0-9_]+$/);
assert.equal(url.search,'');
assert.deepEqual(Object.keys(os.networkInterfaces()),['lo']);
const db = postgres(url.href,{max:1});
const api = 'http://127.0.0.1:8997', erp = 'http://127.0.0.1:8987', pos = 'http://127.0.0.1:8988';
const servers=[];
function serve(port,app) {
  const root=path.resolve('apps',app,'dist');
  const server=http.createServer((req,res)=>{
    let file=path.resolve(root,'.'+new URL(req.url,erp).pathname);
    if (!file.startsWith(root+'/') || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file=root+'/index.html';
    res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');
    fs.createReadStream(file).pipe(res);
  });
  server.listen(port,'127.0.0.1');
  servers.push(server);
}
const browser=await chromium.launch({executablePath:process.env.INT002_BROWSER??'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:1440,height:960}});
page.setDefaultTimeout(8500);
await page.route('**/*',r=>[api,erp,pos].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
page.on('response',r=>{if(r.status()>=400)console.log(r.status(),new URL(r.url()).pathname)});
const click=name=>page.getByRole('button',{name,exact:true}).first().click();
const goto=route=>page.goto(erp+route);
const step=name=>console.log('OK',name);
async function submit(name,route,method='POST') {
  const [response]=await Promise.all([
    page.waitForResponse(r=>r.request().method()===method && new URL(r.url()).pathname===route),
    click(name),
  ]);
  if(!response.ok()) console.log((await response.json()).error);
  assert.ok(response.ok(),route+' '+response.status());
  return response.json();
}
async function choose(name,value){
  const box=page.getByRole('combobox',{name,exact:true});
  await box.fill(value);
  await page.getByRole('option').filter({hasText:value}).first().click();
}
const tag=randomUUID().slice(0,12), email=tag+'@example.invalid', password=randomUUID()+'Qa1!';
async function login(origin){
  await page.goto(origin+'/login');
  await page.locator('input[type=email],#pos-login-identifier').first().fill(email);
  await page.locator('input[type=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('input[type=password]').waitFor({state:'hidden'});
}
try {
  assert.equal((await db`SELECT id FROM tenants LIMIT 1`).length,0,'Fresh database required');
  serve(8987,'web');serve(8988,'pos');
  await goto('/registro?plan=semilla');
  await page.getByText('Contratación bloqueada hasta completar validaciones.').waitFor();
  await page.getByRole('combobox').selectOption('mensual');
  await page.locator('aside').getByText(/Precio autorizado/).waitFor();
  const signup=plan_slug=>fetch(api+'/api/auth/register-trial',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({plan_slug,email,password,tenant_nombre:'QA local',nit:tag,usuario_nombre:'Administrador QA'})});
  assert.equal((await signup('semilla')).status,409);
  step('catalog and commercial restriction');
  // Reuse the SUB001 synthetic plan. This does not activate the selected commercial SKU.
  await db`INSERT INTO plans(slug,nombre,product,accounting_level,precio_anual_cop,features)
    VALUES(${tag},'QA ERP','erp',4,1200,'{"inventario":true,"cotizaciones":true,"gastos":true,"contabilidad":true,"conciliacion_bancaria":true}')`;
  const registered=await signup(tag);
  assert.equal(registered.status,201);
  const {tenant,accessToken}=await registered.json(), id=tenant.id;
  const [subscription]=await db`SELECT status FROM product_subscriptions WHERE tenant_id=${id} AND product='erp'`;
  assert.equal(subscription.status,'trial');
  step('synthetic trial via local API');
  await login(erp);
  await goto('/onboarding');
  await page.getByPlaceholder('Bogotá',{exact:true}).fill('Bogotá');
  await click(/Guardar y continuar/);
  await click('Configurar después');
  await page.getByPlaceholder('Ej: Camiseta básica').fill('Producto físico QA');
  await page.getByPlaceholder('CAMP001').fill('QA1');
  await page.getByPlaceholder('50000').fill('500');
  await page.locator('select:has(option[value="19"])').selectOption('0');
  const product=await submit(/Crear y continuar/,'/api/productos');
  await click(/Ir al dashboard/);
  await page.waitForURL(erp+'/dashboard');
  const [company]=await db`SELECT ciudad,onboarding_completado FROM tenants WHERE id=${id}`;
  assert.equal(company.ciudad,'Bogotá');assert.ok(company.onboarding_completado);
  step('login, setup and product');
  const accounts={};
  for (const [codigo,tipo,naturaleza] of [
    ['1435','activo','debito'],['6135','costo','debito'],['2205','pasivo','credito'],
    ['5195','gasto','debito'],['1105','activo','debito'],['1305','activo','debito'],
    ['4135','ingreso','credito'],['2408','pasivo','credito'],['2410','pasivo','credito'],['1110','activo','debito'],
  ]) {
    const [account]=await db`INSERT INTO cuentas_contables(tenant_id,codigo,nombre,tipo,naturaleza,nivel)
      VALUES(${id},${codigo},${codigo},${tipo},${naturaleza},4) RETURNING id`;
    accounts[codigo]=account.id;
  }
  await goto('/proveedores');
  await click('Nuevo proveedor');
  await page.locator('#prov_nombre').fill('Proveedor local QA');
  await page.locator('#prov_nit').fill('900123456');
  const vendor=await submit('Crear proveedor','/api/gastos/proveedores');
  await goto('/gastos');
  await click(/Nuevo gasto|Registrar gasto/);
  await choose('Proveedor del gasto','Proveedor local QA');
  await page.fill('#desc','Servicio local QA');
  await page.fill('#monto','25000');
  const expense=await submit('Guardar gasto','/api/gastos');
  assert.equal(expense.proveedor_id,vendor.id);
  await submit('Aprobar','/api/gastos/'+expense.id,'PATCH');
  await click('Cuentas por pagar (1)');
  await submit('Registrar pago por banco','/api/gastos/'+expense.id+'/pagar','PATCH');
  await page.getByText('No hay cuentas por pagar pendientes.').waitFor();
  const lines=await db`SELECT c.codigo,sum(l.debito-l.credito) AS saldo
    FROM lineas_asiento l JOIN cuentas_contables c ON c.id=l.cuenta_id
    JOIN asientos_contables a ON a.id=l.asiento_id
    WHERE a.tenant_id=${id} AND a.referencia_id=${expense.id} GROUP BY c.codigo`;
  assert.deepEqual(Object.fromEntries(lines.map(l=>[l.codigo,Number(l.saldo)])),{'5195':25000,'2205':0,'1110':-25000});
  await goto('/proveedores/'+vendor.id);
  await page.getByText('Gastos aprobados con asiento y sin pago registrado').waitFor();
  step('supplier, approval, payable and bank journal');
  await goto('/clientes');
  await click(/Nuevo cliente/);
  await page.getByLabel('Número de documento',{exact:true}).fill('1234567');
  await page.getByLabel('Nombre completo',{exact:true}).fill('Cliente local QA');
  const client=await submit('Guardar','/api/clientes');
  await goto('/cotizaciones');
  await click(/Nueva cotización|Crear primera cotización/);
  await choose('Cliente de la cotización','Cliente local QA');
  await choose('Producto del ítem 1','Producto físico QA');
  await page.getByPlaceholder('Cant',{exact:true}).fill('1');
  await page.getByPlaceholder('IVA%',{exact:true}).fill('0');
  const quote=await submit('Crear cotización','/api/cotizaciones');
  assert.equal(quote.cliente_id,client.id);
  assert.equal(Number(quote.total),500);
  step('customer and quotation');
  // The existing valuation opening is API-only. Never invent a supplier payment for an inventory receipt.
  const post=async(route,body)=>{
    const r=await fetch(api+'/api/'+route,{method:'POST',headers:{
      Authorization:'Bearer '+accessToken,'Content-Type':'application/json','Idempotency-Key':randomUUID(),
    },body:JSON.stringify(body)});
    const data=await r.json();
    assert.equal(r.status,201,route+' '+(data.error??''));
    return data;
  };
  const today=new Date().toISOString().slice(0,10);
  const bank=await post('conciliacion/cuentas',{nombre:'Banco QA',banco:'Sintético',cuenta_contable_id:accounts[1110]});
  const reconciliation=await post('conciliacion',{cuenta_bancaria_id:bank.id,fecha_desde:today,fecha_hasta:today,
    saldo_inicial_banco:0,saldo_final_banco:-25000});
  const movement=await post('conciliacion/'+reconciliation.id+'/movimientos',{fecha:today,descripcion:'Servicio local QA',monto:-25000});
  await goto('/conciliacion-bancaria');
  await page.getByText('Ver conciliaciones →').click();
  await page.getByText('En proceso',{exact:true}).click();
  await click(/Sugerencias de match/);
  await submit('Confirmar','/api/conciliacion/'+reconciliation.id+'/match');
  const [matched]=await db`SELECT a.referencia_id FROM lineas_asiento l JOIN asientos_contables a ON a.id=l.asiento_id
    WHERE a.tenant_id=${id} AND l.movimiento_banco_id=${movement.id}`;
  assert.equal(matched.referencia_id,expense.id);
  page.once('dialog',dialog=>dialog.accept());
  await submit('Cerrar conciliación','/api/conciliacion/'+reconciliation.id+'/cerrar','PATCH');
  step('matched synthetic bank statement to payment and closed reconciliation');
  const warehouse=await post('bodegas',{nombre:'Central QA'});
  await db`INSERT INTO fin002_policies(tenant_id,stock_account_id,cogs_account_id,purchase_account_id,adjustment_account_id)
    VALUES(${id},${accounts[1435]},${accounts[6135]},${accounts[2205]},${accounts[5195]})`;
  await post('inventario/valoracion/apertura',{product_id:product.id,warehouse_id:warehouse.id,quantity:'0',value_cop:'0',
    date:new Date().toISOString().slice(0,10),evidence:'QA-002 synthetic zero opening'});
  await post('inventario/recibir-lote',{bodega_id:warehouse.id,crear_gasto:false,
    items:[{producto_id:product.id,cantidad:10,precio_costo:300}]});
  await goto('/inventario');
  await page.getByText('Producto físico QA',{exact:true}).first().waitFor();
  step('candidate opening, receipt via API and ERP inventory');
  const [plan]=await db`INSERT INTO plans(slug,nombre,product,accounting_level,precio_anual_cop,features)
    VALUES(${tag+'-pos'},'QA POS','pos',4,1200,'{"pos":true}') RETURNING id`;
  await db`INSERT INTO product_subscriptions(tenant_id,product,plan_id,ends_at)
    VALUES(${id},'pos',${plan.id},now()+interval '30 days')`;
  await db`INSERT INTO cajas_pos(tenant_id,nombre) VALUES(${id},'Caja sintética QA')`;
  // Chromium reports offline in loopback-only namespaces. Keep the kernel isolation.
  await page.addInitScript(() => {
    if (location.origin === 'http://127.0.0.1:8988') {
      Object.defineProperty(navigator, 'onLine', {get: () => true});
    }
  });
  await login(pos);
  step('POS browser connectivity flag simulated, real loopback requests');
  await click(/Caja sintética QA/);
  await page.locator('input[inputmode=numeric]').first().fill('0');
  const shift=await submit('Abrir turno','/api/pos/turnos');
  const search=page.getByPlaceholder('Buscar producto o código...');
  await search.waitFor();
  const skip=page.getByRole('button',{name:/Saltar/}).first();
  await skip.waitFor();
  await skip.click();
  await skip.waitFor({state:'hidden'});
  await search.fill('Producto físico QA');
  await page.getByText('Producto físico QA',{exact:true}).first().click();
  await click(/^Cobrar/);
  const sale=await submit('Confirmar venta','/api/pos/ventas');
  assert.equal(Number(sale.total),Number(quote.total));
  step('POS sale matches ERP quote');
  await click('Nueva venta');
  await page.getByRole('button',{name:'Cerrar turno',exact:true}).first().waitFor();
  await click('Cerrar turno');
  await page.getByLabel(/Cantidad de [^0-9]*500$/).fill('1');
  const [closed]=await Promise.all([
    page.waitForResponse(r=>r.url().endsWith('/turnos/'+shift.id+'/cerrar')&&r.request().method()==='PATCH'),
    page.getByRole('button',{name:'Cerrar turno',exact:true}).last().click(),
  ]);
  assert.equal(Number((await closed.json()).monto_final_declarado),500);
  const [stock]=await db`SELECT quantity,value_minor FROM fin002_stock WHERE tenant_id=${id} AND product_id=${product.id}`;
  assert.equal(Number(stock.quantity),9);
  assert.equal(Number(stock.value_minor),270000);
  const balances=await db`SELECT c.codigo,sum(l.debito-l.credito) AS saldo FROM lineas_asiento l
    JOIN asientos_contables a ON a.id=l.asiento_id JOIN cuentas_contables c ON c.id=l.cuenta_id
    WHERE a.tenant_id=${id} GROUP BY c.codigo`;
  const ledger=Object.fromEntries(balances.map(l=>[l.codigo,Number(l.saldo)]));
  for(const [code,amount] of Object.entries({1105:500,1110:-25000,1435:2700,2205:-3000,6135:300,5195:25000}))
    assert.equal(ledger[code],amount,code);
  assert.equal(Object.values(ledger).reduce((a,b)=>a+b,0),0);
  await goto('/contabilidad');
  await page.locator('h1').filter({hasText:'Contabilidad'}).waitFor();
  const tenants=await db`SELECT id FROM tenants`;
  assert.equal(tenants.length,1);
  assert.equal(tenants[0].id,id);
  const [remaining]=await db`SELECT stock_actual FROM productos WHERE tenant_id=${id} AND id=${product.id}`;
  assert.equal(Number(remaining.stock_actual),9);
  step('shift close, inventory and ledger '+JSON.stringify(ledger));

} finally {
  await browser.close();
  for(const server of servers) server.close();
  await db.end();
}
