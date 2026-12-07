# QA-001A — Auditoría funcional y preparación comercial local

## Dictamen ejecutivo

**NO-GO comercial y productivo. GO limitado para continuar QA local y preparar staging autorizado. QA-001 no está completa.**

Se verificó la base NOM-003 `c15de6507de42bcef3a4faacbd1f3f735ce78088`, se trabajó exclusivamente en `feat/qa-001a-commercial-readiness` y se conservaron los 19 bundles previos. SHA final y hashes: `DELIVERY.json`. No se hizo push, PR, despliegue, emisión fiscal, cobro real o llamada facturable a IA. No se ejecutaron NOM-004 ni FE-002; no se alteraron precios, planes, permisos o políticas normativas.

El producto tiene circuitos locales utilizables y controles de integridad regresados; todavía no permite una contratación comercial segura. Registro, compras y emisiones fiscales conservan bloqueos explícitos. Nómina sigue candidata y requiere lanzamiento posterior. AI funciona con proveedor simulado, no con calidad o costo real validados.

## Alcance y evidencia

El inventario AST enumera **493 definiciones de operaciones backend** y **99 definiciones de interfaz**; incluye duplicados, guards anticipados, redirecciones y estados internos POS, no 493 capacidades terminadas ni 99 recorridos certificados. `backend-endpoints.json` identifica ruta, línea, guards, persistencias/servicios candidatos y pruebas candidatas; `interfaces.json` cruza componentes y llamadas. `inventario-funcional.csv/json` clasifica cada módulo y capacidades ausentes/anunciadas. La cobertura estática no demuestra autorización exhaustiva ni persistencia correcta. Las evidencias dinámicas son las que indican validación local.

`preparacion-planes.csv/json` mantiene los **16 planes** y `paquetes.csv/json` los **4 paquetes**, precios provisionales y contratos intactos. `matriz-plan-funcionalidad.csv` cruza los 21 flags por plan y muestra guards encontrados. Un flag no equivale a implementación ni límite ilimitado; NULL sigue desconocido. No se afirma haber probado las 336 combinaciones comercialmente.

## Recorridos y productos

- **Nova: parcial/NO-GO comercial.** Clientes y productos locales; consulta de facturas/plan. Facturación directa409 `FE001_FISCAL_RECOVERY_REQUIRED`; no ciclo fiscal completo real. La cuenta independiente no recibe ERP contable por contratar Nova. `/api/facturas`: `apps/api/src/routes/facturas.ts:26`; guard `middleware/fiscal-runtime.ts:5`.
- **Órbita: parcial/GO local restringido.** Formularios crean cliente, producto servicio, cotización y gasto201. Proveedor y recepción de inventario candidata por API; lectura de configuración200. Asiento equilibrado201 y repetición con mismo ID; exportación XLSX200. Cotizaciones no encuentra todos los clientes posteriores200; compras/CXP y conciliación bancaria integral no comprobadas. Cierre anual sigue409 `ACCOUNTING_POLICY_REVIEW_REQUIRED`, `routes/contabilidad.ts:634`.
- **Satélite: parcial/GO local restringido.** Login, apertura y venta mediante navegador real; devolución monetaria201, resumen/cierre200 mediante API local. No se equipara devolución monetaria a física ni a nota fiscal. Tutorial inicial interceptó el carrito; se cerró con Saltar, sin forzar clics ni desactivar controles. Documento equivalente/proveedor/hardware pendientes. `routes/pos.ts:998`.
- **Nómina: candidata/NO-GO comercial, laboral y fiscal.** Regresión de borrador por panel real y suites NOM heredadas. Sin nuevas reglas, aprobaciones normativas, pagos, PILA o transmisión. Revisión especialista y NOM-004 quedan pendientes; ver documentación NOM-003.
- **Doravia AI: simulada/parcial/NO-GO real.** Solicitud202 llega a succeeded por worker simulado; conversación/propuesta revisable, informe determinista200; ejecutores financieros bloqueados. No calidad semántica/OCR ni tarifa confirmada. No se consumieron recursos externos.
- **Fundador: parcial/GO local de consulta.** PIN sintético real del circuito, empresas, planes, métricas, colas y estado IA. No métricas productivas. Recuperación PAY002 fue servicio offline con observación firmada sintética y reconciliación repetida: una activación, sin extender dos veces. No se inventa una acción de recuperación en UI.
- **Landing/registro/suscripciones: catálogo preparado y contratación bloqueada.** 40 cotizaciones API (20 SKU ×2 modalidades) y14 observaciones navegador landing (7páginas ×2modalidades) coinciden con fuente autoritativa e ignoran amount=1 del cliente. Nuevos registros/trials canónicos409. No se completó signup; cuentas de los recorridos fueron creadas explícitamente como fixtures existentes.

Los escenarios se separan por capacidad y permisos; la cuenta de comercio con varios productos se utilizó para el recorrido de servicios administrativo. La cuenta Nova independiente se probó aparte. No se atribuyen gastos o contabilidad a Nova.

## Correcciones acotadas

1. **QAF001:** búsqueda de clientes y productos antes limitada a primeros200. Interfaces consultan q con debounce250ms y descartan respuestas obsoletas; API productos filtra nombre/código por tenant y activo, limita200 y valida paginación. Error de carga visible; búsquedas reales por229 y regresiones PG. No se rediseñaron todos los selectores.
2. **QAF002:** etiquetas de login POS asociadas a campos; navegador identifica ambas por nombre accesible y realiza login.
3. **QAF003:** documento cliente>20 excedía el varchar existente y devolvía500. Se responde400 antesDB y se limita formulario;20 caracteres siguen válidos. Es compatibilidad de almacenamiento, no norma tributaria.
4. **QAF004:** descripción producto>500 provocó un rechazo async no manejado y apagado API. Se validan longitudes físicas y se envían errores de los handlers async de productos al middleware existente. Regresión inyecta fallo PG, exige500 controlado y siguienteGET200; no se desactivó apagado fatal ni se alteraron reglas financieras. Otros routers Express4 requieren revisión propia.

5. **QAF005:** tendencia de ventas12meses devolvía500 por objetoDate en SQL crudo. PostgreSQL confirmó TypeError de serialización; se utiliza ISO sin cambiar corte, fórmula, permisos o importes. Se añade prueba de12meses vacíos,200 y cero exacto. Evidencia `trend-diagnosis.json`, `visual-release/results.json`.

Archivos fuente cambiados: routes/clientes.ts, routes/productos.ts, routes/reportes.ts, web/pages/Clientes.tsx, web/pages/Productos.tsx y pos/pages/Login.tsx. Se añade `qa001a-catalog-search.integration.test.ts` (14 casos). Scripts locales reproducibles en `scripts/qa001a` y tres fixtures/worker offline en `apps/api/scripts/qa001a-*`. **Sin dependencias nuevas, migraciones nuevas, cambios de catálogo, lockfile, seeds o checksums históricos.**

## Pruebas y compatibilidad

Resultados finales se detallan en `validation-release.json` (la corrida anterior1664 quedó conservada; la final añade una regresión y totaliza1665:899+745+21) con comando, código de salida, duración y log. Conservadas899 unitarias +731 PostgreSQL +21 contratos Node. Se añaden14 PG: búsqueda/paginación/tenant/activo/autenticación, longitudes válidas e inválidas y manejo de error SQL con servicio vivo y tendencia de12meses con fecha serializada. Las pruebas anteriores no se editaron ni borraron; `preservation.json` compara contenido contra base.

Node22.23.5, pnpm11.13.1 y PostgreSQL16.16 efímero. Bases exclusivas distintas para regresiones, navegador e historia; no se migró la base de navegador mientras atendía el servidor. API externa bloqueada mediante preload; navegador aborta solicitudes fuera de127.0.0.1 antes de conexión. Los datos son sintéticos y no se interceptaron respuestas de API para fingir flujos exitosos.

Restaurado el dump sintético NOM003 y repetida migración dos veces:158 tablas públicas, datos/digests, columnas, constraints, índices y secuencias iguales. Incluye tablas vacías; no es evidencia de compatibilidad con todos los datos históricos reales. Ver `history-proof.json` y huellas antes/después. Backups externos y RPO/RTO productivos no se verificaron aquí.

## UX y accesibilidad

Escritorio1280, tablet820 y móvil390 con builds reales y API local; métricas/capturas en `ux-acceptance`, `pos-ux-acceptance` y carpetas de recorridos. Se observaron teclado Tab, búsquedas extensas, error de carga y descripción al límite; listados, formularios y vistas tienen alcances distintos. El panel fundador desborda el ancho de página en820 y390; POS mantiene navegación horizontal interna. El botón flotante de ayuda AI se superpone parcialmente al área inferior del carrito móvil: fricción visual candidata, no prueba de venta imposible. Se conservaron capturas. Cantidades de clics/tiempos son observaciones del driver, no mediciones de comprensión humana. La selección del primer200 sigue siendo fricción comercial. El Dialog compartido (`apps/web/src/components/ui/dialog.tsx:14`) carece de rol/aria-modal y gestión explícita de foco; tutorial POS tiene botones sólo icono (`TutorialOverlay.tsx:50`). No se declara certificación WCAG, contraste instrumental ni prueba humana con lector de pantalla.

Se verificó login POS claro y oscuro en visual-release; la revisión no cubre todos los estados de todos los componentes en ambos temas. No hay rediseño general. El asistente AI usa un dialog nativo diferente: no se le atribuye el defecto del Dialog compartido. Cambiar de presentación empresarial a contable no debe modificar permisos. Vistas contables permanecen sujetas a permisos existentes.

## Integridad y costo de las correcciones

Diagnóstico READ ONLY del tenant sintético de comercio:14 asientos integrity_version1, sin asientos vacíos/desequilibrados, consecutivos duplicados o líneas de cuentas ajenas; venta y devolución monetaria verificadas enlazan sus asientos. `integrity-readonly.json` no certifica todos los históricos ni reconciliación stock/kardex. Cambio de empresa autorizado del contador:200 y lectura200; el mismo cliente permanece404 desde contexto ajeno.

La búsqueda remota añade llamadas al cambiar texto; debounce250ms y máximo200 filas limitan la carga. Se descartan resultados obsoletos en UI, sin caché de permisos. No se midió capacidad productiva ni se declara mejora de latencia; SCALE002 conserva su alcance. No hay nuevos workers productivos, infraestructura o dependencias.

## Inconsistencias comerciales y alcance mínimo propuesto

La fuente COM002 mantiene precios y disponibilidad bloqueada. Persisten texto de privacidad Wompi (`apps/landing/privacidad.html:56,91`) y ejemplo de cotización “Raíz,3 usuarios,facturación ilimitada” (`Cotizaciones.tsx:380`), incompatibles con catálogo. Se documentan para revisión comercial/legal; no se cambió el aviso legal sin aprobación. Landing contiene avisos fiscales/IA y no promete ilimitados; mencionar un bloqueo no resuelve el requisito técnico. Los16planes están preparados, no habilitados para compras.

**Alcance mínimo después de resolver bloqueos**, no oferta comercial habilitada:

- Nova: maestros y factura/nota con proveedor validado, numeración, cupo y recuperación por flujo; sin convertirlo en ERP ni anunciar cotizaciones/contabilidad incluidas sin entitlement.
- Órbita: maestros, cotizaciones, gastos, inventario con política/apertura aprobadas, comprobantes/reportes dentro de alcance y cobertura fiscal; excluir CXP integral, CRM avanzado y cierre anual no aprobado.
- Satélite: caja/venta/inventario/fiados y devoluciones dentro del alcance verificado, fiscalización de venta sin duplicar efectos; compatibilidad de hardware y equivalentes electrónicos requieren validación.
- Nómina: lanzamiento posterior hasta cierre normativo, privacidad, políticas y fiscalidad. AI real también condicionado a costos/calidad/privacidad; interfaz simulada no prestación comercial definitiva.

Secuencia propuesta:1 resolver P0 externos/contables y avisos;2 staging autorizado Nova+Órbita con recorrido fiscal extremo a extremo;3 Satélite con caja/hardware/devolución;4 piloto controlado tras QA001 final y recuperación operativa;5 AI real según evaluación;6 Nómina tras revisión especializada. La fecha24diciembre es objetivo condicionado, no garantía.

## Backlog y criterios de aceptación

`defectos-backlog.csv/json` incluye prioridades, fuentes, dependencias, esfuerzo orientativo y criterios. Las estimaciones son trabajo técnico local, no compromisos del proveedor ni fechas regulatorias. No se declaran cerrados P0 sólo porque pasen pruebas. `dependencias-externas.csv/json` lista verificaciones fiscales, Bold, contables, laborales, IA, infraestructura, legales y hardware. No se inventan costos: el margen real y sostenibilidad siguen indeterminados donde las tarifas sean desconocidas.

## Incidentes y limitaciones conservadas

- Recuperación de dependencias: symlinks apuntaban a SHM anterior; reinstalación congelada real después de comprobar que node_modules era generado. Los originales históricos permanecieron en almacenamiento persistente.
- Caché reproducible agotó capacidad: readiness503 por umbral64MiB, no por esquema. Se eliminó únicamente caché regenerable verificada; logs y bundles preservados. No se deshabilitó readiness.
- Harness inicial usó selectores/campos incorrectos, proveedor simulado worker buscaba estado incorrecto y POS con URL vacía intentó usar fallback externo: el navegador abortó la conexión. Se corrigió configuración local a127.0.0.1:8988; no se accedió a producción. Fallos preservados, no contados como regresión del producto.
- Descripción excesiva sí reprodujo un defecto de producto y apagó API; se corrigió y probó.
- Capturas tempranas tomadas durante carga y una ejecución durante reconstrucción de dist no demuestran estabilidad visual; se conservan y se repiten con builds terminados. La evidencia final identificada separa estos intentos.
- No se recuperó el ZIP original de COM002. Se conserva su contenido recuperado con su identificación histórica; no se declara recuperado el original.
- No se hicieron pruebas externas, penetración integral, hardware real, lector de pantalla humano ni todas las combinaciones de rol/plan. La matriz marca como parcial lo no probado.

## Dictámenes separados

| Área | Dictamen | Límite |
|---|---|---|
| Técnico local | GO condicionado para continuar QA | Checks finales y correcciones acotadas; no certificación integral |
| Funcionalidades | GO por tramos locales documentados; NO-GO integral | Matriz de módulos y recorridos distingue lo no probado |
| Nova | NO-GO comercial | Fiscal/contratación pendientes |
| Órbita | GO local restringido; NO-GO comercial | Fiscal, políticas y alcances incompletos |
| Satélite | GO local restringido; NO-GO comercial | Fiscal, hardware y devoluciones completas pendientes |
| Nómina | NO-GO laboral/comercial/fiscal | Candidata, revisión especializada pendiente |
| AI | GO simulado local; NO-GO real/comercial | Calidad/costos/privacidad/modelos pendientes |
| Seguridad | GO limitado a regresiones locales; NO-GO aprobación final | SEC conservado y denegaciones comprobadas; no pentest completo |
| UX | GO exploratorio; NO-GO validación final | Fricciones/semántica móvil/estudio con usuarios pendientes |
| Comercialización | NO-GO | Nuevas compras conservan bloqueo |
| Producción | NO-GO | Sin autorización ni validación externa; QA001 final pendiente |

## Reproducción y entrega

Ver `scripts/qa001a/README.md`; no ejecutar fixtures ni migraciones contra hosts externos. Entrega incluye informe/matriz HTML móvil, JSON/CSV de módulos/planes/flags/recorridos/backlog/dependencias, logs exitosos/fallidos, capturas sintéticas, DELIVERY, bundle completo y ZIP con19bundles anteriores. El SHA y la verificación independiente de clon/fsck se registran al terminar; no se deben inventar dentro de este informe antes de la entrega.

### Resumen mecánico de validaciones finales

- typecheck-api-release: exit0; 12.869s; `typecheck-api-release.log`.
- typecheck-erp-release: exit0; 15.217s; `typecheck-erp-release.log`.
- typecheck-pos-release: exit0; 4.969s; `typecheck-pos-release.log`.
- typecheck-migrations-release: exit0; 4.787s; `typecheck-migrations-release.log`.
- unit-release: exit0; 17.309s; `unit-release.log`.
- postgres-release: exit0; 82.149s; `postgres-release.log`.
- contracts-release: exit0; 0.192s; `contracts-release.log`.
- build-erp-release: exit0; 7.355s; `build-erp-release.log`.
- build-pos-release: exit0; 5.93s; `build-pos-release.log`.
- migration-repeat-release1: exit0; 1.699s; `migration-repeat-release1.log`.
- migration-repeat-release2: exit0; 1.592s; `migration-repeat-release2.log`.

### Observaciones UX contabilizadas

```json
{
  "web_views": 60,
  "POS_views": 21,
  "overflow": [
    {
      "path": "/fundador",
      "width": 820
    },
    {
      "path": "/fundador",
      "width": 390
    }
  ],
  "errors": [],
  "heuristic_unlabelled_controls": 81,
  "qualification": "Heurísticas automáticas y navegación real local. Sin certificación WCAG, contraste instrumental, lector de pantalla humano ni estudio de comprensión con usuarios. No medir superioridad competitiva. Tiempos incluyen espera del driver y no son SLA ni duración humana."
}
```
