import {publicErrorMessage} from '../lib/safe-router.js';
import {restrictedLegacyAIFeature} from '../services/ai/legacy.js';
import valuationRouter from "./valuation.js";
import {valuationPolicy,executeValuation} from "../services/valuation.service.js";
import {financialProtocol} from "../middleware/financial-protocol.js";
import {financialOperation,type FinancialTx} from "../services/financial-operation.service.js";
import {verificarPeriodoAbierto} from "../services/contabilidad.service.js";
import { type Response } from "express";
import { Router } from "../lib/safe-router.js";
import { db, movimientos_inventario, bodegas, productos, gastos, ventas_pos, items_venta_pos } from "@workspace/db";
import { eq, and, sql, desc, gte } from "drizzle-orm";
import type Anthropic from "@anthropic-ai/sdk";
import {legacyAIClient} from "../services/ai/legacy.js";

const router = Router();
router.post('/consejo-pedido',restrictedLegacyAIFeature);
router.use("/valoracion",valuationRouter);

class StockInsuficienteError extends Error {}

// GET /api/inventario — stock actual agrupado por producto + bodega
router.get("/", async (req, res) => {
  try {
    const stock = await db
      .select({
        producto_id: movimientos_inventario.producto_id,
        bodega_id: movimientos_inventario.bodega_id,
        producto_nombre: productos.nombre,
        producto_codigo: productos.codigo,
        bodega_nombre: bodegas.nombre,
        stock: sql<string>`
          SUM(
            CASE
              WHEN ${movimientos_inventario.tipo} = 'entrada' THEN ${movimientos_inventario.cantidad}
              WHEN ${movimientos_inventario.tipo} = 'salida'  THEN -${movimientos_inventario.cantidad}
              WHEN ${movimientos_inventario.tipo} = 'ajuste'  THEN ${movimientos_inventario.cantidad}
              ELSE 0
            END
          )
        `.mapWith(Number),
      })
      .from(movimientos_inventario)
      .innerJoin(productos, and(eq(movimientos_inventario.producto_id, productos.id), eq(productos.tenant_id, movimientos_inventario.tenant_id)))
      .innerJoin(bodegas, and(eq(movimientos_inventario.bodega_id, bodegas.id), eq(bodegas.tenant_id, movimientos_inventario.tenant_id)))
      .where(eq(movimientos_inventario.tenant_id, req.tenantId))
      .groupBy(
        movimientos_inventario.producto_id,
        movimientos_inventario.bodega_id,
        productos.nombre,
        productos.codigo,
        bodegas.nombre,
      )
      .orderBy(productos.nombre, bodegas.nombre);

    res.json(stock);
  } catch (err) {
    console.error("Error en GET /inventario:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// GET /api/inventario/consistencia — compara el saldo operativo del producto
// con el kardex. Es deliberadamente de solo lectura: una diferencia histórica
// requiere revisión antes de alterar existencias.
router.get("/consistencia", async (req, res) => {
  try {
    const filas = await db
      .select({
        producto_id: productos.id,
        codigo: productos.codigo,
        nombre: productos.nombre,
        stock_operativo: productos.stock_actual,
        stock_kardex: sql<number>`COALESCE(SUM(
          CASE
            WHEN ${movimientos_inventario.tipo} = 'entrada' THEN ${movimientos_inventario.cantidad}
            WHEN ${movimientos_inventario.tipo} = 'salida' THEN -${movimientos_inventario.cantidad}
            WHEN ${movimientos_inventario.tipo} = 'ajuste' THEN ${movimientos_inventario.cantidad}
            ELSE 0
          END
        ), 0)`.mapWith(Number),
      })
      .from(productos)
      .leftJoin(movimientos_inventario, and(
        eq(movimientos_inventario.producto_id, productos.id),
        eq(movimientos_inventario.tenant_id, req.tenantId),
      ))
      .where(and(eq(productos.tenant_id, req.tenantId), eq(productos.tipo, "producto")))
      .groupBy(productos.id, productos.codigo, productos.nombre, productos.stock_actual);

    const diferencias = filas
      .map((fila) => {
        const stock_operativo = Number(fila.stock_operativo ?? 0);
        const diferencia = stock_operativo - fila.stock_kardex;
        return { ...fila, stock_operativo, diferencia };
      })
      .filter((fila) => Math.abs(fila.diferencia) > 0.0001)
      .sort((a, b) => Math.abs(b.diferencia) - Math.abs(a.diferencia));
    const items = diferencias.slice(0, 100);

    res.json({
      total_productos: filas.length,
      con_desfase: diferencias.length,
      truncado: diferencias.length > items.length,
      items,
    });
  } catch (err) {
    console.error("Error en GET /inventario/consistencia:", err);
    res.status(500).json({ error: "No se pudo verificar la consistencia del inventario." });
  }
});

// GET /api/inventario/kardex/:producto_id — movimientos cronológicos con saldo acumulado
router.get("/kardex/:producto_id", async (req, res) => {
  try {
    const { producto_id } = req.params;
    const { bodega_id } = req.query as { bodega_id?: string };

    const [producto] = await db
      .select({ id: productos.id, nombre: productos.nombre, codigo: productos.codigo })
      .from(productos)
      .where(and(eq(productos.id, producto_id), eq(productos.tenant_id, req.tenantId)))
      .limit(1);

    if (!producto) return res.status(404).json({ error: "Producto no encontrado." });

    const condicion = bodega_id
      ? and(
          eq(movimientos_inventario.tenant_id, req.tenantId),
          eq(movimientos_inventario.producto_id, producto_id),
          eq(movimientos_inventario.bodega_id, bodega_id),
        )
      : and(
          eq(movimientos_inventario.tenant_id, req.tenantId),
          eq(movimientos_inventario.producto_id, producto_id),
        );

    const movimientos = await db
      .select({
        id: movimientos_inventario.id,
        tipo: movimientos_inventario.tipo,
        cantidad: movimientos_inventario.cantidad,
        costo_unitario: movimientos_inventario.costo_unitario,
        referencia_tipo: movimientos_inventario.referencia_tipo,
        referencia_id: movimientos_inventario.referencia_id,
        observaciones: movimientos_inventario.observaciones,
        created_at: movimientos_inventario.created_at,
        bodega: { id: bodegas.id, nombre: bodegas.nombre },
      })
      .from(movimientos_inventario)
      .innerJoin(bodegas, and(eq(movimientos_inventario.bodega_id, bodegas.id), eq(bodegas.tenant_id, movimientos_inventario.tenant_id)))
      .where(condicion)
      .orderBy(movimientos_inventario.created_at);

    // Calcular saldo acumulado
    let saldo = 0;
    const kardex = movimientos.map((m) => {
      const cant = Number(m.cantidad);
      const delta = m.tipo === "salida" ? -cant : cant;
      saldo += delta;
      return { ...m, delta, saldo_acumulado: saldo };
    });

    res.json({ producto, kardex });
  } catch (err) {
    console.error("Error en GET /inventario/kardex:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// GET /api/inventario/movimientos — historial completo
router.get("/movimientos", async (req, res) => {
  try {
    const movimientos = await db
      .select({
        id: movimientos_inventario.id,
        tipo: movimientos_inventario.tipo,
        cantidad: movimientos_inventario.cantidad,
        costo_unitario: movimientos_inventario.costo_unitario,
        referencia_tipo: movimientos_inventario.referencia_tipo,
        referencia_id: movimientos_inventario.referencia_id,
        observaciones: movimientos_inventario.observaciones,
        created_at: movimientos_inventario.created_at,
        producto: { id: productos.id, nombre: productos.nombre, codigo: productos.codigo },
        bodega: { id: bodegas.id, nombre: bodegas.nombre },
      })
      .from(movimientos_inventario)
      .innerJoin(productos, and(eq(movimientos_inventario.producto_id, productos.id), eq(productos.tenant_id, movimientos_inventario.tenant_id)))
      .innerJoin(bodegas, and(eq(movimientos_inventario.bodega_id, bodegas.id), eq(bodegas.tenant_id, movimientos_inventario.tenant_id)))
      .where(eq(movimientos_inventario.tenant_id, req.tenantId))
      .orderBy(desc(movimientos_inventario.created_at))
      .limit(200);

    res.json(movimientos);
  } catch (err) {
    console.error("Error en GET /inventario/movimientos:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// POST /api/inventario/entrada
router.post("/entrada", financialProtocol, async (req, res) => {
  try {
    const managed=await db.execute(sql`SELECT tenant_id FROM fin002_policies WHERE tenant_id=${req.tenantId}::uuid`);
    if(managed.length){const result=await executeValuation(req.tenantId,{kind:'receipt',date:req.body.fecha??new Date().toISOString().slice(0,10),evidence:req.body.observaciones,lines:[{product_id:req.body.producto_id,warehouse_id:req.body.bodega_id,quantity:String(req.body.cantidad),unit_cost:req.body.costo_unitario==null?undefined:String(req.body.costo_unitario)}]},req.header("Idempotency-Key")!);return res.status(201).json(result);}

    const { bodega_id, producto_id, cantidad, costo_unitario, observaciones } = req.body;

    if (!bodega_id || !producto_id || !cantidad) {
      return res.status(400).json({ error: "Campos requeridos: bodega_id, producto_id, cantidad." });
    }

    if (Number(cantidad) <= 0) {
      return res.status(400).json({ error: "La cantidad debe ser mayor a cero." });
    }

    if (!(await assertPertenece(req.tenantId, bodega_id, producto_id, res))) return;

    const nuevo = await registrarMovimientoConSaldo({
      operationKey:req.header("Idempotency-Key"), tenantId: req.tenantId, bodegaId: bodega_id, productoId: producto_id,
      tipo: "entrada", cantidad: Number(cantidad), costoUnitario: costo_unitario,
      observaciones,
    });

    res.status(201).json(nuevo);
  } catch (err) {
    if (err instanceof StockInsuficienteError) return res.status(409).json({ error: publicErrorMessage(err, "No se pudo completar la operación."), code: "STOCK_INSUFICIENTE" });
    console.error("Error en POST /inventario/entrada:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// POST /api/inventario/salida
router.post("/salida", financialProtocol, async (req, res) => {
  try {
    const managed=await db.execute(sql`SELECT tenant_id FROM fin002_policies WHERE tenant_id=${req.tenantId}::uuid`);
    if(managed.length){const result=await executeValuation(req.tenantId,{kind:'adjustment_loss',date:req.body.fecha??new Date().toISOString().slice(0,10),evidence:req.body.observaciones,lines:[{product_id:req.body.producto_id,warehouse_id:req.body.bodega_id,quantity:String(req.body.cantidad),unit_cost:req.body.costo_unitario==null?undefined:String(req.body.costo_unitario)}]},req.header("Idempotency-Key")!);return res.status(201).json(result);}

    const { bodega_id, producto_id, cantidad, observaciones } = req.body;

    if (!bodega_id || !producto_id || !cantidad) {
      return res.status(400).json({ error: "Campos requeridos: bodega_id, producto_id, cantidad." });
    }

    if (Number(cantidad) <= 0) {
      return res.status(400).json({ error: "La cantidad debe ser mayor a cero." });
    }

    if (!(await assertPertenece(req.tenantId, bodega_id, producto_id, res))) return;

    const nuevo = await registrarMovimientoConSaldo({
      operationKey:req.header("Idempotency-Key"), tenantId: req.tenantId, bodegaId: bodega_id, productoId: producto_id,
      tipo: "salida", cantidad: Number(cantidad), observaciones,
    });

    res.status(201).json(nuevo);
  } catch (err) {
    if (err instanceof StockInsuficienteError) return res.status(409).json({ error: publicErrorMessage(err, "No se pudo completar la operación."), code: "STOCK_INSUFICIENTE" });
    console.error("Error en POST /inventario/salida:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// POST /api/inventario/ajuste — cantidad puede ser negativa para reducir
router.post("/ajuste", financialProtocol, async (req, res) => {
  try {
    const managed=await db.execute(sql`SELECT tenant_id FROM fin002_policies WHERE tenant_id=${req.tenantId}::uuid`);
    if(managed.length){const result=await executeValuation(req.tenantId,{kind:Number(req.body.cantidad)>0?'adjustment_gain':'adjustment_loss',date:req.body.fecha??new Date().toISOString().slice(0,10),evidence:req.body.observaciones,lines:[{product_id:req.body.producto_id,warehouse_id:req.body.bodega_id,quantity:String(req.body.cantidad),unit_cost:req.body.costo_unitario==null?undefined:String(req.body.costo_unitario)}]},req.header("Idempotency-Key")!);return res.status(201).json(result);}

    const { bodega_id, producto_id, cantidad, observaciones } = req.body;

    if (!bodega_id || !producto_id || cantidad == null) {
      return res.status(400).json({ error: "Campos requeridos: bodega_id, producto_id, cantidad." });
    }

    if (!(await assertPertenece(req.tenantId, bodega_id, producto_id, res))) return;

    if (!Number.isFinite(Number(cantidad)) || Number(cantidad) === 0) {
      return res.status(400).json({ error: "El ajuste debe ser un número distinto de cero." });
    }

    const nuevo = await registrarMovimientoConSaldo({
      operationKey:req.header("Idempotency-Key"), tenantId: req.tenantId, bodegaId: bodega_id, productoId: producto_id,
      tipo: "ajuste", cantidad: Number(cantidad), observaciones,
    });

    res.status(201).json(nuevo);
  } catch (err) {
    if (err instanceof StockInsuficienteError) return res.status(409).json({ error: publicErrorMessage(err, "No se pudo completar la operación."), code: "STOCK_INSUFICIENTE" });
    console.error("Error en POST /inventario/ajuste:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// POST /api/inventario/recibir-lote
// Body: { bodega_id, items: [{producto_id, cantidad, precio_costo, nuevo_precio_venta?}],
//         proveedor_nombre?, fecha?, observaciones?, crear_gasto? }
router.post("/recibir-lote", financialProtocol, async (req, res) => {
  try {
    const {
      bodega_id,
      items,
      proveedor_nombre,
      fecha,
      observaciones,
      crear_gasto = true,
    } = req.body as {
      bodega_id: string;
      items: { producto_id: string; cantidad: number; precio_costo: number; nuevo_precio_venta?: number }[];
      proveedor_nombre?: string;
      fecha?: string;
      observaciones?: string;
      crear_gasto?: boolean;
    };

    if (!bodega_id || !items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "bodega_id e items son requeridos." });
    }

    const [bodega] = await db
      .select({ id: bodegas.id })
      .from(bodegas)
      .where(and(eq(bodegas.id, bodega_id), eq(bodegas.tenant_id, req.tenantId)))
      .limit(1);
    if (!bodega) return res.status(404).json({ error: "Bodega no encontrada." });

    const policy=await db.execute(sql`SELECT tenant_id FROM fin002_policies WHERE tenant_id=${req.tenantId}::uuid`);
    if(policy.length){if(items.some(i=>i.nuevo_precio_venta!=null))return res.status(422).json({error:'Cambiar el precio comercial requiere una operación explícita independiente.'});if(crear_gasto) return res.status(409).json({error:"Compra valorizada requiere contrapartida y conciliación de proveedor; no se crea gasto duplicado. Envía crear_gasto=false."});const result=await executeValuation(req.tenantId,{kind:"receipt",date:fecha??new Date().toISOString().slice(0,10),evidence:observaciones,lines:items.map(i=>({product_id:i.producto_id,warehouse_id:bodega_id,quantity:String(i.cantidad),unit_cost:String(i.precio_costo)}))},req.header("Idempotency-Key")!);return res.status(201).json(result);}
    const result=await financialOperation(req.tenantId,"inventory.receive",req.header("Idempotency-Key"),req.body,async tx=>{
    await verificarPeriodoAbierto(req.tenantId,fecha??new Date().toISOString().slice(0,10),tx);
    const fechaUso = fecha ?? new Date().toISOString().slice(0, 10);
    let totalCosto = 0;

    for (const item of items) {
      const { producto_id, cantidad, precio_costo, nuevo_precio_venta } = item;

      const [prod] = await tx
        .select({ id: productos.id })
        .from(productos)
        .where(and(eq(productos.id, producto_id), eq(productos.tenant_id, req.tenantId)))
        .limit(1);
      if (!prod) throw Error(`Producto ${producto_id} no encontrado.`);

      await registrarMovimientoConSaldo({
        tenantId: req.tenantId,
        bodegaId: bodega_id,
        productoId: producto_id,
        tipo: "entrada",
        cantidad: Number(cantidad),
        costoUnitario: precio_costo,
        referenciaTipo: "compra_proveedor",
        observaciones: proveedor_nombre ? `Compra a ${proveedor_nombre}` : (observaciones ?? null),
      },tx);

      totalCosto += cantidad * precio_costo;

      if (nuevo_precio_venta != null && nuevo_precio_venta > 0) {
        await tx
          .update(productos)
          .set({ precio_venta: String(nuevo_precio_venta) })
          .where(and(eq(productos.id, producto_id), eq(productos.tenant_id, req.tenantId)));
      }
    }

    let gastoId: string | null = null;
    if (crear_gasto && totalCosto > 0) {
      const desc = proveedor_nombre
        ? `Compra de mercancía — ${proveedor_nombre}`
        : "Compra de mercancía (recepción con IA)";
      const [nuevoGasto] = await tx
        .insert(gastos)
        .values({
          tenant_id: req.tenantId,
          categoria: "compra_mercancia",
          descripcion: desc,
          monto: String(totalCosto),
          iva: "0",
          total: String(totalCosto),
          fecha: fechaUso,
          estado: "borrador",
          observaciones: observaciones ?? null,
        })
        .returning({ id: gastos.id });
      gastoId = nuevoGasto.id;
    }

    return {ok:true,items_creados:items.length,total_costo:totalCosto,gasto_id:gastoId};
    });
    return res.status(201).json(result);
  } catch (err) {
    if (err instanceof Error && err.message === "VALUATION_OPENING_REQUIRED") {
      return res.status(409).json({ code: err.message, error: "Antes de recibir el lote, completa la apertura de valoración del inventario con el responsable contable." });
    }
    if (err instanceof Error && err.message === "ACCOUNTING_POLICY_REVIEW_REQUIRED") {
      return res.status(409).json({ code: err.message, error: "La política de valoración requiere revisión contable antes de recibir el lote." });
    }
    console.error("Error en POST /inventario/recibir-lote:", err);
    return res.status(500).json({ error: "Error interno del servidor." });
  }
});

// Verifica que la bodega y el producto pertenezcan al tenant
async function assertPertenece(
  tenantId: string,
  bodegaId: string,
  productoId: string,
  res: Response,
): Promise<boolean> {
  const [bodega] = await db
    .select({ id: bodegas.id })
    .from(bodegas)
    .where(and(eq(bodegas.id, bodegaId), eq(bodegas.tenant_id, tenantId)))
    .limit(1);

  if (!bodega) {
    res.status(404).json({ error: "Bodega no encontrada." });
    return false;
  }

  const [producto] = await db
    .select({ id: productos.id })
    .from(productos)
    .where(and(eq(productos.id, productoId), eq(productos.tenant_id, tenantId)))
    .limit(1);

  if (!producto) {
    res.status(404).json({ error: "Producto no encontrado." });
    return false;
  }

  return true;
}

type MovimientoConSaldo = {
  operationKey?:string;
  tenantId: string;
  bodegaId: string;
  productoId: string;
  tipo: "entrada" | "salida" | "ajuste";
  cantidad: number;
  costoUnitario?: number | string | null;
  referenciaTipo?: string;
  observaciones?: string | null;
};

/**
 * Mantiene el saldo operacional y el kardex en la misma transacción. Los
 * saldos históricos no se modifican aquí: la conciliación inicial sigue siendo
 * una acción auditada y separada.
 */
async function registrarMovimientoConSaldo(input: MovimientoConSaldo,executor?:FinancialTx) {
  const delta = input.tipo === "salida" ? -input.cantidad : input.cantidad;
  if (!Number.isFinite(delta) || delta === 0) throw new Error("Movimiento de inventario inválido.");

  const run=async (tx:FinancialTx) => {
    const compat=await tx.execute(sql`SELECT tenant_id FROM fin002_legacy_compat WHERE tenant_id=${input.tenantId}::uuid AND enabled=true AND length(trim(evidence))>0`);if(!compat.length)throw Error('VALUATION_OPENING_REQUIRED');
    await verificarPeriodoAbierto(input.tenantId,new Date().toISOString().slice(0,10),tx);
    // Serializa salidas concurrentes del mismo producto en la misma bodega.
    // El producto conserva el saldo global por compatibilidad, pero la fuente
    // de disponibilidad para una salida es el kardex de esa bodega.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`stock_${input.tenantId}_${input.bodegaId}_${input.productoId}`}))`);
    if (delta < 0) {
      const saldoRows = await tx.execute(sql`
        SELECT COALESCE(SUM(CASE WHEN tipo = 'salida' THEN -cantidad ELSE cantidad END), 0) AS saldo
        FROM movimientos_inventario
        WHERE tenant_id = ${input.tenantId}
          AND bodega_id = ${input.bodegaId}
          AND producto_id = ${input.productoId}
      `) as unknown as Array<{ saldo: number | string }>;
      if (Number(saldoRows[0]?.saldo ?? 0) < Math.abs(delta)) {
        throw new StockInsuficienteError("Stock insuficiente en esta bodega.");
      }
    }
    const condiciones = [
      eq(productos.id, input.productoId),
      eq(productos.tenant_id, input.tenantId),
    ];
    if (delta < 0) condiciones.push(gte(productos.stock_actual, String(Math.abs(delta))));

    const [actualizado] = await tx
      .update(productos)
      .set({ stock_actual: sql`COALESCE(${productos.stock_actual}, 0) + ${delta}` })
      .where(and(...condiciones))
      .returning({ id: productos.id });

    if (!actualizado) throw new StockInsuficienteError("Stock insuficiente para registrar esta salida.");

    const [movimiento] = await tx.insert(movimientos_inventario).values({
      tenant_id: input.tenantId,
      bodega_id: input.bodegaId,
      producto_id: input.productoId,
      tipo: input.tipo,
      cantidad: String(input.cantidad),
      costo_unitario: input.costoUnitario != null ? String(input.costoUnitario) : null,
      referencia_tipo: input.referenciaTipo ?? "ajuste_manual",
      observaciones: input.observaciones ?? null,
    }).returning();

    return movimiento;
  };
  return executor?run(executor):financialOperation(input.tenantId,"inventory."+input.tipo,input.operationKey,input,run);
}

// ── Asesor de pedidos con IA ──────────────────────────────────────────────────
router.post("/consejo-pedido", async (req, res) => {
  const { presupuesto } = req.body as { presupuesto?: number };
  if (!presupuesto || presupuesto <= 0) {
    return res.status(400).json({ error: "Ingresa un presupuesto válido mayor a 0." });
  }

  try {
    // Productos activos del tenant
    const prods = await db
      .select({
        id: productos.id,
        nombre: productos.nombre,
        codigo: productos.codigo,
        precio_base: productos.precio_base,
        costo_adquisicion:productos.costo_adquisicion,
        precio_venta: productos.precio_venta,
        stock_actual: productos.stock_actual,
        unidad: productos.unidad,
      })
      .from(productos)
      .where(and(eq(productos.tenant_id, req.tenantId), eq(productos.activo, true)));

    // Ventas últimos 30 días (por tenant, no por bodega)
    const hace30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const ventasRecientes = await db
      .select({
        producto_id: items_venta_pos.producto_id,
        total_vendido: sql<string>`sum(${items_venta_pos.cantidad})`,
        ingresos: sql<string>`sum(${items_venta_pos.total})`,
      })
      .from(items_venta_pos)
      .innerJoin(ventas_pos, eq(items_venta_pos.venta_id, ventas_pos.id))
      .where(and(
        eq(ventas_pos.tenant_id, req.tenantId),
        eq(ventas_pos.estado, "completada"),
        gte(ventas_pos.created_at, hace30),
      ))
      .groupBy(items_venta_pos.producto_id);

    const ventasMap: Record<string, { total_vendido: number; ingresos: number }> = {};
    for (const v of ventasRecientes) {
      if (v.producto_id) ventasMap[v.producto_id] = {
        total_vendido: Number(v.total_vendido),
        ingresos: Number(v.ingresos),
      };
    }

    if(prods.some(p=>p.costo_adquisicion===null))return res.status(409).json({error:"COST_UNKNOWN_OPENING_REQUIRED",profit_verified:false});
    // Estimación comercial de última adquisición, no rentabilidad ni promedio contable.
    const analisis = prods.map((p) => {
      const venta = ventasMap[p.id] ?? { total_vendido: 0, ingresos: 0 };
      const costo = Number(p.costo_adquisicion);
      const precioVenta = Number(p.precio_venta ?? p.precio_base);
      const margen = precioVenta > 0 ? ((precioVenta - costo) / precioVenta) * 100 : 0;
      return {
        nombre: p.nombre,
        codigo: p.codigo,
        stock_actual: Number(p.stock_actual ?? 0),
        unidad: p.unidad ?? "und",
        costo_unitario: costo,
        precio_venta: precioVenta,
        margen_pct: Math.round(margen),
        unidades_vendidas_30d: venta.total_vendido,
        ingresos_30d: venta.ingresos,
        rotacion: venta.total_vendido > 0 ? "alta" : "sin_ventas",
      };
    }).sort((a, b) => b.unidades_vendidas_30d - a.unidades_vendidas_30d);

    // Solo enviamos los primeros 50 a Claude para no exceder tokens
    const resumenProductos = analisis.slice(0, 50).map((p) =>
      `- ${p.nombre} (${p.codigo}): stock ${p.stock_actual} ${p.unidad}, última adquisición (estimada) $${p.costo_unitario.toLocaleString("es-CO")}, margen estimado ${p.margen_pct}%, vendido ${p.unidades_vendidas_30d} ${p.unidad} en 30 días`
    ).join("\n");

    const prompt = `Eres un asesor de inventarios para tiendas de barrio y pequeños comercios colombianos.

No declares rentabilidad verificada: los costos son referencias de última adquisición, no costos contables valorizados.
DATOS DE LA TIENDA (últimos 30 días):
${resumenProductos}

PRESUPUESTO DISPONIBLE PARA PEDIDO: $${presupuesto.toLocaleString("es-CO")} COP

Analiza los datos y genera un consejo de pedido concreto. Responde ÚNICAMENTE con JSON válido con esta estructura:
{
  "resumen": "2-3 oraciones explicando la situación general del inventario",
  "alertas": ["producto que se está agotando", "otro alerta importante"],
  "recomendaciones": [
    {
      "producto": "nombre del producto",
      "cantidad_sugerida": número,
      "motivo": "razón breve",
      "costo_estimado": número en COP,
      "prioridad": "alta" | "media" | "baja"
    }
  ],
  "costo_total_sugerido": número en COP (debe ser <= presupuesto),
  "presupuesto_restante": número en COP,
  "consejo_general": "consejo práctico de 1-2 oraciones"
}

Reglas:
- No superes el presupuesto total
- Prioriza productos de alta rotación que estén bajos en stock
- Incluye mínimo 3 y máximo 10 productos en recomendaciones
- Si un producto tiene 0 ventas en 30 días, no lo incluyas salvo que sea esencial`;

    const anthropic = legacyAIClient;
    const message = await anthropic.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 1024,
      messages: [{ role: "user", content: prompt }],
    });

    const text = message.content[0].type === "text" ? message.content[0].text.trim() : "";
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return res.status(500).json({ error: "La IA no generó una respuesta válida." });

    const consejo = JSON.parse(jsonMatch[0]) as Record<string, unknown>;

    // También devolvemos la tabla de análisis para que el frontend la pueda mostrar
    res.json({ consejo, analisis: analisis.slice(0, 30) });
  } catch (err) {
    console.error("[consejo-pedido]", err);
    res.status(500).json({ error: "Error al generar el consejo. Verifica la clave API." });
  }
});

export default router;
