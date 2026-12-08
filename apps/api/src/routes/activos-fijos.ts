import {publicErrorMessage} from '../lib/safe-router.js';
import {depreciateAsset} from "../services/depreciation.service.js";
import {financialProtocol} from "../middleware/financial-protocol.js";
import { Router } from "../lib/safe-router.js";
import { db, activos_fijos, depreciaciones_activo } from "@workspace/db";
import { eq, and, isNull, or, sql } from "drizzle-orm";
import { requireContableOperativo } from "../middleware/require-plan-feature.js";

const router = Router();

// ── Helpers internos ──────────────────────────────────────────────────────────

function primerDiaMesSiguiente(fechaStr: string): string {
  const d = new Date(fechaStr + "T12:00:00");
  const anio = d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
  const mes = d.getMonth() === 11 ? 0 : d.getMonth() + 1;
  return `${anio}-${String(mes + 1).padStart(2, "0")}-01`;
}

// ── GET / — listar activos del tenant ────────────────────────────────────────
router.get("/", async (req, res) => {
  try {
    const { estado } = req.query as { estado?: string };

    const condiciones = [eq(activos_fijos.tenant_id, req.tenantId), eq(activos_fijos.activo, true)];
    if (estado) condiciones.push(sql`${activos_fijos.estado} = ${estado}`);

    const rows = await db
      .select()
      .from(activos_fijos)
      .where(and(...condiciones))
      .orderBy(activos_fijos.descripcion);

    res.json(rows);
  } catch (err) {
    console.error("Error en GET /activos-fijos:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// ── POST / — crear activo (solo admin) ───────────────────────────────────────
router.post("/", requireContableOperativo, async (req, res) => {
  try {
    if (req.userRole !== "admin") {
      return res.status(403).json({ error: "Solo el administrador puede crear activos fijos." });
    }

    const {
      descripcion,
      categoria,
      valor_adquisicion,
      valor_residual,
      vida_util_meses,
      metodo,
      fecha_adquisicion,
      cuenta_activo,
      cuenta_depreciacion,
      cuenta_gasto,
      observaciones,
    } = req.body as {
      descripcion?: string;
      categoria?: string;
      valor_adquisicion?: number;
      valor_residual?: number;
      vida_util_meses?: number;
      metodo?: string;
      fecha_adquisicion?: string;
      cuenta_activo?: string;
      cuenta_depreciacion?: string;
      cuenta_gasto?: string;
      observaciones?: string;
    };

    if (!descripcion || valor_adquisicion == null || !vida_util_meses || !fecha_adquisicion) {
      return res.status(400).json({
        error: "Campos requeridos: descripcion, valor_adquisicion, vida_util_meses, fecha_adquisicion.",
      });
    }

    if (!["lineal", "reduccion_saldos"].includes(metodo ?? "lineal")) {
      return res.status(400).json({ error: "metodo debe ser 'lineal' o 'reduccion_saldos'." });
    }

    const valorAdq = Number(valor_adquisicion);
    const valorRes = Number(valor_residual ?? 0);
    const valorNeto = valorAdq - valorRes;

    const fechaInicioDepreciacion = primerDiaMesSiguiente(fecha_adquisicion);

    const [nuevo] = await db
      .insert(activos_fijos)
      .values({
        tenant_id: req.tenantId,
        descripcion,
        categoria: categoria ?? null,
        valor_adquisicion: String(valorAdq),
        valor_residual: String(valorRes),
        vida_util_meses: Number(vida_util_meses),
        metodo: (metodo ?? "lineal") as "lineal" | "reduccion_saldos",
        fecha_adquisicion,
        fecha_inicio_depreciacion: fechaInicioDepreciacion,
        valor_neto: String(valorNeto),
        depreciacion_acumulada: "0",
        cuenta_activo: cuenta_activo ?? null,
        cuenta_depreciacion: cuenta_depreciacion ?? null,
        cuenta_gasto: cuenta_gasto ?? null,
        estado: "activo",
        observaciones: observaciones ?? null,
      })
      .returning();

    res.status(201).json(nuevo);
  } catch (err) {
    console.error("Error en POST /activos-fijos:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// ── GET /depreciaciones/pendientes — activos sin depreciación del mes actual ─
// IMPORTANTE: debe ir ANTES de /:id para que no lo capture como id
router.get("/depreciaciones/pendientes", async (req, res) => {
  try {
    const hoy = new Date();
    const anoActual = hoy.getFullYear();
    const mesActual = hoy.getMonth() + 1;

    // Obtener todos los activos activos del tenant
    const activosTodos = await db
      .select({ id: activos_fijos.id, descripcion: activos_fijos.descripcion, estado: activos_fijos.estado })
      .from(activos_fijos)
      .where(
        and(
          eq(activos_fijos.tenant_id, req.tenantId),
          eq(activos_fijos.activo, true),
          sql`${activos_fijos.estado} = 'activo'`,
        ),
      );

    if (activosTodos.length === 0) return res.json({ ano: anoActual, mes: mesActual, pendientes: [] });

    // Obtener los que ya tienen depreciación este mes
    const depreciacionesEsteMes = await db
      .select({ activo_id: depreciaciones_activo.activo_id })
      .from(depreciaciones_activo)
      .where(
        and(
          eq(depreciaciones_activo.tenant_id, req.tenantId),
          eq(depreciaciones_activo.ano, anoActual),
          eq(depreciaciones_activo.mes, mesActual),
        ),
      );

    const conDepreciacion = new Set(depreciacionesEsteMes.map((d) => d.activo_id));
    const pendientes = activosTodos.filter((a) => !conDepreciacion.has(a.id));

    res.json({ ano: anoActual, mes: mesActual, pendientes });
  } catch (err) {
    console.error("Error en GET /activos-fijos/depreciaciones/pendientes:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// ── GET /:id — detalle con depreciaciones ────────────────────────────────────
router.get("/:id", async (req, res) => {
  try {
    const [activo] = await db
      .select()
      .from(activos_fijos)
      .where(and(eq(activos_fijos.id, req.params.id), eq(activos_fijos.tenant_id, req.tenantId)))
      .limit(1);

    if (!activo) return res.status(404).json({ error: "Activo fijo no encontrado." });

    const depreciaciones = await db
      .select()
      .from(depreciaciones_activo)
      .where(eq(depreciaciones_activo.activo_id, activo.id))
      .orderBy(depreciaciones_activo.ano, depreciaciones_activo.mes);

    res.json({ ...activo, depreciaciones });
  } catch (err) {
    console.error("Error en GET /activos-fijos/:id:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// ── PATCH /:id — editar campos básicos ───────────────────────────────────────
router.patch("/:id", requireContableOperativo, async (req, res) => {
  try {
    if (req.userRole !== "admin") {
      return res.status(403).json({ error: "Solo el administrador puede editar activos fijos." });
    }

    const [activo] = await db
      .select()
      .from(activos_fijos)
      .where(and(eq(activos_fijos.id, req.params.id), eq(activos_fijos.tenant_id, req.tenantId)))
      .limit(1);

    if (!activo) return res.status(404).json({ error: "Activo fijo no encontrado." });

    // Verificar si tiene depreciaciones para restringir edición de valores
    const [tieneDepr] = await db
      .select({ id: depreciaciones_activo.id })
      .from(depreciaciones_activo)
      .where(eq(depreciaciones_activo.activo_id, activo.id))
      .limit(1);

    const { descripcion, categoria, observaciones } = req.body as {
      descripcion?: string;
      categoria?: string;
      observaciones?: string;
    };

    if (tieneDepr && (req.body.valor_adquisicion !== undefined || req.body.valor_residual !== undefined || req.body.vida_util_meses !== undefined)) {
      return res.status(422).json({
        error: "No se pueden modificar los valores financieros de un activo que ya tiene depreciaciones registradas.",
      });
    }

    const updates: Record<string, unknown> = { updated_at: new Date() };
    if (descripcion !== undefined) updates.descripcion = descripcion;
    if (categoria !== undefined) updates.categoria = categoria;
    if (observaciones !== undefined) updates.observaciones = observaciones;

    if (Object.keys(updates).length === 1) {
      return res.status(400).json({ error: "No hay campos para actualizar." });
    }

    const [actualizado] = await db
      .update(activos_fijos)
      .set(updates)
      .where(eq(activos_fijos.id, activo.id))
      .returning();

    res.json(actualizado);
  } catch (err) {
    console.error("Error en PATCH /activos-fijos/:id:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// ── DELETE /:id — dar de baja (solo si no tiene depreciaciones) ───────────────
router.delete("/:id", requireContableOperativo, async (req, res) => {
  try {
    if (req.userRole !== "admin") {
      return res.status(403).json({ error: "Solo el administrador puede dar de baja activos fijos." });
    }

    const [activo] = await db
      .select()
      .from(activos_fijos)
      .where(and(eq(activos_fijos.id, req.params.id), eq(activos_fijos.tenant_id, req.tenantId)))
      .limit(1);

    if (!activo) return res.status(404).json({ error: "Activo fijo no encontrado." });

    const [tieneDepr] = await db
      .select({ id: depreciaciones_activo.id })
      .from(depreciaciones_activo)
      .where(eq(depreciaciones_activo.activo_id, activo.id))
      .limit(1);

    if (tieneDepr) {
      return res.status(422).json({
        error: "No se puede dar de baja un activo con depreciaciones registradas. Marque el estado como 'dado_de_baja' si desea inactivarlo.",
      });
    }

    const [actualizado] = await db
      .update(activos_fijos)
      .set({ estado: "dado_de_baja", activo: false, updated_at: new Date() })
      .where(eq(activos_fijos.id, activo.id))
      .returning();

    res.json({ ok: true, activo: actualizado });
  } catch (err) {
    console.error("Error en DELETE /activos-fijos/:id:", err);
    res.status(500).json({ error: "Error interno del servidor." });
  }
});

// ── POST /:id/calcular-depreciacion — calcular y registrar depreciación del mes ──
router.post("/:id/calcular-depreciacion",financialProtocol,requireContableOperativo,async(req,res)=>{
 if(req.userRole!=="admin")return res.status(403).json({error:"Solo administración puede depreciar activos"});
 try{return res.status(201).json(await depreciateAsset(req.tenantId,req.params.id as string,Number(req.body.ano??new Date().getUTCFullYear()),Number(req.body.mes??new Date().getUTCMonth()+1),req.header("Idempotency-Key")));}catch(err){return res.status(422).json({error:publicErrorMessage(err, "No se pudo depreciar")});}
});

export default router;
