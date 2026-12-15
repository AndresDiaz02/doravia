# Revisión de la landing y del discurso comercial

**Retener publicación.** La [maqueta local](landing.html) permite comparar los 19 precios sin checkout, registro, analítica ni conexión. Abrir en navegador y usar las mismas secciones como presentación en reunión interna. Los archivos de apps/landing y las cotizaciones históricas continúan en su versión original.

## Diferencias que bloquean publicación

| Origen | Riesgo | Sustitución propuesta |
|---|---|---|
| index, origen, punto, erp, nomina, contadores y terminos, con commercial-launch.js v1 | La primera tarifa de Nova puede leerse como 29.900 COP y el texto conserva 15 % y una fecha objetivo | Nova Inicial a 19.900 COP mensuales solo directo. Para referidos elegibles, máximo 6 % durante seis meses sujeto a margen. Retirar fecha y promesas de comisión |
| commercial-view.js y complementos | Una versión antigua o sus cupos podrían entenderse como disponibles | Mostrar juntos precio mensual y total anual, separar paquetes, ocultar extras pendientes y distinguir prueba de plan gratuito |
| privacidad.html, apartados 4 y 6 a 9 | Afirmaciones de seguridad, plazo único de atención, conservación, cambios y confusión entre cookies y almacenamiento local | Verificar inventario técnico, contratos y términos legales por finalidad antes de publicar |
| Navegación común | Los destinos repiten contenido, falta enlace a contadores y no hay salto al contenido. La grilla mínima de 240 px deja poco espacio con zoom | Índice por necesidad, salto de teclado, foco visible, tarjetas flexibles y lectura lineal sin selector obligatorio |

## Guion de presentación de cinco minutos

1. **Descubrir, un minuto.** Preguntar qué dato cuesta cuadrar al cierre. Elegir una sola historia de [demostración](DEMOS.md). Para contadores preguntar por la empresa autorizada y evitar prometer portal multiempresa.
2. **Demostrar, dos minutos.** En comercio, pedir al asistente que explique por qué dos ventas de 500 dejan solo 500 en caja. En servicios, distinguir cotización de emisión. En nómina, separar cálculo y transmisión. Mostrar únicamente ejemplos ficticios.
3. **Comparar, un minuto.** Abrir la familia elegida. Explicar doce meses por diez mensualidades y canal directo de Nova Inicial mensual. Ante preguntas de volumen, registrar la necesidad sin asignar cupos por nombre o SKU. Para paquetes verificar composición y evitar sumar beneficios.
4. **Cerrar, un minuto.** Pedir que identifique el precio total, una limitación y el siguiente paso. Registrar dudas de forma anónima. Sin enlaces de pago ni altas. Si necesita emisión real, detener la propuesta.

## Aceptación pendiente

Comparar la futura página, condiciones, checkout y comprobante por SKU, ciclo y canal. Exigir igualdad con la decisión vigente y total con impuestos informado. Verificar lectura de encabezados y precios con lector de pantalla, zoom al 200 % y 400 %, navegación sin ratón, contraste, mensajes de error y retorno de foco en el flujo real. La prueba de la maqueta no certifica WCAG ni sustituye un ensayo con usuarios.

## Evidencia local

- Vitest en la API, suites com004-founder, com004-launch y commercial-catalog. Pasaron 83 pruebas, incluida la igualdad de los 38 importes de la maqueta con el candidato. TypeScript de la API sin errores.
- Chromium sin red, maqueta a 320, 390, 820 y 1280 px. Se verificaron 19 tarjetas, destinos internos, ausencia de desbordamiento horizontal y salto al contenido con Tab y Enter.
- Centro de ayuda y manual exportados, 390, 820 y 1280 px. Búsqueda sin tildes, expansión y cierre, enlaces internos y ancho. Casillas del manual comprobadas sin persistencia.
- Alcance limitado a documentos locales. Quedan pendientes el sitio integrado, tecnologías de asistencia, usuarios y proveedores reales.
