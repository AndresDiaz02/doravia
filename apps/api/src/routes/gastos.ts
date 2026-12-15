import {listMerchandise,settleMerchandise} from '../services/merchandise.service.js';
import {publicErrorMessage} from '../lib/safe-router.js';
import {recordInput,searchPage} from '../lib/record-input.js';
import {financialProtocol} from "../middleware/financial-protocol.js";
import {financialOperation} from "../services/financial-operation.service.js";
import { assertOwnedIds, TenantReferenceError } from "../services/tenant-references.service.js";
import { Router } from "../lib/safe-router.js";
import { db, gastos, proveedores } from "@workspace/db";
import { eq, and, desc, sql, isNotNull, isNull, lt, or, ilike } from "drizzle-orm";
import { crearAsientoGasto, crearAsientoPagoProveedor, verificarPeriodoAbierto } from "../services/contabilidad.service.js";
import { requireContableOperativo } from "../middleware/require-plan-feature.js";

const router = Router();
const pendingSupplierExpense = and(
  eq(gastos.estado, "aprobado"), isNull(gastos.pagado_at),
  isNotNull(gastos.asiento_id), isNotNull(gastos.proveedor_id),
);

// ── Proveedores ───────────────────────────────────────────────────────────────

router.get("/proveedores", async (req,res)=>{
  const scoped=[eq(proveedores.tenant_id,req.tenantId)];
  const searched=['q','page','limit'].some(k=>req.query[k]!==undefined);
  let options;try{options=searchPage(req.query);}catch{return res.status(400).json({error:'Búsqueda o paginación inválida.'});}
  if(options.q)scoped.push(or(ilike(proveedores.nombre,`%${options.q}%`),ilike(proveedores.nit,`%${options.q}%`))!);
  const query=db.select().from(proveedores).where(and(...scoped)).orderBy(proveedores.nombre);
  const rows=searched?await query.limit(options.limit).offset(options.offset):await query;
  return res.json(rows);
});

router.post("/proveedores", requireContableOperativo, recordInput(proveedores), async (req, res) => {
  const { nombre, tipo_documento, nit, correo, telefono, direccion, ciudad, persona_contacto, terminos_pago, observaciones } = req.body;
  if (!nombre) return res.status(400).json({ error: "Campo requerido: nombre." });

  const [nuevo] = await db
    .insert(proveedores)
    .values({
      tenant_id: req.tenantId,
      nombre,
      tipo_documento: tipo_documento ?? "NIT",
      nit: nit ?? null,
      correo: correo ?? null,
      telefono: telefono ?? null,
      direccion: direccion ?? null,
      ciudad: ciudad ?? null,
      persona_contacto: persona_contacto ?? null,
      terminos_pago: terminos_pago ? Number(terminos_pago) : 0,
      observaciones: observaciones ?? null,
    })
    .returning();
  res.status(201).json(nuevo);
});

router.get("/proveedores/:id", async (req, res) => {
  const [prov] = await db
    .select()
    .from(proveedores)
    .where(and(eq(proveedores.id, req.params.id), eq(proveedores.tenant_id, req.tenantId)))
    .limit(1);

  if (!prov) return res.status(404).json({ error: "Proveedor no encontrado." });

  const historial = await db
    .select()
    .from(gastos)
    .where(and(eq(gastos.proveedor_id, prov.id), eq(gastos.tenant_id, req.tenantId)))
    .orderBy(desc(gastos.fecha))
    .limit(50);

  // The history is paginated, but both totals cover the whole supplier account.
  const [{ totalCompras, totalPendiente }] = await db.select({
    totalCompras: sql`coalesce(sum(${gastos.total}), 0)`.mapWith(Number),
    totalPendiente: sql`coalesce(sum(${gastos.total}) filter (where ${pendingSupplierExpense}), 0)`.mapWith(Number),
  }).from(gastos).where(and(eq(gastos.proveedor_id, prov.id), eq(gastos.tenant_id, req.tenantId)));

  const [stock] = await db.execute(sql`SELECT coalesce(sum(total),0) total,coalesce(sum(balance),0) balance
    FROM merchandise_balances WHERE tenant_id=${req.tenantId} AND supplier=${prov.id}`);
  res.json({ ...prov, historial, totalCompras, totalPendiente, comprasMercancia:stock.total, saldoMercancia:stock.balance });
});

router.patch("/proveedores/:id", requireContableOperativo, async (req, res) => {
  const [prov] = await db
    .select()
    .from(proveedores)
    .where(and(eq(proveedores.id, req.params.id), eq(proveedores.tenant_id, req.tenantId)))
    .limit(1);

  if (!prov) return res.status(404).json({ error: "Proveedor no encontrado." });

  const { nombre, tipo_documento, nit, correo, telefono, direccion, ciudad, persona_contacto, terminos_pago, observaciones, activo } = req.body;
  const [actualizado] = await db
    .update(proveedores)
    .set({
      ...(nombre !== undefined && { nombre }),
      ...(tipo_documento !== undefined && { tipo_documento }),
      ...(nit !== undefined && { nit }),
      ...(correo !== undefined && { correo }),
      ...(telefono !== undefined && { telefono }),
      ...(direccion !== undefined && { direccion }),
      ...(ciudad !== undefined && { ciudad }),
      ...(persona_contacto !== undefined && { persona_contacto }),
      ...(terminos_pago !== undefined && { terminos_pago: Number(terminos_pago) }),
      ...(observaciones !== undefined && { observaciones }),
      ...(activo !== undefined && { activo }),
    })
    .where(eq(proveedores.id, prov.id))
    .returning();

  res.json(actualizado);
});

// ── Gastos ────────────────────────────────────────────────────────────────────

// GET /api/gastos?page=1&limit=50
router.get("/", async (req, res) => {
  const page = Math.max(1, Number(req.query.page ?? 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50)));
  const offset = (page - 1) * limit;

  const rows = await db
    .select({
      id: gastos.id,
      categoria: gastos.categoria,
      descripcion: gastos.descripcion,
      monto: gastos.monto,
      iva: gastos.iva,
      total: gastos.total,
      fecha: gastos.fecha,
      fecha_vencimiento: gastos.fecha_vencimiento,
      estado: gastos.estado,
      asiento_id: gastos.asiento_id,
      pagado_at: gastos.pagado_at,
      observaciones: gastos.observaciones,
      proveedor_id: gastos.proveedor_id,
      proveedor_nombre: proveedores.nombre,
    })
    .from(gastos)
    .leftJoin(proveedores, and(eq(gastos.proveedor_id, proveedores.id), eq(proveedores.tenant_id, gastos.tenant_id)))
    .where(eq(gastos.tenant_id, req.tenantId))
    .orderBy(desc(gastos.fecha))
    .limit(limit)
    .offset(offset);

  res.json({ data: rows, page, limit });
});

// GET /api/gastos/cuentas-por-pagar — gastos pendientes de pago con vencimiento
router.get("/cuentas-por-pagar", async (req, res) => {
  const ahora = new Date().toISOString().split("T")[0];

  const rows = await db
    .select({
      id: gastos.id,
      descripcion: gastos.descripcion,
      categoria: gastos.categoria,
      total: gastos.total,
      monto: gastos.monto,
      iva: gastos.iva,
      fecha: gastos.fecha,
      fecha_vencimiento: gastos.fecha_vencimiento,
      estado: gastos.estado,
      asiento_id: gastos.asiento_id,
      pagado_at: gastos.pagado_at,
      observaciones: gastos.observaciones,
      proveedor_id: gastos.proveedor_id,
      proveedor_nombre: proveedores.nombre,
    })
    .from(gastos)
    .leftJoin(proveedores, and(eq(gastos.proveedor_id, proveedores.id), eq(proveedores.tenant_id, gastos.tenant_id)))
    .where(
      and(
        eq(gastos.tenant_id, req.tenantId),
        pendingSupplierExpense,
      ),
    )
    .orderBy(gastos.fecha_vencimiento);

  res.json(rows);
});

router.get('/mercancia', requireContableOperativo, async (req,res)=>{
  res.json(await listMerchandise(req.tenantId));
});
router.post('/mercancia/:id', financialProtocol, requireContableOperativo, async (req,res)=>{
  try {
    res.status(201).json(await settleMerchandise(req.tenantId,req.userId,req.header('Idempotency-Key')!,req.params.id,req.body));
  } catch (err) {
    res.status(409).json({error:publicErrorMessage(err,'Revisa la obligación y el pago.')});
  }
});

// GET /api/gastos/:id
router.get("/:id", async (req, res) => {
  const [row] = await db
    .select({
      gasto: gastos,
      proveedor: { id: proveedores.id, nombre: proveedores.nombre, nit: proveedores.nit },
    })
    .from(gastos)
    .leftJoin(proveedores, and(eq(gastos.proveedor_id, proveedores.id), eq(proveedores.tenant_id, gastos.tenant_id)))
    .where(and(eq(gastos.id, req.params.id), eq(gastos.tenant_id, req.tenantId)))
    .limit(1);

  if (!row) return res.status(404).json({ error: "Gasto no encontrado." });
  res.json({ ...row.gasto, proveedor: row.proveedor });
});

// POST /api/gastos
router.post("/", financialProtocol, requireContableOperativo, async (req, res) => {
  const {
    proveedor_id, categoria, descripcion, monto, iva,
    fecha, fecha_vencimiento, observaciones,
  } = req.body;

  if (!categoria || !descripcion || !monto || !fecha) {
    return res.status(400).json({ error: "Campos requeridos: categoria, descripcion, monto, fecha." });
  }

  const montoNum = Number(monto);
  const ivaNum = Number(iva ?? 0);

  if (isNaN(montoNum) || montoNum <= 0) {
    return res.status(400).json({ error: "El monto debe ser un número mayor a cero." });
  }
  if (isNaN(ivaNum) || ivaNum < 0) {
    return res.status(400).json({ error: "El IVA no puede ser negativo." });
  }

  try { await assertOwnedIds(req.tenantId, "proveedores", [proveedor_id]); }
  catch (err) {
    if (err instanceof TenantReferenceError) return res.status(422).json({ error: publicErrorMessage(err, "No se pudo completar la operación.") });
    return res.status(500).json({ error: "No se pudieron validar las referencias." });
  }

  const total = Number((montoNum + ivaNum).toFixed(2));

  try {
    await verificarPeriodoAbierto(req.tenantId, fecha as string);
  } catch (err) {
    return res.status(422).json({ error: (err as Error).message });
  }

  const nuevo=await financialOperation(req.tenantId,"gasto.create",req.header("Idempotency-Key"),req.body,async tx=>{const [row] = await tx
    .insert(gastos)
    .values({
      tenant_id: req.tenantId,
      proveedor_id: proveedor_id ?? null,
      categoria,
      descripcion,
      monto: String(montoNum),
      iva: String(ivaNum),
      total: String(total),
      fecha,
      fecha_vencimiento: fecha_vencimiento ?? null,
      estado: "borrador",
      observaciones: observaciones ?? null,
    })
    .returning();return row;});

  res.status(201).json(nuevo);
});

// PATCH /api/gastos/:id
router.patch("/:id", financialProtocol, requireContableOperativo, async (req, res) => {
  try {
    const actualizado=await financialOperation(req.tenantId,"gasto.update",req.header("Idempotency-Key"),{id:req.params.id,body:req.body},async tx=>{
  const [gasto] = await tx
    .select()
    .from(gastos)
    .where(and(eq(gastos.id, req.params.id), eq(gastos.tenant_id, req.tenantId)))
    .limit(1).for("update");

  if (!gasto) throw new Error("Gasto no encontrado.");
  if (gasto.estado === "pagado" || gasto.asiento_id) {
    throw new Error("No se puede modificar un gasto ya pagado.");
  }

  const { proveedor_id, categoria, descripcion, monto, iva, fecha, fecha_vencimiento, estado, observaciones } = req.body;

  if (estado !== undefined && estado !== "borrador" && estado !== "aprobado") {
    throw new Error("El pago requiere la operación de pago a proveedor.");
  }
  const montoNum = monto !== undefined ? Number(monto) : Number(gasto.monto);
  const ivaNum = iva !== undefined ? Number(iva) : Number(gasto.iva);

  if (monto !== undefined && (isNaN(montoNum) || montoNum <= 0)) {
    throw new Error("El monto debe ser un número mayor a cero.");
  }
  if (iva !== undefined && (isNaN(ivaNum) || ivaNum < 0)) {
    throw new Error("El IVA no puede ser negativo.");
  }

  await assertOwnedIds(req.tenantId,"proveedores",[proveedor_id],tx);
  await verificarPeriodoAbierto(req.tenantId,gasto.fecha,tx);
  await verificarPeriodoAbierto(req.tenantId,fecha??gasto.fecha,tx);

  const aprobandoAhora = estado === "aprobado" && gasto.estado !== "aprobado" && !gasto.asiento_id;

  const [actualizado] = await tx
    .update(gastos)
    .set({
      ...(proveedor_id !== undefined && { proveedor_id: proveedor_id || null }),
      ...(categoria !== undefined && { categoria }),
      ...(descripcion !== undefined && { descripcion }),
      ...(monto !== undefined && { monto: String(montoNum) }),
      ...(iva !== undefined && { iva: String(ivaNum) }),
      ...((monto !== undefined || iva !== undefined) && { total: String(Number((montoNum + ivaNum).toFixed(2))) }),
      ...(fecha !== undefined && { fecha }),
      ...(fecha_vencimiento !== undefined && { fecha_vencimiento: fecha_vencimiento || null }),
      ...(estado !== undefined && { estado }),
      ...(observaciones !== undefined && { observaciones }),
    })
    .where(eq(gastos.id, gasto.id))
    .returning();

  if (aprobandoAhora) {
    const asientoId = await crearAsientoGasto(req.tenantId, actualizado,tx);
    await tx.update(gastos).set({asiento_id:asientoId}).where(and(eq(gastos.id,actualizado.id),eq(gastos.tenant_id,req.tenantId)));
    actualizado.asiento_id=asientoId;
  }

  return actualizado;
    });res.json(actualizado);
  }catch(err){res.status(422).json({error:publicErrorMessage(err, "No se pudo actualizar el gasto.")});}
});

// PATCH /api/gastos/:id/pagar
router.patch("/:id/pagar", financialProtocol, requireContableOperativo, async (req, res) => {
  try {
   const actualizado=await financialOperation(req.tenantId,"gasto.pagar",req.header("Idempotency-Key"),{id:req.params.id,body:req.body},async tx=>{
    const [gasto]=await tx.select().from(gastos).where(and(eq(gastos.id,req.params.id),eq(gastos.tenant_id,req.tenantId))).for("update");
    if(!gasto)throw Error("Gasto no encontrado.");
    if(gasto.estado==="pagado")return gasto;
    if(gasto.estado!=="aprobado"||!gasto.asiento_id||!gasto.proveedor_id)throw Error("Primero debe existir una cuenta por pagar causada con proveedor.");
    const fecha=typeof req.body?.fecha==="string"?req.body.fecha.slice(0,10):new Date().toISOString().slice(0,10);
    await crearAsientoPagoProveedor(req.tenantId,gasto,fecha,req.body?.medio==="efectivo"?"efectivo":"banco",tx);
    return (await tx.update(gastos).set({estado:"pagado",pagado_at:new Date()}).where(and(eq(gastos.id,gasto.id),eq(gastos.tenant_id,req.tenantId))).returning())[0];
   });res.json(actualizado);
  }catch(err){res.status(422).json({error:publicErrorMessage(err, "No se pudo pagar el gasto.")});}

});

export default router;
