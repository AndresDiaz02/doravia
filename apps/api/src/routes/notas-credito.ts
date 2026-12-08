import {publicErrorMessage} from '../lib/safe-router.js';
import {legacyFiscalBoundary} from '../middleware/fiscal-runtime.js';
import {financialProtocol} from '../middleware/financial-protocol.js';
import {siguienteNumeroAsiento} from "../services/contabilidad.service.js";
import { Router } from "../lib/safe-router.js";
import {
  db, facturas, items_factura, clientes, notas_credito, items_nota_credito,
  asientos_contables, lineas_asiento, cuentas_contables, TIPOS_NOTA_CREDITO, resoluciones_dian,
} from "@workspace/db";
import { audit } from "../services/audit.service.js";
import { eq, and, desc, sql } from "drizzle-orm";
import {
  buildPersona, buildItems, calcularTotalesPlemsi, emitirNotaCredito as plemsiEmitirNotaCredito,
} from "../services/plemsi.service.js";
import { siguienteConsecutivo } from "../services/consecutivo.service.js";
import { getPlemsiCredentials, PlemsiNotConfiguredError } from "../services/get-plemsi-credentials.js";

const router = Router();
router.post(['/factura/:facturaId','/:id/reenviar-dian'],legacyFiscalBoundary);

function requireOperadorVentas(req: { userRole: string }, res: { status: (code: number) => { json: (body: unknown) => unknown } }): boolean {
  if (req.userRole === "admin" || req.userRole === "vendedor") return true;
  res.status(403).json({ error: "Solo administradores o vendedores pueden operar notas crédito." });
  return false;
}

function requireReintentoDian(req: { userRole: string; userDian?: boolean }, res: { status: (code: number) => { json: (body: unknown) => unknown } }): boolean {
  if (req.userRole === "admin" || req.userRole === "vendedor" || (req.userRole === "contador" && req.userDian)) return true;
  res.status(403).json({ error: "No tienes permisos para reintentar el envío DIAN de esta nota." });
  return false;
}

// GET /api/notas-credito
router.get("/", async (req, res) => {
  try {
    const rows = await db
      .select({
        id: notas_credito.id,
        numero: notas_credito.numero,
        tipo: notas_credito.tipo,
        estado: notas_credito.estado,
        estado_dian: notas_credito.estado_dian,
        total: notas_credito.total,
        motivo: notas_credito.motivo,
        fecha_emision: notas_credito.fecha_emision,
        factura_id: notas_credito.factura_id,
        cliente: { id: clientes.id, nombre: clientes.nombre },
      })
      .from(notas_credito)
      .innerJoin(clientes, and(eq(notas_credito.cliente_id, clientes.id), eq(clientes.tenant_id, notas_credito.tenant_id)))
      .where(eq(notas_credito.tenant_id, req.tenantId))
      .orderBy(desc(notas_credito.fecha_emision));

    res.json(rows);
  } catch (err) {
    console.error("Error en GET /notas-credito:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// GET /api/notas-credito/:id
router.get("/:id", async (req, res) => {
  try {
    const [row] = await db
      .select({ nota: notas_credito, cliente: clientes })
      .from(notas_credito)
      .innerJoin(clientes, and(eq(notas_credito.cliente_id, clientes.id), eq(clientes.tenant_id, notas_credito.tenant_id)))
      .where(and(eq(notas_credito.id, req.params.id), eq(notas_credito.tenant_id, req.tenantId)))
      .limit(1);

    if (!row) return res.status(404).json({ error: "Nota crédito no encontrada." });

    const [items, facturaOriginal] = await Promise.all([
      db.select().from(items_nota_credito).where(eq(items_nota_credito.nota_credito_id, row.nota.id)),
      db.select({ numero: facturas.numero, total: facturas.total }).from(facturas).where(eq(facturas.id, row.nota.factura_id)).limit(1),
    ]);

    res.json({ ...row.nota, cliente: row.cliente, items, factura_numero: facturaOriginal[0]?.numero });
  } catch (err) {
    console.error("Error en GET /notas-credito/:id:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// POST /api/facturas/:facturaId/nota-credito
router.post("/factura/:facturaId", financialProtocol, async (req, res) => {
  if (!requireOperadorVentas(req, res)) return;
  try {
    const compat=await db.execute(sql`SELECT tenant_id FROM fin002_legacy_compat WHERE tenant_id=${req.tenantId}::uuid AND enabled AND length(trim(evidence))>0`);
    if(!compat.length||req.header('X-Doravia-Financial-Protocol')==='2')return res.status(409).json({error:'FE001_FISCAL_LOCAL_RECOVERY_REQUIRED',detalle:'La nota fiscal no equivale a una devolución física ni a una reversión local.'});
    const { tipo, motivo, items: itemsInput } = req.body as {
      tipo: string;
      motivo: string;
      items: Array<{ descripcion: string; cantidad: number; precio_unitario: number; iva_pct?: number }>;
    };

    if (!tipo || !motivo) return res.status(400).json({ error: "tipo y motivo son requeridos." });
    if (!(TIPOS_NOTA_CREDITO as readonly string[]).includes(tipo)) {
      return res.status(400).json({ error: `tipo debe ser: ${TIPOS_NOTA_CREDITO.join(", ")}.` });
    }
    if (!itemsInput?.length) return res.status(400).json({ error: "Se requiere al menos un ítem." });

    // Validar items
    for (const item of itemsInput) {
      if (!item.descripcion?.trim()) return res.status(400).json({ error: "Cada ítem debe tener descripción." });
      if (Number(item.cantidad) <= 0) return res.status(400).json({ error: "La cantidad de cada ítem debe ser mayor a cero." });
      if (Number(item.precio_unitario) <= 0) return res.status(400).json({ error: "El precio unitario de cada ítem debe ser mayor a cero." });
      const iva = item.iva_pct ?? 19;
      if (![0, 5, 19].includes(iva)) return res.status(400).json({ error: "IVA debe ser 0, 5 o 19." });
    }

    const [factura] = await db
      .select()
      .from(facturas)
      .where(and(eq(facturas.id, req.params.facturaId), eq(facturas.tenant_id, req.tenantId)))
      .limit(1);

    if (!factura) return res.status(404).json({ error: "Factura no encontrada." });
    if (factura.estado !== "aceptada") {
      return res.status(422).json({ error: "Solo se pueden crear notas crédito para facturas aceptadas." });
    }

    // Calcular totales de la nota
    const itemsCalculados = itemsInput.map((item) => {
      const iva = item.iva_pct ?? 19;
      const subtotal = Number((item.cantidad * item.precio_unitario).toFixed(2));
      const iva_valor = Number((subtotal * iva / 100).toFixed(2));
      return { ...item, iva_pct: iva, subtotal, iva_valor, total: subtotal + iva_valor };
    });

    const subtotal = Number(itemsCalculados.reduce((s, i) => s + i.subtotal, 0).toFixed(2));
    const iva_total = Number(itemsCalculados.reduce((s, i) => s + i.iva_valor, 0).toFixed(2));
    const total = Number((subtotal + iva_total).toFixed(2));

    // La nota de crédito no puede superar el total de la factura original
    if (total > Number(factura.total)) {
      return res.status(422).json({
        error: `La nota de crédito (${total.toLocaleString("es-CO")}) no puede superar el total de la factura (${Number(factura.total).toLocaleString("es-CO")}).`,
      });
    }

    const consecutivo = await siguienteConsecutivo("notas_credito", "consecutivo", req.tenantId);
    const numero = `NC-${String(consecutivo).padStart(4, "0")}`;
    const fechaEmision = new Date();

    const nota = await db.transaction(async (tx) => {
      // Serializa las notas de la misma factura para que dos solicitudes simultáneas
      // no puedan exceder el total facturado de forma acumulada.
      await tx.execute(sql`SELECT id FROM facturas WHERE id = ${factura.id} FOR UPDATE`);

      const [{ totalNotasPrevias }] = await tx
        .select({ totalNotasPrevias: sql<string>`coalesce(sum(${notas_credito.total}), 0)` })
        .from(notas_credito)
        .where(and(
          eq(notas_credito.tenant_id, req.tenantId),
          eq(notas_credito.factura_id, factura.id),
        ));

      if (total + Number(totalNotasPrevias) > Number(factura.total)) return null;

      const [n] = await tx
        .insert(notas_credito)
        .values({
          tenant_id: req.tenantId,
          factura_id: factura.id,
          cliente_id: factura.cliente_id,
          numero,
          consecutivo,
          tipo: tipo as typeof TIPOS_NOTA_CREDITO[number],
          motivo,
          estado: "aceptada",
          subtotal: String(subtotal),
          iva_total: String(iva_total),
          total: String(total),
          fecha_emision: fechaEmision,
        })
        .returning();

      await tx.insert(items_nota_credito).values(
        itemsCalculados.map((item) => ({
          nota_credito_id: n.id,
          descripcion: item.descripcion,
          cantidad: String(item.cantidad),
          precio_unitario: String(item.precio_unitario),
          iva_pct: String(item.iva_pct),
          subtotal: String(item.subtotal),
          iva_valor: String(item.iva_valor),
          total: String(item.total),
        }))
      );

      // Si es anulación total: marcar la factura como anulada
      if (tipo === "anulacion") {
        await tx.update(facturas).set({ estado: "anulada" }).where(eq(facturas.id, factura.id));
      }

      // Asiento contable de reversión (crédito a cuentas por cobrar, débito a ventas)
      const [cxc] = await tx
        .select({ id: cuentas_contables.id })
        .from(cuentas_contables)
        .where(and(eq(cuentas_contables.codigo, "1305"), eq(cuentas_contables.tenant_id, req.tenantId)))
        .limit(1);

      const [ventas] = await tx
        .select({ id: cuentas_contables.id })
        .from(cuentas_contables)
        .where(and(eq(cuentas_contables.codigo, "4135"), eq(cuentas_contables.tenant_id, req.tenantId)))
        .limit(1);

      const [cuentaIva] = await tx
        .select({ id: cuentas_contables.id })
        .from(cuentas_contables)
        .where(and(eq(cuentas_contables.codigo, "2408"), eq(cuentas_contables.tenant_id, req.tenantId)))
        .limit(1);

      if(!cxc||!ventas||(iva_total>0&&!cuentaIva))throw Error("Faltan cuentas para contabilizar la nota; operación revertida.");
      if (cxc && ventas) {
        const [asiento] = await tx
          .insert(asientos_contables)
          .values({
            tenant_id: req.tenantId,
            integrity_version:1,source_type:'nota_credito',referencia_id:n.id,
            numero:await siguienteNumeroAsiento(req.tenantId,fechaEmision.getFullYear(),tx),
            fecha: fechaEmision.toISOString().split("T")[0],
            descripcion: `Nota crédito ${numero} — ${tipo}`,
            origen: "ajuste" as const,
          })
          .returning();

        type Linea = { asiento_id: string; cuenta_id: string; debito: string; credito: string; descripcion: string };
        const lineas: Linea[] = [
          { asiento_id: asiento.id, cuenta_id: ventas.id, debito: String(subtotal), credito: "0",          descripcion: `NC ${numero}` },
          { asiento_id: asiento.id, cuenta_id: cxc.id,    debito: "0",             credito: String(total), descripcion: `NC ${numero}` },
        ];

        // Partida doble: débito ventas + débito IVA = crédito CxC (total = subtotal + iva_total) ✓
        if (cuentaIva && iva_total > 0) {
          lineas.push({ asiento_id: asiento.id, cuenta_id: cuentaIva.id, debito: String(iva_total), credito: "0", descripcion: `IVA NC ${numero}` });
        }

        await tx.insert(lineas_asiento).values(lineas);
        await tx.update(notas_credito).set({ asiento_id: asiento.id }).where(eq(notas_credito.id, n.id));
      }

      return n;
    });

    if (!nota) {
      return res.status(422).json({
        error: "El total acumulado de las notas crédito no puede superar el total de la factura.",
      });
    }

    void audit({ tenantId: req.tenantId, userId: req.userId, accion: "nota_credito.creada", entidadTipo: "nota_credito", entidadId: nota.id, detalle: { numero: nota.numero, tipo: nota.tipo, total: nota.total, factura_id: factura.id }, ip: req.ip });

    // Enviar nota crédito a Plemsi si: FE habilitada y factura tiene cufe
    if (req.tenant.facturacion_electronica && factura.cufe) {
      void (async () => {
        try {
          const plemsiCreds = await getPlemsiCredentials(req.tenantId);
          const [clienteNC] = await db.select().from(clientes).where(eq(clientes.id, factura.cliente_id)).limit(1);

          if (clienteNC) {
            const buyerData = buildPersona({
              nit: clienteNC.numero_documento,
              dv: clienteNC.digito_verificacion,
              nombre: clienteNC.nombre,
              email: clienteNC.correo,
              telefono: clienteNC.telefono,
              direccion: clienteNC.direccion,
              ciudad: clienteNC.municipio,
              tipo_persona: clienteNC.tipo_persona,
            });

            const itemsPlemsi = buildItems(itemsCalculados.map((i) => ({
              descripcion: i.descripcion,
              cantidad: i.cantidad,
              precio_unitario: i.precio_unitario,
              iva_porcentaje: i.iva_pct,
            })));

            const totales = calcularTotalesPlemsi(itemsPlemsi);

            // discrepancy_code: 2=Anulación, 1=Devolución, 3=Descuento, 4=Ajuste
            const discrepancyCodes: Record<string, number> = {
              anulacion: 2,
              devolucion: 1,
              descuento: 3,
              ajuste: 4,
            };
            const discrepancy_code = discrepancyCodes[tipo] ?? 5;

            // Obtener resolución de la factura para pasarla a Plemsi
            const [resolucionFact] = factura.resolucion_id
              ? await db.select({ numero: resoluciones_dian.numero_resolucion }).from(resoluciones_dian).where(eq(resoluciones_dian.id, factura.resolucion_id)).limit(1)
              : [null];
            if (!resolucionFact) {
              const error = "La factura original no tiene una resolución DIAN válida. No se envió la nota a Plemsi.";
              await db.update(notas_credito)
                .set({ estado_dian: "error", error_dian: error })
                .where(and(eq(notas_credito.id, nota.id), eq(notas_credito.tenant_id, req.tenantId)));
              console.error(`[PLEMSI] Nota crédito ${nota.numero}: ${error}`);
              return;
            }

            const resultado = await plemsiEmitirNotaCredito({
              apiKey: plemsiCreds.apiKey,
              ambiente: plemsiCreds.ambiente,
              prefix: "NC",
              number: consecutivo,
              resolution: resolucionFact.numero,
              discrepancy_code,
              discrepancy_description: motivo,
              buyer: buyerData,
              items: itemsPlemsi,
              invoice_reference: {
                cufe: factura.cufe!,
                number: factura.numero,
                date: new Date(factura.fecha_emision).toISOString().slice(0, 10),
              },
              ...totales,
            });

            await db
              .update(notas_credito)
              .set({
                cude: resultado.cufe ?? null,
                plemsi_id: resultado.plemsi_id ?? null,
                estado_dian: resultado.ok ? "emitida" : "error",
              })
              .where(eq(notas_credito.id, nota.id));

            if (resultado.ok) {
              console.log(`[PLEMSI] Nota crédito ${nota.numero} emitida. CUDE: ${resultado.cufe}`);
            } else {
              console.error(`[PLEMSI] Error NC ${nota.numero}: ${resultado.error}`);
            }
          }
        } catch (e) {
          if (!(e instanceof PlemsiNotConfiguredError)) {
            console.error(`[PLEMSI] Error inesperado NC ${nota.numero}:`, e);
          }
        }
      })();
    }

    res.status(201).json(nota);
  } catch (err) {
    console.error("Error en POST /notas-credito/factura/:facturaId:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// POST /api/notas-credito/:id/reenviar-dian — reintenta el envío a Plemsi
router.post("/:id/reenviar-dian", async (req, res) => {
  if (!requireReintentoDian(req, res)) return;
  const [row] = await db
    .select({ nota: notas_credito, factura: facturas })
    .from(notas_credito)
    .innerJoin(facturas, and(eq(notas_credito.factura_id, facturas.id), eq(facturas.tenant_id, notas_credito.tenant_id)))
    .where(and(eq(notas_credito.id, req.params.id), eq(notas_credito.tenant_id, req.tenantId)))
    .limit(1);

  if (!row) return res.status(404).json({ error: "Nota crédito no encontrada." });

  const { nota, factura } = row;
  const nc = nota as Record<string, unknown>;
  const fact = factura as Record<string, unknown>;

  if (!fact.cufe) return res.status(422).json({ error: "La factura referenciada no tiene CUFE/CUDE." });

  let plemsiCreds: { apiKey: string; ambiente: string };
  try {
    plemsiCreds = await getPlemsiCredentials(req.tenantId);
  } catch (err) {
    if (err instanceof PlemsiNotConfiguredError) {
      return res.status(400).json({ error: publicErrorMessage(err, "No se pudo completar la operación."), code: err.code });
    }
    throw err;
  }

  const [resolucionFact] = fact.resolucion_id
    ? await db.select({ numero: resoluciones_dian.numero_resolucion }).from(resoluciones_dian).where(eq(resoluciones_dian.id, fact.resolucion_id as string)).limit(1)
    : [null];
  const resolucionNumero = resolucionFact?.numero ?? "18760000001";

  const [cliente] = await db.select().from(clientes).where(eq(clientes.id, fact.cliente_id as string)).limit(1);
  const itemsDB = await db.select().from(items_nota_credito).where(eq(items_nota_credito.nota_credito_id, nota.id));

  if (!cliente) return res.status(422).json({ error: "Cliente no encontrado." });

  try {
    const buyerData = buildPersona({
      nit: cliente.numero_documento, dv: cliente.digito_verificacion, nombre: cliente.nombre,
      email: cliente.correo, telefono: cliente.telefono, direccion: cliente.direccion,
      ciudad: cliente.municipio, tipo_persona: cliente.tipo_persona,
    });
    const itemsPlemsi = buildItems(itemsDB.map((i) => ({
      descripcion: i.descripcion, cantidad: Number(i.cantidad),
      precio_unitario: Number(i.precio_unitario), iva_porcentaje: Number(i.iva_pct),
    })));
    const totales = calcularTotalesPlemsi(itemsPlemsi);
    const discrepancyCodes: Record<string, number> = { anulacion: 2, devolucion: 1, descuento: 3, ajuste: 4 };
    const discrepancy_code = discrepancyCodes[nc.tipo as string] ?? 5;

    const resultado = await plemsiEmitirNotaCredito({
      apiKey: plemsiCreds.apiKey, ambiente: plemsiCreds.ambiente,
      prefix: "NC", number: Number(nc.consecutivo),
      resolution: resolucionNumero, discrepancy_code,
      discrepancy_description: nc.motivo as string,
      buyer: buyerData, items: itemsPlemsi,
      invoice_reference: {
        cufe: fact.cufe as string, number: fact.numero as string,
        date: new Date(fact.fecha_emision as string).toISOString().slice(0, 10),
      }, ...totales,
    });

    await db.update(notas_credito).set({
      cude: resultado.cufe ?? null, plemsi_id: resultado.plemsi_id ?? null,
      estado_dian: resultado.ok ? "emitida" : "error",
    } as Record<string, unknown>).where(eq(notas_credito.id, nota.id));

    const [actualizada] = await db.select().from(notas_credito).where(eq(notas_credito.id, nota.id)).limit(1);
    const act = actualizada as Record<string, unknown>;
    return res.json({ ok: act.estado_dian === "emitida", cude: act.cude, error: act.estado_dian === "error" ? resultado.error : null });
  } catch (err) {
    return res.status(500).json({ error: publicErrorMessage(err, "Error inesperado.") });
  }
});

export default router;
