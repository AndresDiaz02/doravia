import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import * as XLSX from "xlsx";

vi.mock("../services/get-plemsi-credentials.js", async (original) => ({ ...await original<typeof import("../services/get-plemsi-credentials.js")>(), getPlemsiCredentials: vi.fn(async () => ({ apiKey: "local-fixture-only", ambiente: "pruebas" })) }));
vi.mock("../services/plemsi.service.js", async (original) => ({ ...await original<typeof import("../services/plemsi.service.js")>(), emitirFactura: vi.fn(async () => ({ ok: true, cufe: randomUUID() })), emitirNotaCredito: vi.fn(async () => ({ ok: true, cufe: randomUUID() })), emitirNotaDebito: vi.fn(async () => ({ ok: true, cufe: randomUUID() })) }));

describe("SEC-004 tenant-owned relationships (PostgreSQL)", () => {
  let d: typeof import("@workspace/db");
  let auth: typeof import("../services/auth.service.js");
  let server: Server;
  let base: string;
  let planId: string;
  const tenant: string[] = [], user: string[] = [], client: string[] = [], product: string[] = [], warehouse: string[] = [], cash: string[] = [], resolution: string[] = [];
  let token: string;
  const fixture: Record<string, string[]> = {};
  let globalAccount: string;

  async function request(path: string, body?: unknown, credential = token) {
    const response = await fetch(`${base}${path}`, { method: body === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${credential}` }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, body: response.headers.get("content-type")?.includes("json") ? await response.json() : { bytes: Buffer.from(await response.arrayBuffer()) } };
  }

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? "http://invalid");
    if (!["127.0.0.1", "[::1]"].includes(url.hostname) || !/^\/doravia_test_/.test(url.pathname)) throw new Error("SEC-004 requires literal-loopback doravia_test_* only");
    process.env.JWT_SECRET = "sec004-local-only-fixture-signing-key";
    d = await import("@workspace/db");
    auth = await import("../services/auth.service.js");
    const unique = `s4-${Date.now().toString(36)}`;
    const [p] = await d.db.insert(d.plans).values({ slug: unique, nombre: "SEC004 fixture", accounting_level: 4, features: { inventario: true, pos: true, pos_multi_caja: true }, precio_anual_cop: 0 }).returning(); planId = p.id;
    for (let i = 0; i < 2; i++) {
      const [t] = await d.db.insert(d.tenants).values({ nombre: `SEC004-${i}`, nit: `${unique}-${i}`, plan_id: planId, plan_starts_at: new Date(), plan_ends_at: new Date(Date.now() + 86400000), onboarding_completado: true, pos_config: { permitir_inventario_negativo: true } }).returning(); tenant.push(t.id);
      const [u] = await d.db.insert(d.users).values({ tenant_id: t.id, email: `${unique}-${i}@example.invalid`, nombre: "Fixture", role: "admin", password_hash: "not-a-real-password" }).returning(); user.push(u.id);
      const [c] = await d.db.insert(d.clientes).values({ tenant_id: t.id, nombre: `Private client ${i}`, tipo_persona: "juridica", tipo_documento: "NIT", numero_documento: `${unique}-${i}` }).returning(); client.push(c.id);
      const [pr] = await d.db.insert(d.productos).values({ tenant_id: t.id, nombre: `Private product ${i}`, codigo: `${unique}-${i}`, precio_base: "100", precio_venta: "100", stock_actual: "100" }).returning(); product.push(pr.id);
      const [w] = await d.db.insert(d.bodegas).values({ tenant_id: t.id, nombre: `Warehouse ${i}` }).returning(); warehouse.push(w.id);
      const [ca] = await d.db.insert(d.cajas_pos).values({ tenant_id: t.id, nombre: `Cash ${i}` }).returning(); cash.push(ca.id);
      const [r] = await d.db.insert(d.resoluciones_dian).values({ tenant_id: t.id, numero_resolucion: `${unique}-${i}`, fecha_resolucion: "2026-01-01", prefijo: "S4", consecutivo_desde: 1, consecutivo_hasta: 10000, consecutivo_actual: 1, fecha_desde: "2026-01-01", fecha_hasta: "2030-12-31" }).returning(); resolution.push(r.id);
    }
    Object.assign(fixture, { clientes: client, productos: product, bodegas: warehouse, cajas_pos: cash, resoluciones_dian: resolution });
    const remember = (table: string, id: string) => (fixture[table] ??= []).push(id);
    for (let i = 0; i < 2; i++) {
      const [provider] = await d.db.insert(d.proveedores).values({ tenant_id: tenant[i], nombre: `Private provider ${i}` }).returning(); remember("proveedores", provider.id);
      const [center] = await d.db.insert(d.centros_costos).values({ tenant_id: tenant[i], codigo: "S4", nombre: `Center ${i}` }).returning(); remember("centros_costos", center.id);
      const [account] = await d.db.insert(d.cuentas_contables).values({ tenant_id: tenant[i], codigo: "9999", nombre: `Private account ${i}`, tipo: "activo", naturaleza: "debito", nivel: 4 }).returning(); remember("cuentas_contables", account.id);
      for (const codigo of ["1105", "1110", "1305", "4135", "2408", "2410", "1435", "6135"]) await d.db.insert(d.cuentas_contables).values({ tenant_id: tenant[i], codigo, nombre: `PUC ${codigo}`, tipo: "activo", naturaleza: "debito", nivel: 4 });
      const [entry] = await d.db.insert(d.asientos_contables).values({ tenant_id: tenant[i], numero: "S4-BASE", fecha: "2026-11-26", descripcion: "Fixture", origen: "manual" }).returning(); remember("asientos_contables", entry.id);
      const [inv] = await d.db.insert(d.facturas).values({ tenant_id: tenant[i], cliente_id: client[i], resolucion_id: resolution[i], bodega_id: warehouse[i], prefijo: "S4", consecutivo: 200, numero: `S4-${i}-BASE`, estado: "aceptada", fecha_emision: new Date(), subtotal: "100", iva_total: "0", total: "100", asiento_id: entry.id }).returning(); remember("facturas", inv.id);
      const [shift] = await d.db.insert(d.turnos_pos).values({ tenant_id: tenant[i], caja_id: cash[i], bodega_id: warehouse[i], usuario_id: user[i] }).returning(); remember("turnos_pos", shift.id);
      const [sale] = await d.db.insert(d.ventas_pos).values({ tenant_id: tenant[i], caja_id: cash[i], turno_id: shift.id, cliente_id: client[i], numero: "S4-BASE", consecutivo: 200, subtotal: "100", total: "100", asiento_id: entry.id }).returning(); remember("ventas_pos", sale.id);
      const [debt] = await d.db.insert(d.fiados).values({ tenant_id: tenant[i], caja_id: cash[i], cliente_id: client[i], nombre_cliente: "Fixture", monto_total: "100", asiento_id: entry.id }).returning(); remember("fiados", debt.id);
      const [employee] = await d.db.insert(d.empleados).values({ tenant_id: tenant[i], cedula: "S4", nombres: "Private", apellidos: `Employee ${i}`, fecha_ingreso: "2026-01-01", salario_base: "1000", tipo_contrato: "indefinido", centro_costos_id: center.id }).returning(); remember("empleados", employee.id);
      const [period] = await d.db.insert(d.nominas_periodo).values({ tenant_id: tenant[i], ano: 2026, mes: 11, asiento_id: entry.id }).returning(); remember("nominas_periodo", period.id);
      const [detail] = await d.db.insert(d.nominas_detalle).values({ nomina_periodo_id: period.id, empleado_id: employee.id, salario_base: "1000" }).returning(); remember("nominas_detalle", detail.id);
      const [doc] = await d.db.insert(d.documentos_soporte_nomina).values({ tenant_id: tenant[i], nomina_detalle_id: detail.id }).returning(); remember("documentos_soporte_nomina", doc.id);
      const [expense] = await d.db.insert(d.gastos).values({ tenant_id: tenant[i], proveedor_id: provider.id, categoria: "otros", descripcion: "Fixture", monto: "100", total: "100", fecha: "2026-11-26", centro_costo_id: center.id, asiento_id: entry.id }).returning(); remember("gastos", expense.id);
      const [movement] = await d.db.insert(d.movimientos_inventario).values({ tenant_id: tenant[i], bodega_id: warehouse[i], producto_id: product[i], tipo: "entrada", cantidad: "100" }).returning(); remember("movimientos_inventario", movement.id);
      for (const name of ["notas_credito", "notas_debito"] as const) {
        const [note] = await d.db.insert(d[name]).values({ tenant_id: tenant[i], factura_id: inv.id, cliente_id: client[i], numero: "S4-BASE", consecutivo: 200, tipo: "ajuste", motivo: "Fixture", fecha_emision: new Date(), subtotal: "10", iva_total: "0", total: "10", asiento_id: entry.id }).returning(); remember(name, note.id);
      }
      const [line] = await d.db.insert(d.lineas_asiento).values({ asiento_id: entry.id, cuenta_id: account.id, debito: "0", credito: "0", centro_costo_id: center.id }).returning(); remember("lineas_asiento", line.id);
      const [invoiceItem] = await d.db.insert(d.items_factura).values({ factura_id: inv.id, producto_id: product[i], descripcion: "Fixture", cantidad: "1", precio_unitario: "100", subtotal: "100", iva_valor: "0", total: "100" }).returning(); remember("items_factura", invoiceItem.id);
      const [saleItem] = await d.db.insert(d.items_venta_pos).values({ venta_id: sale.id, producto_id: product[i], descripcion: "Fixture", cantidad: "1", precio_unitario: "100", subtotal: "100", total: "100" }).returning(); remember("items_venta_pos", saleItem.id);
      const [debtItem] = await d.db.insert(d.items_fiado).values({ fiado_id: debt.id, producto_id: product[i], descripcion: "Fixture", cantidad: "1", precio_unitario: "100", total: "100" }).returning(); remember("items_fiado", debtItem.id);
    }
    const [global] = await d.db.insert(d.cuentas_contables).values({ codigo: `S4-${Date.now()}`, nombre: "System shared fixture", tipo: "activo", naturaleza: "debito", nivel: 4 }).returning(); globalAccount = global.id;
    token = (await auth.cambiarEmpresa(user[0], tenant[0])).accessToken;
    const { authenticate } = await import("../middleware/auth.js");
    const { default: pos } = await import("../routes/pos.js");
    const app = express(); app.use(express.json()); app.use("/api/pos", authenticate, pos);
    const routers = [
      ["clientes", await import("../routes/clientes.js")], ["productos", await import("../routes/productos.js")],
      ["gastos", await import("../routes/gastos.js")], ["facturas", await import("../routes/facturas.js")],
      ["notas-credito", await import("../routes/notas-credito.js")], ["notas-debito", await import("../routes/notas-debito.js")],
      ["contabilidad", await import("../routes/contabilidad.js")], ["nomina", await import("../routes/nomina.js")],
      ["reportes", await import("../routes/reportes.js")], ["exportar", await import("../routes/exportar.js")],
    ] as const;
    for (const [path, module] of routers) app.use(`/api/${path}`, authenticate, module.default);
    app.use((_err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => res.status(500).json({ error: "unexpected fixture error" }));
    server = await new Promise<Server>((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); }); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    if (!d || tenant.length !== 2) return;
    for (const [child, parent, fk] of [["items_nota_credito","notas_credito","nota_credito_id"],["items_nota_debito","notas_debito","nota_debito_id"],["items_venta_pos","ventas_pos","venta_id"],["pagos_venta_pos","ventas_pos","venta_id"],["items_factura","facturas","factura_id"],["retenciones_factura","facturas","factura_id"],["items_fiado","fiados","fiado_id"],["abonos_fiado","fiados","fiado_id"],["nominas_detalle","nominas_periodo","nomina_periodo_id"],["lineas_asiento","asientos_contables","asiento_id"]]) {
      if (child === "nominas_detalle") {
        await d.db.execute(sql`update nominas_detalle set documento_soporte_id=null where nomina_periodo_id in (select id from nominas_periodo where tenant_id in (${tenant[0]}::uuid,${tenant[1]}::uuid))`);
        await d.db.execute(sql`delete from documentos_soporte_nomina where tenant_id in (${tenant[0]}::uuid,${tenant[1]}::uuid)`);
      }
      await d.db.execute(sql`delete from ${sql.identifier(child)} where ${sql.identifier(fk)} in (select id from ${sql.identifier(parent)} where tenant_id in (${tenant[0]}::uuid,${tenant[1]}::uuid))`);
    }
    for (const table of ["notas_credito","notas_debito","gastos_caja_pos","devoluciones_pos","ventas_pos","fiados","turnos_pos","movimientos_inventario","componentes_producto","facturas","gastos","nominas_periodo","empleados","asientos_contables","resoluciones_dian","productos","proveedores","clientes","bodegas","cajas_pos","cuentas_contables","centros_costos"]) await d.db.execute(sql`delete from ${sql.identifier(table)} where tenant_id in (${tenant[0]}::uuid,${tenant[1]}::uuid)`);
    if (globalAccount) await d.db.delete(d.cuentas_contables).where(eq(d.cuentas_contables.id, globalAccount));
    await d.db.delete(d.user_accesos).where(inArray(d.user_accesos.user_id, user));
    await d.db.delete(d.refresh_tokens).where(inArray(d.refresh_tokens.user_id, user));
    await d.db.delete(d.users).where(inArray(d.users.id, user));
    await d.db.execute(sql`delete from consecutivos_asientos where tenant_id in (${tenant[0]}::uuid,${tenant[1]}::uuid)`);
    await d.db.delete(d.tenants).where(inArray(d.tenants.id, tenant));
    await d.db.delete(d.plans).where(eq(d.plans.id, planId));
  });

  it("rejects foreign products before persisting a new invoice (AUD-001)", async () => {
    const { crearFactura } = await import("../services/factura.service.js");
    const { getTenantWithPlan } = await import("../lib/tenant.js");
    const before = await d.db.select().from(d.facturas).where(eq(d.facturas.tenant_id, tenant[0]));
    await expect(crearFactura(await getTenantWithPlan(tenant[0]), { cliente_id: client[0], items: [{ producto_id: product[1], descripcion: "Foreign", cantidad: 1, precio_unitario: 100 }] })).rejects.toThrow();
    expect(await d.db.select().from(d.facturas).where(eq(d.facturas.tenant_id, tenant[0]))).toHaveLength(before.length);
  });

  it("rejects a fiado referencing a foreign client", async () => {
    const result = await request("/api/pos/fiados", { nombre_cliente: "Fixture", cliente_id: client[1], items: [{ descripcion: "Service", cantidad: 1, precio_unitario: 100 }] });
    expect(result.status).toBe(422);
  });

  it("rejects a fiado referencing a foreign cash register", async () => {
    const result = await request("/api/pos/fiados", { nombre_cliente: "Fixture", caja_id: cash[1], items: [{ descripcion: "Service", cantidad: 1, precio_unitario: 100 }] });
    expect(result.status).toBe(422);
  });  const cases = [
    ["facturas","cliente_id","clientes"], ["facturas","resolucion_id","resoluciones_dian"], ["facturas","bodega_id","bodegas"], ["facturas","asiento_id","asientos_contables"],
    ...["notas_credito","notas_debito"].flatMap(t => [[t,"factura_id","facturas"],[t,"cliente_id","clientes"],[t,"asiento_id","asientos_contables"]]),
    ["movimientos_inventario","producto_id","productos"], ["movimientos_inventario","bodega_id","bodegas"],
    ["turnos_pos","caja_id","cajas_pos"], ["turnos_pos","bodega_id","bodegas"],
    ...["ventas_pos","fiados"].flatMap(t => [[t,"caja_id","cajas_pos"],[t,"cliente_id","clientes"],[t,"asiento_id","asientos_contables"]]),
    ["ventas_pos","turno_id","turnos_pos"], ["gastos","proveedor_id","proveedores"], ["gastos","centro_costo_id","centros_costos"], ["gastos","asiento_id","asientos_contables"],
    ["empleados","centro_costos_id","centros_costos"], ["nominas_periodo","asiento_id","asientos_contables"],
    ["nominas_detalle","empleado_id","empleados"], ["nominas_detalle","documento_soporte_id","documentos_soporte_nomina"],
    ["documentos_soporte_nomina","nomina_detalle_id","nominas_detalle"], ["lineas_asiento","cuenta_id","cuentas_contables"], ["lineas_asiento","centro_costo_id","centros_costos"],
    ["items_factura","producto_id","productos"], ["items_venta_pos","producto_id","productos"], ["items_fiado","producto_id","productos"],
    ["items_factura","factura_id","facturas"], ["nominas_detalle","nomina_periodo_id","nominas_periodo"]
  ];
  it.each(cases)("rejects foreign %s.%s and accepts legitimate relation", async (table, column, target) => {
    await expect(d.db.execute(sql`update ${sql.identifier(table)} set ${sql.identifier(column)}=${fixture[target][1]}::uuid where id=${fixture[table][0]}::uuid`)).rejects.toMatchObject({cause:{code:"23514"}});
    await d.db.execute(sql`update ${sql.identifier(table)} set ${sql.identifier(column)}=${fixture[target][0]}::uuid where id=${fixture[table][0]}::uuid`);
  });
  it("preserves shared system accounts and immutable ownership", async () => {
    await d.db.update(d.lineas_asiento).set({ cuenta_id: globalAccount }).where(eq(d.lineas_asiento.id, fixture.lineas_asiento[0]));
    await d.db.update(d.lineas_asiento).set({ cuenta_id: fixture.cuentas_contables[0] }).where(eq(d.lineas_asiento.id, fixture.lineas_asiento[0]));
    await expect(d.db.update(d.productos).set({tenant_id: tenant[1]}).where(eq(d.productos.id,product[0]))).rejects.toThrow();
    await expect(d.db.update(d.cuentas_contables).set({tenant_id: tenant[0]}).where(eq(d.cuentas_contables.id,globalAccount))).rejects.toThrow();
  });
  it("rejects foreign fiado products even with negative inventory allowed", async () => {
    expect((await request("/api/pos/fiados", {nombre_cliente:"Fixture",cliente_id:client[0],items:[{producto_id:product[1],descripcion:"Foreign",cantidad:1,precio_unitario:100}]})).status).toBe(422);
  });
  it("keeps legitimate fiados working", async () => {
    const result = await request("/api/pos/fiados", {nombre_cliente:"Fixture",cliente_id:client[0],caja_id:cash[0],items:[{producto_id:product[0],descripcion:"Own",cantidad:1,precio_unitario:100}]});
    expect(result.status).toBe(201);
  });
  it.each([["clientes","clientes"],["productos","productos"],["facturas","facturas"],["notas-credito","notas_credito"],["notas-debito","notas_debito"],["nomina/empleados","empleados"],["nomina/periodos","nominas_periodo"]])("isolates GET %s/:id", async (path,table) => {
    expect((await request(`/api/${path}/${fixture[table][1]}`)).status).toBe(404);
    expect((await request(`/api/${path}/${fixture[table][0]}`)).status).toBe(200);
  });
  it.each(["clientes","productos","facturas","inventario","proveedores","gastos","notas-credito","notas-debito"])("isolates export %s", async path => {
    const result = await request(`/api/exportar/${path}`);
    expect(result.status).toBe(200);
    const book = XLSX.read(result.body.bytes,{type:"buffer"});
    const contents = JSON.stringify(book.SheetNames.map(name=>XLSX.utils.sheet_to_json(book.Sheets[name])));
    expect(contents).not.toContain("Private client 1"); expect(contents).not.toContain("Private product 1"); expect(contents).not.toContain("Private provider 1");
  });
  it("allows legitimate external accountant company switching", async () => {
    await d.db.insert(d.user_accesos).values({user_id:user[0],tenant_id:tenant[1],role:"contador",permisos_contables:true});
    const credential = (await auth.cambiarEmpresa(user[0],tenant[1])).accessToken;
    expect((await request(`/api/clientes/${client[1]}`,undefined,credential)).status).toBe(200);
    expect((await request(`/api/clientes/${client[0]}`,undefined,credential)).status).toBe(404);
    const entry = {fecha:"2026-11-26",descripcion:"External accountant fixture",lineas:[{cuenta_id:fixture.cuentas_contables[1],debito:10,credito:0},{cuenta_id:globalAccount,debito:0,credito:10}]};
    expect((await request("/api/contabilidad/asientos",entry,credential)).status).toBe(201);
    expect((await request("/api/contabilidad/asientos",entry)).status).toBe(422);
    expect((await request("/api/pos/fiados",{nombre_cliente:"No POS permission",items:[{descripcion:"Service",cantidad:1,precio_unitario:1}]},credential)).status).toBe(403);
  });
  it("validates inventory inputs and serializes duplicate effects", async () => {
    const { registrarSalidaFactura } = await import("../services/inventario.service.js");
    const [invoice] = await d.db.select().from(d.facturas).where(eq(d.facturas.id,fixture.facturas[0]));
    const items = await d.db.select().from(d.items_factura).where(eq(d.items_factura.factura_id,invoice.id));
    await expect(registrarSalidaFactura(tenant[1],invoice,items)).rejects.toThrow();
    await expect(registrarSalidaFactura(tenant[0],invoice,[{...items[0],producto_id:product[1]}],warehouse[0])).rejects.toThrow();
    await expect(registrarSalidaFactura(tenant[0],invoice,items,warehouse[1])).rejects.toThrow();
    const [before] = await d.db.select().from(d.productos).where(eq(d.productos.id,product[0]));
    await Promise.all([registrarSalidaFactura(tenant[0],invoice,items,warehouse[0]),registrarSalidaFactura(tenant[0],invoice,items,warehouse[0])]);
    const [after] = await d.db.select().from(d.productos).where(eq(d.productos.id,product[0]));
    expect(Number(after.stock_actual)).toBe(Number(before.stock_actual)-1);
    expect(await d.db.select().from(d.movimientos_inventario).where(eq(d.movimientos_inventario.referencia_id,invoice.id))).toHaveLength(1);
  });

  it("preserves the reverse invoice/note and cash/shift relationships", async () => {
    const [otherClient] = await d.db.insert(d.clientes).values({tenant_id:tenant[0],nombre:"Other own client",tipo_persona:"juridica",tipo_documento:"NIT",numero_documento:"S4-OTHER"}).returning();
    await expect(d.db.update(d.facturas).set({cliente_id:otherClient.id}).where(eq(d.facturas.id,fixture.facturas[0]))).rejects.toThrow();
    const [otherCash] = await d.db.insert(d.cajas_pos).values({tenant_id:tenant[0],nombre:"Other own cash"}).returning();
    await expect(d.db.update(d.turnos_pos).set({caja_id:otherCash.id}).where(eq(d.turnos_pos.id,fixture.turnos_pos[0]))).rejects.toThrow();
  });

  it("creates a legitimate invoice without contacting any fiscal provider", async () => {
    const { crearFactura } = await import("../services/factura.service.js");
    const { getTenantWithPlan } = await import("../lib/tenant.js");
    const result = await crearFactura(await getTenantWithPlan(tenant[0]),{cliente_id:client[0],bodega_id:warehouse[0],items:[{producto_id:product[0],descripcion:"Own invoice",cantidad:1,precio_unitario:100,iva_pct:0}]});
    expect(result.factura.tenant_id).toBe(tenant[0]);
    expect(result.factura.estado).toBe("aceptada");
  });
  it("permits authorized external actors without requiring their primary company", async () => {
    await d.db.insert(d.abonos_fiado).values({fiado_id:fixture.fiados[1],usuario_id:user[0],monto:"1",metodo_pago:"efectivo"});
    await expect(d.db.insert(d.abonos_fiado).values({fiado_id:fixture.fiados[0],usuario_id:user[1],monto:"1",metodo_pago:"efectivo"})).rejects.toThrow();
  });

  it("validates supplier and account parent references through real endpoints", async () => {
    const expense = {proveedor_id:fixture.proveedores[1],categoria:"otros",descripcion:"Endpoint fixture",monto:100,fecha:"2026-11-26"};
    expect((await request("/api/gastos",expense)).status).toBe(422);
    expect((await request("/api/gastos",{...expense,proveedor_id:fixture.proveedores[0]})).status).toBe(201);
    const account = {codigo:"9988",nombre:"Endpoint fixture",tipo:"activo",naturaleza:"debito",nivel:4,padre_id:fixture.cuentas_contables[1]};
    expect((await request("/api/contabilidad/plan-cuentas",account)).status).toBe(422);
    expect((await request("/api/contabilidad/plan-cuentas",{...account,padre_id:globalAccount})).status).toBe(201);
  });
  it("isolates sales reports", async () => {
    const result = await request("/api/reportes/ventas-mes?anio=2026&mes=11");
    expect(result.status).toBe(200);
    expect(JSON.stringify(result.body)).toContain("Private client 0");
    expect(JSON.stringify(result.body)).not.toContain("Private client 1");
  });

  it("serializes concurrent note creation and changes to its invoice client", async () => {
    const [original] = await d.db.select().from(d.facturas).where(eq(d.facturas.id,fixture.facturas[0]));
    const [invoice] = await d.db.insert(d.facturas).values({...original,id:randomUUID(),numero:"S4-RACE",consecutivo:300}).returning();
    const [other] = await d.db.insert(d.clientes).values({tenant_id:tenant[0],nombre:"Race client",tipo_persona:"juridica",tipo_documento:"NIT",numero_documento:"S4-RACE"}).returning();
    const results = await Promise.allSettled([
      d.db.insert(d.notas_credito).values({tenant_id:tenant[0],factura_id:invoice.id,cliente_id:client[0],numero:"S4-RACE",consecutivo:300,tipo:"ajuste",motivo:"Concurrent fixture",fecha_emision:new Date(),subtotal:"1",iva_total:"0",total:"1"}),
      d.db.update(d.facturas).set({cliente_id:other.id}).where(eq(d.facturas.id,invoice.id)),
    ]);
    expect(results.filter(r=>r.status==="fulfilled")).toHaveLength(1);
    const [current] = await d.db.select().from(d.facturas).where(eq(d.facturas.id,invoice.id));
    const notes = await d.db.select().from(d.notas_credito).where(eq(d.notas_credito.factura_id,invoice.id));
    expect(notes.every(note=>note.cliente_id===current.cliente_id)).toBe(true);
  });

});
