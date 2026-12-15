# COM-004 · Aprobación comercial condicionada

15 de diciembre de 2026 · Decisión del fundador · Revisión interna `com004-2026-12-15-v2`

**19 precios aprobados de forma condicionada. Cero ofertas activas.** La decisión abarca 15 planes y 4 paquetes. No habilita altas, pruebas reales, cobros, comisiones, emisiones fiscales, renovaciones ni producción. No modifica contratos anteriores.

## Precios de referencia en COP

Un año da doce meses de servicio por diez mensualidades. La tabla transcribe la hoja Planes de COM-004-decision-final.xlsx. Los nombres técnicos de los SKU no confieren cupos.

| SKU | Oferta | Mes COP | Año COP |
|---|---|---:|---:|
| `origen_24` | Nova · Inicial | 19.900 | 199.000 |
| `origen_60` | Nova · Esencial | 25.900 | 259.000 |
| `origen_120` | Nova · Plus | 38.900 | 389.000 |
| `origen_300` | Nova · Pro | 58.900 | 589.000 |
| `semilla` | Órbita · Esencial | 69.900 | 699.000 |
| `raiz` | Órbita · Plus | 99.900 | 999.000 |
| `brote` | Órbita · Pro | 139.900 | 1.399.000 |
| `cosecha` | Órbita · Empresarial | 179.900 | 1.799.000 |
| `punto` | Satélite · Esencial | 33.900 | 339.000 |
| `punto_plus` | Satélite · Plus | 59.900 | 599.000 |
| `nomina_semilla` | Nómina · Inicial | 23.900 | 239.000 |
| `nomina_raiz` | Nómina · Esencial | 29.900 | 299.000 |
| `nomina_brote` | Nómina · Plus | 44.900 | 449.000 |
| `nomina_plus` | Nómina · Pro | 74.900 | 749.000 |
| `nomina_pro` | Nómina · Empresarial | 122.900 | 1.229.000 |
| `comercio` | Paquete · Comercio | 84.900 | 849.000 |
| `business` | Paquete · Business | 139.900 | 1.399.000 |
| `business_nomina` | Paquete · Business Nómina | 159.900 | 1.599.000 |
| `doravia_360` | Paquete · Doravia 360 | 229.900 | 2.299.000 |

## Reglas para una futura habilitación

- Nova Gratis queda aplazado. No convertir usuarios ni alterar condiciones históricas. La prueba gratuita de siete días es temporal, independiente del plan gratuito y sigue deshabilitada.
- Nova Inicial mensual solo admite venta directa. Su comisión es cero. Para los otros ciclos, incluido Nova Inicial anual, el límite es 6 % durante seis meses, condicionado al margen. No hay porcentaje garantizado ni liquidación automática. El escenario del 15 % de v1 se conserva únicamente como antecedente.
- IA incluida con créditos limitados. Cantidades, ponderaciones, presupuesto, proveedor y tratamiento de datos siguen pendientes. Los cupos fiscales y las cantidades de IA de la matriz son supuestos económicos, no derechos de uso aprobados.
- Aplazar contratación de personal hasta estabilizar ingresos. La referencia laboral de las proyecciones es una sensibilidad financiera. No hay autorización de contratación, compra ni prepago.

## Ficha de rentabilidad individual

Evaluar por **SKU, ciclo y canal**, también en cada paquete. Registrar fecha, responsable, evidencia de tarifa y vigencia, precio bruto, impuesto, ingreso neto, costo de pasarela, costo documental efectivo con saldos sin consumir, IA, soporte, almacenamiento, otros costos variables y comisión. Calcular los seis meses elegibles y el período posterior. En anual, modelar doce meses y una sola transacción de pago.

Margen de contribución = (ingreso neto − costos variables atribuibles − comisión) / ingreso neto. Evaluar consumo completo y escenario adverso. No tratar un costo desconocido como cero. La cartera no compensa una modalidad deficitaria.

| Hallazgo | Decisión |
|---|---|
| Falta evidencia o ingreso neto no positivo | Bloquear. Documentar qué falta. |
| Margen individual bajo el 70 % | Bloquear esa modalidad. Revisar costo, cupo o comisión antes de volver a evaluar. |
| Desde 70 % hasta menos de 80 % | Cumple el mínimo, sigue por debajo del objetivo. Presentar brecha y medidas al fundador. No activar automáticamente. |
| Desde 80 % y mínimo protegido en escenario adverso | Presentar para revisión final. Persisten todos los bloqueos externos y de producción. |

Ejemplo de la matriz anterior con costo fiscal conservador de 109 COP por documento. Nova Inicial mensual directo da 75,10 % y referido al 6 % daría 69,10 %. La exclusión del canal referido mensual se mantiene incluso si mejoran los costos. La referencia de 81 COP por documento para toda la gama presupone los demás costos del modelo y no es tarifa contratada.

## Trazabilidad

La fuente local es [commercial-founder-candidate.ts](../packages/shared/src/commercial-founder-candidate.ts), exportada como `COM004_FOUNDER_CANDIDATE`. Para consulta interna usar v2. [La revisión v1](COM-004-COMMERCIAL-LAUNCH.md) forma parte del checksum de una migración y de cotizaciones históricas. No sustituirla ni copiar v2 al checkout. La página anterior puede mostrar importes distintos y no debe usarse para ofertar. La integración pública, los impuestos finales, el canal de cobro y la autorización de apertura siguen pendientes.

QA-002 permanece cerrado técnicamente en `258a94fba1439c44e5cbff9672fc9c3d4e60d33a`. INT-002 aplazado. Requieren revisión profesional la apertura, la valoración, el plan contable y el cierre. Siguen bloqueados banca, pagos, DIAN, Plemsi, nómina electrónica, IA externa y producción.

[Guía interna de lanzamiento](LAUNCH-001/README.md)
