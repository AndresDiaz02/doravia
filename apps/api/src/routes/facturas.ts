import {publicErrorMessage} from '../lib/safe-router.js';
import {publicFiscalDocument} from '../services/fiscal/queries.js';
import {legacyFiscalBoundary} from '../middleware/fiscal-runtime.js';
import {financialProtocol} from "../middleware/financial-protocol.js";
import {financialOperation} from "../services/financial-operation.service.js";
import {crearAsientoPagoFactura} from "../services/contabilidad.service.js";
import {isSubscriptionLimitError} from "../lib/subscription-errors.js";
import { type Request, type Response } from "express";
import { Router } from "../lib/safe-router.js";
import { db, facturas, items_factura, clientes, retenciones_factura, resoluciones_dian } from "@workspace/db";
import { eq, and, desc, gte, lte, ilike, or, SQL, sql } from "drizzle-orm";
import { crearFactura, enviarAPlemsiSiAplica } from "../services/factura.service.js";
import { generarFirma, BOLD_IDENTITY_KEY } from "../services/bold.service.js";
import { crearAsientoFactura, verificarPeriodoAbierto } from "../services/contabilidad.service.js";
import { registrarSalidaFactura } from "../services/inventario.service.js";
import { audit } from "../services/audit.service.js";
import { PlanLimitError } from "@workspace/shared";
import { generarPdfFactura } from "../services/pdf.service.js";
import { getPlemsiCredentials, PlemsiNotConfiguredError } from "../services/get-plemsi-credentials.js";
import { enviarFacturaAceptada } from "../services/email.service.js";
import { completarIdempotencia, reservarIdempotencia } from "../services/idempotency.service.js";

const router = Router();
async function preventSimulatedDistribution(req: Request, res: Response, next: import('express').NextFunction) {
 try {const [d]=await db.execute(sql`SELECT id FROM fe001_documents WHERE tenant_id=${req.tenantId}::uuid AND business_type='factura' AND business_id=${req.params.id}::uuid AND simulated`);
 if(d)return res.status(409).json({code:'SIMULATED_DOCUMENT_DISTRIBUTION_BLOCKED',error:'Documento simulado, sin validez fiscal; no se distribuye a clientes.'});next();} catch(error) {next(error);}
}
router.post(['/','/:id/reenviar-dian'],legacyFiscalBoundary);

function requireOperadorVentas(req: Request, res: Response): boolean {
  if (req.userRole === "admin" || req.userRole === "vendedor") return true;
  res.status(403).json({ error: "Solo administradores o vendedores pueden operar facturas." });
  return false;
}

function requireReintentoDian(req: Request, res: Response): boolean {
  if (req.userRole === "admin" || req.userRole === "vendedor" || (req.userRole === "contador" && req.userDian)) return true;
  res.status(403).json({ error: "Solo administradores, vendedores o contadores autorizados pueden reintentar el envío DIAN." });
  return false;
}

router.get("/", async (req, res) => {
  const page = Math.max(1, Number(req.query.page ?? 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50)));
  const offset = (page - 1) * limit;

  const conditions: SQL[] = [eq(facturas.tenant_id, req.tenantId)];
  if (req.query.desde) conditions.push(gte(facturas.fecha_emision, new Date(req.query.desde as string)));
  if (req.query.hasta) {
    const hasta = new Date(req.query.hasta as string);
    hasta.setHours(23, 59, 59, 999);
    conditions.push(lte(facturas.fecha_emision, hasta));
  }
  if (req.query.estado) conditions.push(sql`${facturas.estado} = ${req.query.estado}`);
  if (req.query.q) {
    const q = `%${req.query.q}%`;
    conditions.push(or(ilike(facturas.numero, q), ilike(clientes.nombre, q), ilike(clientes.numero_documento, q))!);
  }

  const rows = await db
    .select({
      id: facturas.id,
      numero: facturas.numero,
      fecha_emision: facturas.fecha_emision,
      estado: facturas.estado,
      estado_dian: facturas.estado_dian,
      error_dian: facturas.error_dian,
      total: facturas.total,
      pagada_at: facturas.pagada_at,
      cufe: facturas.cufe,
      cliente: { id: clientes.id, nombre: clientes.nombre, numero_documento: clientes.numero_documento },
    })
    .from(facturas)
    .innerJoin(clientes, and(eq(facturas.cliente_id, clientes.id), eq(clientes.tenant_id, facturas.tenant_id)))
    .where(and(...conditions))
    .orderBy(desc(facturas.fecha_emision))
    .limit(limit)
    .offset(offset);

  res.json({ data: rows, page, limit });
});

router.get("/:id", async (req, res) => {
  const [row] = await db
    .select({ factura: facturas, cliente: clientes })
    .from(facturas)
    .innerJoin(clientes, and(eq(facturas.cliente_id, clientes.id), eq(clientes.tenant_id, facturas.tenant_id)))
    .where(and(eq(facturas.id, req.params.id), eq(facturas.tenant_id, req.tenantId)))
    .limit(1);

  if (!row) return res.status(404).json({ error: "Factura no encontrada." });

  const [items, retenciones] = await Promise.all([
    db.select().from(items_factura).where(eq(items_factura.factura_id, row.factura.id)),
    db.select().from(retenciones_factura).where(eq(retenciones_factura.factura_id, row.factura.id)),
  ]);

  const [fiscal] = await db.execute(sql`SELECT * FROM fe001_documents WHERE tenant_id=${req.tenantId}::uuid AND business_type='factura' AND business_id=${row.factura.id}::uuid`);
  res.json({ ...row.factura, cliente: row.cliente, items, retenciones, fiscal: fiscal ? publicFiscalDocument(fiscal) : null });
});

// POST /api/facturas/:id/reenviar — reintenta el envío a la DIAN para facturas en borrador
router.post("/:id/reenviar", async (req, res) => {
  if (!requireOperadorVentas(req, res)) return;
  const [factura] = await db
    .select()
    .from(facturas)
    .where(and(eq(facturas.id, req.params.id), eq(facturas.tenant_id, req.tenantId)))
    .limit(1);

  if (!factura) return res.status(404).json({ error: "Factura no encontrada." });

  if (factura.estado !== "borrador") {
    return res.status(422).json({
      error: "Solo las facturas en borrador pueden reenviarse a la DIAN.",
    });
  }

  const [[cliente], items, [resolucion]] = await Promise.all([
    db.select().from(clientes).where(eq(clientes.id, factura.cliente_id)).limit(1),
    db.select().from(items_factura).where(eq(items_factura.factura_id, factura.id)),
    db.select().from(resoluciones_dian).where(eq(resoluciones_dian.id, factura.resolucion_id)).limit(1),
  ]);

  if (!cliente) return res.status(422).json({ error: "Cliente de la factura no encontrado." });
  if (!resolucion) return res.status(422).json({ error: "Resolución DIAN de la factura no encontrada." });

  try {
    const respDian = await enviarAPlemsiSiAplica(req.tenant, factura, cliente, items, resolucion);

    if (respDian.ok) {
      let asientoId: string | null = null;
      try {
        asientoId = await crearAsientoFactura(req.tenantId, factura);
      } catch (e) {
        console.error(`[CONTABILIDAD] Asiento reenvío factura ${factura.numero} fallido:`, e);
      }

      const features = req.tenant.plan.features as Record<string, boolean>;
      if (features.inventario) {
        await registrarSalidaFactura(req.tenantId, factura, items);
      }

      const [actualizada] = await db
        .update(facturas)
        .set({
          estado: "aceptada",
          cufe: respDian.cufe,
          asiento_id: asientoId,
          plemsi_id: respDian.plemsi_id ?? null,
          estado_dian: "emitida",
          error_dian: null,
        })
        .where(eq(facturas.id, factura.id))
        .returning();
      return res.json(actualizada);
    } else {
      return res.status(422).json({ error: `Plemsi rechazó la factura: ${respDian.error ?? "sin detalle"}` });
    }
  } catch (err) {
    if(isSubscriptionLimitError(err))return res.status(403).json({error:"Se alcanzó el límite vigente del producto.",code:"PLAN_LIMIT_EXCEEDED"});
    if (err instanceof Error) {
      return res.status(502).json({ error: publicErrorMessage(err, "No se pudo completar la operación.") });
    }
    throw err;
  }
});

// PATCH /api/facturas/:id/marcar-pagada
router.patch("/:id/marcar-pagada", financialProtocol, async (req, res) => {
  if (!requireOperadorVentas(req, res)) return;
  if(!["efectivo","banco"].includes(req.body.medio))return res.status(422).json({error:"Selecciona explícitamente efectivo o banco para registrar el recibo."});
  try{
   const actualizada=await financialOperation(req.tenantId,"factura.pagar",req.header("Idempotency-Key"),{id:req.params.id,body:req.body},async tx=>{
    const [factura]=await tx.select().from(facturas).where(and(eq(facturas.id,req.params.id),eq(facturas.tenant_id,req.tenantId))).for("update");
    if(!factura||factura.estado!=="aceptada")throw Error("La factura no existe o no está aceptada.");
    if(factura.pagada_at){
     const proof=await tx.execute(sql`SELECT id FROM asientos_contables WHERE tenant_id=${req.tenantId}::uuid AND source_type='pago_factura' AND referencia_id=${factura.id}::uuid`);
     if(!proof.length)throw Error("El pago histórico no tiene comprobante verificable; requiere revisión.");
     return factura;
    }
    await crearAsientoPagoFactura(req.tenantId,factura,req.body.medio,new Date().toISOString().slice(0,10),tx);
    return (await tx.update(facturas).set({pagada_at:new Date()}).where(and(eq(facturas.id,factura.id),eq(facturas.tenant_id,req.tenantId))).returning())[0];
   });res.json(actualizada);
  }catch(err){res.status(422).json({error:publicErrorMessage(err, "No se pudo registrar el recibo.")});}

});

// POST /api/facturas/:id/reenviar-dian — reintenta el envío a Plemsi para facturas con error o pendientes
router.post("/:id/reenviar-dian", async (req, res) => {
  if (!requireReintentoDian(req, res)) return;
  const [factura] = await db
    .select()
    .from(facturas)
    .where(and(eq(facturas.id, req.params.id), eq(facturas.tenant_id, req.tenantId)))
    .limit(1);

  if (!factura) return res.status(404).json({ error: "Factura no encontrada." });

  const estadoDian = (factura as Record<string, unknown>).estado_dian as string | null;
  const cufeActual = (factura as Record<string, unknown>).cufe as string | null;
  const tieneStubCufe = cufeActual?.startsWith("STUB-") ?? false;
  if (estadoDian !== "error" && estadoDian !== "pendiente" && !tieneStubCufe) {
    return res.status(422).json({
      error: "Solo se pueden reenviar facturas con estado_dian 'error' o 'pendiente'.",
    });
  }

  const [[cliente], itemsDB, [resolucion]] = await Promise.all([
    db.select().from(clientes).where(eq(clientes.id, factura.cliente_id)).limit(1),
    db.select().from(items_factura).where(eq(items_factura.factura_id, factura.id)),
    db.select().from(resoluciones_dian).where(eq(resoluciones_dian.id, factura.resolucion_id)).limit(1),
  ]);

  if (!cliente) return res.status(422).json({ error: "Cliente de la factura no encontrado." });
  if (!resolucion) return res.status(422).json({ error: "Resolución DIAN de la factura no encontrada." });

  try {
    const resultado = await enviarAPlemsiSiAplica(req.tenant, factura, cliente, itemsDB, resolucion);
    if (resultado.ok) {
      let asientoId = factura.asiento_id;
      // Una factura aceptada puede necesitar recuperar solo la confirmación
      // DIAN. El asiento e inventario se crean una única vez, pero el estado
      // fiscal siempre se actualiza con la respuesta exitosa de Plemsi.
      if (factura.estado !== "aceptada") {
        if (!asientoId) {
          try {
            asientoId = await crearAsientoFactura(req.tenantId, factura);
          } catch (error) {
            console.error(`[CONTABILIDAD] Asiento reintento DIAN factura ${factura.numero} fallido:`, error);
          }
        }

        const features = req.tenant.plan.features as Record<string, boolean>;
        if (features.inventario) {
          await registrarSalidaFactura(req.tenantId, factura, itemsDB, factura.bodega_id);
        }
      }

      await db.update(facturas).set({
        estado: "aceptada",
        cufe: resultado.cufe,
        plemsi_id: resultado.plemsi_id ?? null,
        estado_dian: "emitida",
        error_dian: null,
        asiento_id: asientoId,
      }).where(eq(facturas.id, factura.id));
    }

    const [actualizada] = await db.select().from(facturas).where(eq(facturas.id, factura.id)).limit(1);
    const act = actualizada as Record<string, unknown>;
    return res.json({ ok: act.estado_dian === "emitida", cufe: act.cufe, error: act.error_dian });
  } catch (err) {
    if(isSubscriptionLimitError(err))return res.status(403).json({error:"Se alcanzó el límite vigente del producto.",code:"PLAN_LIMIT_EXCEEDED"});
    return res.status(500).json({ error: publicErrorMessage(err, "Error inesperado.") });
  }
});

// POST /api/facturas/:id/enviar-email — reenvía la factura por correo al cliente
router.post("/:id/enviar-email", preventSimulatedDistribution, async (req, res) => {
  if (!requireOperadorVentas(req, res)) return;
  const [row] = await db
    .select({ factura: facturas, cliente: clientes })
    .from(facturas)
    .innerJoin(clientes, and(eq(facturas.cliente_id, clientes.id), eq(clientes.tenant_id, facturas.tenant_id)))
    .where(and(eq(facturas.id, req.params.id), eq(facturas.tenant_id, req.tenantId)))
    .limit(1);

  if (!row) return res.status(404).json({ error: "Factura no encontrada." });

  const { factura, cliente } = row;

  if (!cliente.correo) {
    return res.status(422).json({ error: "El cliente no tiene correo electrónico registrado." });
  }

  const items = await db
    .select()
    .from(items_factura)
    .where(eq(items_factura.factura_id, factura.id));

  try {
    const pdfStream = generarPdfFactura(factura, cliente, items, req.tenant);
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      pdfStream.on("data", (c: Buffer) => chunks.push(c));
      pdfStream.on("end", resolve);
      pdfStream.on("error", reject);
    });
    const pdfBuffer = Buffer.concat(chunks);

    await enviarFacturaAceptada(factura, cliente, req.tenant, pdfBuffer);
    return res.json({ ok: true });
  } catch (err) {
    if(isSubscriptionLimitError(err))return res.status(403).json({error:"Se alcanzó el límite vigente del producto.",code:"PLAN_LIMIT_EXCEEDED"});
    console.error("Error enviando factura por email:", err);
    return res.status(500).json({
      error: publicErrorMessage(err, "Error al enviar el correo."),
    });
  }
});

// POST /api/facturas/:id/bold/intent — genera parámetros para botón de pago Bold
router.post("/:id/bold/intent", async (req, res) => {
  if (req.userRole !== "admin" && req.userRole !== "vendedor") {
    return res.status(403).json({ error: "Solo administradores o vendedores pueden generar links de pago." });
  }

  if (!BOLD_IDENTITY_KEY) {
    return res.status(422).json({ error: "Bold no está configurado en este ambiente." });
  }

  const [factura] = await db
    .select()
    .from(facturas)
    .where(and(eq(facturas.id, req.params.id), eq(facturas.tenant_id, req.tenantId)))
    .limit(1);

  if (!factura) return res.status(404).json({ error: "Factura no encontrada." });
  if (factura.estado !== "aceptada") {
    return res.status(422).json({ error: "Solo se pueden generar links de pago para facturas aceptadas." });
  }
  if (factura.pagada_at) {
    return res.status(422).json({ error: "Esta factura ya está marcada como pagada." });
  }

  const monto = Math.round(Number(factura.neto_a_pagar ?? factura.total));
  if (monto <= 0) return res.status(422).json({ error: "El monto de la factura no es válido." });

  const reference_id = `FACT-${factura.numero}-${Date.now()}`;
  const firma = generarFirma(reference_id, monto);

  res.json({
    reference_id,
    firma,
    api_key: BOLD_IDENTITY_KEY,
    monto,
    descripcion: `Pago factura ${factura.numero}`,
    numero: factura.numero,
  });
});

// POST /api/facturas/:id/whatsapp-link — genera link de WhatsApp con texto de la factura
router.post("/:id/whatsapp-link", preventSimulatedDistribution, async (req, res) => {
  if (req.userRole !== "admin" && req.userRole !== "vendedor") {
    return res.status(403).json({ error: "Solo administradores o vendedores pueden generar links de WhatsApp." });
  }

  const [row] = await db
    .select({ factura: facturas, cliente: clientes })
    .from(facturas)
    .innerJoin(clientes, and(eq(facturas.cliente_id, clientes.id), eq(clientes.tenant_id, facturas.tenant_id)))
    .where(and(eq(facturas.id, req.params.id), eq(facturas.tenant_id, req.tenantId)))
    .limit(1);

  if (!row) return res.status(404).json({ error: "Factura no encontrada." });

  const { factura, cliente } = row;

  if (!cliente.telefono) {
    return res.status(422).json({ error: "El cliente no tiene número de teléfono registrado." });
  }

  // Limpiar teléfono: solo dígitos, agregar código de país Colombia si no empieza con 57
  const telefonoLimpio = cliente.telefono.replace(/\D/g, "");
  const telefonoWa = telefonoLimpio.startsWith("57") ? telefonoLimpio : `57${telefonoLimpio}`;

  // Formatear total en COP
  const totalFormateado = Number(factura.total).toLocaleString("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });

  const fechaVencimiento = factura.fecha_vencimiento
    ? new Date(factura.fecha_vencimiento).toLocaleDateString("es-CO", { day: "2-digit", month: "2-digit", year: "numeric" })
    : "al momento de la entrega";

  const correoEmpresa = req.tenant.correo ?? "";
  const texto = `Estimado/a ${cliente.nombre}, le enviamos la factura ${factura.numero} por valor de ${totalFormateado} con vencimiento el ${fechaVencimiento}.${correoEmpresa ? ` Para consultas puede escribirnos a ${correoEmpresa}.` : ""} Gracias por su preferencia.`;

  const link = `https://wa.me/${telefonoWa}?text=${encodeURIComponent(texto)}`;

  res.json({ link, texto, telefono: telefonoWa });
});

router.post("/", async (req, res) => {
  if (!requireOperadorVentas(req, res)) return;
  const { cliente_id, items, fecha, fecha_vencimiento, observaciones, bodega_id } = req.body;

  if (!cliente_id || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "Campos requeridos: cliente_id, items (array no vacío)." });
  }

  try {
    const fechaDoc = fecha ? new Date(fecha) : new Date();
    await verificarPeriodoAbierto(req.tenantId, fechaDoc);
    const reserva = await reservarIdempotencia(req.tenantId, "factura.emitir", req.header("Idempotency-Key"));
    if (reserva?.estado === "completada") return res.status(201).json(reserva.respuesta);
    if (reserva?.estado === "procesando") {
      return res.status(409).json({ error: "Esta factura ya se está procesando. Espera unos segundos antes de reintentar.", code: "IDEMPOTENCY_IN_PROGRESS" });
    }
    const { factura, advertencias } = await crearFactura(req.tenant, { cliente_id, items, fecha: fechaDoc, fecha_vencimiento, observaciones, bodega_id });
    const respuesta = { ...factura, advertencias };
    await completarIdempotencia(req.tenantId, "factura.emitir", reserva?.estado === "nueva" ? reserva.clave : undefined, respuesta);
    void audit({ tenantId: req.tenantId, userId: req.userId, accion: "factura.creada", entidadTipo: "factura", entidadId: factura.id, detalle: { numero: factura.numero, total: factura.total, estado: factura.estado }, ip: req.ip });
    res.status(201).json(respuesta);
  } catch (err) {
    if(isSubscriptionLimitError(err))return res.status(403).json({error:"Se alcanzó el límite vigente del producto.",code:"PLAN_LIMIT_EXCEEDED"});
    if (err instanceof PlanLimitError) {
      return res.status(403).json({ error: publicErrorMessage(err, "No se pudo completar la operación."), code: err.code });
    }
    if (err instanceof Error) {
      return res.status(422).json({ error: publicErrorMessage(err, "No se pudo completar la operación.") });
    }
    throw err;
  }
});

// POST /api/facturas/sync-cude-plemsi — consulta Plemsi y actualiza CUDEs reales en BD
// Solo actualiza facturas con CUFE stub (emitidas en modo habilitación sin guardar CUDE)
router.post("/sync-cude-plemsi", async (req, res) => {
  if (req.userRole !== "admin") return res.status(403).json({ error: "Solo administradores pueden sincronizar documentos con PLEMSI." });
  let plemsiCreds: { apiKey: string; ambiente: string };
  try {
    plemsiCreds = await getPlemsiCredentials(req.tenantId);
  } catch (err) {
    if(isSubscriptionLimitError(err))return res.status(403).json({error:"Se alcanzó el límite vigente del producto.",code:"PLAN_LIMIT_EXCEEDED"});
    if (err instanceof PlemsiNotConfiguredError) {
      return res.status(400).json({ error: publicErrorMessage(err, "No se pudo completar la operación."), code: err.code });
    }
    throw err;
  }
  const { apiKey, ambiente } = plemsiCreds;
  const plemsiBase = ambiente === "produccion"
    ? (process.env.PLEMSI_URL_PRODUCCION ?? "https://api.plemsi.com")
    : "https://pruebas.plemsi.com";

  const headers = { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };
  const cudeMap = new Map<string, string>(); // consecutive → cude

  // Paginar todos los documentos emitidos en Plemsi
  let searchAfter: string | null = null;
  let pagina = 0;
  do {
    const url = new URL(`${plemsiBase}/api/billing/invoice`);
    if (searchAfter) url.searchParams.set("searchAfter", searchAfter);
    url.searchParams.set("limit", "50");
    const resp = await fetch(url.toString(), { headers, signal: AbortSignal.timeout(15_000) });
    if (!resp.ok) break;
    const json = await resp.json() as Record<string, unknown>;
    const data = json.data as Record<string, unknown>;
    const docs = (data.docs ?? []) as Array<Record<string, unknown>>;
    for (const doc of docs) {
      if (doc.state === "Emitted" && doc.cude && doc.consecutive) {
        cudeMap.set(String(doc.consecutive), String(doc.cude));
      }
    }
    searchAfter = (data.searchAfter as string | null) ?? null;
    pagina++;
  } while (searchAfter && pagina < 20);

  // Obtener facturas con CUFE stub del tenant
  const todasFacturas = await db
    .select({ id: facturas.id, numero: facturas.numero, cufe: sql<string>`${facturas}.cufe` })
    .from(facturas)
    .where(eq(facturas.tenant_id, req.tenantId));

  let actualizadas = 0;
  for (const f of todasFacturas) {
    if (!f.cufe || !String(f.cufe).startsWith("STUB-")) continue;
    // numero "SETT0001" → buscar "SETT1", "SETT01", etc.
    const match = /^([A-Z]+)0*(\d+)$/.exec(f.numero ?? "");
    if (!match) continue;
    const [, prefix, num] = match;
    const consecutive = `${prefix}${num}`;
    const cude = cudeMap.get(consecutive);
    if (!cude) continue;
    await db.update(facturas)
      .set({ cufe: cude, estado_dian: "emitida", error_dian: null } as Record<string, unknown>)
      .where(eq(facturas.id, f.id));
    actualizadas++;
  }

  return res.json({ ok: true, cudeMapSize: cudeMap.size, actualizadas });
});

export default router;
