import {cents,amount} from "../lib/money.js";
import { db, asientos_contables, lineas_asiento, cuentas_contables, periodos_contables, pagos_venta_pos } from "@workspace/db";
import { eq, and, gte, lte, isNull, or, inArray, sql } from "drizzle-orm";
import type { Factura, Gasto, VentaPOS, Fiado, AbonoFiado, GastoCajaPOS, DevolucionPOS, ConceptoGastoCaja, NominaPeriodo, NominaDetalle } from "@workspace/db";

/**
 * Los procesos automáticos se pueden reintentar tras una caída de red. Antes de
 * generar un comprobante se reutiliza el que ya corresponda al documento, para
 * que un reintento no duplique ingresos ni impuestos en el libro diario.
 */
type DbExecutor = Pick<typeof db, "select" | "insert" | "update" | "execute">;


const ENTRY_SOURCES:Record<string,string>={factura:'facturas',gasto:'gastos',pago_factura:'facturas',pago_gasto:'gastos',venta_pos:'ventas_pos',anulacion_pos:'ventas_pos',fiado:'fiados',gasto_caja:'gastos_caja_pos',devolucion_pos:'devoluciones_pos',nomina:'nominas_periodo'};
async function financialEntry(tenantId:string,event:string,id:string,tx:DbExecutor|undefined,operation:(tx:DbExecutor)=>Promise<string>):Promise<string>{
 if(!tx)return db.transaction(runner=>financialEntry(tenantId,event,id,runner,operation));
 await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'fin001:entry:'+tenantId+':'+event+':'+id}))`);
 const owned=event==='abono_fiado'?await tx.execute(sql`SELECT a.id FROM abonos_fiado a JOIN fiados f ON f.id=a.fiado_id WHERE a.id=${id}::uuid AND f.tenant_id=${tenantId}::uuid`):await tx.execute(sql`SELECT id FROM ${sql.identifier(ENTRY_SOURCES[event])} WHERE id=${id}::uuid AND tenant_id=${tenantId}::uuid`);
 if(!owned.length)throw Error('La referencia financiera no pertenece a la empresa.');
 const [existing]=await tx.select({id:asientos_contables.id}).from(asientos_contables).where(and(eq(asientos_contables.tenant_id,tenantId),eq(asientos_contables.source_type,event),eq(asientos_contables.referencia_id,id))).limit(1);
 if(existing)return existing.id;
 // Only unambiguous legacy references can be reused. Parent-fiado payment references require review.
 if(['factura','gasto','venta_pos','nomina','fiado','gasto_caja','devolucion_pos','anulacion_pos'].includes(event)){
  const origin=event==='gasto'?'compra':event==='nomina'?'nomina':event==='anulacion_pos'?'ajuste':'factura';
  const rows=await tx.select({id:asientos_contables.id}).from(asientos_contables).where(and(eq(asientos_contables.tenant_id,tenantId),eq(asientos_contables.referencia_id,id),eq(asientos_contables.origen,origin),isNull(asientos_contables.source_type)));
  if(rows.length>1)throw Error('Existen comprobantes históricos duplicados; requiere revisión.');
  if(rows[0]){
   const [balance]=await tx.execute(sql`SELECT count(*)::int n,coalesce(sum(debito),0)::text d,coalesce(sum(credito),0)::text c FROM lineas_asiento WHERE asiento_id=${rows[0].id}::uuid`);
   if(Number(balance.n)<2||cents(String(balance.d))!==cents(String(balance.c))||cents(String(balance.d))<=0n)throw Error('El comprobante histórico está incompleto o desequilibrado; requiere revisión.');
   return rows[0].id;
  }
 }
 return operation(tx);
}

/**
 * Verifica que la fecha no caiga dentro de un período contable cerrado.
 * Lanza un Error si el período está cerrado — el llamador debe capturarlo y devolver 422.
 */
export async function verificarPeriodoAbierto(
  tenantId: string,
  fecha: Date | string,
  executor: DbExecutor = db,
): Promise<void> {
  const fechaStr = typeof fecha === "string" ? fecha.slice(0, 10) : fecha.toISOString().slice(0, 10);
  await executor.execute(sql`SELECT pg_advisory_xact_lock_shared(hashtext(${"fin001:periods:"+tenantId}))`);

  const [periodoCerrado] = await executor
    .select({ nombre: periodos_contables.nombre })
    .from(periodos_contables)
    .where(
      and(
        eq(periodos_contables.tenant_id, tenantId),
        eq(periodos_contables.estado, "cerrado"),
        lte(periodos_contables.fecha_inicio, fechaStr),
        gte(periodos_contables.fecha_fin, fechaStr),
      ),
    )
    .limit(1);

  if (periodoCerrado) {
    throw new Error(`El período contable "${periodoCerrado.nombre}" está cerrado. No se pueden registrar documentos en fechas dentro de un período cerrado.`);
  }
}

// Códigos PUC usados en asientos automáticos
const CODIGOS = {
  CLIENTES: "1305",
  CAJA: "1105",
  BANCOS: "1110",
  IVA_POR_PAGAR: "2408",
  IMPOCONSUMO_POR_PAGAR: "2410",
  INGRESOS_COMERCIO: "4135",
  INGRESOS_SERVICIOS: "4175",
  PROVEEDORES: "2205",
  GASTOS_PERSONAL: "5105",
  APORTES_NOMINA_POR_PAGAR: "2370",
} as const;

// Método de pago POS → cuenta PUC del activo que recibe el dinero
const METODO_PAGO_A_CUENTA: Record<string, string> = {
  efectivo:      "1105", // Caja general
  tarjeta:       "1110", // Bancos (datáfono deposita en banco)
  transferencia: "1110",
  nequi:         "1110",
  daviplata:     "1110",
  mixto:         "1110", // Conservador: banco
};

// Mapa de concepto de caja chica → código PUC de gasto
const CONCEPTO_CAJA_A_PUC: Record<ConceptoGastoCaja, string> = {
  domicilio:      "5195",
  cambio_moneda:  "1105", // sal de caja — no es gasto, es retiro para cambio
  papeleria:      "5195",
  aseo:           "5195",
  transporte:     "5195",
  otros:          "5195",
};

// Mapa de categoría de gasto → código PUC
const CATEGORIA_A_PUC: Record<string, string> = {
  nomina:            "5105",
  honorarios:        "5110",
  impuestos:         "5115",
  servicios_publicos:"5135",
  mantenimiento:     "5145",
  arrendamiento:     "5195",
  transporte:        "5195",
  publicidad:        "5195",
  papeleria:         "5195",
  tecnologia:        "5195",
  compra_mercancia:  "6135",
  otros:             "5195",
};

async function getCuenta(tenantId: string, codigo: string, executor: DbExecutor = db) {
  const rows = await executor
    .select()
    .from(cuentas_contables)
    .where(
      and(
        eq(cuentas_contables.codigo, codigo),
        eq(cuentas_contables.activo, true),
        or(eq(cuentas_contables.tenant_id, tenantId), isNull(cuentas_contables.tenant_id))
      )
    )
    .orderBy(cuentas_contables.tenant_id) // tenant-specific primero si existe
    .limit(1).for("share");

  if (!rows[0]) throw new Error(`Configuración contable incompleta: falta una cuenta PUC activa para ${codigo}.`);
  return rows[0];
}

export async function siguienteNumeroAsiento(tenantId: string, anio: number, executor: DbExecutor = db): Promise<string> {
  if (!Number.isInteger(anio) || anio < 2000 || anio > 9999) throw new Error("Año inválido para consecutivo contable.");
  const patron = `^AC-${anio}-([0-9]+)$`;

  // El registro se inicializa a partir del máximo histórico, no del COUNT.
  // Así un hueco (AC-2026-00002 ausente) nunca permite reutilizar ese número.
  // ON CONFLICT y el UPDATE posterior son seguros aun cuando dos procesos
  // inauguren el mismo tenant/año a la vez.
  await executor.execute(sql`
    INSERT INTO consecutivos_asientos (tenant_id, anio, ultimo_numero)
    SELECT ${tenantId}, ${anio}, COALESCE(MAX((regexp_match(numero, ${patron}))[1]::bigint), 0)
    FROM asientos_contables
    WHERE tenant_id = ${tenantId}
    ON CONFLICT (tenant_id, anio) DO NOTHING
  `);
  const rows = await executor.execute(sql`
    UPDATE consecutivos_asientos
    SET ultimo_numero = ultimo_numero + 1, updated_at = now()
    WHERE tenant_id = ${tenantId} AND anio = ${anio}
    RETURNING ultimo_numero
  `) as unknown as Array<{ ultimo_numero: number | string }>;
  const ultimo = Number(rows[0]?.ultimo_numero);
  if (!Number.isSafeInteger(ultimo) || ultimo < 1) throw new Error("No se pudo asignar el consecutivo contable.");
  const seq = String(ultimo).padStart(5, "0");
  return `AC-${anio}-${seq}`;
}

export type LineaManualContable = {
  cuenta_id: string;
  descripcion?: string;
  debito?: number;
  credito?: number;
};

/** Crea un ajuste de partida doble validado antes de persistirlo. */
export async function crearAsientoManual(
  tenantId: string,
  datos: { fecha: string; descripcion: string; lineas: LineaManualContable[] },
  executor?:DbExecutor,
): Promise<string> {
  const fecha = datos.fecha?.slice(0, 10);
  if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new Error("La fecha del asiento no es válida.");
  if (!datos.descripcion?.trim()) throw new Error("La descripción del asiento es obligatoria.");
  if (!Array.isArray(datos.lineas) || datos.lineas.length < 2) throw new Error("El asiento debe tener al menos dos líneas.");

  const lineas = datos.lineas.map((linea) => ({
    cuenta_id: linea.cuenta_id,
    descripcion: linea.descripcion?.trim() || null,
    debito: Number(amount(cents(linea.debito ?? 0))),
    credito: Number(amount(cents(linea.credito ?? 0))),
  }));
  if (lineas.some((l) => !l.cuenta_id || !Number.isFinite(l.debito) || !Number.isFinite(l.credito) || l.debito < 0 || l.credito < 0 || (l.debito === 0 && l.credito === 0) || (l.debito > 0 && l.credito > 0))) {
    throw new Error("Cada línea debe tener una cuenta y un único valor en débito o crédito.");
  }
  const totalDebito = lineas.reduce((total, l) => total + l.debito, 0);
  const totalCredito = lineas.reduce((total, l) => total + l.credito, 0);
  if (lineas.reduce((s,l)=>s+cents(l.debito)-cents(l.credito),0n)!==0n) throw new Error("El total débito debe ser igual al total crédito.");

  // Reuse the caller transaction: duplicate intents can occupy the entire pool.
  // A second connection here would starve the lock owner and cause lock timeouts.
  await verificarPeriodoCerrado(tenantId, fecha, executor ?? db);
  const cuentas = await (executor ?? db).select().from(cuentas_contables).where(and(
    inArray(cuentas_contables.id, lineas.map((l) => l.cuenta_id)),
    eq(cuentas_contables.activo, true),
    or(eq(cuentas_contables.tenant_id, tenantId), isNull(cuentas_contables.tenant_id)),
  ));
  if (cuentas.length !== new Set(lineas.map((l) => l.cuenta_id)).size) throw new Error("Una o más cuentas no existen, no pertenecen a la empresa o están inactivas.");
  if (cuentas.some((cuenta) => cuenta.nivel < 3)) throw new Error("Selecciona cuentas auxiliares o de detalle para registrar movimientos.");

  const write=async (tx:DbExecutor) => {
    await verificarPeriodoAbierto(tenantId,fecha,tx);
    const numero=await siguienteNumeroAsiento(tenantId,Number(fecha.slice(0,4)),tx);
    const [asiento] = await tx.insert(asientos_contables).values({
      tenant_id: tenantId,
      numero,
      fecha,
      descripcion: `Ajuste manual: ${datos.descripcion.trim()}`.slice(0, 300),
      origen: "manual", integrity_version:1,
    }).returning();
    await tx.insert(lineas_asiento).values(lineas.map((linea) => ({
      asiento_id: asiento.id,
      cuenta_id: linea.cuenta_id,
      descripcion: linea.descripcion?.slice(0, 200) ?? null,
      debito: linea.debito.toFixed(2),
      credito: linea.credito.toFixed(2),
    })));
    return asiento.id;
  };
  return executor?write(executor):db.transaction(write);
}

/** Registra el pago de una cuenta por pagar ya causada contra caja o bancos. */
export async function crearAsientoPagoProveedor(tenantId: string,gasto: Gasto,fecha: string,medio = "banco",tx?: DbExecutor):Promise<string>{
 return financialEntry(tenantId,'pago_gasto',gasto.id,tx,async runner=>{
  await verificarPeriodoCerrado(tenantId, fecha, runner);
  if (!gasto.proveedor_id) throw new Error("Solo los gastos asociados a un proveedor pueden pagarse como cuenta por pagar.");
  const cuentaPagoCodigo = medio === "efectivo" ? CODIGOS.CAJA : CODIGOS.BANCOS;
  const [proveedoresCuenta, cuentaPago] = await Promise.all([
    getCuenta(tenantId, CODIGOS.PROVEEDORES, runner),
    getCuenta(tenantId, cuentaPagoCodigo, runner),
  ]);
  const numero = await siguienteNumeroAsiento(tenantId, Number(fecha.slice(0, 4)), runner);
  const [asiento] = await runner.insert(asientos_contables).values({
    tenant_id: tenantId, integrity_version:1, source_type:"pago_gasto", numero, fecha,
    descripcion: `Pago a proveedor: ${gasto.descripcion}`.slice(0, 300),
    origen: "pago", referencia_id: gasto.id,
  }).returning();
  await runner.insert(lineas_asiento).values([
    { asiento_id: asiento.id, cuenta_id: proveedoresCuenta.id, descripcion: "Cancelación cuenta por pagar", debito: String(gasto.total), credito: "0" },
    { asiento_id: asiento.id, cuenta_id: cuentaPago.id, descripcion: medio === "efectivo" ? "Pago desde caja" : "Pago desde bancos", debito: "0", credito: String(gasto.total) },
  ]);
  return asiento.id;

 });
}

/**
 * Genera el asiento contable automático para una factura de venta emitida.
 *
 * Partida doble:
 *   Débito:  1305 Clientes nacionales    = total factura
 *   Crédito: 4135 Ingresos               = subtotal
 *   Crédito: 2408 IVA por pagar          = iva_total (omitida si iva = 0)
 *   Crédito: 2410 Impoconsumo por pagar  = impoconsumoTotal (omitida si = 0)
 *
 * Devuelve el id del asiento creado.
 */
export async function crearAsientoFactura(tenantId: string,factura: Factura,ingresosCodigo: "4135" | "4175" = "4135",impoconsumoTotal = 0,tx?: DbExecutor):Promise<string>{
 return financialEntry(tenantId,'factura',factura.id,tx,async runner=>{

  const fecha = new Date(factura.fecha_emision);
  const numero = await siguienteNumeroAsiento(tenantId, fecha.getFullYear(), runner);

  const cuentasCodigos: string[] = [CODIGOS.CLIENTES, ingresosCodigo, CODIGOS.IVA_POR_PAGAR];
  if (impoconsumoTotal > 0) cuentasCodigos.push(CODIGOS.IMPOCONSUMO_POR_PAGAR);

  const [cClientes, cIngresos, cIva, cImpoconsumo] = await Promise.all([
    getCuenta(tenantId, CODIGOS.CLIENTES, runner),
    getCuenta(tenantId, ingresosCodigo, runner),
    getCuenta(tenantId, CODIGOS.IVA_POR_PAGAR, runner),
    impoconsumoTotal > 0 ? getCuenta(tenantId, CODIGOS.IMPOCONSUMO_POR_PAGAR, runner) : Promise.resolve(null),
  ]);

  const total = Number(factura.total);
  const subtotal = Number(factura.subtotal) - Number(factura.descuento_total);
  const iva = Number(factura.iva_total);

  const [asiento] = await runner
    .insert(asientos_contables)
    .values({
      tenant_id: tenantId, integrity_version:1, source_type:'factura',
      numero,
      fecha: fecha.toISOString().split("T")[0],
      descripcion: `Factura de venta ${factura.numero}`,
      origen: "factura",
      referencia_id: factura.id,
    })
    .returning();

  const lineas = [
    { asiento_id: asiento.id, cuenta_id: cClientes.id, descripcion: "Clientes", debito: String(total), credito: "0" },
    { asiento_id: asiento.id, cuenta_id: cIngresos.id, descripcion: "Ingresos por venta", debito: "0", credito: String(subtotal) },
  ];

  if (iva > 0) {
    lineas.push({
      asiento_id: asiento.id,
      cuenta_id: cIva.id,
      descripcion: "IVA generado",
      debito: "0",
      credito: String(iva),
    });
  }

  if (impoconsumoTotal > 0 && cImpoconsumo) {
    lineas.push({
      asiento_id: asiento.id,
      cuenta_id: cImpoconsumo.id,
      descripcion: "Impuesto al Consumo generado",
      debito: "0",
      credito: String(impoconsumoTotal),
    });
  }

  await runner.insert(lineas_asiento).values(lineas);

  return asiento.id;

 });
}

/**
 * Verifica si una fecha cae dentro de un período cerrado.
 * Lanza error 422 si está bloqueado.
 */
export async function verificarPeriodoCerrado(tenantId: string, fechaStr: string, executor:DbExecutor=db) {
  await verificarPeriodoAbierto(tenantId,fechaStr,executor);
  const cerrados = await executor
    .select()
    .from(periodos_contables)
    .where(
      and(
        eq(periodos_contables.tenant_id, tenantId),
        eq(periodos_contables.estado, "cerrado"),
        lte(periodos_contables.fecha_inicio, fechaStr),
        gte(periodos_contables.fecha_fin, fechaStr),
      )
    )
    .limit(1);

  if (cerrados.length > 0) {
    throw Object.assign(new Error(`El período "${cerrados[0].nombre}" está cerrado. No se pueden crear ni modificar asientos en fechas cerradas.`), { status: 422, code: "PERIOD_CLOSED" });
  }
}

/**
 * Genera el asiento contable automático para un gasto aprobado.
 *
 * Partida doble:
 *   Débito:  5xxx Gasto (según categoría)   = monto base
 *   Débito:  2408 IVA por pagar (reducción)  = iva (si > 0)
 *   Crédito: 2205 Proveedores nacionales     = total (si tiene proveedor)
 *   Crédito: 1110 Bancos                     = total (si no tiene proveedor)
 */
export async function crearAsientoGasto(tenantId: string,gasto: Gasto,tx?: DbExecutor):Promise<string>{
 return financialEntry(tenantId,'gasto',gasto.id,tx,async runner=>{
  const fecha = gasto.fecha; // date string "YYYY-MM-DD"
  await verificarPeriodoCerrado(tenantId, fecha, runner);

  const numero = await siguienteNumeroAsiento(tenantId, new Date(fecha).getFullYear(), runner);
  const codigoGasto = CATEGORIA_A_PUC[gasto.categoria] ?? "5195";

  const cuentaCodigos = [codigoGasto, CODIGOS.IVA_POR_PAGAR, gasto.proveedor_id ? CODIGOS.PROVEEDORES : CODIGOS.BANCOS];
  const cuentasUnicas = [...new Set(cuentaCodigos)];

  const cuentasMap: Record<string, string> = {};
  await Promise.all(cuentasUnicas.map(async (cod) => {
    const c = await getCuenta(tenantId, cod, runner);
    cuentasMap[cod] = c.id;
  }));

  const monto = Number(gasto.monto);
  const iva = Number(gasto.iva);
  const total = Number(gasto.total);

  const [asiento] = await runner
    .insert(asientos_contables)
    .values({
      tenant_id: tenantId, integrity_version:1, source_type:'gasto',
      numero,
      fecha,
      descripcion: `Gasto: ${gasto.descripcion}`,
      origen: "compra",
      referencia_id: gasto.id,
    })
    .returning();

  const lineas = [
    { asiento_id: asiento.id, cuenta_id: cuentasMap[codigoGasto], descripcion: gasto.descripcion, debito: String(monto), credito: "0" },
  ];

  if (iva > 0) {
    lineas.push({
      asiento_id: asiento.id,
      cuenta_id: cuentasMap[CODIGOS.IVA_POR_PAGAR],
      descripcion: "IVA descontable",
      debito: String(iva),
      credito: "0",
    });
  }

  const codigoContraparte = gasto.proveedor_id ? CODIGOS.PROVEEDORES : CODIGOS.BANCOS;
  lineas.push({
    asiento_id: asiento.id,
    cuenta_id: cuentasMap[codigoContraparte],
    descripcion: gasto.proveedor_id ? "Proveedor — cuenta por pagar" : "Pago directo banco",
    debito: "0",
    credito: String(total),
  });

  await runner.insert(lineas_asiento).values(lineas);
  return asiento.id;

 });
}

/**
 * Genera el asiento contable automático para una venta del POS.
 *
 * Partida doble:
 *   Débito:  1105 Caja / 1110 Bancos   = total venta  (según método de pago)
 *   Crédito: 4135 Ingresos comercio    = subtotal
 *   Crédito: 2408 IVA por pagar        = iva_total (si > 0)
 *   Crédito: 2410 Impoconsumo por pagar = impoconsumoTotal (si > 0)
 */
export async function crearAsientoVentaPOS(tenantId: string,venta: VentaPOS,impoconsumoTotal = 0,tx?: DbExecutor):Promise<string>{
 return financialEntry(tenantId,'venta_pos',venta.id,tx,async runner=>{


  const fecha = venta.created_at.toISOString().split("T")[0];
  await verificarPeriodoAbierto(tenantId, fecha, runner);

  const numero = await siguienteNumeroAsiento(tenantId, venta.created_at.getFullYear(), runner);
  const pagosRegistrados = await runner
    .select({ metodo_pago: pagos_venta_pos.metodo_pago, monto: pagos_venta_pos.monto })
    .from(pagos_venta_pos)
    .where(eq(pagos_venta_pos.venta_id, venta.id));
  // Las ventas históricas pueden no tener desglose; las nuevas siempre lo tienen.
  const pagos = pagosRegistrados.length > 0
    ? pagosRegistrados.map((p) => ({ metodo_pago: p.metodo_pago, monto: Number(p.monto) }))
    : [{ metodo_pago: venta.metodo_pago, monto: Number(venta.total) }];
  const codigosPago = [...new Set(pagos.map((p) => METODO_PAGO_A_CUENTA[p.metodo_pago] ?? CODIGOS.CAJA))];

  const [cuentasPago, cIngresos, cIva, cImpoconsumo] = await Promise.all([
    Promise.all(codigosPago.map((codigo) => getCuenta(tenantId, codigo, runner))),
    getCuenta(tenantId, CODIGOS.INGRESOS_COMERCIO, runner),
    getCuenta(tenantId, CODIGOS.IVA_POR_PAGAR, runner),
    impoconsumoTotal > 0 ? getCuenta(tenantId, CODIGOS.IMPOCONSUMO_POR_PAGAR, runner) : Promise.resolve(null),
  ]);

  const total    = Number(venta.total);
  const subtotal = Number(venta.subtotal);
  const iva      = Number(venta.iva_total);
  const totalPagos = pagos.reduce((acumulado, pago) => acumulado + pago.monto, 0);
  if (Math.abs(totalPagos - total) > 0.01) {
    throw new Error(`Los pagos registrados para ${venta.numero} no coinciden con el total de la venta.`);
  }
  const cuentaPorCodigo = new Map(codigosPago.map((codigo, index) => [codigo, cuentasPago[index]]));

  const [asiento] = await runner
    .insert(asientos_contables)
    .values({
      tenant_id: tenantId, integrity_version:1, source_type:'venta_pos',
      numero,
      fecha,
      descripcion: `Venta POS ${venta.numero}`,
      origen: "factura",
      referencia_id: venta.id,
    })
    .returning();

  const lineas = [
    ...pagos.map((pago) => {
      const codigo = METODO_PAGO_A_CUENTA[pago.metodo_pago] ?? CODIGOS.CAJA;
      return {
        asiento_id: asiento.id,
        cuenta_id: cuentaPorCodigo.get(codigo)!.id,
        descripcion: `${pago.metodo_pago.charAt(0).toUpperCase() + pago.metodo_pago.slice(1)} — ingreso POS`,
        debito: String(pago.monto),
        credito: "0",
      };
    }),
    {
      asiento_id: asiento.id,
      cuenta_id: cIngresos.id,
      descripcion: "Ingresos por ventas POS",
      debito: "0",
      credito: String(subtotal),
    },
  ];

  if (iva > 0) {
    lineas.push({
      asiento_id: asiento.id,
      cuenta_id: cIva.id,
      descripcion: "IVA generado POS",
      debito: "0",
      credito: String(iva),
    });
  }

  if (impoconsumoTotal > 0 && cImpoconsumo) {
    lineas.push({
      asiento_id: asiento.id,
      cuenta_id: cImpoconsumo.id,
      descripcion: "Impuesto al Consumo POS",
      debito: "0",
      credito: String(impoconsumoTotal),
    });
  }

  await runner.insert(lineas_asiento).values(lineas);
  return asiento.id;

 });
}

/** Revierte completamente el comprobante de una venta POS anulada. */
export async function crearAsientoAnulacionVentaPOS(tenantId: string,venta: VentaPOS,impoconsumoTotal = 0,tx?: DbExecutor):Promise<string>{
 return financialEntry(tenantId,'anulacion_pos',venta.id,tx,async runner=>{

  const fecha = new Date().toISOString().slice(0, 10);
  await verificarPeriodoCerrado(tenantId, fecha, runner);
  const numero = await siguienteNumeroAsiento(tenantId, new Date(fecha).getFullYear(), runner);
  const pagosRegistrados = await runner
    .select({ metodo_pago: pagos_venta_pos.metodo_pago, monto: pagos_venta_pos.monto })
    .from(pagos_venta_pos)
    .where(eq(pagos_venta_pos.venta_id, venta.id));
  const pagos = pagosRegistrados.length > 0
    ? pagosRegistrados.map((p) => ({ metodo_pago: p.metodo_pago, monto: Number(p.monto) }))
    : [{ metodo_pago: venta.metodo_pago, monto: Number(venta.total) }];
  const codigosPago = [...new Set(pagos.map((p) => METODO_PAGO_A_CUENTA[p.metodo_pago] ?? CODIGOS.CAJA))];
  const [cIngresos, cIva, cImpoconsumo, cuentasPago] = await Promise.all([
    getCuenta(tenantId, CODIGOS.INGRESOS_COMERCIO, runner),
    getCuenta(tenantId, CODIGOS.IVA_POR_PAGAR, runner),
    impoconsumoTotal > 0 ? getCuenta(tenantId, CODIGOS.IMPOCONSUMO_POR_PAGAR, runner) : Promise.resolve(null),
    Promise.all(codigosPago.map((codigo) => getCuenta(tenantId, codigo, runner))),
  ]);

  const total = Number(venta.total);
  const subtotal = Number(venta.subtotal);
  const iva = Number(venta.iva_total);
  const totalPagos = pagos.reduce((acumulado, pago) => acumulado + pago.monto, 0);
  if (Math.abs(totalPagos - total) > 0.01) {
    throw new Error(`Los pagos registrados para ${venta.numero} no coinciden con el total de la venta.`);
  }
  const cuentaPorCodigo = new Map(codigosPago.map((codigo, index) => [codigo, cuentasPago[index]]));
  const [asiento] = await runner.insert(asientos_contables).values({
    tenant_id: tenantId, integrity_version:1, source_type:'anulacion_pos',
    numero,
    fecha,
    descripcion: `Anulación venta POS ${venta.numero}`,
    origen: "ajuste",
    referencia_id: venta.id,
  }).returning();

  const lineas = [
    { asiento_id: asiento.id, cuenta_id: cIngresos.id, descripcion: "Reversa ingresos venta POS", debito: String(subtotal), credito: "0" },
    ...pagos.map((pago) => {
      const codigo = METODO_PAGO_A_CUENTA[pago.metodo_pago] ?? CODIGOS.CAJA;
      return { asiento_id: asiento.id, cuenta_id: cuentaPorCodigo.get(codigo)!.id, descripcion: `Reversa cobro POS — ${pago.metodo_pago}`, debito: "0", credito: String(pago.monto) };
    }),
  ];
  if (iva > 0) lineas.push({ asiento_id: asiento.id, cuenta_id: cIva.id, descripcion: "Reversa IVA venta POS", debito: String(iva), credito: "0" });
  if (impoconsumoTotal > 0 && cImpoconsumo) lineas.push({ asiento_id: asiento.id, cuenta_id: cImpoconsumo.id, descripcion: "Reversa Impoconsumo venta POS", debito: String(impoconsumoTotal), credito: "0" });
  await runner.insert(lineas_asiento).values(lineas);
  return asiento.id;

 });
}

/**
 * Asiento al crear un fiado:
 *   Débito:  1305 Clientes nacionales  = total
 *   Crédito: 4135 Ingresos comercio    = total - iva
 *   Crédito: 2408 IVA por pagar        = iva (si > 0)
 */
export async function crearAsientoFiado(tenantId: string,fiado: Fiado,ivaTotal = 0,tx?: DbExecutor):Promise<string>{
 return financialEntry(tenantId,'fiado',fiado.id,tx,async runner=>{
  const fecha = fiado.created_at.toISOString().split("T")[0];
  await verificarPeriodoCerrado(tenantId, fecha, runner);

  const numero = await siguienteNumeroAsiento(tenantId, fiado.created_at.getFullYear(), runner);
  const total = Number(fiado.monto_total);
  const subtotal = total - ivaTotal;

  const [cClientes, cIngresos, cIva] = await Promise.all([
    getCuenta(tenantId, CODIGOS.CLIENTES, runner),
    getCuenta(tenantId, CODIGOS.INGRESOS_COMERCIO, runner),
    getCuenta(tenantId, CODIGOS.IVA_POR_PAGAR, runner),
  ]);

  const [asiento] = await runner.insert(asientos_contables).values({
    tenant_id: tenantId, integrity_version:1, source_type:'fiado',
    numero,
    fecha,
    descripcion: `Fiado — ${fiado.nombre_cliente}`,
    origen: "factura",
    referencia_id: fiado.id,
  }).returning();

  const lineas = [
    { asiento_id: asiento.id, cuenta_id: cClientes.id, descripcion: `Fiado ${fiado.nombre_cliente}`, debito: String(total), credito: "0" },
    { asiento_id: asiento.id, cuenta_id: cIngresos.id, descripcion: "Ingresos fiado POS", debito: "0", credito: String(subtotal) },
  ];
  if (ivaTotal > 0) {
    lineas.push({ asiento_id: asiento.id, cuenta_id: cIva.id, descripcion: "IVA fiado POS", debito: "0", credito: String(ivaTotal) });
  }
  await runner.insert(lineas_asiento).values(lineas);
  return asiento.id;

 });
}

/**
 * Asiento al recibir un abono de un fiado:
 *   Débito:  1105 Caja / 1110 Bancos   = monto abono
 *   Crédito: 1305 Clientes nacionales  = monto abono
 */
export async function crearAsientoAbonoFiado(tenantId: string,abono: AbonoFiado,nombreCliente: string,tx?: DbExecutor):Promise<string>{
 return financialEntry(tenantId,'abono_fiado',abono.id,tx,async runner=>{
  const fecha = abono.created_at.toISOString().split("T")[0];
  await verificarPeriodoCerrado(tenantId, fecha, runner);

  const numero = await siguienteNumeroAsiento(tenantId, abono.created_at.getFullYear(), runner);
  const codigoCaja = METODO_PAGO_A_CUENTA[abono.metodo_pago] ?? "1105";

  const [cCaja, cClientes] = await Promise.all([
    getCuenta(tenantId, codigoCaja, runner),
    getCuenta(tenantId, CODIGOS.CLIENTES, runner),
  ]);

  const [asiento] = await runner.insert(asientos_contables).values({
    tenant_id: tenantId, integrity_version:1, source_type:'abono_fiado',
    numero,
    fecha,
    descripcion: `Abono fiado — ${nombreCliente}`,
    origen: "pago",
    referencia_id: abono.id,
  }).returning();

  await runner.insert(lineas_asiento).values([
    { asiento_id: asiento.id, cuenta_id: cCaja.id, descripcion: `Abono recibido (${abono.metodo_pago})`, debito: String(abono.monto), credito: "0" },
    { asiento_id: asiento.id, cuenta_id: cClientes.id, descripcion: `Cancelación fiado ${nombreCliente}`, debito: "0", credito: String(abono.monto) },
  ]);

  return asiento.id;

 });
}

/**
 * Libro diario del tenant: todos los asientos con sus líneas, en orden cronológico.
 */
export async function getLibroDiario(tenantId: string, desde: Date, hasta: Date) {
  return db
    .select({
      asiento: asientos_contables,
      linea: lineas_asiento,
      cuenta: cuentas_contables,
    })
    .from(asientos_contables)
    .innerJoin(lineas_asiento, eq(lineas_asiento.asiento_id, asientos_contables.id))
    .innerJoin(cuentas_contables, eq(lineas_asiento.cuenta_id, cuentas_contables.id))
    .where(
      and(
        eq(asientos_contables.tenant_id, tenantId),
        gte(asientos_contables.fecha, desde.toISOString().split("T")[0]),
        lte(asientos_contables.fecha, hasta.toISOString().split("T")[0])
      )
    )
    .orderBy(asientos_contables.fecha, asientos_contables.numero);
}

/**
 * Mayor de una cuenta: todos los movimientos de una cuenta dada.
 */
export async function getMayorCuenta(tenantId: string, cuentaCodigo: string) {
  const cuenta = await getCuenta(tenantId, cuentaCodigo);

  return db
    .select({
      asiento: asientos_contables,
      linea: lineas_asiento,
    })
    .from(lineas_asiento)
    .innerJoin(asientos_contables, eq(lineas_asiento.asiento_id, asientos_contables.id))
    .where(
      and(
        eq(asientos_contables.tenant_id, tenantId),
        eq(lineas_asiento.cuenta_id, cuenta.id)
      )
    )
    .orderBy(asientos_contables.fecha);
}

/**
 * Asiento por gasto de caja chica:
 *   Débito:  5195 Gastos varios (o PUC del concepto)  = monto
 *   Crédito: 1105 Caja general                        = monto
 */
export async function crearAsientoGastoCaja(tenantId: string,gasto: GastoCajaPOS,tx?: DbExecutor):Promise<string>{
 return financialEntry(tenantId,'gasto_caja',gasto.id,tx,async runner=>{
  const fecha = gasto.created_at.toISOString().split("T")[0];
  const numero = await siguienteNumeroAsiento(tenantId, gasto.created_at.getFullYear(), runner);
  const codigoGasto = CONCEPTO_CAJA_A_PUC[gasto.concepto] ?? "5195";

  const [cGasto, cCaja] = await Promise.all([
    getCuenta(tenantId, codigoGasto, runner),
    getCuenta(tenantId, CODIGOS.CAJA, runner),
  ]);

  const [asiento] = await runner
    .insert(asientos_contables)
    .values({
      tenant_id: tenantId, integrity_version:1, source_type:'gasto_caja',
      numero,
      fecha,
      descripcion: `Gasto caja ${gasto.concepto}${gasto.descripcion ? ` — ${gasto.descripcion}` : ""}`,
      origen: "factura",
      referencia_id: gasto.id,
    })
    .returning();

  await runner.insert(lineas_asiento).values([
    { asiento_id: asiento.id, cuenta_id: cGasto.id, descripcion: gasto.descripcion ?? gasto.concepto, debito: String(gasto.monto), credito: "0" },
    { asiento_id: asiento.id, cuenta_id: cCaja.id,  descripcion: "Salida caja chica POS", debito: "0", credito: String(gasto.monto) },
  ]);

  return asiento.id;

 });
}

/**
 * Asiento por devolución POS:
 *   Débito:  4135 Ingresos comercio   = monto_devuelto (reversa del ingreso)
 *   Crédito: 1105 Caja / 1110 Bancos  = monto_devuelto (según método)
 */
export async function crearAsientoDevolucionPOS(tenantId: string,devolucion: DevolucionPOS,tx?: DbExecutor):Promise<string>{
 return financialEntry(tenantId,'devolucion_pos',devolucion.id,tx,async runner=>{
  const fecha = devolucion.created_at.toISOString().split("T")[0];
  const numero = await siguienteNumeroAsiento(tenantId, devolucion.created_at.getFullYear(), runner);
  const codigoContraparte = METODO_PAGO_A_CUENTA[devolucion.metodo_devolucion] ?? CODIGOS.CAJA;

  const [cIngresos, cCaja] = await Promise.all([
    getCuenta(tenantId, CODIGOS.INGRESOS_COMERCIO, runner),
    getCuenta(tenantId, codigoContraparte, runner),
  ]);

  const [asiento] = await runner
    .insert(asientos_contables)
    .values({
      tenant_id: tenantId, integrity_version:1, source_type:'devolucion_pos',
      numero,
      fecha,
      descripcion: `Devolución POS${devolucion.motivo ? ` — ${devolucion.motivo}` : ""}`,
      origen: "factura",
      referencia_id: devolucion.id,
    })
    .returning();

  await runner.insert(lineas_asiento).values([
    { asiento_id: asiento.id, cuenta_id: cIngresos.id, descripcion: "Reversa ingreso — devolución POS", debito: String(devolucion.monto_devuelto), credito: "0" },
    { asiento_id: asiento.id, cuenta_id: cCaja.id,     descripcion: `Devolución en ${devolucion.metodo_devolucion}`, debito: "0", credito: String(devolucion.monto_devuelto) },
  ]);

  return asiento.id;

 });
}

/**
 * Genera el asiento contable consolidado de UN período de nómina completo (todos los
 * empleados emitidos en esa corrida), no uno por empleado — misma convención que un
 * "comprobante de nómina" contable tradicional.
 *
 * Partida doble:
 *   Débito:  5105 Gastos de personal            = Σ devengado + Σ aportes_parafiscales (costo total empleador)
 *   Crédito: 1110 Bancos                         = Σ neto_pagar (pago inmediato)
 *   Crédito: 2370 Retenciones y aportes de nómina = Σ deducciones_totales + Σ aportes_parafiscales (por pagar a EPS/AFP/ARL/etc.)
 *
 * Balancea por construcción: neto_pagar_i = devengado_i - deducciones_totales_i, así que
 * Σneto + Σdeducciones = Σdevengado, y sumando aportes a ambos lados el asiento cuadra.
 */
export async function crearAsientoNomina(tenantId: string,periodo: NominaPeriodo,detalles: NominaDetalle[],tx?: DbExecutor):Promise<string>{
 return financialEntry(tenantId,'nomina',periodo.id,tx,async runner=>{
  const fecha = new Date().toISOString().split("T")[0];
  await verificarPeriodoCerrado(tenantId, fecha, runner);

  const numero = await siguienteNumeroAsiento(tenantId, new Date(fecha).getFullYear(), runner);

  const [cGastos, cBancos, cAportes] = await Promise.all([
    getCuenta(tenantId, CODIGOS.GASTOS_PERSONAL, runner),
    getCuenta(tenantId, CODIGOS.BANCOS, runner),
    getCuenta(tenantId, CODIGOS.APORTES_NOMINA_POR_PAGAR, runner),
  ]);

  let totalDevengado = 0;
  let totalNeto = 0;
  let totalDeducciones = 0;
  let totalAportes = 0;

  for (const d of detalles) {
    // Incluye auxilio_transporte: no es constitutivo de salario (no entra en la base de
    // aportes/deducciones — ver calculadora.ts) pero SÍ es un gasto de personal real que
    // se paga al empleado, por eso entra al débito de 5105 igual que el resto del devengado.
    const devengado = Number(d.salario_base) + Number(d.horas_extras_valor) + Number(d.recargos_valor) + Number(d.comisiones_valor) + Number(d.auxilio_transporte);
    totalDevengado += devengado;
    totalNeto += Number(d.neto_pagar);
    totalDeducciones += Number(d.deducciones_totales);
    totalAportes += Number(d.aportes_parafiscales);
  }

  const totalGasto = round2(totalDevengado + totalAportes);
  const totalCreditoAportes = round2(totalDeducciones + totalAportes);

  const periodoLabel = periodo.quincena
    ? `${periodo.mes}/${periodo.ano} quincena ${periodo.quincena}`
    : `${periodo.mes}/${periodo.ano} mensual`;

  const [asiento] = await runner
    .insert(asientos_contables)
    .values({
      tenant_id: tenantId, integrity_version:1, source_type:'nomina',
      numero,
      fecha,
      descripcion: `Nómina ${periodoLabel} — ${detalles.length} empleado(s)`,
      origen: "nomina",
      referencia_id: periodo.id,
    })
    .returning();

  await runner.insert(lineas_asiento).values([
    { asiento_id: asiento.id, cuenta_id: cGastos.id, descripcion: "Gastos de personal — nómina", debito: String(totalGasto), credito: "0" },
    { asiento_id: asiento.id, cuenta_id: cBancos.id, descripcion: "Pago neto nómina", debito: "0", credito: String(totalNeto) },
    { asiento_id: asiento.id, cuenta_id: cAportes.id, descripcion: "Retenciones y aportes de nómina por pagar", debito: "0", credito: String(totalCreditoAportes) },
  ]);

  return asiento.id;

 });
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Compensating entry; never edits the original or reopens its period. */
export async function revertirAsiento(tenantId:string,originalId:string,fecha:string,motivo:string,executor?:DbExecutor){
 if(!motivo.trim())throw Error("El motivo de reversión es obligatorio.");
 const run=async (tx:DbExecutor)=>{
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`fin001:reversal:${tenantId}:${originalId}`}))`);
  const [original]=await tx.select().from(asientos_contables).where(and(eq(asientos_contables.id,originalId),eq(asientos_contables.tenant_id,tenantId))).for("update");
  if(!original)throw Error("Asiento no encontrado en la empresa vigente.");
  const [opening]=await tx.execute(sql`SELECT 1 FROM fin002_stock WHERE tenant_id=${tenantId} AND opening_entry_id=${originalId}`);
  if(opening)throw Error('El asiento respalda una apertura de inventario. Requiere revisión contable.');
  if(original.source_type&&original.source_type!=='reversion')throw Error('SOURCE_WORKFLOW_REVERSAL_REQUIRED: debe revertirse el documento y sus auxiliares en conjunto.');
  if(original.reverses_id)throw Error("Revertir una reversión requiere revisión contable.");
  const [existing]=await tx.select().from(asientos_contables).where(and(eq(asientos_contables.tenant_id,tenantId),eq(asientos_contables.reverses_id,originalId)));
  if(existing)return existing.id;
  await verificarPeriodoAbierto(tenantId,fecha,tx);
  const lines=await tx.select().from(lineas_asiento).where(eq(lineas_asiento.asiento_id,originalId));
  if(lines.length<2||lines.reduce((s,l)=>s+cents(l.debito)-cents(l.credito),0n)!==0n)throw Error("Asiento histórico incompleto o desequilibrado; no se puede inferir su reversión.");
  const numero=await siguienteNumeroAsiento(tenantId,Number(fecha.slice(0,4)),tx);
  const [entry]=await tx.insert(asientos_contables).values({tenant_id:tenantId,numero,fecha,descripcion:`Reversión ${original.numero}: ${motivo}`.slice(0,300),origen:"ajuste",referencia_id:originalId,source_type:"reversion",reverses_id:originalId,integrity_version:1}).returning();
  await tx.insert(lineas_asiento).values(lines.map(l=>({asiento_id:entry.id,cuenta_id:l.cuenta_id,centro_costo_id:l.centro_costo_id,descripcion:l.descripcion,debito:l.credito,credito:l.debito})));
  return entry.id;
 };return executor?run(executor):db.transaction(run);
}

/** Full settlement only, using a medium explicitly selected by the operator.
 * Withholdings/partial allocations require an approved accounting policy. */
export async function crearAsientoPagoFactura(tenantId:string,factura:Factura,medio:"efectivo"|"banco",fecha:string,tx?:DbExecutor){
 return financialEntry(tenantId,"pago_factura",factura.id,tx,async runner=>{
  if(!factura.asiento_id||Number(factura.total_retenciones)>0)throw Error("La causación o las retenciones requieren revisión antes de registrar el recibo.");
  await verificarPeriodoAbierto(tenantId,fecha,runner);
  const [cash,clients]=await Promise.all([getCuenta(tenantId,medio==="efectivo"?"1105":"1110",runner),getCuenta(tenantId,"1305",runner)]);
  const numero=await siguienteNumeroAsiento(tenantId,Number(fecha.slice(0,4)),runner);
  const [entry]=await runner.insert(asientos_contables).values({tenant_id:tenantId,numero,fecha,descripcion:`Recibo factura ${factura.numero}`,origen:"pago",referencia_id:factura.id,source_type:"pago_factura",integrity_version:1}).returning();
  await runner.insert(lineas_asiento).values([{asiento_id:entry.id,cuenta_id:cash.id,debito:factura.total,credito:"0"},{asiento_id:entry.id,cuenta_id:clients.id,debito:"0",credito:factura.total}]);
  return entry.id;
 });
}
