import {addMoney,subtractMoney} from '../services/financial-reports.service.js';
import { Router } from "../lib/safe-router.js";
import { db, facturas, clientes, tenants, resoluciones_dian, gastos, productos, cuentas_bancarias, conciliaciones } from "@workspace/db";
import { eq, and, gte, lt, lte, sum, count, desc, isNull, inArray, asc } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { requireAccountingLevel, requireRole } from "../middleware/require-plan-feature.js";
import * as XLSX from "xlsx";

const router = Router();

// GET /api/reportes/ventas-mes?anio=2025&mes=6
router.get("/ventas-mes", async (req, res) => {
  try {
    const ahora = new Date();
    const anio = Number(req.query.anio ?? ahora.getFullYear());
    const mes = Number(req.query.mes ?? ahora.getMonth() + 1);

    const inicio = new Date(anio, mes - 1, 1);
    const fin = new Date(anio, mes, 1);

    const [totales] = await db
      .select({
        cantidad_facturas: count(facturas.id),
        subtotal: sum(facturas.subtotal),
        iva: sum(facturas.iva_total),
        total: sum(facturas.total),
      })
      .from(facturas)
      .where(
        and(
          eq(facturas.tenant_id, req.tenantId),
          eq(facturas.estado, "aceptada"),
          gte(facturas.fecha_emision, inicio),
          lt(facturas.fecha_emision, fin)
        )
      );

    const topClientes = await db
      .select({
        cliente_id: facturas.cliente_id,
        nombre: clientes.nombre,
        total: sum(facturas.total),
        facturas: count(facturas.id),
      })
      .from(facturas)
      .innerJoin(clientes, and(eq(facturas.cliente_id, clientes.id), eq(clientes.tenant_id, facturas.tenant_id)))
      .where(
        and(
          eq(facturas.tenant_id, req.tenantId),
          eq(facturas.estado, "aceptada"),
          gte(facturas.fecha_emision, inicio),
          lt(facturas.fecha_emision, fin)
        )
      )
      .groupBy(facturas.cliente_id, clientes.nombre)
      .orderBy(desc(sum(facturas.total)))
      .limit(10);

    const detalle = await db
      .select({
        id: facturas.id,
        numero: facturas.numero,
        fecha_emision: facturas.fecha_emision,
        estado: facturas.estado,
        total: facturas.total,
        cliente: clientes.nombre,
      })
      .from(facturas)
      .innerJoin(clientes, and(eq(facturas.cliente_id, clientes.id), eq(clientes.tenant_id, facturas.tenant_id)))
      .where(
        and(
          eq(facturas.tenant_id, req.tenantId),
          gte(facturas.fecha_emision, inicio),
          lt(facturas.fecha_emision, fin)
        )
      )
      .orderBy(desc(facturas.fecha_emision));

    res.json({
      periodo: { anio, mes, desde: inicio.toISOString(), hasta: fin.toISOString() },
      resumen: totales,
      top_clientes: topClientes,
      facturas: detalle,
    });
  } catch (err) {
    console.error("Error en /reportes/ventas-mes:", err);
    res.status(500).json({ error: "Error al generar reporte de ventas" });
  }
});

// GET /api/reportes/comparativo?anio=2025&mes=6
router.get("/comparativo", requireAccountingLevel(3), async (req, res) => {
  try {
    const ahora = new Date();
    const anio = Number(req.query.anio ?? ahora.getFullYear());
    const mes = Number(req.query.mes ?? ahora.getMonth() + 1);

    async function totalesPeriodo(inicio: Date, fin: Date) {
      const [r] = await db
        .select({
          facturas: count(facturas.id),
          total: sum(facturas.total),
        })
        .from(facturas)
        .where(
          and(
            eq(facturas.tenant_id, req.tenantId),
            eq(facturas.estado, "aceptada"),
            gte(facturas.fecha_emision, inicio),
            lt(facturas.fecha_emision, fin),
          ),
        );
      return { facturas: r.facturas, total: String(r.total ?? "0.00") };
    }

    const inicioMes = new Date(anio, mes - 1, 1);
    const finMes = new Date(anio, mes, 1);
    const inicioMesAnt = new Date(anio, mes - 2, 1);
    const finMesAnt = new Date(anio, mes - 1, 1);
    const inicioAnio = new Date(anio, 0, 1);
    const finAnio = finMes;
    const inicioAnioAnt = new Date(anio - 1, 0, 1);
    const finAnioAnt = new Date(anio - 1, mes, 1);

    const [mesActual, mesAnterior, anioActual, anioAnterior] = await Promise.all([
      totalesPeriodo(inicioMes, finMes),
      totalesPeriodo(inicioMesAnt, finMesAnt),
      totalesPeriodo(inicioAnio, finAnio),
      totalesPeriodo(inicioAnioAnt, finAnioAnt),
    ]);

    function variacion(actualValue: number|string, anteriorValue: number|string) {
      const actual=Number(actualValue),anterior=Number(anteriorValue); // Porcentaje indicativo, no importe contable.
      if (anterior === 0) return actual > 0 ? 100 : 0;
      return Number((((actual - anterior) / anterior) * 100).toFixed(1));
    }

    res.json({
      periodo: { anio, mes },
      mes: {
        actual: mesActual,
        anterior: mesAnterior,
        variacion_total: variacion(mesActual.total, mesAnterior.total),
        variacion_facturas: variacion(mesActual.facturas, mesAnterior.facturas),
      },
      anio: {
        actual: anioActual,
        anterior: anioAnterior,
        variacion_total: variacion(anioActual.total, anioAnterior.total),
        variacion_facturas: variacion(anioActual.facturas, anioAnterior.facturas),
      },
    });
  } catch (err) {
    console.error("Error en /reportes/comparativo:", err);
    res.status(500).json({ error: "Error al generar reporte comparativo" });
  }
});

// GET /api/reportes/tendencia-12
router.get("/tendencia-12", async (req, res) => {
  try {
    const ahora = new Date();
    const inicio = new Date(ahora.getFullYear(), ahora.getMonth() - 11, 1);

    const rows = await db.execute(sql`
      SELECT
        EXTRACT(YEAR  FROM fecha_emision)::int AS anio,
        EXTRACT(MONTH FROM fecha_emision)::int AS mes,
        COALESCE(SUM(total), 0)               AS total,
        COUNT(*)::int                          AS facturas
      FROM facturas
      WHERE tenant_id = ${req.tenantId}
        AND estado NOT IN ('borrador', 'anulada', 'rechazada')
        AND fecha_emision >= ${inicio.toISOString()}
      GROUP BY anio, mes
      ORDER BY anio, mes
    `);

    type Row = { anio: number; mes: number; total: string; facturas: number };
    const mapa = new Map<string, Row>(
      (rows as unknown as Row[]).map((r) => [`${r.anio}-${r.mes}`, r]),
    );

    const resultado = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(ahora.getFullYear(), ahora.getMonth() - (11 - i), 1);
      const key = `${d.getFullYear()}-${d.getMonth() + 1}`;
      const row = mapa.get(key);
      return {
        periodo: key,
        anio: d.getFullYear(),
        mes: d.getMonth() + 1,
        total: row ? String(row.total) : "0.00",
        facturas: row ? row.facturas : 0,
      };
    });

    res.json(resultado);
  } catch (err) {
    console.error("Error en /reportes/tendencia-12:", err);
    res.status(500).json({ error: "Error al generar tendencia" });
  }
});

// GET /api/reportes/cartera-vencida
router.get("/cartera-vencida", async (req, res) => {
  try {
    const ahora = new Date();

    const rows = await db
      .select({
        id: facturas.id,
        numero: facturas.numero,
        total: facturas.total,
        neto_a_pagar: facturas.neto_a_pagar,
        fecha_vencimiento: facturas.fecha_vencimiento,
        cliente: clientes.nombre,
      })
      .from(facturas)
      .innerJoin(clientes, and(eq(facturas.cliente_id, clientes.id), eq(clientes.tenant_id, facturas.tenant_id)))
      .where(
        and(
          eq(facturas.tenant_id, req.tenantId),
          inArray(facturas.estado, ["aceptada", "enviada"]),
          isNull(facturas.pagada_at),
          lt(facturas.fecha_vencimiento, ahora),
        ),
      )
      .orderBy(asc(facturas.fecha_vencimiento));

    const aging = { d30: "0.00", d60: "0.00", d90: "0.00", dMas: "0.00" };
    let totalVencido = "0.00";

    const detalle = rows.map((f) => {
      const dias = Math.floor(
        (ahora.getTime() - new Date(f.fecha_vencimiento!).getTime()) / 86_400_000,
      );
      const monto = String(f.neto_a_pagar || f.total);
      totalVencido=addMoney([totalVencido,monto]);
      if (dias <= 30) aging.d30=addMoney([aging.d30,monto]);
      else if (dias <= 60) aging.d60=addMoney([aging.d60,monto]);
      else if (dias <= 90) aging.d90=addMoney([aging.d90,monto]);
      else aging.dMas=addMoney([aging.dMas,monto]);
      return { ...f, diasVencida: dias, monto };
    });

    res.json({ total: totalVencido, aging, facturas: detalle.slice(0, 15) });
  } catch (err) {
    console.error("Error en /reportes/cartera-vencida:", err);
    res.status(500).json({ error: "Error al generar cartera vencida" });
  }
});

// GET /api/reportes/gastos-mes?anio=2026&mes=6
router.get("/gastos-mes", async (req, res) => {
  try {
    const ahora = new Date();
    const anio = Number(req.query.anio ?? ahora.getFullYear());
    const mes = Number(req.query.mes ?? ahora.getMonth() + 1);

    const inicio = new Date(anio, mes - 1, 1);
    const fin = new Date(anio, mes, 1);

    const [totales] = await db
      .select({
        cantidad: count(gastos.id),
        total: sum(gastos.total),
        pendiente: sql<string>`COALESCE(SUM(CASE WHEN ${gastos.estado} IN ('borrador', 'aprobado') THEN ${gastos.total} ELSE 0 END), 0)`,
      })
      .from(gastos)
      .where(
        and(
          eq(gastos.tenant_id, req.tenantId),
          gte(gastos.fecha, inicio.toISOString().split("T")[0]!),
          lt(gastos.fecha, fin.toISOString().split("T")[0]!),
          inArray(gastos.estado, ["borrador", "aprobado", "pagado"]),
        ),
      );

    res.json({
      periodo: { anio, mes },
      cantidad: Number(totales?.cantidad ?? 0),
      total: String(totales?.total ?? "0.00"),
      pendiente: String(totales?.pendiente ?? "0.00"),
    });
  } catch (err) {
    console.error("Error en /reportes/gastos-mes:", err);
    res.status(500).json({ error: "Error al generar reporte de gastos" });
  }
});

// GET /api/reportes/productos-sin-stock
router.get("/productos-sin-stock", async (req, res) => {
  try {
    const rows = await db
      .select({
        id: productos.id,
        codigo: productos.codigo,
        nombre: productos.nombre,
        stock_actual: productos.stock_actual,
      })
      .from(productos)
      .where(
        and(
          eq(productos.tenant_id, req.tenantId),
          eq(productos.activo, true),
          eq(productos.tipo, "producto"),
          lte(productos.stock_actual, "0"),
        ),
      )
      .orderBy(asc(productos.nombre))
      .limit(20);

    res.json({ total: rows.length, productos: rows });
  } catch (err) {
    console.error("Error en /reportes/productos-sin-stock:", err);
    res.status(500).json({ error: "Error al obtener productos sin stock" });
  }
});

// GET /api/reportes/iva?desde=2026-01-01&hasta=2026-06-30
// Reporte IVA: generado (facturas) vs descontable (gastos) por período
router.get("/iva", requireAccountingLevel(2), async (req, res) => {
  try {
    const hoy = new Date();
    const primerDia = new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString().split("T")[0]!;
    const desdePar = String(req.query.desde ?? primerDia);
    const hastaPar = String(req.query.hasta ?? hoy.toISOString().split("T")[0]!);

    // IVA generado — de facturas aceptadas/enviadas en el período
    const rowsGenerado = await db.execute(sql`
      SELECT
        EXTRACT(YEAR  FROM fecha_emision)::int    AS anio,
        EXTRACT(MONTH FROM fecha_emision)::int    AS mes,
        COALESCE(SUM(iva_total), 0)               AS iva_generado,
        COUNT(*)::int                             AS facturas
      FROM facturas
      WHERE tenant_id    = ${req.tenantId}
        AND estado NOT IN ('borrador', 'anulada', 'rechazada')
        AND fecha_emision::date >= ${desdePar}::date
        AND fecha_emision::date <= ${hastaPar}::date
      GROUP BY anio, mes
      ORDER BY anio, mes
    `);

    // IVA descontable — de gastos aprobados/pagados con IVA > 0 en el período
    const rowsDescontable = await db.execute(sql`
      SELECT
        EXTRACT(YEAR  FROM fecha::timestamptz)::int  AS anio,
        EXTRACT(MONTH FROM fecha::timestamptz)::int  AS mes,
        COALESCE(SUM(iva), 0)                        AS iva_descontable,
        COUNT(*)::int                                AS gastos_cnt
      FROM gastos
      WHERE tenant_id = ${req.tenantId}
        AND estado    IN ('aprobado', 'pagado')
        AND iva       > 0
        AND fecha     >= ${desdePar}::date
        AND fecha     <= ${hastaPar}::date
      GROUP BY anio, mes
      ORDER BY anio, mes
    `);

    type GenRow  = { anio: number; mes: number; iva_generado: string; facturas: number };
    type DesRow  = { anio: number; mes: number; iva_descontable: string; gastos_cnt: number };

    const generadoMap  = new Map<string, GenRow>(
      (rowsGenerado   as unknown as GenRow[]).map((r) => [`${r.anio}-${r.mes}`, r]),
    );
    const descontableMap = new Map<string, DesRow>(
      (rowsDescontable as unknown as DesRow[]).map((r) => [`${r.anio}-${r.mes}`, r]),
    );

    // Unificar períodos
    const claves = new Set([...generadoMap.keys(), ...descontableMap.keys()]);
    const periodos = Array.from(claves).sort().map((k) => {
      const gen  = generadoMap.get(k);
      const des  = descontableMap.get(k);
      const [anioStr, mesStr] = k.split("-");
      const iva_generado    = String(gen?.iva_generado    ?? "0.00");
      const iva_descontable = String(des?.iva_descontable ?? "0.00");
      return {
        anio:             Number(anioStr),
        mes:              Number(mesStr),
        iva_generado,
        iva_descontable,
        saldo:            subtractMoney(iva_generado,iva_descontable),
        facturas:         gen?.facturas ?? 0,
        gastos:           des?.gastos_cnt ?? 0,
      };
    });

    const totales = periodos.reduce(
      (acc, p) => ({
        iva_generado:    addMoney([acc.iva_generado,p.iva_generado]),
        iva_descontable: addMoney([acc.iva_descontable,p.iva_descontable]),
        saldo:           addMoney([acc.saldo,p.saldo]),
      }),
      { iva_generado: "0.00", iva_descontable: "0.00", saldo: "0.00" },
    );

    res.json({ desde: desdePar, hasta: hastaPar, periodos, totales,precision:"exact_decimal_strings",certified:false,quality:"partial",warning:"Agregación operativa de IVA; requiere validación tributaria y conciliación con notas, retenciones y libro." });
  } catch (err) {
    console.error("Error en /reportes/iva:", err);
    res.status(500).json({ error: "Error al generar reporte de IVA" });
  }
});

// GET /api/reportes/iva/exportar?desde=&hasta=
router.get("/iva/exportar", requireAccountingLevel(2), async (req, res) => {
  try {
    const hoy = new Date();
    const primerDia = new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString().split("T")[0]!;
    const desdePar = String(req.query.desde ?? primerDia);
    const hastaPar = String(req.query.hasta ?? hoy.toISOString().split("T")[0]!);

    const rowsGenerado = await db.execute(sql`
      SELECT EXTRACT(YEAR FROM fecha_emision)::int AS anio, EXTRACT(MONTH FROM fecha_emision)::int AS mes,
             COALESCE(SUM(iva_total), 0) AS iva_generado, COUNT(*)::int AS facturas
      FROM facturas
      WHERE tenant_id = ${req.tenantId} AND estado NOT IN ('borrador', 'anulada', 'rechazada')
        AND fecha_emision::date >= ${desdePar}::date AND fecha_emision::date <= ${hastaPar}::date
      GROUP BY anio, mes ORDER BY anio, mes
    `);

    const rowsDescontable = await db.execute(sql`
      SELECT EXTRACT(YEAR FROM fecha::timestamptz)::int AS anio, EXTRACT(MONTH FROM fecha::timestamptz)::int AS mes,
             COALESCE(SUM(iva), 0) AS iva_descontable, COUNT(*)::int AS gastos_cnt
      FROM gastos
      WHERE tenant_id = ${req.tenantId} AND estado IN ('aprobado', 'pagado') AND iva > 0
        AND fecha >= ${desdePar}::date AND fecha <= ${hastaPar}::date
      GROUP BY anio, mes ORDER BY anio, mes
    `);

    type GenRow = { anio: number; mes: number; iva_generado: string; facturas: number };
    type DesRow = { anio: number; mes: number; iva_descontable: string; gastos_cnt: number };

    const generadoMap = new Map<string, GenRow>((rowsGenerado as unknown as GenRow[]).map((r) => [`${r.anio}-${r.mes}`, r]));
    const descontableMap = new Map<string, DesRow>((rowsDescontable as unknown as DesRow[]).map((r) => [`${r.anio}-${r.mes}`, r]));

    const MESES = ["", "Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
    const claves = new Set([...generadoMap.keys(), ...descontableMap.keys()]);
    const data = Array.from(claves).sort().map((k) => {
      const gen = generadoMap.get(k);
      const des = descontableMap.get(k);
      const [anioStr, mesStr] = k.split("-");
      const iva_gen = String(gen?.iva_generado ?? "0.00");
      const iva_des = String(des?.iva_descontable ?? "0.00");
      return {
        "Período": `${MESES[Number(mesStr)] ?? mesStr} ${anioStr}`,
        "IVA generado (ventas)": iva_gen,
        "IVA descontable (gastos)": iva_des,
        "Saldo IVA a pagar": subtractMoney(iva_gen,iva_des),
        "Facturas": gen?.facturas ?? 0,
        "Gastos": des?.gastos_cnt ?? 0,
      };
    });

    const totG = addMoney(data.map(r=>r["IVA generado (ventas)"]));
    const totD = addMoney(data.map(r=>r["IVA descontable (gastos)"]));
    data.push({ "Período": "TOTAL", "IVA generado (ventas)": totG, "IVA descontable (gastos)": totD, "Saldo IVA a pagar": subtractMoney(totG,totD), "Facturas": 0, "Gastos": 0 });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(data);
    ws["!cols"] = [20, 22, 24, 20, 10, 10].map((w) => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, "Reporte IVA");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="reporte_iva_${desdePar}_${hastaPar}.xlsx"`);
    res.send(buf);
  } catch (err) {
    console.error("Error en /reportes/iva/exportar:", err);
    res.status(500).json({ error: "Error al exportar reporte de IVA" });
  }
});

// GET /api/reportes/primeros-pasos
router.get("/primeros-pasos", async (req, res) => {
  try {
    const tid = req.tenantId;

    const [tenant] = await db
      .select({ direccion: tenants.direccion })
      .from(tenants)
      .where(eq(tenants.id, tid))
      .limit(1);

    const [{ totalRes }] = await db
      .select({ totalRes: count(resoluciones_dian.id) })
      .from(resoluciones_dian)
      .where(eq(resoluciones_dian.tenant_id, tid));

    const [{ totalCli }] = await db
      .select({ totalCli: count(clientes.id) })
      .from(clientes)
      .where(eq(clientes.tenant_id, tid));

    const [{ totalFact }] = await db
      .select({ totalFact: count(facturas.id) })
      .from(facturas)
      .where(eq(facturas.tenant_id, tid));

    res.json({
      empresa: !!tenant?.direccion,
      resolucion: Number(totalRes) > 0,
      clientes: Number(totalCli) > 0,
      facturas: Number(totalFact) > 0,
    });
  } catch (err) {
    console.error("primeros-pasos:", err);
    res.status(500).json({ error: "Error al obtener el estado inicial." });
  }
});

// GET /api/reportes/preparacion-operativa
// Lista controles de preparación sin exponer credenciales ni ejecutar trámites externos.
router.get("/preparacion-operativa", requireRole(["admin"]), async (req, res) => {
  try {
    const tid = req.tenantId;
    const hoy = new Date().toISOString().slice(0, 10);

    const [empresa] = await db
      .select({
        direccion: tenants.direccion,
        ciudad: tenants.ciudad,
        correo: tenants.correo,
        representante_legal: tenants.representante_legal,
        actividad_economica: tenants.actividad_economica,
        facturacion_electronica: tenants.facturacion_electronica,
        plemsi_habilitado: tenants.plemsi_habilitado,
        plemsi_empresa_id: tenants.plemsi_empresa_id,
        plemsi_api_key_encrypted: tenants.plemsi_api_key_encrypted,
        plemsi_ambiente: tenants.plemsi_ambiente,
      })
      .from(tenants)
      .where(eq(tenants.id, tid))
      .limit(1);

    const resoluciones = await db
      .select({
        activa: resoluciones_dian.activa,
        fecha_hasta: resoluciones_dian.fecha_hasta,
        consecutivo_actual: resoluciones_dian.consecutivo_actual,
        consecutivo_hasta: resoluciones_dian.consecutivo_hasta,
      })
      .from(resoluciones_dian)
      .where(eq(resoluciones_dian.tenant_id, tid));

    const [{ cuentasActivas }] = await db
      .select({ cuentasActivas: count(cuentas_bancarias.id) })
      .from(cuentas_bancarias)
      .where(and(eq(cuentas_bancarias.tenant_id, tid), eq(cuentas_bancarias.activa, true)));

    const [{ conciliacionesAbiertas }] = await db
      .select({ conciliacionesAbiertas: count(conciliaciones.id) })
      .from(conciliaciones)
      .where(and(eq(conciliaciones.tenant_id, tid), eq(conciliaciones.estado, "en_proceso")));

    const empresaCompleta = Boolean(
      empresa?.direccion && empresa.ciudad && empresa.correo &&
      empresa.representante_legal && empresa.actividad_economica,
    );
    const resolucionVigente = resoluciones.some((r) =>
      r.activa && r.fecha_hasta >= hoy && r.consecutivo_actual <= r.consecutivo_hasta,
    );
    const plemsiConfigurado = Boolean(
      empresa?.plemsi_habilitado && empresa.plemsi_empresa_id && empresa.plemsi_api_key_encrypted,
    );
    const facturacionLista = Boolean(empresa?.facturacion_electronica && plemsiConfigurado && resolucionVigente);
    const cuentas = Number(cuentasActivas);
    const abiertas = Number(conciliacionesAbiertas);

    res.json({
      items: [
        {
          id: "empresa",
          estado: empresaCompleta ? "listo" : "pendiente",
          titulo: "Datos fiscales de la empresa",
          detalle: empresaCompleta
            ? "Los datos esenciales de identificación y contacto están completos."
            : "Completa dirección, ciudad, correo, representante legal y actividad económica.",
          ruta: "/configuracion/empresa",
        },
        {
          id: "facturacion",
          estado: facturacionLista ? "listo" : empresa?.facturacion_electronica ? "pendiente" : "informativo",
          titulo: "Facturación electrónica",
          detalle: facturacionLista
            ? "Plemsi y una resolución DIAN vigente están configurados para esta empresa."
            : empresa?.facturacion_electronica
              ? "Revisa la habilitación de Plemsi y que la resolución DIAN esté vigente y con consecutivos disponibles."
              : "Este módulo aún no está habilitado para la empresa. Actívalo solo cuando corresponda comercial y fiscalmente.",
          ruta: "/configuracion/dian",
        },
        {
          id: "nomina",
          estado: process.env.NOMINA_MODO === "produccion" ? "pendiente" : "informativo",
          titulo: "Nómina electrónica",
          detalle: process.env.NOMINA_MODO === "produccion"
            ? "Antes de emitir, valida el contrato, credenciales y una prueba aceptada con el proveedor."
            : "Está en entorno de pruebas. No se enviarán documentos reales hasta habilitar el proveedor y producción.",
          ruta: "/nomina",
        },
        {
          id: "bancos",
          estado: cuentas > 0 ? (abiertas > 0 ? "pendiente" : "listo") : "pendiente",
          titulo: "Conciliación bancaria",
          detalle: cuentas === 0
            ? "Registra una cuenta bancaria y carga el extracto para conciliar. Doravia no se conecta automáticamente al banco."
            : abiertas > 0
              ? `Hay ${abiertas} conciliación${abiertas === 1 ? "" : "es"} en proceso por revisar.`
              : "Las cuentas bancarias registradas no tienen conciliaciones abiertas.",
          ruta: "/conciliacion",
        },
        {
          id: "impuestos",
          estado: "informativo",
          titulo: "Impuestos y reportes",
          detalle: "Genera reportes desde Doravia y valida declaraciones, exógena y presentación ante las autoridades con tu contador responsable.",
          ruta: "/reportes",
        },
      ],
    });
  } catch (err) {
    console.error("preparacion-operativa:", err);
    res.status(500).json({ error: "Error al obtener la preparación operativa." });
  }
});

export default router;
