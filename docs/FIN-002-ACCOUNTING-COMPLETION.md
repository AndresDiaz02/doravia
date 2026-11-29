# FIN-002 — Valorización, costos e integridad contable residual

Fecha de ejecución: 28 de noviembre de 2026. Repositorio: AndresDiaz02/doravia. Trabajo exclusivamente local y sintético. Este informe no certifica cumplimiento DIAN, NIIF, tributario o contable.

## 1. Resultado ejecutivo y base

Se implementó una capa candidata de valorización por empresa/producto/bodega, separando precio comercial, última adquisición, promedio, valor de existencias y costo de ventas. Se integró con las transacciones locales de POS/fiados y se preparó su composición con facturas. Se migró la depreciación lineal a una transacción común, se impidieron nuevos asientos ordinarios versión 0, se añadió una simulación de cierre anual y se hicieron persistentes las intenciones financieras ERP/POS.

No se habilitó la política de valorización para uso comercial ni el cierre anual definitivo. Tampoco se resolvieron ni habilitaron emisión/recuperación fiscal, nómina electrónica, IA externa o nuevas contrataciones.

Base verificada en DELIVERY.json de COM-002: **c8b3adafdd4627cf0c83d45ac54ab81ecbd5c0c4**. Rama base `feat/com-002-commercial-catalog`; NO se usó directamente FIN-001. El bundle completo COM-002 tiene SHA256 `c79577e60881b6aee2272f55d36294abca8da4d456afdff3d4bdc39c3e6ca9f8`. Se verificaron bundle, importación, `git fsck --full`, árbol inicial limpio y ascendencia FIN-001 `3fa66f98e6d258e27b3fdee42177403a4502a7bb`. Evidencias: `base-verification.json`, `bundle-verify.log`, `base-fsck.log`.

Rama de entrega: **fix/fin-002-accounting-completion**. El SHA final exacto, huella del bundle, verificación por clon independiente y decisiones finales están en `DELIVERY.json`; no se introduce una referencia autorreferente en este documento versionado. Los ocho bundles anteriores se conservan y se vuelven a comparar por SHA256.

Resultados reales de las ejecuciones finales, verificables en `validation-checks.json` y los logs finales: **489 unitarias + 327 PostgreSQL = 816 pruebas**, frente a 715 heredadas: 101 nuevas (33 unitarias y 68 PostgreSQL). No se borraron pruebas ni se cambiaron sus assertions: ver `test-preservation.json`, que compara mediante AST las 37 fuentes de pruebas anteriores. Nueve fixtures de integración ahora restauran datos históricos de forma explícita y habilitan compatibilidad solamente para escenarios heredados sintéticos; no se desactivan las guardas v1.

## 2. Diagnóstico y atribución

Antes de editar se capturaron 36 sitios de escritura de encabezados/líneas de API en `writers-before.json`/`.txt`, y el diagnóstico inicial en `diagnostic-before.md`. El inventario ampliado incluye también seeds administrativos: 44 sitios de inserción/actualización y 21 escritores de encabezados, de los cuales 17 son de runtime y cuatro administrativos. La matriz no confunde un sitio genérico de inserción con una operación comercial completa.

Se contrastaron los hallazgos de precisión e invariantes de `docs/DORAVIA_MASTER_AUDIT.md:93`, las discrepancias de stock de `docs/DORAVIA_GO_TO_MARKET_AUDIT.md:69` y la matriz SEC-004/FIN-001 disponible. FIN-001 ya aportaba ejecutor idempotente, consecutivos seguros, balance diferido, inmutabilidad v1, períodos y transacciones POS/pagos/fiados. SEC-003/004 ya aportaban autenticación vigente y aislamiento. PAY-002/SUB-001/COM-002 se conservan. FIN-002 reutiliza estas garantías; no se las atribuye.

Defectos y correcciones nuevas:

- Uso de `precio_base` como costo: se añade `costo_adquisicion` nullable, sin backfill; el costo contable proviene exclusivamente de aperturas/eventos valorizados. La interfaz de ensamble deja de calcular costos a partir del precio comercial. El asesor heredado de pedidos usa referencia explícita de última adquisición, bloquea costos desconocidos y no equivale a utilidad verificada; no se lo ejecutó contra Anthropic.
- Stock, kardex y COGS: eventos inmutables y saldos por bodega con validación diferida y libro asociado en la misma transacción. Se bloquean desbordes de stock, costos desconocidos, movimientos retroactivos y discrepancias de apertura.
- Depreciación antes no atómica: activo, registro mensual, encabezado y líneas se escriben juntos con identidad mensual y valor residual exacto; las brechas o saldos históricos sin respaldo se rechazan.
- Nuevos escritores ordinarios versión 0: se rechazan en PostgreSQL; el default pasa a 1 y un encabezado vacío/desequilibrado no puede confirmar su transacción. La lectura histórica permanece.
- Intención financiera efímera: ERP/POS conservan clave y digest en localStorage, con separación por usuario/empresa y Web Locks entre pestañas. Reintentar no genera una identidad nueva.
- Reportes: mayor, balances, resultados, cartera, IVA operativo, conciliación y sus exportaciones aplicables suman mediante numeric/BigInt/decimal strings. Los porcentajes estadísticos y la presentación visual pueden usar Number; no se emplean como sumas del libro.

Referencias: `apps/api/src/services/valuation.service.ts:109`, `apps/api/src/services/depreciation.service.ts:8`, `packages/db/src/accounting-completion.ts:45`, `packages/shared/src/financial-intent.ts:55`, `apps/api/src/routes/cartera.ts:32`, `apps/api/src/routes/conciliacion.ts:484`.

## 3. Matriz de operaciones e inventario de escritores

Los entregables `matriz-operaciones.csv/json`, `inventario-escritores.csv/json` y `FIN-002-matriz.html` contienen implementación, atomicidad, idempotencia, precisión, aislamiento, cobertura, riesgos y referencia exacta para **25 familias de operaciones**.

Los escritores centrales de FIN-001 conservan sus funciones por origen. Las notas crédito/débito ya usaban v1; FIN-002 restringe el acceso nuevo hasta FE-001. La conciliación solo puede cambiar el vínculo bancario de una línea, nunca sus importes o clasificación. Los cuatro sitios de seeds `contador.ts`/`demo.ts` siguen siendo administrativos heredados: no fueron ejecutados ni promovidos automáticamente; sus encabezados fuera de transacción no pueden confirmar bajo las nuevas guardas. Deben sustituirse o revisarse antes de volver a usarlos; no se concede un rol de restauración productivo.

| Operación | Implementación | Riesgo principal | Referencia |
|---|---|---|---|
|Asiento manual|Implementado; garantías FIN-001 conservadas y TX llamadora/intención FIN-002|No certificado; ajustes requieren soporte|`apps/api/src/services/contabilidad.service.ts:169`|
|Reversión manual|Implementada; fuentes con auxiliares se bloquean para exigir flujo documental|No revierte automáticamente activo/documento|`apps/api/src/services/contabilidad.service.ts:851`|
|Factura y costo|Preparación local en TX llamadora; emisión/recuperación fiscal bloqueada en política FIN002|FE-001/FE-002; no declarar circuito fiscal resuelto|`apps/api/src/services/inventario.service.ts:12`|
|Venta POS|Candidata: documento, ingreso, inventario, COGS y estado en TX FIN001|Apertura/política aprobadas antes de habilitar|`apps/api/src/routes/pos.ts:649`|
|Fiado|Candidato con costo original; bodega explícita si hay varias|Interfaz sin productos asociados no mueve stock; no inventa costo|`apps/api/src/routes/pos.ts:1159`|
|Abono de fiado|FIN001 conservado; intención persistente ERP/POS|No atribuir corrección anterior a FIN002|`apps/api/src/routes/pos.ts:1202`|
|Recepción de inventario|Candidata: cantidad/costo explícitos, libro y kardex|No es módulo completo de órdenes/compras; sin flete/impuestos nuevos|`apps/api/src/services/valuation.service.ts:109`|
|Gasto/causación/pago proveedor|FIN001 conservado; creación de gasto ahora idempotente|Pagos parciales y retenciones complejas no especificados|`apps/api/src/routes/gastos.ts:2`|
|Recibo de caja de factura|FIN001 conservado; transporte persistente|No se inventan abonos/retenciones nuevos|`apps/api/src/routes/facturas.ts:1`|
|Gasto de caja POS|FIN001 conservado; intención nueva explícita en formulario|No es módulo integral de comprobantes de egreso|`apps/pos/src/pages/GastosCaja.tsx:1`|
|Traslado de bodega|Candidato; conserva valor original entre bodegas abiertas|Alcance promedio por bodega; método pendiente aprobación|`apps/api/src/services/valuation.service.ts:210`|
|Ajuste inventario|Candidato; ganancias/pérdidas con contrapartida explícita|Política/contrapartida revisadas; no corrige históricos|`apps/api/src/services/valuation.service.ts:200`|
|Ensamble|Candidato solo materiales; receta exacta y conservación de valor|Mano de obra/indirectos pendientes; no se inventan|`apps/api/src/services/valuation.service.ts:153`|
|Devolución física por ítem|Preparada: parcial/total al costo original|No devuelve dinero ni emite nota fiscal; factura fiscal bloqueada|`apps/api/src/services/valuation.service.ts:220`|
|Devolución monetaria POS|FIN001 conservada; independiente de devolución física|Composición dinero+bienes/fiscal requiere política y FE|`apps/pos/src/pages/HistorialVentas.tsx:1`|
|Anulación local POS|Reversa existencia/COGS original y asiento ingreso|Con devoluciones previas: conciliación; enviado DIAN: bloqueado|`apps/api/src/services/valuation-documents.service.ts:19`|
|Depreciación lineal|Migrada a ejecutor FIN001 y asiento tipado FIN002|Reducción saldos, reversión con auxiliares: revisión|`apps/api/src/services/depreciation.service.ts:8`|
|Períodos contables|FIN001 conservado|Reaperturas requieren gobierno contable|`apps/api/src/services/contabilidad.service.ts:40`|
|Cierre anual|Vista previa nueva; ejecución definitiva bloqueada|Aprobación especializada imprescindible|`apps/api/src/services/financial-reports.service.ts:65`|
|Balance, resultado, mayor y Excel|Agregación exacta SQL numeric/BigInt|Sin certificación; integridad histórica condiciona calidad|`apps/api/src/services/financial-reports.service.ts:39`|
|Cartera e IVA operativo|Acumulación exacta; reglas heredadas explícitamente parciales|Anticipos/retenciones/notas/pagos parciales: conciliación especializada|`apps/api/src/routes/cartera.ts:32`|
|Conciliación bancaria|Importe/saldo/diferencia exactos; enlace bancario inmutable salvo metadato|Concurrencia de cierre bancario vs nuevas escrituras: revisión residual|`apps/api/src/routes/conciliacion.ts:484`|
|Nómina contable|Escritor v1 FIN001 conservado|NOM-001; no se valida nómina electrónica|`apps/api/src/services/contabilidad.service.ts:787`|
|Datos financieros para AI|Consultas locales con calidad y origen; sin modelos|Rentabilidad por producto parcial; AI001-003 pendientes|`apps/api/src/services/financial-query.service.ts:8`|
|Seeds financieros históricos|Inventariados, no migrados ni ejecutados|Requieren sustitución por fixtures/revisión antes de usarlos|`packages/db/src/seed/contador.ts:229`|

## 4. Política candidata de valorización

**Promedio ponderado móvil por empresa + producto físico + bodega.** No se incorpora FIFO. La política nace en estado `candidate`, con inventario negativo bloqueado. Para aprobarla se requieren evidencias del fundador y contador, cuentas explícitas de inventario/costo/contrapartida, y apertura conciliada. No hay endpoint que apruebe la política.

El bypass de pruebas `FIN002_ALLOW_SYNTHETIC_POLICY=true` solo funciona con conexión literal loopback y base `doravia_test_*`. No habilita una conexión remota. No se almacenaron aprobaciones comerciales reales.

- Precio de venta: `precio_venta`/alias histórico `precio_base`; cambiarlo no cambia existencias ni costo.
- Último costo de adquisición: `productos.costo_adquisicion`, seis decimales, metadata de recepción. No es el promedio ni un costo histórico reconstruido.
- Saldo valorizado: cantidad de cuatro decimales y valor en centavos enteros en `fin002_stock`.
- Promedio: valor contable/cantidad; seis decimales de consulta, null cuando no hay unidades. No se inventa promedio cero para una apertura desconocida.
- Historia de costo: cada evento conserva delta de cantidad y valor exacto; recepción conserva adquisición a seis decimales y retorno referencia el evento original. `movimientos_inventario.costo_unitario` mantiene su escala histórica de cuatro decimales como dato auxiliar; el valor contable autoritativo está en los eventos.
- COGS: valor proporcional del saldo al despachar; al agotar se toma todo el residuo contable. Retornos acumulados conservan los centavos del costo original. Si una salida dejaría cantidad positiva con valor cero por redondeo, se bloquea para revisión (`ROUNDING_POLICY_REVIEW_REQUIRED`).

Fórmulas: recepción `Q' = Q + q`, `V' = V + redondeo_centavos(q × costo_adquisición)`; salida `c = redondeo_centavos(V × q/Q)`, `Q' = Q-q`, `V'=V-c`. No se usa precio comercial para esas fórmulas. Un traslado retira el valor de origen e incorpora exactamente ese valor en destino; recalcula implícitamente el promedio del destino. Un ensamble solo conserva costo material con receta exacta y configuración expresa; mano de obra e indirectos quedan pendientes.

Caso medido en PostgreSQL sintético: 10 unidades a 10 COP + 10 a 20 COP = 20 unidades/300 COP/promedio 15; salida de cinco = COGS 75 y saldo 15/225 COP. No es una tarifa comercial ni una prueba de carga.

Apertura positiva: cantidades deben coincidir con kardex y stock global; requiere evidencia y un asiento v1 propio, equilibrado, único por apertura y cuyo débito neto a inventario coincida con el valor declarado. No se inserta otro asiento duplicando la apertura. Apertura cero exige cantidad/valor cero. No se permite reutilizar el mismo asiento de apertura en varios saldos. Si se necesita asignar un asiento histórico agregado a múltiples productos/bodegas, deberá revisarse una conciliación explícita: no se reparte mediante heurísticas.

Procedimiento posterior en staging autorizado: backup verificado → diagnóstico SELECT → conteo físico y comprobantes → costos de adquisición revisados → conciliación por bodega/libro → política y cuentas aprobadas → aperturas identificables → simulación → aprobación de activación. No se ejecutó contra datos reales.

Referencias: `apps/api/src/services/valuation.service.ts:70`, `apps/api/src/lib/valuation-decimal.ts:21`, `packages/db/src/accounting-completion.ts:59`.

## 5. Atomicidad, costo de ventas e inventario negativo

POS y fiados invocan la valorización dentro de `financialOperation` FIN-001, después de crear los ítems y antes de confirmar documento/ingreso. Se comprueban cantidades contra los ítems persistidos. La API genérica rechaza salidas de venta con DOCUMENT_TRANSACTION_REQUIRED: solo el coordinador interno del documento puede aplicarlas en su transacción. Los productos se bloquean en orden estable y los saldos por bodega con FOR UPDATE; la disponibilidad no depende de lecturas fuera de transacción. Las constraints diferidas contrastan saldo con apertura+eventos, kardex local, stock global y valor del asiento. Falta de cuenta o costo revierte también el documento y su estado.

La política bloquea inventario negativo y rechaza inconsistencias históricas. No corrige saldos negativos ni reconstruye un stock inicial. Operaciones ordinarias antiguas no pueden modificar un producto ya gestionado al margen de su transacción de valorización. La compatibilidad `fin002_legacy_compat` está vacía por defecto y no tiene API pública; las filas creadas en pruebas son sintéticas con evidencia explícita. Cualquier excepción real exige revisión y no implica que el camino heredado tenga valorización completa.

Las facturas admiten ahora un executor transaccional para sus efectos de inventario; la prueba sintética compone factura, ingreso, stock y COGS y fuerza rollback. **El flujo real de creación/emisión no se declara atómico con el proveedor**: con política FIN002 se rechaza antes de HTTP (`FE001_FISCAL_LOCAL_RECOVERY_REQUIRED`). Sigue pendiente su recuperación fiscal. Una transacción local no permanece abierta esperando al proveedor.

Las recepciones parciales se prueban como intenciones separadas. No se implementó un módulo de orden de compra que limite recepciones contra un pedido. `recibir-lote` valorizado exige `crear_gasto=false` y rechaza cambios implícitos de precio comercial: no duplica gasto más inventario/contrapartida. El alcance no incluye política de impuestos, fletes o descuentos de adquisición.

Referencias: `apps/api/src/routes/pos.ts:649`, `apps/api/src/services/inventario.service.ts:12`, `apps/api/src/services/factura.service.ts:72`, `apps/api/src/routes/inventario.ts:292`.

## 6. Devoluciones, anulaciones y reversiones

- Devolución monetaria POS: se conservan las transacciones y topes FIN-001; no representa devolución física.
- Devolución física parcial/total: cantidad y costo originales por evento, bloqueo de sobredevolución acumulada y reintentos idempotentes. Se rechazan campos monetarios ajenos al comando físico.
- Anulación local POS no fiscal: retorna el stock al costo original, revierte COGS e ingreso y estado en una transacción. Repetir no repone otra vez. Con devoluciones previas se exige conciliación; enviado a DIAN permanece bloqueado.
- Nota crédito fiscal y devolución de factura: bloqueadas para el flujo nuevo hasta FE-001/FE-002. No se confunden con reversión local.
- Reversión manual: se conserva el asiento original. Una fuente con auxiliares (inventario, depreciación, pagos, etc.) exige su flujo documental en vez de una reversión genérica que deje el auxiliar intacto. La reversión específica de depreciación/disposición de activos requiere una política adicional; está restringida, no se improvisa.

La composición general de devolución de dinero + recepción de bienes + nota fiscal todavía requiere una política y orquestación aprobadas. No se presenta como un módulo completo de devoluciones fiscales.

Referencias: `apps/api/src/services/valuation.service.ts:220`, `apps/api/src/services/valuation-documents.service.ts:19`, `apps/api/src/services/contabilidad.service.ts:857`.

## 7. Depreciación y escritores protegidos

La depreciación lineal identifica activo/año/mes, bloquea el activo, valida adquisición = neto + acumulada, verifica historia secuencial y valores netos, calcula centavos y respeta residual. El último mes absorbe redondeos pendientes. Un fallo de cuentas, período, historial o posteo revierte registro, libro y saldo del activo. Duplicados históricos, brechas, reducción de saldos y bases no conciliadas requieren revisión.

Nuevos asientos ordinarios deben ser v1. Se preserva la lectura v0 y se prohíbe promoción automática. El rol NOLOGIN `fin002_legacy_loader` solo se crea y recibe permisos en el runner QA, después del guard de base loopback/prefijo/reset. El instalador de migraciones no crea ni concede ese rol. El importador de fixtures no evade las reglas v1 y no forma parte del runtime.

No se reescriben ni corrigen movimientos históricos. Los scripts administrativos heredados de demo/contador necesitan revisión antes de usarse. Las garantías nuevas no certifican el método o vidas útiles de cada activo real.

Referencias: `apps/api/src/services/depreciation.service.ts:37`, `scripts/run-api-postgres-integration.mjs:96`, `packages/db/src/accounting-completion.ts:47`.

## 8. Cierre anual: simulación y bloqueo

`POST /api/contabilidad/cierre-anual/simular` devuelve cuentas de ingreso, gasto y costo, líneas contrarias propuestas, utilidad/pérdida/cero, balance, comprobaciones y cuenta de patrimonio explícita. No se escoge una cuenta genérica del PUC. La simulación usa REPEATABLE READ, huella de los encabezados/líneas fuente y digest SHA256 del snapshot; conserva una evidencia inmutable única. Si cambia el origen aunque el resultado neto coincida, el digest cambia. Concurrencia de snapshots admite reintentos acotados de serialización.

`POST /api/contabilidad/cierre-anual` sigue respondiendo 409 `ACCOUNTING_POLICY_REVIEW_REQUIRED`. No existe ejecución definitiva nueva ni traslado automático de resultados; `execution_enabled=false` siempre. Un snapshot equilibrado no equivale a aprobación. Ajustes y reversiones son asientos separados y quedan en el origen de la simulación.

Fixtures verificados: utilidad 100-30-20=50; pérdida 10-30=-20; resultado cero; costos incluidos; cuenta patrimonial ajena rechazada; repetición/concurrencia conserva un snapshot; modificación de fuentes detectada. No se ejecutó un cierre definitivo sintético ni real.

Referencia: `apps/api/src/services/financial-reports.service.ts:65`, `apps/api/src/routes/contabilidad.ts:634`.

## 9. Idempotencia ERP/POS

El transporte compartido identifica usuario + empresa + método + ruta. Almacena exclusivamente UUID, digest SHA256 del contenido canónico y estado pending/acknowledged; no guarda montos o datos de clientes en texto. La clave permanece después de fallo de red, timeout, respuesta perdida, refresh y recarga. Web Locks serializa preparación entre pestañas cuando está disponible. Una misma clave con otro contenido se rechaza en cliente y backend. Un cambio de empresa impide reenviar una solicitud previa a otro tenant.

Un doble clic conserva identidad. Una nueva intención legítima se inicia explícitamente al abrir los formularios aplicables o después de confirmar el anterior. Una intención pendiente con datos distintos se bloquea: revisar historial o reintentar exactamente, no borrar la clave para forzar otra operación. Las claves reconocidas no expiran automáticamente.

Matriz de cobertura en `matriz-idempotencia.csv/json`: recepción/entrada/salida/ajuste, gastos/pagos, asientos/reversión, fiados/abonos, POS/devolución/anulación, recibos y depreciación. Las notas fiscales se bloquean para clientes v2. Los clientes antiguos sin clave requieren compatibilidad revisada explícita; no hay excepción automática para nuevos tenants.

Pruebas Chromium de ERP y POS sobre sus módulos reales de transporte y backend simulado: respuesta perdida tras commit simulado, recarga, doble clic, nueva intención, dos pestañas, cambio de empresa y ausencia de datos financieros en almacenamiento. Esas pruebas NO sustituyen las transacciones reales PostgreSQL, que se ejecutaron aparte. No se validaron dispositivos físicos ni todos los formularios mediante clic real. No se persiste el formulario completo: después de recarga puede requerirse reintroducir el contenido exacto. Sin Web Locks no se ha acreditado exclusión entre pestañas; sin localStorage/crypto funcional la operación falla de forma restrictiva.

Referencias: `packages/shared/src/financial-intent.ts:55`, `apps/api/src/services/financial-operation.service.ts:7`, `apps/api/src/middleware/financial-protocol.ts:6`.

## 10. Reportes y preparación para Doravia AI

Balance de comprobación distingue lados débito/crédito sin confundir naturaleza de la cuenta; estados financieros y mayor mantienen decimal strings. Situación financiera incluye resultado pendiente de traslado y diferencia de la ecuación. Exportaciones aplicables preservan importes como texto decimal exacto, evitando redondeo adicional de Excel. Cartera e IVA operativo conservan fórmulas heredadas pero exponen limitaciones: son parciales y no certificados. Conciliación usa diferencias exactas y conserva la tolerancia de sugerencias heredada de un centavo; cerrar exige diferencia cero. Los cambios no prueban aprobación de tratamientos tributarios.

`financialSnapshot` conserva cuentas, diagnósticos y stock, añade origen/corte, valor por bodega al corte, costo promedio, costos desconocidos y estados complete/partial/unknown/inconsistent. Una apertura de una bodega no oculta otra con stock sin valor fiable. No expone utilidad verificada cuando la calidad es desconocida/parcial/inconsistente. Stock operativo actual y kardex por creación no se confunden con reconstrucción de apertura histórica; cada alcance se declara.

`financialPeriodComparison`/`GET /api/contabilidad/consultas-financieras` comparan ingresos, costos, gastos y resultado entre rangos explícitos autorizados. Costos netos por producto provienen de eventos, pero la utilidad por producto queda **null/parcial** hasta definir asignación de ingresos, descuentos, devoluciones y períodos. No se calcula utilidad restando precio de compra al de venta.

No se implementaron modelos externos, asistente empresarial, predicciones ni automatizaciones AI. Continúan AI-001/002/003. `financialSnapshot`, consulta y endpoints exigen contexto de empresa autorizado; el modelo nunca selecciona un tenant.

Persisten conversiones Number en partes de cálculo/composición de documentos y nómina heredados; las guardas del libro validan balance e importes, pero no certifican que todas sus bases y reglas sean correctas. No se afirma haber convertido toda operación numérica del monorepo. Retenciones, anticipos, asignación de notas, pagos parciales, auxiliares CxP/CxC y rentabilidad completa por producto requieren conciliación/especificación especializada. Cierres bancarios concurrentes frente a nuevas escrituras no tuvieron un nuevo ensayo específico; no se declara esa carrera resuelta.

Referencias: `apps/api/src/services/financial-query.service.ts:8`, `apps/api/src/services/financial-reports.service.ts:48`, `apps/api/src/routes/reportes.ts:322`, `apps/api/src/services/contabilidad.service.ts:811`.

## 11. Esquema, migraciones y compatibilidad

Seis tablas aditivas: `fin002_legacy_compat`, `fin002_policies`, `fin002_stock`, `fin002_stock_operations`, `fin002_stock_events`, `fin002_close_previews`. Incluyen claves por empresa/producto/bodega, referencias propias validadas por servicio/trigger, unicidad de efectos por documento, origen de devolución e índices de consulta. Nuevas columnas nullable/aditivas: costo de adquisición y versión de depreciación. Nuevos registros de asientos/depreciación nacen v1; no se actualizan versiones históricas.

Se añadieron guardas diferidas de saldo/eventos/kardex/libro, inmutabilidad de operaciones y eventos, y aislamiento. No se instaló RLS ni se cambió el pool (20 conexiones, prepare:false). No hay nuevo cron o worker, ni configuración externa.

Se corrigió el tipo del filtro de tablas en migrate.ts para poder typecheckear el archivo completo con las definiciones Node del workspace. El primer intento de verificación desde raíz omitía typeRoots; la validación final correcta incluye `--types node --typeRoots packages/db/node_modules/@types`. No se omiten errores del instalador.

Pruebas: esquema efímero nuevo, migración repetida dos veces, sin drift; actualización/repetición en otra base sintética histórica conserva huellas de las 12 tablas y columnas originales, incluidos dos asientos v0. No es una prueba sobre una copia productiva. No se ejecutaron migraciones destructivas ni backfills de costos.

Referencia: `packages/db/src/accounting-completion.ts:2`, `packages/db/src/migrate.ts:1117`, `historical-compatibility.json`.

## 12. Diagnóstico histórico y procedimiento seguro

`docs/sql/FIN-002-diagnostico.sql` amplía FIN-001: encabezados vacíos/desequilibrados, duplicados y v0, referencias ambiguas, stock global/kardex, bodega sin apertura, saldo/eventos/libro, costos sin evidencia, devoluciones acumuladas, abonos/fiados, depreciación/acumuladas y snapshots/cierres.

El SQL se ejecuta en transacción READ ONLY y termina ROLLBACK; requiere UUID de empresa explícito. Solo se ejecutó sobre datos sintéticos (`diagnostics-execution.json`). No repara ni elimina nada. No todas las referencias polimórficas históricas pueden resolverse automáticamente: se listan para revisión, sin inventar el documento fuente.

Una revisión futura de staging requiere autorización, rol SELECT, backup probado, clasificación contable de cada diferencia y cambios compensatorios revisados con trazabilidad. No se propone UPDATE masivo ni reconstrucción basada en precios comerciales. La búsqueda de cierres históricos por origen/metadata es diagnóstica: no prueba por sí sola que un cierre cumpla una política aprobada.

## 13. Validaciones y límites de la evidencia

| Comprobación | Resultado real | Evidencia |
|---|---|---|
|runtime|Aprobado; exit 0|`final-runtime.log`|
|pnpm|Aprobado; exit 0|`final-pnpm.log`|
|frozen-install|Aprobado; exit 0|`final-frozen-install.log`|
|typecheck-api|Aprobado; exit 0|`final-typecheck-api.log`|
|typecheck-erp|Aprobado; exit 0|`final-typecheck-erp.log`|
|typecheck-pos|Aprobado; exit 0|`final-typecheck-pos.log`|
|typecheck-migrations|Aprobado; exit 0|`final-typecheck-migrations.log`|
|unit|Aprobado; exit 0|`final-unit.log`|
|postgres|Aprobado; exit 0|`final-postgres.log`|
|migration-repeat-1|Aprobado; exit 0|`final-migration-repeat-1.log`|
|migration-repeat-2|Aprobado; exit 0|`final-migration-repeat-2.log`|
|build-erp|Aprobado; exit 0|`final-build-erp.log`|
|build-pos|Aprobado; exit 0|`final-build-pos.log`|
|postgres-controlled-dates|Aprobado; exit 0|`final-postgres-controlled-dates.log`|

- PostgreSQL 16, bases sintéticas locales `doravia_test_fin002` y `doravia_test_fin001_history`; proveedores sin credenciales reales. No se emitió ni cobró nada.
- 37 fuentes de prueba heredadas conservadas; assertions originales intactas mediante AST. La recuperación de fixtures v0 usa un rol QA sin login y no desactiva triggers.
- Chromium: 14 escenarios de transporte (siete por cliente), tres escenarios de interfaz financiera ERP y 18 comprobaciones de regresión comercial/landing/sintaxis. Los proveedores/API del navegador están simulados y las solicitudes externas bloqueadas. No se confunden con 35 pruebas PostgreSQL ni con ensayos productivos.
- Warning heredado: `vi.mock` anidado en plemsi-multi-tenant se hoistea en Vitest actual y será error en una versión futura. No se deshabilitó ni se eliminó.
- Avisos de tamaño de bundles Vite se conservan. No hay mediciones de carga, latencia p95, memoria o empresas soportadas; duraciones del runner no son un benchmark.
- CI central declara Node 22 y pnpm 11.13.1. Workflows manuales de despliegue aún declaran pnpm 10: revisar su alineación en infraestructura, sin activarlos. No se ejecutó CI remoto ni se verificaron automatizaciones externas de INT-002.

Los logs sin prefijo `final-` conservan intentos intermedios de desarrollo (incluidos errores de preparación de fixtures y del harness de navegador); no son los resultados de aceptación vigentes.

Archivos modificados: `archivos-modificados.json`, más el diff/patch de entrega. Referencias en matrices corresponden al árbol final del bundle. Las evidencias históricas FIN-001/COM-002 y SQL anteriores estaban disponibles; no se reconstruyeron entregas inexistentes.

## 14. Rendimiento y escalabilidad

La política prioriza consistencia: bloqueo de fila de producto en orden estable serializa operaciones sobre el mismo SKU, incluso entre bodegas; el saldo se bloquea por dimensión y se valida al commit. Las transacciones no contienen HTTP. La idempotencia y los índices evitan repetir efectos; hay índices de eventos por dimensión y referencia de retorno, y unicidad por documento.

Costo nuevo: consultas y validaciones por ítem, escritura de evento/saldo/asiento, y comprobaciones de consistencia que suman kardex. Esas sumas y la huella anual escanean datos históricos del ámbito; no se probaron con volúmenes de producción. REPEATABLE READ ocupa una conexión durante el reporte/preview; conviene medirlo con cargas representativas y consultas largas. El pool de 20 no se amplió.

Las cantidades tienen precisión de cuatro decimales, adquisición de seis y libro de dos; helpers aplican límites explícitos de magnitud y PostgreSQL sus límites numeric/bigint. Un desborde se rechaza; no hay garantía de capacidad ilimitada. Antes de escalar: planes EXPLAIN con datos representativos, métricas de locks/espera/pool, concurrencia sobre SKU caliente y exportaciones, tamaño del ledger y retención de evidencias. No se inventa capacidad para 50/10.000 empresas ni costos de infraestructura.

## 15. Decisiones pendientes y bloqueos

**P0 antes de producción:** aprobación de método/alcance/redondeos y apertura real; conciliación de datos históricos y cuentas; emisión/recuperación fiscal FE-001/002; circuitos de devoluciones fiscales y composición dinero/bienes; infraestructura/CI remoto INT-002. Todos permanecen sin habilitar por esta tarea.

**P1 contable/técnico:** especificación de fletes, impuestos, descuentos y compras/recepciones contra pedido; políticas de ajuste y ensamble con indirectos; reversión de depreciación/disposición con auxiliar; cartera y CxP conciliadas con notas/retenciones/anticipos/pagos parciales; revisión de composición numérica de nómina y fuentes heredadas; gobierno de períodos y ejecución anual aprobada; carrera del cierre de conciliación bancaria; reemplazo de seeds financieros administrativos; UX de resolución de intenciones pendientes y compatibilidad de navegadores sin Web Locks.

**P2:** medir consultas de kardex/reportes y optimizar con evidencia; controles/observabilidad operativa de valorización y exportaciones; nuevas funcionalidades AI después de su arquitectura y presupuestos aprobados. No se incluyen portal de contadores ni módulos secundarios.

Aprobaciones del fundador/contador requeridas: método promedio por bodega, moneda/redondeo, costos incluidos, apertura con soporte, cuentas y ajustes, tratamiento de devoluciones, ensambles, depreciación/reversiones, cierre/patrimonio y restricciones históricas. Aprobar una política no sustituye pruebas del proveedor o habilitación fiscal.

## 16. Recomendación y siguientes pasos

**GO técnico local limitado para revisión e integración controlada posterior** de los componentes candidatos que tienen evidencia y bloqueos. No es una aprobación global de todos los módulos financieros; FIN-002 no elimina los bloqueos por políticas, referencias históricas y flujos parciales enumerados. Si el criterio es habilitar inmediatamente todos los procesos financieros, el resultado es **NO-GO**.

**NO-GO contable definitivo** hasta revisión especializada de políticas y conciliaciones. **NO-GO productivo**, sin autorización de despliegue ni aprobación fiscal/infraestructura. No se cierran P0 por el solo hecho de que 816 pruebas pasen.

Primeros pasos: (1) revisión del diff y la matriz por fundador/contador; (2) aprobación documentada de política candidata y aperturas en staging autorizado; (3) resolver FE-001/002 antes de emitir facturas con efectos locales recuperables; (4) especificar devoluciones compuestas, auxiliares y cierre final; (5) validar cargas/observabilidad e infraestructura antes de cualquier integración productiva.

Sin push, PR, modificaciones de main, despliegues, conexiones productivas, cobros, documentos fiscales ni llamadas AI. Los paquetes y los 16 planes de COM-002, contratos históricos y garantías PAY-002/SUB-001 permanecen conservados; la verificación por rutas protegidas se registra en `compatibilidad-comercial.json`.
