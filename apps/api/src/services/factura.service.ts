import {allowLegacyFiscalFixture} from './fiscal/safety.js';
import { assertOwnedIds } from "./tenant-references.service.js";
import * as Sentry from "@sentry/node";
import { db, facturas, items_factura, resoluciones_dian, clientes, retenciones_factura, tenants, bodegas } from "@workspace/db";
import type { ResolucionDian } from "@workspace/db";
import { sql } from "drizzle-orm";
import { eq, and } from "drizzle-orm";
import { assertCanEmitirFactura } from "../guards/plan-limits.js";
import { crearAsientoFactura } from "./contabilidad.service.js";
import { registrarSalidaFactura } from "./inventario.service.js";
import { generarPdfFactura } from "./pdf.service.js";
import { enviarFacturaAceptada } from "./email.service.js";
import type { TenantWithPlan } from "../lib/tenant.js";
import {
  buildPersona,
  buildItems,
  calcularTotalesPlemsi,
  emitirFactura as plemsiEmitirFactura,
  metodoPagoId,
  type ResultadoPlemsi,
} from "./plemsi.service.js";

export interface ItemInput {
  producto_id?: string;
  descripcion: string;
  cantidad: number;
  precio_unitario: number;
  descuento_pct?: number;
  iva_pct?: number;
  impoconsumo_pct?: number;
  unidad_medida?: string;
}

export interface RetencionInput {
  config_id?: string;
  nombre: string;
  tipo: "retefuente" | "reteiva" | "reteica";
  porcentaje: number;
  base: number;
}

export interface CrearFacturaInput {
  cliente_id: string;
  items: ItemInput[];
  retenciones?: RetencionInput[];
  /** Fecha del documento. Si se omite, se usa la fecha actual. */
  fecha?: Date;
  fecha_vencimiento?: string;
  observaciones?: string;
  condicion_pago?: string;
  forma_pago?: string;
  bodega_id?: string;
}

function calcularItem(item: ItemInput) {
  const cant = item.cantidad;
  const precio = item.precio_unitario;
  const descPct = item.descuento_pct ?? 0;
  const ivaPct = item.iva_pct ?? 19;
  const impoconsumoPct = item.impoconsumo_pct ?? 0;

  const precioConDesc = precio * (1 - descPct / 100);
  const subtotal = Number((cant * precioConDesc).toFixed(2));
  const iva_valor = Number((subtotal * (ivaPct / 100)).toFixed(2));
  const impoconsumo_valor = Number((subtotal * (impoconsumoPct / 100)).toFixed(2));
  const total = Number((subtotal + iva_valor + impoconsumo_valor).toFixed(2));

  return { subtotal, iva_valor, impoconsumo_valor, total, iva_pct: ivaPct, impoconsumo_pct: impoconsumoPct, descuento_pct: descPct };
}

export async function crearFactura(tenant: TenantWithPlan, input: CrearFacturaInput) {
  const policy=await db.execute(sql`SELECT tenant_id FROM fin002_policies WHERE tenant_id=${tenant.id}::uuid`);
  if(policy.length)throw Error('FE001_FISCAL_LOCAL_RECOVERY_REQUIRED: la política candidata no habilita emisión fiscal.');
  const legacy=await db.execute(sql`SELECT tenant_id FROM fin002_legacy_compat WHERE tenant_id=${tenant.id}::uuid AND enabled AND length(trim(evidence))>0`);
  if(!legacy.length)throw Error('VALUATION_OPENING_REQUIRED');
  if(!await allowLegacyFiscalFixture(tenant.id))throw Error('FE001_FISCAL_RECOVERY_REQUIRED');
  // Guard numérico — lanza PlanLimitError si se superó el límite del mes
  await assertCanEmitirFactura(tenant);

  // Validar régimen: "simplificado" aquí equivale a "no responsable de IVA" (no al RST fiscal).
  // El RST (Régimen Simple de Tributación, art. 903 ET) es distinto y puede cobrar IVA.
  const esNoResponsableIva = (tenant as { regimen?: string | null }).regimen === "simplificado";
  if (esNoResponsableIva) {
    for (const item of input.items) {
      if (Number(item.iva_pct ?? 0) !== 0) {
        throw new Error(
          "No responsable de IVA no puede cobrar IVA en sus facturas. Cambia la tarifa de IVA a 0% en todos los ítems.",
        );
      }
    }
  }

  // Validar items
  if (!input.items.length) throw new Error("Se requiere al menos un ítem.");
  for (const item of input.items) {
    if (!item.descripcion?.trim()) throw new Error("Cada ítem debe tener descripción.");
    if (Number(item.cantidad) <= 0) throw new Error("La cantidad de cada ítem debe ser mayor a cero.");
    if (Number(item.precio_unitario) <= 0) throw new Error("El precio unitario de cada ítem debe ser mayor a cero.");
    const desc = item.descuento_pct ?? 0;
    if (desc < 0 || desc > 100) throw new Error("El descuento debe estar entre 0 y 100.");
    const iva = item.iva_pct ?? 19;
    if (![0, 5, 19].includes(iva)) throw new Error("IVA debe ser 0, 5 o 19.");
  }

  // Validar fecha de vencimiento
  if (input.fecha_vencimiento) {
    const hoyStr = new Date().toISOString().slice(0, 10);
    if (input.fecha_vencimiento < hoyStr) {
      throw new Error("La fecha de vencimiento no puede ser anterior a hoy.");
    }
  }

  // Verificar que el cliente pertenece al tenant
  const [cliente] = await db
    .select()
    .from(clientes)
    .where(and(eq(clientes.id, input.cliente_id), eq(clientes.tenant_id, tenant.id)))
    .limit(1);

  if (!cliente) throw new Error("Cliente no encontrado.");

  // Resolve all optional product/service and retention references before allocating a number.
  await assertOwnedIds(tenant.id, "productos", input.items.map((item) => item.producto_id));
  await assertOwnedIds(tenant.id, "retenciones_config", (input.retenciones ?? []).map((r) => r.config_id));

  let bodegaId = input.bodega_id ?? null;
  if (bodegaId) {
    const [bodega] = await db.select({ id: bodegas.id }).from(bodegas)
      .where(and(eq(bodegas.id, bodegaId), eq(bodegas.tenant_id, tenant.id), eq(bodegas.activo, true))).limit(1);
    if (!bodega) throw new Error("La bodega seleccionada no pertenece a la empresa o está inactiva.");
  } else {
    const [bodegaPrincipal] = await db.select({ id: bodegas.id }).from(bodegas)
      .where(and(eq(bodegas.tenant_id, tenant.id), eq(bodegas.activo, true))).orderBy(bodegas.created_at).limit(1);
    bodegaId = bodegaPrincipal?.id ?? null;
  }

  // Verificar que existe resolución activa ANTES de la transacción (falla rápido si no hay)
  const [resolucionPrev] = await db
    .select({ id: resoluciones_dian.id, numero_resolucion: resoluciones_dian.numero_resolucion,
              fecha_desde: resoluciones_dian.fecha_desde, fecha_hasta: resoluciones_dian.fecha_hasta })
    .from(resoluciones_dian)
    .where(and(eq(resoluciones_dian.tenant_id, tenant.id), eq(resoluciones_dian.activa, true)))
    .limit(1);

  if (!resolucionPrev) throw new Error("No hay una resolución DIAN activa. Configura tu resolución antes de emitir facturas.");

  const hoy = new Date();
  const fechaDesde = new Date(resolucionPrev.fecha_desde);
  const fechaHasta = new Date(resolucionPrev.fecha_hasta);
  if (hoy < fechaDesde || hoy > fechaHasta) {
    throw new Error(
      `La resolución DIAN ${resolucionPrev.numero_resolucion} no está vigente. ` +
      `Vigencia: ${resolucionPrev.fecha_desde} – ${resolucionPrev.fecha_hasta}.`
    );
  }

  // Calcular totales de items
  const itemsCalculados = input.items.map((item) => ({ ...item, ...calcularItem(item) }));
  const subtotal = Number(itemsCalculados.reduce((s, i) => s + i.subtotal, 0).toFixed(2));
  const iva_total = Number(itemsCalculados.reduce((s, i) => s + i.iva_valor, 0).toFixed(2));
  const impoconsumo_total = Number(itemsCalculados.reduce((s, i) => s + i.impoconsumo_valor, 0).toFixed(2));
  const total = Number((subtotal + iva_total + impoconsumo_total).toFixed(2));

  // Calcular retenciones
  const retencionesCalculadas = (input.retenciones ?? []).map((r) => ({
    ...r,
    valor: Number((r.base * r.porcentaje / 100).toFixed(2)),
  }));
  const total_retenciones = Number(retencionesCalculadas.reduce((s, r) => s + r.valor, 0).toFixed(2));
  const neto_a_pagar = Number((total - total_retenciones).toFixed(2));

  const fechaEmision = input.fecha ?? new Date();

  // Insertar factura + items + retenciones en una transacción atómica.
  // El consecutivo se lee con SELECT FOR UPDATE dentro de la transacción para
  // evitar la race condition donde dos requests concurrentes generan el mismo número.
  let resolucion!: ResolucionDian;
  const factura = await db.transaction(async (tx) => {
    await assertOwnedIds(tenant.id, "productos", input.items.map((item) => item.producto_id), tx);
    await assertOwnedIds(tenant.id, "retenciones_config", (input.retenciones ?? []).map((r) => r.config_id), tx);
    // Lock de la fila de resolución — garantiza consecutivo único
    const [resolucionLocked] = await tx
      .select()
      .from(resoluciones_dian)
      .where(eq(resoluciones_dian.id, resolucionPrev.id))
      .for("update");

    if (!resolucionLocked) throw new Error("Resolución DIAN no encontrada.");
    if (resolucionLocked.consecutivo_actual > resolucionLocked.consecutivo_hasta) {
      throw new Error("La resolución DIAN ha agotado su rango de consecutivos. Solicita una nueva resolución.");
    }

    resolucion = resolucionLocked;
    const consecutivo = resolucionLocked.consecutivo_actual;
    const numero = `${resolucionLocked.prefijo}${String(consecutivo).padStart(4, "0")}`;

    const [f] = await tx
      .insert(facturas)
      .values({
        tenant_id: tenant.id,
        cliente_id: input.cliente_id,
        resolucion_id: resolucion.id,
        bodega_id: bodegaId,
        prefijo: resolucion.prefijo,
        consecutivo,
        numero,
        estado: "borrador",
        fecha_emision: fechaEmision,
        fecha_vencimiento: input.fecha_vencimiento ? new Date(input.fecha_vencimiento) : null,
        subtotal: String(subtotal),
        descuento_total: "0",
        iva_total: String(iva_total),
        total: String(total),
        total_retenciones: String(total_retenciones),
        neto_a_pagar: String(neto_a_pagar),
        condicion_pago: (input.condicion_pago ?? "contado") as "contado" | "credito",
        forma_pago: (input.forma_pago ?? "efectivo") as "efectivo" | "tarjeta_credito" | "tarjeta_debito" | "transferencia" | "cheque" | "otro",
        observaciones: input.observaciones ?? null,
      })
      .returning();

    await tx.insert(items_factura).values(
      itemsCalculados.map((item) => ({
        factura_id: f.id,
        producto_id: item.producto_id ?? null,
        descripcion: item.descripcion,
        cantidad: String(item.cantidad),
        precio_unitario: String(item.precio_unitario),
        descuento_pct: String(item.descuento_pct ?? 0),
        iva_pct: String(item.iva_pct ?? 19),
        impoconsumo_pct: String(item.impoconsumo_pct ?? 0),
        impoconsumo_valor: String(item.impoconsumo_valor ?? 0),
        unidad_medida: (item.unidad_medida ?? "UN") as "UN" | "KG" | "GR" | "LT" | "ML" | "MT" | "CM" | "M2" | "M3" | "HOR" | "DIA" | "MES" | "BOL" | "CJA" | "PAR" | "DOZ",
        subtotal: String(item.subtotal),
        iva_valor: String(item.iva_valor),
        total: String(item.total),
      }))
    );

    if (retencionesCalculadas.length > 0) {
      await tx.insert(retenciones_factura).values(
        retencionesCalculadas.map((r) => ({
          factura_id: f.id,
          config_id: r.config_id ?? null,
          nombre: r.nombre,
          tipo: r.tipo,
          porcentaje: String(r.porcentaje),
          base: String(r.base),
          valor: String(r.valor),
        }))
      );
    }

    // Incrementar consecutivo en la resolución
    await tx
      .update(resoluciones_dian)
      .set({ consecutivo_actual: consecutivo + 1 })
      .where(eq(resoluciones_dian.id, resolucion.id));

    return f;
  });

  // Enviar a DIAN fuera de la transacción DB — si falla, la factura queda en borrador
  try {
    const itemsParaDian = await db
      .select()
      .from(items_factura)
      .where(eq(items_factura.factura_id, factura.id));

    const respDian = await enviarAPlemsiSiAplica(tenant, factura, cliente, itemsParaDian, resolucion!);

    if (respDian.ok) {
      // crearAsientoFactura falla si no hay cuentas PUC configuradas.
      // Esto NO debe impedir que la factura quede aceptada — la factura ya
      // fue validada por la DIAN. Se captura el error y se registra para
      // que el usuario pueda ver la advertencia sin perder la factura.
      let asientoId: string | null = null;
      let asientoError: string | null = null;
      try {
        asientoId = await crearAsientoFactura(tenant.id, factura, "4135", impoconsumo_total);
      } catch (e) {
        asientoError = e instanceof Error ? e.message : "Error desconocido al crear asiento contable.";
        console.error(`[CONTABILIDAD] Asiento factura ${factura.numero} fallido:`, asientoError);
      }

      // Auto-descuento de inventario si el plan lo tiene activo
      const features = tenant.plan.features as Record<string, boolean>;
      if (features.inventario) {
        await registrarSalidaFactura(tenant.id, factura, itemsParaDian, factura.bodega_id);
      }

      const [facturaFinal] = await db
        .update(facturas)
        .set({
          estado: "aceptada",
          cufe: respDian.cufe,
          asiento_id: asientoId,
          plemsi_id: respDian.plemsi_id ?? null,
          estado_dian: "emitida",
          error_dian: null,
        })
        .where(and(eq(facturas.id, factura.id), eq(facturas.tenant_id, factura.tenant_id)))
        .returning();

      // Plemsi ya confirmó la emisión antes de contabilizar esta factura.
      // Enviar PDF por email al cliente (best-effort, no bloquea la respuesta)
      if (cliente.correo) {
        const pdfStream = generarPdfFactura(facturaFinal, cliente, itemsParaDian, tenant);
        const chunks: Buffer[] = [];
        pdfStream.on("data", (c: Buffer) => chunks.push(c));
        pdfStream.on("end", () => {
          const pdfBuffer = Buffer.concat(chunks);
          void enviarFacturaAceptada(facturaFinal, cliente, tenant, pdfBuffer).catch(
            (e) => console.error("Email factura fallido:", e),
          );
        });
      }

      return { factura: facturaFinal, advertencias: asientoError ? [asientoError] : [] };
    } else {
      // El documento permanece en borrador para corregirlo y reintentarlo.
      // No existe asiento ni movimiento de inventario que debamos revertir.
      throw new Error(`Plemsi rechazó la factura: ${respDian.error ?? "sin detalle"}`);
    }
  } catch (err) {
    // Si falló el envío DIAN, la factura queda en borrador para reintento
    if (err instanceof Error && err.message.includes("Plemsi rechazó la factura")) throw err;
    throw new Error(`Error al enviar a la DIAN. La factura ${factura.numero} quedó en borrador para reintento.`);
  }
}

import type { Factura, Cliente, ItemFactura } from "@workspace/db";
import { getPlemsiCredentials } from "./get-plemsi-credentials.js";

/**
 * Envía la factura a Plemsi si el tenant tiene configurada una API key.
 * Nunca lanza — actualiza estado_dian en BD con el resultado.
 */
export async function enviarAPlemsiSiAplica(
  tenant: TenantWithPlan,
  factura: Factura,
  cliente: Cliente,
  itemsDB: ItemFactura[],
  resolucion: ResolucionDian,
): Promise<ResultadoPlemsi> {
  if(!await allowLegacyFiscalFixture(tenant.id))throw Error('FE001_FISCAL_RECOVERY_REQUIRED');
  let plemsiCreds: { apiKey: string; ambiente: string };
  try {
    plemsiCreds = await getPlemsiCredentials(tenant.id);
  } catch {
    const resultado = { ok: false, error: "No se encontró una configuración activa de PLEMSI para esta empresa." };
    await guardarResultadoPlemsi(factura, resultado);
    return resultado;
  }

  const { apiKey, ambiente } = plemsiCreds;
  // Tener credenciales de producción no acredita habilitación DIAN. El pase
  // debe ser manual, sustentado en evidencia externa y nunca en tests internos.
  if (ambiente === "produccion" && process.env.DIAN_HABILITATION_COMPLETE !== "true") {
    const resultado = { ok: false, error: "Producción DIAN bloqueada: falta evidencia de habilitación aprobada. Usa el ambiente de pruebas hasta completar el checklist." };
    await guardarResultadoPlemsi(factura, resultado);
    return resultado;
  }

  const buyerData = buildPersona({
    nit: cliente.numero_documento,
    dv: cliente.digito_verificacion,
    nombre: cliente.nombre,
    email: cliente.correo,
    telefono: cliente.telefono,
    direccion: cliente.direccion,
    ciudad: cliente.municipio,
    tipo_persona: cliente.tipo_persona,
    tipo_documento: cliente.tipo_documento,
  });

  const itemsPlemsi = buildItems(itemsDB.map((i) => ({
    descripcion: i.descripcion,
    cantidad: i.cantidad,
    precio_unitario: i.precio_unitario,
    descuento: i.descuento_pct,
    iva_porcentaje: i.iva_pct,
    impoconsumo_porcentaje: i.impoconsumo_pct,
  })));

  const totales = calcularTotalesPlemsi(itemsPlemsi);

  // DIAN FAD09e: la fecha y hora del documento deben coincidir con la fecha de firma.
  // Plemsi firma en el momento del envío, por eso usamos la hora actual en Colombia (UTC-5).
  const ahoraColombia = new Date(Date.now() - 5 * 60 * 60 * 1000);
  const fechaStr = ahoraColombia.toISOString().slice(0, 10);
  const timeStr  = ahoraColombia.toISOString().slice(11, 19);

  const resultado = await plemsiEmitirFactura({
    apiKey,
    ambiente,
    prefix: resolucion.prefijo,
    number: factura.consecutivo,
    resolution: resolucion.numero_resolucion,
    date: fechaStr,
    time: timeStr,
    buyer: buyerData,
    items: itemsPlemsi,
    payment_form_id: factura.condicion_pago === "credito" ? 2 : 1,
    payment_method_id: metodoPagoId(factura.forma_pago),
    payment_due_date: (() => {
      // Si la fecha de vencimiento ya pasó, usar la fecha actual (Plemsi rechaza fechas pasadas)
      if (!factura.fecha_vencimiento) return fechaStr;
      const venc = new Date(factura.fecha_vencimiento).toISOString().slice(0, 10);
      return venc >= fechaStr ? venc : fechaStr;
    })(),
    ...totales,
    foot_note: tenant.pie_factura ?? "",
  });

  await guardarResultadoPlemsi(factura, resultado);

  if (resultado.ok) {
    // Incrementar contador mensual de facturas emitidas a la DIAN
    await db.update(tenants).set({
      facturas_mes_actual: sql`facturas_mes_actual + 1`,
    }).where(eq(tenants.id, factura.tenant_id));
    console.log(`[PLEMSI] Factura ${factura.numero} emitida. CUFE: ${resultado.cufe}`);
  } else {
    console.error(`[PLEMSI] Error factura ${factura.numero}: ${resultado.error}`);
    // Captura explícita: Plemsi es fire-and-forget, el error no llega al Express handler
    // Contexto: tenant + documento. Sin datos personales del cliente (nombre, NIT, email).
    Sentry.withScope((scope) => {
      scope.setTag("tipo_error", "dian_emission");
      scope.setTag("tipo_documento", "factura");
      scope.setContext("documento", {
        factura_id: factura.id,
        numero: factura.numero,
        tenant_id: factura.tenant_id,
        consecutivo: factura.consecutivo,
        total: factura.total,
        estado_dian: "error",
      });
      Sentry.captureException(
        new Error(`Plemsi emission failed [${factura.numero}]: ${resultado.error}`)
      );
    });
  }

  return resultado;
}

async function guardarResultadoPlemsi(factura: Factura, resultado: ResultadoPlemsi) {
  await db
    .update(facturas)
    .set({
      ...(resultado.cufe ? { cufe: resultado.cufe } : {}),
      plemsi_id: resultado.plemsi_id ?? null,
      estado_dian: resultado.ok ? "emitida" : "error",
      error_dian: resultado.ok ? null : (resultado.error ?? null),
    })
    .where(and(eq(facturas.id, factura.id), eq(facturas.tenant_id, factura.tenant_id)));
}
