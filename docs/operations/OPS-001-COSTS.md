# Infraestructura: estimación y bloqueos económicos

Consulta pública5 diciembre2026, sin acceder a cuentas ni contratar. Tarifas enUSD, sujetas a cambio/impuestos; TRM, impuestos aplicables, cuentas activas y consumo reales desconocidos. No convertir costos desconocidos en cero ni afirmar cumplimiento del presupuesto100000..300000COP.

| Servicio | Referencia pública verificada | Uso en estimación |
|---|---|---|
| Render | https://render.com/pricing y https://render.com/hosting/php: entrada de cómputo512MB desdeUSD7/mes; la página dinámica usa nombres nuevos | Candidato USD7 por una API, no prueba memoria suficiente ni contrato vigente. render.yaml todavía plan free: no se compra/cambia instancia |
| Neon Launch | https://neon.com/pricing: USD0.106/CU-h +USD0.35/GB-mes | Fórmula de consumo, no factura real. Free publica100CU-h y1GB/proyecto; no base de SLA productivo |
| Cloudflare | https://developers.cloudflare.com/workers/platform/pricing/: assets estáticos sin cargo por solicitud; Workers Paid mínimoUSD5/mes | Static0 solo en ese rubro; Workers5 opcional según funciones. DNS/domino/otros productos no se incluyen como gratuitos |
| Netlify | https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/: Free300créditos; Personal9, Pro desde20USD | Alternativa al hosting estático, no sumar ambas plataformas automáticamente ni asumir plan de cuenta |

Ejemplo matemático, **no presupuesto real ni medición**: API7 + Neon200CU-h×0.106 +1GB×0.35 =USD28.55/mes en rubros conocidos. Escenario500CU-h +5GB =USD61.75 incluyendo la misma API. No afirman que esos recursos soporten cierto número de empresas. Backup externo, objetos, retención de logs, egreso aplicable, dominios, impuestos y soporte son desconocidos; el total completo permaneceNULL hasta cotización y utilización verificadas. Copiar14 bundles no cuesta un servicio aquí, pero sí almacenamiento local medido.

Infra variable no es todo el costo comercial: fiscal, habilitación por empresa, IA, pagos y soporte conservan su modelado COM002 como conocidos/estimados/desconocidos. No modificar precios para compensar costos. Evitar duplicidad Netlify/Cloudflare solo tras verificar dominio y ruta realmente operativos; no se elimina ningún despliegue/configuración en esta tarea.

Antes de autorizar lanzamiento: proveedor contratado, region/HA, límites de conexiones, worker siempre activo o scheduler seguro, backup fuera de cuenta y presupuesto mensual con TRM aprobada. No se activa autoescalamiento de pago ni Redis/Kubernetes.
