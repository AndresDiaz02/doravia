import {prepare} from './fixture.mjs';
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
  const root=path.resolve('apps',app,'dist-qa002');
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
page.setDefaultTimeout(15000);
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
  await prepare(db);
  serve(8987,'web');serve(8988,'pos');
  await goto('/registro');
  await page.getByLabel('Consultar plan').selectOption('semilla');
  await page.getByText('Contratación bloqueada hasta completar validaciones.').waitFor();
  await page.getByLabel('Modalidad').selectOption('mensual');
  await page.locator('aside').getByText(/Precio provisional/).waitFor();
  for(const [name,value] of Object.entries({email,password,tenant_nombre:'QA local',nit:tag,usuario_nombre:'Administrador QA'}))
    await page.fill('input[name='+name+']',value);
  await click('Activar prueba local');
  await page.waitForURL(erp+'/login');
  const [{id}]=await db`SELECT id FROM tenants`;
  const [subscription]=await db`SELECT status FROM product_subscriptions WHERE tenant_id=${id} AND product='erp'`;
  assert.equal(subscription.status,'trial');
  step('synthetic trial via registration screen');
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
  await click(/Cuentas por pagar/);
  await submit('Registrar pago por banco','/api/gastos/'+expense.id+'/pagar','PATCH');
  await page.getByText('No hay gastos pendientes de pago.').waitFor();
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
  await goto('/bodegas');
  await click('Nueva bodega');
  await page.fill('#nombre','Central QA');
  await submit('Guardar','/api/bodegas');
  await goto('/inventario');
  await page.getByRole('button',{name:/Saltar/}).first().click({timeout:1800}).catch(()=>{});
  await page.getByText('Recepción valorizada y apertura').click();
  const opening=page.getByLabel('Registrar apertura inicial');
  async function enterStock(document,quantity,cost){
    await choose('Producto de mercancía','Producto físico QA');
    for(const [name,value] of Object.entries({document,quantity,cost}))
      await page.fill('details input[name='+name+']',value);
  }
  await opening.check();
  await enterStock('QA apertura cero','0','0');
  await submit('Guardar apertura','/api/inventario/valoracion/apertura');
  await page.getByText('Apertura registrada.').waitFor();
  await opening.uncheck();
  async function receive(document,qty,cost,total){
    await enterStock(document,qty,cost);
    await choose('Proveedor de mercancía','Proveedor local QA');
    const due=await submit('Recibir mercancía','/api/inventario/valoracion/recepcion');
    assert.equal(Number(due.total),total);
    await page.getByText('Recepción y obligación registradas. Consulta Gastos.').waitFor();
    return {document,id:due.id};
  }
  const first=await receive('FC-01','6','400',2400);
  const second=await receive('FC-02','4','150',600);
  assert.notEqual(first.id,second.id);
  step('opening and two supplier receipts with distinct costs');
  await goto('/proveedores/'+vendor.id);
  await page.getByText(/Mercancía pendiente · 3000.00 COP/).waitFor();
  await goto('/gastos');
  await click(/Cuentas por pagar/);
  const settle=async(due,amount,balance)=>{
    const card=page.locator('article').filter({hasText:due.document});
    await card.getByRole('button',{name:amount?'Abonar por banco':'Revertir abono'}).click();
    if(amount)await page.getByLabel('Abono en COP').fill(amount);
    else await page.getByLabel('Motivo de reversión').fill('Corrección QA');
    await submit(amount?'Registrar abono':'Confirmar reversión','/api/gastos/mercancia/'+due.id);
    await card.getByText('Saldo '+balance+' COP',{exact:false}).waitFor();
  };
  await settle(first,'900.01','1499.99');
  await settle(first,null,'2400.00');
  await settle(first,'1000.01','1399.99');
  await settle(first,'1399.99','0.00');
  await settle(second,'600','0.00');
  assert.equal((await db`SELECT id FROM gastos WHERE tenant_id=${id}`).length,1);
  step('partial payments, reversal and settlement without duplicate expense');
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
  await search.fill('Producto físico QA');
  await page.getByText('Producto físico QA',{exact:true}).first().click();
  await click(/^Cobrar/);
  await click('Registrar como cartera (sin cobro)');
  await page.getByPlaceholder('Nombre del cliente *').fill('Cliente local QA');
  const debt=await submit('Confirmar','/api/pos/fiados');
  assert.equal(Number(debt.monto_total),500);
  await click('Cartera');
  await page.getByText('Cliente local QA',{exact:true}).first().click();
  await click('Registrar abono');
  await click('Transferencia');
  await page.getByPlaceholder('Monto del abono').fill('500');
  const collection=await submit('Registrar abono','/api/pos/fiados/'+debt.id+'/abonos');
  assert.equal(collection.estado,'pagado');
  await click('Cerrar detalle de cartera');
  step('POS receivable collected by transfer');
  await click('Fiscal');
  await page.getByRole('heading',{name:'Seguimiento fiscal POS'}).waitFor();
  const denied=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/ai/conocimiento');
  await click('AI');
  assert.equal((await denied).status(),409);
  await page.getByText(/No se pudo consultar Doravia AI/).first().waitFor();
  await page.getByRole('heading',{name:'Doravia AI',exact:true}).waitFor();
  await click('Venta');
  step('fiscal and AI panels only, no dispatch');
  await page.getByRole('button',{name:'Cerrar turno',exact:true}).first().waitFor();
  await click('Cerrar turno');
  await page.getByLabel(/Cantidad de [^0-9]*500$/).fill('1');
  const [closed]=await Promise.all([
    page.waitForResponse(r=>r.url().endsWith('/turnos/'+shift.id+'/cerrar')&&r.request().method()==='PATCH'),
    page.getByRole('button',{name:'Cerrar turno',exact:true}).last().click(),
  ]);
  assert.equal(Number((await closed.json()).monto_final_declarado),500);
  const today=new Date().toISOString().slice(0,10);
  await goto('/conciliacion-bancaria');
  await click('Nueva cuenta bancaria');
  await page.getByPlaceholder('Ej. Bancolombia Ahorros').fill('Banco QA');
  await page.locator('select:has(option[value=Otro])').selectOption('Otro');
  await page.locator('form select').last().selectOption({label:'1110 · 1110'});
  await submit('Crear cuenta','/api/conciliacion/cuentas');
  await page.getByText('Ver conciliaciones →').click();
  await click('Nueva conciliación');
  const dates=page.locator('form input[type=date]'), amounts=page.locator('form input[type=number]');
  for(const i of [0,1]){
    await dates.nth(i).fill(today);
    await amounts.nth(i).fill(i?'-27500':'0');
  }
  const reconciliation=await submit('Crear conciliación','/api/conciliacion');
  await page.getByText('En proceso',{exact:true}).click();
  const movements=[];
  for(const amount of [-25000,-900.01,900.01,-1000.01,-1399.99,-600,500]){
    await click('Agregar movimiento manual');
    await dates.first().fill(today);
    await page.getByPlaceholder('Ej. Comisión bancaria, GMF...').fill('Extracto QA '+amount);
    await page.locator('select:has(option[value=salida])').selectOption(amount<0?'salida':'ingreso');
    await amounts.first().fill(String(Math.abs(amount)));
    movements.push(await submit('Agregar','/api/conciliacion/'+reconciliation.id+'/movimientos'));
  }
  await click(/Sugerencias de match .*7 pendientes/);
  for(const movement of movements)await submit('Confirmar','/api/conciliacion/'+reconciliation.id+'/match');
  const matched=await db`SELECT a.referencia_id FROM lineas_asiento l JOIN asientos_contables a ON a.id=l.asiento_id
    WHERE a.tenant_id=${id} AND l.movimiento_banco_id IN ${db(movements.map(m=>m.id))}`;
  assert.equal(matched.length,7);
  assert.ok(matched.some(m=>m.referencia_id===expense.id));
  page.once('dialog',dialog=>dialog.accept());
  await submit('Cerrar conciliación','/api/conciliacion/'+reconciliation.id+'/cerrar','PATCH');
  step('seven bank matches and closed reconciliation');
  await goto('/contabilidad/balance-prueba');
  await page.getByText(/Contabilidad cuadrada/).waitFor();
  for(const [group,total] of [['Gasto','25.000,00'],['Costo','600,00'],['Ingreso','1.000,00']]){
    const row=page.locator('tr').filter({hasText:'Subtotal '+group});
    await row.getByText('$'+total,{exact:true}).first().waitFor();
  }
  step('visible trial balance and income, expenses and cost subtotals');
  await goto('/nomina/periodos');
  await page.getByText('Tu empresa no tiene nómina electrónica activa.').waitFor();
  assert.equal(await page.getByRole('button',{name:'Calcular borrador sintético'}).count(),0);
  step('payroll correctly unavailable without subscription');
  await goto('/mi-plan');
  await page.getByRole('heading',{name:'Administrar suscripción — revisión comercial'}).waitFor();
  const [stock]=await db`SELECT quantity,value_minor FROM fin002_stock WHERE tenant_id=${id} AND product_id=${product.id}`;
  assert.equal(Number(stock.quantity),8);
  assert.equal(Number(stock.value_minor),240000);
  const balances=await db`SELECT c.codigo,sum(l.debito-l.credito) AS saldo FROM lineas_asiento l
    JOIN asientos_contables a ON a.id=l.asiento_id JOIN cuentas_contables c ON c.id=l.cuenta_id
    WHERE a.tenant_id=${id} GROUP BY c.codigo`;
  const ledger=Object.fromEntries(balances.map(l=>[l.codigo,Number(l.saldo)]));
  for(const [code,amount] of Object.entries({1105:500,1110:-27500,1305:0,1435:2400,2205:0,4135:-1000,6135:600,5195:25000}))
    assert.equal(ledger[code],amount,code);
  assert.equal(Object.values(ledger).reduce((a,b)=>a+b,0),0);
  await goto('/contabilidad');
  await page.locator('h1').filter({hasText:'Contabilidad'}).waitFor();
  const tenants=await db`SELECT id FROM tenants`;
  assert.equal(tenants.length,1);
  assert.equal(tenants[0].id,id);
  const [remaining]=await db`SELECT stock_actual FROM productos WHERE tenant_id=${id} AND id=${product.id}`;
  assert.equal(Number(remaining.stock_actual),8);
  step('shift close, inventory and ledger '+JSON.stringify(ledger));

} finally {
  await browser.close();
  for(const server of servers) server.close();
  await db.end();
}
