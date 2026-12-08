import { Router } from "../lib/safe-router.js";
import { db, facturas, clientes } from "@workspace/db";
import { eq, and, lt, isNull } from "drizzle-orm";

const router = Router();

// GET /api/alertas/cobro
// Facturas aceptadas con fecha de vencimiento pasada y sin registrar pago.
router.get("/cobro", async (req, res) => {
  try {
    const ahora = new Date();

    const vencidas = await db
      .select({
        id: facturas.id,
        numero: facturas.numero,
        fecha_emision: facturas.fecha_emision,
        fecha_vencimiento: facturas.fecha_vencimiento,
        total: facturas.total,
        cliente: {
          id: clientes.id,
          nombre: clientes.nombre,
          correo: clientes.correo,
          telefono: clientes.telefono,
        },
      })
      .from(facturas)
      .innerJoin(clientes, and(eq(facturas.cliente_id, clientes.id), eq(clientes.tenant_id, facturas.tenant_id)))
      .where(
        and(
          eq(facturas.tenant_id, req.tenantId),
          eq(facturas.estado, "aceptada"),
          isNull(facturas.pagada_at),
          lt(facturas.fecha_vencimiento, ahora),
        ),
      )
      .orderBy(facturas.fecha_vencimiento);

    res.json(vencidas);
  } catch (err) {
    console.error("Error en GET /cobro:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

export default router;
