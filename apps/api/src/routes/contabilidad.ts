import {publicErrorMessage} from '../lib/safe-router.js';
import {recordInput,searchPage} from '../lib/record-input.js';
import {financialOperation} from "../services/financial-operation.service.js";
import {financialReport,financialPeriodComparison,previewAnnualClose,addMoney,subtractMoney} from "../services/financial-reports.service.js";
import {financialProtocol} from "../middleware/financial-protocol.js";
import {financialSnapshot} from "../services/financial-query.service.js";
import { assertOwnedIds, TenantReferenceError } from "../services/tenant-references.service.js";
import { Router } from "../lib/safe-router.js";
import { db, asientos_contables, lineas_asiento, cuentas_contables, periodos_contables, gastos, facturas, ventas_pos, items_venta_pos } from "@workspace/db";
import { eq, and, gte, lte, isNull, isNotNull, or, desc, sum, inArray, sql, count , ilike} from "drizzle-orm";
import { requireAccountingLevel, requireContableOperativo } from "../middleware/require-plan-feature.js";
import { revertirAsiento, crearAsientoManual, crearAsientoFactura, crearAsientoVentaPOS, crearAsientoAnulacionVentaPOS, siguienteNumeroAsiento } from "../services/contabilidad.service.js";
import * as XLSX from "xlsx";

const router = Router();

router.get('/consultas-financieras',requireAccountingLevel(1),requireContableOperativo,async(req,res)=>{try{return res.json(await financialPeriodComparison(req.tenantId,{from:String(req.query.desde),to:String(req.query.hasta)},{from:String(req.query.comparar_desde),to:String(req.query.comparar_hasta)}));}catch(err){return res.status(422).json({error:publicErrorMessage(err, 'Fechas inválidas')});}});
router.get("/diagnostico-financiero",requireAccountingLevel(1),requireContableOperativo,async(req,res)=>{
 try{return res.json(await financialSnapshot(req.tenantId,typeof req.query.fecha==="string"?req.query.fecha:new Date().toISOString().slice(0,10)));}catch(err){return res.status(422).json({error:publicErrorMessage(err, "No se pudo consultar.")});}
});
router.post("/asientos/:id/revertir", financialProtocol,requireAccountingLevel(1),requireContableOperativo,async(req,res)=>{
 try{return res.status(201).json({id:await financialOperation(req.tenantId,"ledger.reverse",req.header("Idempotency-Key"),{id:req.params.id,...req.body},tx=>revertirAsiento(req.tenantId,req.params.id as string,String(req.body.fecha??""),String(req.body.motivo??""),tx))});}catch(err){return res.status(422).json({error:publicErrorMessage(err, "No se pudo revertir.")});}
});

// POST /api/contabilidad/asientos — ajustes manuales con partida doble.
router.post("/asientos", financialProtocol, requireAccountingLevel(1), requireContableOperativo, async (req, res) => {
  try {
    const id = await financialOperation(req.tenantId,"ledger.manual",req.header("Idempotency-Key"),req.body,tx=>crearAsientoManual(req.tenantId, req.body,tx));
    res.status(201).json({ id, mensaje: "Asiento manual registrado correctamente." });
  } catch (err) {
    const message = publicErrorMessage(err, "No fue posible registrar el asiento.");
    res.status((err as { status?: number })?.status ?? 422).json({ error: message });
  }
});

// POST /api/contabilidad/sincronizar-asientos — recupera asientos automáticos pendientes.
// Nunca modifica documentos aceptados; solo crea el asiento faltante y conserva el detalle de fallos.
router.post("/sincronizar-asientos", requireAccountingLevel(1), requireContableOperativo, async (req, res) => {
  try {
    const desde = typeof req.body?.desde === "string" ? req.body.desde : undefined;
    const hasta = typeof req.body?.hasta === "string" ? req.body.hasta : undefined;
    const conditions = [eq(facturas.tenant_id, req.tenantId), eq(facturas.estado, "aceptada"), isNull(facturas.asiento_id)];
    if (desde) conditions.push(gte(facturas.fecha_emision, new Date(desde)));
    if (hasta) {
      const fin = new Date(hasta);
      fin.setHours(23, 59, 59, 999);
      conditions.push(lte(facturas.fecha_emision, fin));
    }
    const pendientes = await db.select().from(facturas).where(and(...conditions)).limit(100);
    const reparadas: string[] = [];
    const errores: { factura_id: string; numero: string; error: string }[] = [];
    for (const factura of pendientes) {
      try {
        const asientoId = await crearAsientoFactura(req.tenantId, factura);
        await db.update(facturas).set({ asiento_id: asientoId }).where(eq(facturas.id, factura.id));
        reparadas.push(factura.id);
      } catch (err) {
        errores.push({ factura_id: factura.id, numero: factura.numero, error: publicErrorMessage(err, "Error desconocido") });
      }
    }
    const condicionesPos = [eq(ventas_pos.tenant_id, req.tenantId), eq(ventas_pos.estado, "completada"), isNull(ventas_pos.asiento_id)];
    if (desde) condicionesPos.push(gte(ventas_pos.created_at, new Date(desde)));
    if (hasta) {
      const fin = new Date(hasta);
      fin.setHours(23, 59, 59, 999);
      condicionesPos.push(lte(ventas_pos.created_at, fin));
    }
    const ventasPendientes = await db.select().from(ventas_pos).where(and(...condicionesPos)).limit(100);
    for (const venta of ventasPendientes) {
      try {
        const [impuestosVenta] = await db.select({ impoconsumo: sum(items_venta_pos.impoconsumo_valor) })
          .from(items_venta_pos).where(eq(items_venta_pos.venta_id, venta.id));
        const asientoId = await crearAsientoVentaPOS(req.tenantId, venta, Number(impuestosVenta?.impoconsumo ?? 0));
        await db.update(ventas_pos).set({ asiento_id: asientoId }).where(eq(ventas_pos.id, venta.id));
        reparadas.push(venta.id);
      } catch (err) {
        errores.push({ factura_id: venta.id, numero: venta.numero, error: publicErrorMessage(err, "Error desconocido") });
      }
    }
    const condicionesAnuladas = [eq(ventas_pos.tenant_id, req.tenantId), eq(ventas_pos.estado, "anulada"), isNotNull(ventas_pos.asiento_id)];
    if (desde) condicionesAnuladas.push(gte(ventas_pos.created_at, new Date(desde)));
    if (hasta) {
      const fin = new Date(hasta);
      fin.setHours(23, 59, 59, 999);
      condicionesAnuladas.push(lte(ventas_pos.created_at, fin));
    }
    const anulaciones = await db.select().from(ventas_pos).where(and(...condicionesAnuladas)).limit(100);
    for (const venta of anulaciones) {
      try {
        const [impuestosVenta] = await db.select({ impoconsumo: sum(items_venta_pos.impoconsumo_valor) })
          .from(items_venta_pos).where(eq(items_venta_pos.venta_id, venta.id));
        await crearAsientoAnulacionVentaPOS(req.tenantId, venta, Number(impuestosVenta?.impoconsumo ?? 0));
      } catch (err) {
        errores.push({ factura_id: venta.id, numero: venta.numero, error: publicErrorMessage(err, "Error desconocido") });
      }
    }
    res.json({ encontradas: pendientes.length + ventasPendientes.length + anulaciones.length, reparadas: reparadas.length, anulaciones_verificadas: anulaciones.length, errores });
  } catch (err) {
    console.error("Error al sincronizar asientos:", err);
    res.status(500).json({ error: "No fue posible sincronizar los asientos automáticos." });
  }
});

// GET /api/contabilidad/cierre-mensual — lista de control, no cierra ni altera información.
router.get("/cierre-mensual", requireAccountingLevel(1), requireContableOperativo, async (req, res) => {
  try {
    const hoy = new Date().toISOString().slice(0, 10);
    const desde = (req.query.desde as string | undefined) ?? `${hoy.slice(0, 7)}-01`;
    const hasta = (req.query.hasta as string | undefined) ?? hoy;
    const [pendientesPago, sinAsiento, facturasSinAsiento, ventasPosSinAsiento, periodosAbiertos] = await Promise.all([
      db.select({ id: gastos.id, descripcion: gastos.descripcion, total: gastos.total, fecha_vencimiento: gastos.fecha_vencimiento })
        .from(gastos).where(and(eq(gastos.tenant_id, req.tenantId), eq(gastos.estado, "aprobado"), isNull(gastos.pagado_at))),
      db.select({ id: gastos.id, descripcion: gastos.descripcion, fecha: gastos.fecha })
        .from(gastos).where(and(eq(gastos.tenant_id, req.tenantId), eq(gastos.estado, "aprobado"), isNull(gastos.asiento_id), gte(gastos.fecha, desde), lte(gastos.fecha, hasta))),
      db.select({ id: facturas.id, numero: facturas.numero, fecha_emision: facturas.fecha_emision })
        .from(facturas).where(and(eq(facturas.tenant_id, req.tenantId), eq(facturas.estado, "aceptada"), isNull(facturas.asiento_id), gte(facturas.fecha_emision, new Date(desde)), lte(facturas.fecha_emision, new Date(`${hasta}T23:59:59.999Z`)))),
      db.select({ id: ventas_pos.id, numero: ventas_pos.numero, created_at: ventas_pos.created_at })
        .from(ventas_pos).where(and(eq(ventas_pos.tenant_id, req.tenantId), eq(ventas_pos.estado, "completada"), isNull(ventas_pos.asiento_id), gte(ventas_pos.created_at, new Date(desde)), lte(ventas_pos.created_at, new Date(`${hasta}T23:59:59.999Z`)))),
      db.select({ id: periodos_contables.id, nombre: periodos_contables.nombre, fecha_inicio: periodos_contables.fecha_inicio, fecha_fin: periodos_contables.fecha_fin })
        .from(periodos_contables).where(and(eq(periodos_contables.tenant_id, req.tenantId), eq(periodos_contables.estado, "abierto"), lte(periodos_contables.fecha_inicio, hasta), gte(periodos_contables.fecha_fin, desde))),
    ]);
    res.json({ periodo: { desde, hasta }, resumen: { cuentas_por_pagar: pendientesPago.length, gastos_sin_asiento: sinAsiento.length, facturas_sin_asiento: facturasSinAsiento.length, ventas_pos_sin_asiento: ventasPosSinAsiento.length, periodos_abiertos: periodosAbiertos.length }, pendientes_pago: pendientesPago, gastos_sin_asiento: sinAsiento, facturas_sin_asiento: facturasSinAsiento, ventas_pos_sin_asiento: ventasPosSinAsiento, periodos_abiertos: periodosAbiertos });
  } catch (err) {
    console.error("Error en GET /cierre-mensual:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// Libro diario — todos los asientos del periodo con sus líneas
router.get("/diario", requireAccountingLevel(1), requireContableOperativo, async (req, res) => {
  try {
    const { desde, hasta } = req.query as { desde?: string; hasta?: string };

    const condiciones = [eq(asientos_contables.tenant_id, req.tenantId)];
    if (desde) condiciones.push(gte(asientos_contables.fecha, desde));
    if (hasta) condiciones.push(lte(asientos_contables.fecha, hasta));

    const asientos = await db
      .select()
      .from(asientos_contables)
      .where(and(...condiciones))
      .orderBy(asientos_contables.fecha, asientos_contables.numero);

    const asientoIds = asientos.map((a) => a.id);
    if (asientoIds.length === 0) return res.json([]);

    const lineas = await db
      .select({ linea: lineas_asiento, cuenta: cuentas_contables })
      .from(lineas_asiento)
      .innerJoin(cuentas_contables, eq(lineas_asiento.cuenta_id, cuentas_contables.id))
      .where(inArray(lineas_asiento.asiento_id, asientoIds));

    // Agrupar líneas por asiento
    const lineaMap = new Map<string, typeof lineas>();
    lineas.forEach((l) => {
      const key = l.linea.asiento_id;
      if (!lineaMap.has(key)) lineaMap.set(key, []);
      lineaMap.get(key)!.push(l);
    });

    res.json(asientos.map((a) => ({ ...a, lineas: lineaMap.get(a.id) ?? [] })));
  } catch (err) {
    console.error("Error en GET /diario:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// Mayor de cuenta — movimientos de una cuenta en el periodo
router.get("/mayor/:codigo", requireAccountingLevel(1), requireContableOperativo, async (req, res) => {
  try {
    const { desde, hasta } = req.query as { desde?: string; hasta?: string };
    const { codigo } = req.params;

    const [cuenta] = await db
      .select()
      .from(cuentas_contables)
      .where(
        and(
          eq(cuentas_contables.codigo, codigo),
          or(eq(cuentas_contables.tenant_id, req.tenantId), isNull(cuentas_contables.tenant_id))
        )
      )
      .orderBy(cuentas_contables.tenant_id)
      .limit(1);

    if (!cuenta) return res.status(404).json({ error: `Cuenta ${codigo} no encontrada.` });

    const condiciones = [
      eq(asientos_contables.tenant_id, req.tenantId),
      eq(lineas_asiento.cuenta_id, cuenta.id),
    ];
    if (desde) condiciones.push(gte(asientos_contables.fecha, desde));
    if (hasta) condiciones.push(lte(asientos_contables.fecha, hasta));

    const movimientos = await db
      .select({ asiento: asientos_contables, linea: lineas_asiento })
      .from(lineas_asiento)
      .innerJoin(asientos_contables, eq(lineas_asiento.asiento_id, asientos_contables.id))
      .where(and(...condiciones))
      .orderBy(asientos_contables.fecha);

    // Calcular saldo acumulado
    let saldo = "0.00";
    const conSaldo = movimientos.map(({ asiento, linea }) => {
      const mov = cuenta.naturaleza === "debito"
        ? subtractMoney(linea.debito,linea.credito)
        : subtractMoney(linea.credito,linea.debito);
      saldo = addMoney([saldo,mov]);
      return { asiento, linea, saldo };
    });

    res.json({ cuenta, movimientos: conSaldo });
  } catch (err) {
    console.error("Error en GET /mayor/:codigo:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// Lista de cuentas PUC disponibles para el tenant
router.get("/cuentas", requireAccountingLevel(1), requireContableOperativo, async (req, res) => {
  try {
    const cuentas = await db
      .select()
      .from(cuentas_contables)
      .where(
        and(
          or(eq(cuentas_contables.tenant_id, req.tenantId), isNull(cuentas_contables.tenant_id)),
          eq(cuentas_contables.activo, true)
        )
      )
      .orderBy(cuentas_contables.codigo);

    res.json(cuentas);
  } catch (err) {
    console.error("Error en GET /cuentas:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// ── Reportes nivel 2 (Raíz y superior) ────────────────────────────────────────

// GET /api/contabilidad/balance-prueba?desde=YYYY-MM-DD&hasta=YYYY-MM-DD
router.get("/balance-prueba", requireAccountingLevel(2), requireContableOperativo, async (req, res) => {try {const report=await financialReport(req.tenantId,'trial',String(req.query.desde??new Date().toISOString().slice(0,7)+'-01'),String(req.query.hasta??new Date().toISOString().slice(0,10)));return res.json(report); }catch(err){return res.status(422).json({error:publicErrorMessage(err, 'Revisión de datos financieros requerida'),certified:false});}});

// GET /api/contabilidad/balance-general?corte=YYYY-MM-DD
router.get("/balance-general", requireAccountingLevel(2), requireContableOperativo, async (req, res) => {try {const report=await financialReport(req.tenantId,'position','0001-01-01',String(req.query.corte??new Date().toISOString().slice(0,10)));return res.json(report); }catch(err){return res.status(422).json({error:publicErrorMessage(err, 'Revisión de datos financieros requerida'),certified:false});}});

// GET /api/contabilidad/estado-resultados?desde=YYYY-MM-DD&hasta=YYYY-MM-DD
router.get("/estado-resultados", requireAccountingLevel(2), requireContableOperativo, async (req, res) => {try {const report=await financialReport(req.tenantId,'income',String(req.query.desde??new Date().toISOString().slice(0,7)+'-01'),String(req.query.hasta??new Date().toISOString().slice(0,10)));return res.json(report); }catch(err){return res.status(422).json({error:publicErrorMessage(err, 'Revisión de datos financieros requerida'),certified:false});}});

// ── Períodos contables ────────────────────────────────────────────────────────

// GET /api/contabilidad/periodos
router.get("/periodos", requireAccountingLevel(1), requireContableOperativo, async (req, res) => {
  try {
    const periodos = await db
      .select()
      .from(periodos_contables)
      .where(eq(periodos_contables.tenant_id, req.tenantId))
      .orderBy(desc(periodos_contables.fecha_inicio));
    res.json(periodos);
  } catch (err) {
    console.error("Error en GET /periodos:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// POST /api/contabilidad/periodos
router.post("/periodos", requireAccountingLevel(1), requireContableOperativo, async (req, res) => {
  try {
    const { nombre, tipo, fecha_inicio, fecha_fin } = req.body;
    if (!nombre || !fecha_inicio || !fecha_fin) {
      return res.status(400).json({ error: "Campos requeridos: nombre, fecha_inicio, fecha_fin." });
    }

    const [nuevo] = await db
      .insert(periodos_contables)
      .values({
        tenant_id: req.tenantId,
        nombre,
        tipo: tipo ?? "mensual",
        fecha_inicio,
        fecha_fin,
        estado: "abierto",
      })
      .returning();

    res.status(201).json(nuevo);
  } catch (err) {
    console.error("Error en POST /periodos:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// PATCH /api/contabilidad/periodos/:id/cerrar
router.patch("/periodos/:id/cerrar", requireAccountingLevel(1), requireContableOperativo, async (req, res) => {
  try {
    const [periodo] = await db
      .select()
      .from(periodos_contables)
      .where(and(eq(periodos_contables.id, req.params.id), eq(periodos_contables.tenant_id, req.tenantId)))
      .limit(1);

    if (!periodo) return res.status(404).json({ error: "Período no encontrado." });
    if (periodo.estado === "cerrado") return res.status(422).json({ error: "El período ya está cerrado." });

    // No es seguro cerrar un período si contiene documentos contabilizables
    // que todavía no tienen asiento. El checklist de cierre los mostraba,
    // pero antes esta ruta permitía cerrar de todas formas y dejaba trazas
    // fuera del período contable.
    const inicio = new Date(periodo.fecha_inicio);
    const fin = new Date(periodo.fecha_fin);
    fin.setHours(23, 59, 59, 999);
    const [gastosSinAsiento, facturasSinAsiento, ventasPosSinAsiento] = await Promise.all([
      db.select({ total: count() }).from(gastos).where(and(
        eq(gastos.tenant_id, req.tenantId),
        eq(gastos.estado, "aprobado"),
        isNull(gastos.asiento_id),
        gte(gastos.fecha, periodo.fecha_inicio),
        lte(gastos.fecha, periodo.fecha_fin),
      )),
      db.select({ total: count() }).from(facturas).where(and(
        eq(facturas.tenant_id, req.tenantId),
        eq(facturas.estado, "aceptada"),
        isNull(facturas.asiento_id),
        gte(facturas.fecha_emision, inicio),
        lte(facturas.fecha_emision, fin),
      )),
      db.select({ total: count() }).from(ventas_pos).where(and(
        eq(ventas_pos.tenant_id, req.tenantId),
        eq(ventas_pos.estado, "completada"),
        isNull(ventas_pos.asiento_id),
        gte(ventas_pos.created_at, inicio),
        lte(ventas_pos.created_at, fin),
      )),
    ]);
    const pendientes = {
      gastos_sin_asiento: Number(gastosSinAsiento[0]?.total ?? 0),
      facturas_sin_asiento: Number(facturasSinAsiento[0]?.total ?? 0),
      ventas_pos_sin_asiento: Number(ventasPosSinAsiento[0]?.total ?? 0),
    };
    if (Object.values(pendientes).some((total) => total > 0)) {
      return res.status(422).json({
        error: "No se puede cerrar el período mientras existan documentos sin asiento contable.",
        pendientes,
      });
    }

    const [cerrado] = await db
      .update(periodos_contables)
      .set({ estado: "cerrado", cerrado_at: new Date(), cerrado_por_id: req.userId })
      .where(eq(periodos_contables.id, periodo.id))
      .returning();

    res.json(cerrado);
  } catch (err) {
    console.error("Error en PATCH /periodos/:id/cerrar:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// PATCH /api/contabilidad/periodos/:id/reabrir
router.patch("/periodos/:id/reabrir", requireAccountingLevel(1), requireContableOperativo, async (req, res) => {
  try {
    const [periodo] = await db
      .select()
      .from(periodos_contables)
      .where(and(eq(periodos_contables.id, req.params.id), eq(periodos_contables.tenant_id, req.tenantId)))
      .limit(1);

    if (!periodo) return res.status(404).json({ error: "Período no encontrado." });

    const [reabierto] = await db
      .update(periodos_contables)
      .set({ estado: "abierto", cerrado_at: null, cerrado_por_id: null })
      .where(eq(periodos_contables.id, periodo.id))
      .returning();

    res.json(reabierto);
  } catch (err) {
    console.error("Error en PATCH /periodos/:id/reabrir:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// ── Exportar a Excel ──────────────────────────────────────────────────────────

function enviarExcel(res: import("express").Response, wb: XLSX.WorkBook, nombre: string) {
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${nombre}"`);
  res.send(buf);
}

// GET /api/contabilidad/exportar/diario?desde=&hasta=
router.get("/exportar/diario", requireAccountingLevel(1), requireContableOperativo, async (req, res) => {
  try {
    const { desde, hasta } = req.query as { desde?: string; hasta?: string };
    const hoy = new Date().toISOString().split("T")[0];

    const condiciones = [eq(asientos_contables.tenant_id, req.tenantId)];
    if (desde) condiciones.push(gte(asientos_contables.fecha, desde));
    if (hasta) condiciones.push(lte(asientos_contables.fecha, hasta));

    const filas = await db
      .select({
        asiento_numero: asientos_contables.numero,
        asiento_fecha: asientos_contables.fecha,
        asiento_descripcion: asientos_contables.descripcion,
        asiento_origen: asientos_contables.origen,
        cuenta_codigo: cuentas_contables.codigo,
        cuenta_nombre: cuentas_contables.nombre,
        linea_descripcion: lineas_asiento.descripcion,
        debito: lineas_asiento.debito,
        credito: lineas_asiento.credito,
      })
      .from(lineas_asiento)
      .innerJoin(asientos_contables, eq(lineas_asiento.asiento_id, asientos_contables.id))
      .innerJoin(cuentas_contables, eq(lineas_asiento.cuenta_id, cuentas_contables.id))
      .where(and(...condiciones))
      .orderBy(asientos_contables.fecha, asientos_contables.numero);

    const data = filas.map((f) => ({
      "Número asiento": f.asiento_numero,
      "Fecha":          f.asiento_fecha,
      "Descripción asiento": f.asiento_descripcion,
      "Origen":         f.asiento_origen,
      "Cuenta código":  f.cuenta_codigo,
      "Cuenta nombre":  f.cuenta_nombre,
      "Detalle línea":  f.linea_descripcion ?? "",
      "Débito":         f.debito,
      "Crédito":        f.credito,
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(data);
    ws["!cols"] = [12, 12, 35, 10, 8, 30, 30, 14, 14].map((w) => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, "Libro Diario");
    enviarExcel(res, wb, `libro_diario_${desde ?? hoy}_${hasta ?? hoy}.xlsx`);
  } catch (err) {
    console.error("Error en GET /exportar/diario:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// GET /api/contabilidad/exportar/balance?corte=
router.get("/exportar/balance", requireAccountingLevel(2), requireContableOperativo, async (req, res) => {try {const report=await financialReport(req.tenantId,'position','0001-01-01',String(req.query.corte??new Date().toISOString().slice(0,10)));const r=report as any;const rows=r.cuentas??[...(r.activos??[]),...(r.pasivos??[]),...(r.patrimonio??[]),...(r.ingresos??[]),...(r.costos??[]),...(r.gastos??[])];const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),'Reporte decimal exacto');return enviarExcel(res,wb,'position_decimal.xlsx'); }catch(err){return res.status(422).json({error:publicErrorMessage(err, 'Revisión de datos financieros requerida'),certified:false});}});

// GET /api/contabilidad/exportar/estado-resultados?desde=&hasta=
router.get("/exportar/estado-resultados", requireAccountingLevel(2), requireContableOperativo, async (req, res) => {try {const report=await financialReport(req.tenantId,'income',String(req.query.desde??new Date().toISOString().slice(0,7)+'-01'),String(req.query.hasta??new Date().toISOString().slice(0,10)));const r=report as any;const rows=r.cuentas??[...(r.activos??[]),...(r.pasivos??[]),...(r.patrimonio??[]),...(r.ingresos??[]),...(r.costos??[]),...(r.gastos??[])];const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),'Reporte decimal exacto');return enviarExcel(res,wb,'income_decimal.xlsx'); }catch(err){return res.status(422).json({error:publicErrorMessage(err, 'Revisión de datos financieros requerida'),certified:false});}});

// GET /api/contabilidad/exportar/balance-prueba?desde=&hasta=
router.get("/exportar/balance-prueba", requireAccountingLevel(2), requireContableOperativo, async (req, res) => {try {const report=await financialReport(req.tenantId,'trial',String(req.query.desde??new Date().toISOString().slice(0,7)+'-01'),String(req.query.hasta??new Date().toISOString().slice(0,10)));const r=report as any;const rows=r.cuentas??[...(r.activos??[]),...(r.pasivos??[]),...(r.patrimonio??[]),...(r.ingresos??[]),...(r.costos??[]),...(r.gastos??[])];const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),'Reporte decimal exacto');return enviarExcel(res,wb,'trial_decimal.xlsx'); }catch(err){return res.status(422).json({error:publicErrorMessage(err, 'Revisión de datos financieros requerida'),certified:false});}});

// GET /api/contabilidad/exportar/mayor/:codigo?desde=&hasta=
router.get("/exportar/mayor/:codigo", requireAccountingLevel(1), requireContableOperativo, async (req, res) => {
  try {
    const { codigo } = req.params;
    const { desde, hasta } = req.query as { desde?: string; hasta?: string };

    const [cuenta] = await db
      .select()
      .from(cuentas_contables)
      .where(and(eq(cuentas_contables.codigo, codigo), or(eq(cuentas_contables.tenant_id, req.tenantId), isNull(cuentas_contables.tenant_id))))
      .orderBy(cuentas_contables.tenant_id)
      .limit(1);

    if (!cuenta) return res.status(404).json({ error: `Cuenta ${codigo} no encontrada.` });

    const condiciones = [
      eq(asientos_contables.tenant_id, req.tenantId),
      eq(lineas_asiento.cuenta_id, cuenta.id),
    ];
    if (desde) condiciones.push(gte(asientos_contables.fecha, desde));
    if (hasta) condiciones.push(lte(asientos_contables.fecha, hasta));

    const movimientos = await db
      .select({ asiento: asientos_contables, linea: lineas_asiento })
      .from(lineas_asiento)
      .innerJoin(asientos_contables, eq(lineas_asiento.asiento_id, asientos_contables.id))
      .where(and(...condiciones))
      .orderBy(asientos_contables.fecha);

    let saldo = "0.00";
    const data = movimientos.map(({ asiento, linea }) => {
      const mov = cuenta.naturaleza === "debito"
        ? subtractMoney(linea.debito,linea.credito)
        : subtractMoney(linea.credito,linea.debito);
      saldo = addMoney([saldo,mov]);
      return {
        "Fecha": asiento.fecha,
        "Asiento": asiento.numero,
        "Descripción": asiento.descripcion ?? "",
        "Débito": linea.debito,
        "Crédito": linea.credito,
        "Saldo": saldo,
      };
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(data);
    ws["!cols"] = [12, 12, 40, 14, 14, 14].map((w) => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, `${cuenta.codigo} ${cuenta.nombre}`.slice(0, 31));
    enviarExcel(res, wb, `auxiliar_${codigo}_${desde ?? ""}_${hasta ?? ""}.xlsx`);
  } catch (err) {
    console.error("Error en GET /exportar/mayor:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// ── Plan de cuentas — gestión por tenant ──────────────────────────────────────

// GET /api/contabilidad/plan-cuentas
// Devuelve todas las cuentas: sistema (tenant_id null) + propias del tenant
router.get("/plan-cuentas", requireAccountingLevel(1), requireContableOperativo, async(req,res)=>{
 let page;try{page=searchPage(req.query);}catch{return res.status(400).json({error:'Búsqueda o paginación inválida.'});}
 const conditions=[or(isNull(cuentas_contables.tenant_id),eq(cuentas_contables.tenant_id,req.tenantId))!];
 if(page.q)conditions.push(or(ilike(cuentas_contables.codigo,`%${page.q}%`),ilike(cuentas_contables.nombre,`%${page.q}%`))!);
 if(req.query.min_level!==undefined){const minimum=Number(req.query.min_level);if(!Number.isInteger(minimum)||minimum<1||minimum>6)return res.status(400).json({error:'Nivel de búsqueda inválido.'});conditions.push(gte(cuentas_contables.nivel,minimum));}
 const query=db.select().from(cuentas_contables).where(and(...conditions)).orderBy(cuentas_contables.codigo);
 const searched=['q','page','limit'].some(k=>req.query[k]!==undefined);
 return res.json(searched?await query.limit(page.limit).offset(page.offset):await query);
});

// POST /api/contabilidad/plan-cuentas
// Crea una cuenta propia del tenant (nivel 4+ recomendado)
router.post("/plan-cuentas", requireAccountingLevel(1), requireContableOperativo, recordInput(cuentas_contables), async (req, res) => {
  try {
    const { codigo, nombre, tipo, naturaleza, nivel, padre_id } = req.body as {
      codigo?: string;
      nombre?: string;
      tipo?: string;
      naturaleza?: string;
      nivel?: number;
      padre_id?: string;
    };

    if (!codigo || !nombre || !tipo || !naturaleza || !nivel) {
      return res.status(400).json({ error: "Campos requeridos: codigo, nombre, tipo, naturaleza, nivel." });
    }
    if (!["activo", "pasivo", "patrimonio", "ingreso", "costo", "gasto"].includes(tipo)) {
      return res.status(400).json({ error: "tipo inválido." });
    }
    if (!["debito", "credito"].includes(naturaleza)) {
      return res.status(400).json({ error: "naturaleza inválida: debe ser 'debito' o 'credito'." });
    }
    if (!/^\d+$/.test(codigo)) {
      return res.status(400).json({ error: "El código solo puede contener dígitos." });
    }

    await assertOwnedIds(req.tenantId, "cuentas_contables", [padre_id], db, { shared: true });

    // Verificar que el código no esté ya en uso para este tenant (o en sistema)
    const [existente] = await db
      .select({ id: cuentas_contables.id })
      .from(cuentas_contables)
      .where(
        and(
          eq(cuentas_contables.codigo, codigo),
          or(isNull(cuentas_contables.tenant_id), eq(cuentas_contables.tenant_id, req.tenantId)),
        ),
      )
      .limit(1);

    if (existente) return res.status(422).json({ error: `Ya existe una cuenta con el código ${codigo}.` });

    const [nueva] = await db
      .insert(cuentas_contables)
      .values({
        tenant_id: req.tenantId,
        codigo,
        nombre,
        tipo: tipo as "activo" | "pasivo" | "patrimonio" | "ingreso" | "costo" | "gasto",
        naturaleza: naturaleza as "debito" | "credito",
        nivel,
        padre_id: padre_id ?? null,
      })
      .returning();

    res.status(201).json(nueva);
  } catch (err) {
    if (err instanceof TenantReferenceError) return res.status(422).json({ error: publicErrorMessage(err, "No se pudo completar la operación.") });
    console.error("Error en POST /plan-cuentas:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// PATCH /api/contabilidad/plan-cuentas/:id
// Edita nombre o activo — solo para cuentas propias del tenant
router.patch("/plan-cuentas/:id", requireAccountingLevel(1), requireContableOperativo, async (req, res) => {
  try {
    const [cuenta] = await db
      .select()
      .from(cuentas_contables)
      .where(
        and(eq(cuentas_contables.id, req.params.id), eq(cuentas_contables.tenant_id, req.tenantId)),
      )
      .limit(1);

    if (!cuenta) {
      return res.status(404).json({ error: "Cuenta no encontrada o no editable (las cuentas del sistema son de solo lectura)." });
    }

    const { nombre, activo } = req.body as { nombre?: string; activo?: boolean };
    const updates: Partial<typeof cuentas_contables.$inferInsert> = {};
    if (nombre !== undefined) updates.nombre = nombre;
    if (activo !== undefined) updates.activo = activo;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "Nada que actualizar." });
    }

    const [actualizada] = await db
      .update(cuentas_contables)
      .set(updates)
      .where(eq(cuentas_contables.id, cuenta.id))
      .returning();

    res.json(actualizada);
  } catch (err) {
    console.error("Error en PATCH /plan-cuentas/:id:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// POST /api/contabilidad/cierre-anual
// Cierra el ejercicio anual: crea asiento de cierre de cuentas de resultado.
// Solo admins. El año debe tener todos los períodos mensuales cerrados.
router.post('/cierre-anual/simular',requireAccountingLevel(1),requireContableOperativo,async(req,res)=>{try{return res.json(await previewAnnualClose(req.tenantId,Number(req.body.ano),req.body.cuenta_patrimonio_id));}catch(err){return res.status(422).json({error:publicErrorMessage(err, 'No se pudo simular'),execution_enabled:false});}});
router.post("/cierre-anual", requireAccountingLevel(1), requireContableOperativo, async (req, res) => {
 return res.status(409).json({error:"El cierre anual requiere validación especializada de cuentas de resultado, costos y períodos cerrados. No se modificó el libro.",code:"ACCOUNTING_POLICY_REVIEW_REQUIRED"});
});

export default router;
