import { Router } from "../lib/safe-router.js";
import type Anthropic from "@anthropic-ai/sdk";
import {legacyAIClient} from "../services/ai/legacy.js";
import { db, uso_ia } from "@workspace/db";

const router = Router();
const client = legacyAIClient;

const SYSTEM_SOPORTE = `Eres el asistente de soporte de Doravia, un software colombiano de facturación electrónica, contabilidad y gestión empresarial.

Tu rol es ayudar a los usuarios con dudas sobre:
- Cómo usar el sistema (facturas, gastos, inventario, contabilidad, cotizaciones, reportes, POS)
- Preguntas sobre DIAN (resoluciones, numeración, factura electrónica en Colombia)
- Configuración de la empresa, usuarios, planes y suscripción
- Errores comunes y cómo resolverlos

Reglas:
- Responde siempre en español, de forma concisa y amigable
- Si no sabes la respuesta, di "Escríbenos a soporte@doraviasoft.com o al WhatsApp +57 312 558 7055"
- No inventes funcionalidades que no existen
- Para temas de factura electrónica DIAN, recuerda que la empresa debe tener resolución de numeración vigente
- Máximo 3 párrafos por respuesta — sé directo
- Cuando expliques un proceso, usa pasos numerados y termina con una pregunta breve para confirmar si la persona pudo hacerlo.
- Si el usuario está en un módulo concreto, relaciona la respuesta con ese módulo. No afirmes que viste datos de su empresa ni que ejecutaste acciones.

Módulos disponibles en Doravia:
- Facturas (emisión, DIAN, notas crédito, reenvío)
- Gastos y compras a proveedores
- Inventario, bodegas, kardex, ensamble
- Contabilidad, libro mayor, balance de prueba
- Cartera (C×C y C×P), cobros automáticos
- Cotizaciones y conversión a factura
- Retenciones (reteICA, reteIVA, retefuente)
- Centros de costos
- POS (punto de venta con turnos y cierre de caja)
- Reportes y exportación a Excel
- Usuarios, roles, contadores externos
- IA para dictado de ítems y análisis de imágenes`;

interface Mensaje {
  role: "user" | "assistant";
  content: string;
}

// POST /api/soporte/chat
router.post("/chat", async (req, res) => {
  if(req.tenant.plan.slug.includes("__com"))return res.status(409).json({error:"Presupuesto IA pendiente de validación",code:"COM002_AI_BUDGET_PENDING"});
  const { mensajes, contexto } = req.body as { mensajes?: Mensaje[]; contexto?: string };
  if (!Array.isArray(mensajes) || mensajes.length === 0) {
    return res.status(400).json({ error: "mensajes es requerido." });
  }

  // Limitar historial a las últimas 20 interacciones para no superar el contexto
  const historial = mensajes.slice(-20);

  // Validar estructura básica
  for (const m of historial) {
    if (!["user", "assistant"].includes(m.role) || typeof m.content !== "string") {
      return res.status(400).json({ error: "Formato de mensajes inválido." });
    }
  }

  try {
    const contextoSeguro = typeof contexto === "string"
      ? contexto.replace(/[^a-záéíóúñü0-9 .,-]/gi, "").slice(0, 80)
      : "";
    const message = await client.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 512,
      system: `${SYSTEM_SOPORTE}${contextoSeguro ? `\n\nLa persona se encuentra en el módulo: ${contextoSeguro}.` : ""}`,
      messages: historial.map((m) => ({ role: m.role, content: m.content })),
    });

    // Durable credit and token accounting is owned by the AI gateway.
    const respuesta = message.content.find((c: {type:string;text?:string}) => c.type === "text");
    return res.json({ respuesta: respuesta?.type === "text" ? respuesta.text : "" });
  } catch (err) {
    return res.status(409).json({code:"AI_SUPPORT_REVIEW_REQUIRED",error:"El soporte IA requiere permisos y presupuesto validados. Puedes contactar al equipo en soporte@doraviasoft.com; no repitas la solicitud para resolver un consumo desconocido."});
  }
});

export { router as soporteRouter };
export default router;
