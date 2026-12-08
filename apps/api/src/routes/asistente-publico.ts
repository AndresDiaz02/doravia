import {COMMERCIAL_CATALOG} from "@workspace/shared";
import { Router } from "../lib/safe-router.js";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";

const router = Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip ?? "anon"),
  message: { error: "Has enviado muchas consultas. Intenta de nuevo en unos minutos." },
});

router.post("/chat", limiter, async (req, res) => {
  const { pregunta, contexto } = req.body as { pregunta?: unknown; contexto?: unknown };
  if (typeof pregunta !== "string" || pregunta.trim().length < 3 || pregunta.length > 500) {
    return res.status(400).json({ error: "La consulta debe tener entre 3 y 500 caracteres." });
  }

  return res.json({respuesta:COMMERCIAL_CATALOG.offers.map(p=>`${p.brand} ${p.name}: $${p.monthly_cop.toLocaleString('es-CO')}/mes o $${p.annual_cop.toLocaleString('es-CO')}/año, provisional; contratación bloqueada`).join("\n"),catalog_version:COMMERCIAL_CATALOG.version});
});

router.post("/evento", limiter, (req, res) => {
  const { evento, producto } = req.body as { evento?: unknown; producto?: unknown };
  const eventosValidos = ["recomendacion_generada", "activar_plan", "hablar_ventas"];
  if (typeof evento !== "string" || !eventosValidos.includes(evento) || typeof producto !== "string" || producto.length > 40) {
    return res.status(400).json({ error: "Evento inválido." });
  }
  console.info(JSON.stringify({ tipo: "asistente_publico", evento, producto, at: new Date().toISOString() }));
  return res.status(204).end();
});

export default router;
