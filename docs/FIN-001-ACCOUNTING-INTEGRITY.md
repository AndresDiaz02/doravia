# FIN-001 — Integridad contable y financiera

Fecha: 27 de noviembre de 2026. Entorno local aislado; datos exclusivamente sintéticos.

## 1. Resultado y trazabilidad

**GO para revisión técnica del cambio local. NO-GO para producción y para declarar completada la integridad financiera de toda Doravia.** Las correcciones comprobadas abajo son utilizables como base; quedan bloqueos contables y de recuperación fiscal expresos. Pasar las pruebas no sustituye revisión especializada de políticas ni demuestra cumplimiento normativo colombiano.

- Base verificada: `558199acded918236ed7c21749fee65c86b49d3e`, `feat/sub-001-subscription-lifecycle`. Árbol inicial limpio. El objeto estaba disponible; no hizo falta importar un bundle.
- Rama nueva: `fix/fin-001-accounting-integrity`. El SHA final, el SHA-256 del bundle y su comprobación independiente se entregan en `DELIVERY.json`, fuera del commit para evitar autorreferencias.
- `main` local se conserva en `b3bcf1fa97074978afa29e4cd5261e1f76948662`. No se consultó ni modificó producción, GitHub ni proveedores. No se hizo push, PR, merge, despliegue ni emisión/cobro real. No se integró PR #1.
- La ascendencia conserva INT-001, SEC-003, SEC-004, SEC-005, PAY-002 y SUB-001. Los seis bundles previos se conservan en sus ubicaciones originales; `prior-bundles.json` contiene ubicación, SHA-256 y comprobación contra las huellas anteriores.
- Informe de resultados, scripts de reproducción y logs: `/workspace/fin-001-evidence`. La reproducción congelada usa `/tmp/fin001-repro`; su comparación de fuentes se entrega en `repro-source-match.json`.

## 2. Diagnóstico y antecedentes contrastados

AUD-001 señalaba precisión y restricciones financieras incompletas (`docs/DORAVIA_MASTER_AUDIT.md:93`). INT-001 ya había incorporado un contador contable concurrente basado en `consecutivos_asientos`: **no se atribuye a FIN-001 la eliminación de un `count()+1` contable inexistente en esta base**. Se conserva `apps/api/src/services/contabilidad.service.ts:134` y se usa el mismo ejecutor de la transacción al asignar el número del nuevo asiento.

SEC-004 documentaba que inventario por factura ya tenía transacción y bloqueo por documento, pero podía omitir su asiento de costo y dejaba referencias polimórficas pendientes (`docs/SEC-004-TENANT-DATA-INTEGRITY.md:106`). Se preservaron esos controles y las FK/triggers multiempresa; este cambio no introduce RLS ni otro pool.

Se reprodujeron dos defectos ejecutando el **servicio original extraído literalmente del SHA base**, contra PostgreSQL sintético, sin desactivar controles:

1. Entrada manual con débitos `0.014 + 0.014` y crédito `0.028`: el código anterior consideraba equilibrados los números originales, pero persistía `0.02` contra `0.03` tras redondear cada línea.
2. Fallo de inserción de líneas de un gasto: quedaba un encabezado sin movimientos por escrituras separadas.

Evidencia: `baseline/contabilidad.ts`, `red-reproduction.mts`, `red-reproduction.log` y `red-reproduction.json`. Los fallos de preparación de fixtures durante desarrollo no se cuentan como vulnerabilidades ni como resultados finales.

## 3. Matriz de operaciones: implementación real y cobertura

| Componente | Estado real después del cambio | Evidencia y límites |
|---|---|---|
| Asientos manuales | Implementados y validados en los escenarios probados | `apps/api/src/services/contabilidad.service.ts:169`; precisión, saldo, rollback, cuentas propias y períodos. No se declara validación tributaria. |
| Plan de cuentas | Implementación parcial | Catálogo global/empresa existente; se impide reclasificar/eliminar cuentas con movimientos. Falta revisión del PUC, cuentas de contrapartida y políticas por operación. `packages/db/src/financial-integrity.ts:18` |
| Asientos automáticos centrales | Atomicidad interna validada | Facturas, gastos, proveedores, POS, fiados/abonos, caja, devoluciones y nómina usan un ejecutor común o crean su transacción. `apps/api/src/services/contabilidad.service.ts:15` |
| Ingresos / ventas POS | Implementados; integridad local validada | Se conserva PR #6, saldo doble partida y clave de venta; se corrige doble descuento. `apps/api/src/services/contabilidad.service.ts:451` |
| Compras / egresos | Parciales | Gasto: borrador, aprobación y pago con asiento/estado atómicos. Recibir lote genera borrador, no una compra contablemente aprobada sin asiento. No equivale a un módulo completo de órdenes/recepciones/facturas de compra. `apps/api/src/routes/gastos.ts:240` |
| Cuentas por cobrar | Parciales | Fiados/abonos y recibo total de factura probados. Cuentas por cobrar con retenciones, abonos parciales de factura, anticipos y notas requieren especificación/reconciliación. `apps/api/src/services/contabilidad.service.ts:870` |
| Cuentas por pagar | Parciales | Pago total contra proveedor causado; concurrencia y no duplicación probadas. No se implementó un auxiliar universal de cuotas, retenciones, anticipos o pagos parciales. |
| Inventario y kardex | Parciales | Factura conserva bloqueo/idempotencia SEC-004; ahora stock, movimientos y asiento de costo fallan juntos cuando falta configuración. POS/fiados y recepción conservan transacciones. Falta política uniforme sobre negativos, cortes y saldos iniciales. `apps/api/src/services/inventario.service.ts:10` |
| Costos / valorización | **Bloqueados para certificar estados financieros** | Fuente heredada `precio_base` es ambigua: CRUD de productos la utiliza también como precio de venta. No hay evidencia de un costo promedio/FIFO validado. Véase apartado 6. |
| Recibos de caja | Parciales | Registro total de factura crea asiento y marca `pagada_at` atómicamente; medio explícito efectivo/banco. PDF existente no demuestra conciliación con abonos o retenciones. `apps/api/src/routes/facturas.ts:158` |
| Comprobantes de egreso | Parciales | Asiento de pago de gasto disponible; no se creó entidad/documento universal con consecutivo, desglose, reversión y ciclo completo. |
| Fiados y abonos | Implementados y validados en escenarios locales | Bloqueo del fiado, centavos exactos, escritura única de saldo/abono/asiento, claves de reintento y referencia del abono. `apps/api/src/routes/pos.ts:1198` |
| Devoluciones POS | Parciales y restringidas | Reembolso sin IVA/emisión fiscal, tope acumulado, idempotencia con clave y asiento atómicos. No se implementó devolución física por ítem ni reversión de costo. Las tributarias permanecen restringidas. `apps/api/src/routes/pos.ts:987` |
| Anulaciones POS | Integridad local validada, cobertura fiscal restringida | Estado, stock y contrasiento en la misma transacción; rollback probado. Se rechaza venta enviada a DIAN y venta con devoluciones previas. No se cancela un documento fiscal externo. `apps/api/src/routes/pos.ts:1259` |
| Notas crédito / débito | Parciales; atomicidad local probada | La transacción existente ahora exige cuentas, usa asiento protegido y origen tipado. La emisión fiscal y su confirmación siguen fuera de esa transacción. `apps/api/src/routes/notas-credito.ts:210` |
| Conciliación bancaria | Parcial; match/unmatch validado | Se exige cuenta contable del banco, signo e importe exactos, propiedad y exclusión concurrente. Cierre y saldos históricos completos requieren más validación. `apps/api/src/routes/conciliacion.ts:354` |
| Cierres mensuales | Parciales | Se conservan controles previos y se serializa el período con nuevas contabilizaciones. No hay aprobación especializada de reaperturas/solapamientos/cierres fiscales. |
| Cierre anual | **Bloqueado** | Devuelve `409 ACCOUNTING_POLICY_REVIEW_REQUIRED` sin modificar el libro; el algoritmo anterior omitía clase 6/costos y exige política de resultado validada. `apps/api/src/routes/contabilidad.ts:983` |
| Reversiones | Implementadas y probadas como operación contable | Inversión exacta, una por asiento, período abierto, empresa propia y conservación original. No revierte automáticamente inventario, estado de factura ni proveedor. `apps/api/src/services/contabilidad.service.ts:849` |
| Balances y estados financieros | Parciales | Endpoints/exportaciones existen, pero conservan sumas/presentación con `Number` y dependen de calidad de libro, costos y ajustes históricos. No se certifica integridad global. `apps/api/src/routes/contabilidad.ts:367` |
| Consulta para futura IA | Capa inicial implementada y probada | Snapshot de lectura repetible, empresa autorizada, corte, importes decimales como cadenas y diagnósticos. Sin modelos ni solicitudes externas. `apps/api/src/services/financial-query.service.ts:6` |
| Nómina electrónica | Parcial / dependiente de proveedor | El asiento central es atómico; la emisión por empleado, el estado del período y su enlace contable requieren reconciliación externa/local. `apps/api/src/services/nomina.service.ts:380` |
| Pagos / suscripciones SaaS | Conservados; regresión aprobada | Suites PAY-002 y SUB-001 originales pasan. No se alteraron precios, ciclos, planes, contratos ni webhooks. |

## 4. Correcciones implementadas

### 4.1 Partida doble y transacciones

`cents` valida importes de dos decimales y acumula con `bigint`; `amount` serializa centavos exactos (`apps/api/src/lib/money.ts:2`). Se rechazan fracciones de centavo manuales, no finitos y límites fuera de `numeric(14,2)`. Los cálculos comerciales heredados que usan `Number` no se reescribieron indiscriminadamente: la base valida los importes efectivamente almacenados y revierte si no balancean.

Todos los escritores centrales pasan `integrity_version=1`. Un trigger diferido exige al commit dos o más líneas, débito igual al crédito y total positivo. Otro exige encabezado y líneas en la misma transacción y rechaza negativos, `NaN`, ambas columnas positivas, edición, eliminación y adición posterior de líneas (`packages/db/src/financial-integrity.ts:69`). El marcador de transacción usa `xmin` y el ID de transacción PostgreSQL; se probó PG16, no otros motores/versiones mayores ni una simulación de wraparound.

Solo se permite modificar el enlace no financiero `movimiento_banco_id` para conciliación. Se protege también el traslado de una línea heredada hacia un asiento publicado y se impide promover un encabezado histórico sin una migración revisada. Esto no convierte automáticamente el libro histórico en uno validado.

### 4.2 Numeración, idempotencia y aislamiento

- Se preserva el contador contable concurrente de INT-001 y se asigna dentro del ejecutor que escribe el asiento.
- El contador genérico de documentos pasa de reservar un máximo temporal a una fila persistente con UPSERT e incremento atómico, aun si el llamador inserta después de devolver el número (`apps/api/src/services/consecutivo.service.ts:52`). Puede haber huecos tras cancelaciones; **no se declara cumplimiento de numeración fiscal ni se reutilizan huecos**.
- Asiento automático: bloqueo por empresa/evento/documento, ownership persistido e índice único parcial. Se reutiliza un histórico solo si es único y equilibrado; los incompletos/duplicados requieren revisión. Se elimina un atajo del sincronizador POS que aceptaba cualquier asiento con la misma referencia.
- Operaciones con varias entidades: `financialOperation` almacena solicitud/resultados y efectos en la misma transacción, compara hash y serializa por empresa/evento/clave (`apps/api/src/services/financial-operation.service.ts:7`).
- **Límite de la garantía:** claves estables `Idempotency-Key` de 8–200 caracteres son necesarias para identificar reenvíos de creaciones genéricas (recepción, caja, fiado, abono, devolución). Se conserva compatibilidad con clientes antiguos sin esa cabecera; solicitudes sin clave que crean documentos nuevos no tienen deduplicación de intención. POS ventas conserva su propia clave de PR #6. Pago de factura, pago de gasto y anulación además se protegen por identidad/estado del registro.
- No se mantuvieron transacciones abiertas durante HTTP a proveedores; los cambios transaccionales nuevos son locales. No hay nueva infraestructura ni dependencia.

### 4.3 Gastos, caja, cartera y pagos recibidos

Aprobar gasto y registrar el asiento/link/estado es indivisible; pagar lo mismo. Se rechaza editar un gasto ya contabilizado/pagado. Caja, fiados y abonos dejan de capturar y ocultar el fallo contable después de persistir el negocio. Los abonos toman lock del fiado antes de calcular saldo; se preserva el límite/clamp existente, con centavos exactos. Cada asiento de abono referencia el propio abono, no el padre.

Marcar factura pagada deja de ser una bandera aislada: requiere medio explícito, causación y ausencia de retenciones. Es pago **total** recibido, no confirmación externa. El ERP solicita medio y el API graba recibo/estado conjuntamente. Las facturas antiguas marcadas pagadas sin recibo se remiten a revisión; no se simula una reparación. Las retenciones/pagos parciales permanecen bloqueados en este flujo hasta especificación.

### 4.4 Inmutabilidad, reversión y períodos

Se conserva todo asiento protegido; una reversión copia importes exactos intercambiando débito/crédito, registra motivo/referencia y no toca el original. Un índice y lock evitan dobles reversiones. Un reversal contable aislado no debe presentarse como cancelación comercial/fiscal completa.

Contabilizar obtiene lock compartido por empresa/períodos; crear/cerrar/editar período obtiene lock exclusivo y se verifica el período vigente. Se probó una contabilización que espera a un cierre concurrente y luego es rechazada. Los chequeos operativos restantes de cierre no se consideran automáticamente exhaustivos. Reglas pendientes: reaperturas, ajustes de ejercicios anteriores, solapamientos, cuentas de resultado, aprobación de cierre y tratamiento fiscal.

## 5. Esquema, migración y compatibilidad histórica

Migración aditiva: `packages/db/src/financial-integrity.ts:3`, integrada desde `packages/db/src/migrate.ts` y sin cambio de infraestructura:

- `asientos_contables.integrity_version integer NOT NULL DEFAULT 0`, `source_type varchar(40)`, `reverses_id uuid`.
- Índices únicos parciales para número protegido por empresa, evento/origen documentado y reversión única.
- `fin001_document_counters`: fila por empresa/entidad; y `fin001_operations`: resultado idempotente por empresa/evento/clave, con fecha/hash/respuesta JSON.
- Triggers de saldo diferido, inmutabilidad, fuente/empresa y períodos. Los instaladores usan advisory lock, `lock_timeout=5s`, `statement_timeout=60s` y transacción. Las funciones se actualizan de forma repetible; no se eliminan tablas, filas ni movimientos.

**Compatibilidad:** filas existentes conservan versión 0, sin recálculos, renumeración, enlaces inferidos ni saneamiento automático. Los índices de protección de números/eventos filtran versión 1 para no impedir el arranque por duplicados históricos. El trigger de reclasificación de cuentas aplica a cuentas con movimientos históricos también. La migración puede rechazar operaciones antes toleradas; requieren revisión/reversión, no borrar pruebas o datos.

Se creó una BD sintética a partir del esquema y migrador **exactos del SHA base** en `/tmp/fin001-legacy`. Se sembraron un asiento huérfano, otro con saldo 0.02/0.03, cuentas y período cerrado. Tras migrar y repetir, sus huellas de encabezados (sin las columnas nuevas), líneas, cuentas y períodos coincidieron. Evidencia: `legacy-base-push.log`, `legacy-base-migrate.log`, `legacy-seed.json`, `legacy-upgraded.json`, `legacy-repeated.json`, `legacy-upgrade.log`, `legacy-repeat.log`. Se conserva su inconsistencia para diagnóstico, no se legitima su saldo.

**Límites:** el DEFAULT 0 permite compatibilidad de escritores antiguos y no protege por sí solo cualquier INSERT arbitrario. Notas fueron adaptadas; la depreciación de activos fijos aún escribe por una ruta antigua no atómica (`apps/api/src/routes/activos-fijos.ts:374`). No se declara blindaje global. Antes de producción se deben completar los escritores restantes, inventariar procesos antiguos/SQL administrativo, revisar validación de datos y evitar pods de código viejo que sigan creando versión 0. Políticas de retención de `fin001_operations` y tamaño de sus respuestas quedan pendientes; no se hizo limpieza automática.

## 6. Inventario, costos y referencias polimórficas

Correcciones demostradas:

- POS guardaba `costo_unitario` con precio cobrado. Se usa la **misma fuente histórica** de costo que ya usa inventario de factura, `precio_base`; el precio de venta puede ser distinto. La prueba usa costo fuente 100 y venta 200.
- Recibir lote podía sobrescribir `precio_base` con el nuevo **precio de venta**, afectando futuros costos. Ahora solo modifica `precio_venta`; los costos de recepción continúan registrados en sus movimientos. No se cambió a costo último, promedio o FIFO.
- Si falta cuenta de costo/inventario, la salida de factura revierte en vez de descontar stock sin asiento. Se usa fecha de factura, contador contable normal y fuente `costo_factura`. El bloqueo de períodos precede incluso movimientos de costo cero.
- Nuevos movimientos POS tienen `referencia_tipo=venta_pos`; fiados guardan `fiado` + ID real. La anulación limita la búsqueda a la fuente POS o legado `factura` sin factura coincidente. Los tipos históricos no se reescriben.
- Asientos nuevos validan source type contra una lista cerrada de tablas y tenant; abonos heredan empresa del fiado. Reversiones validan el asiento original.

**Pendiente y relevante:** `apps/api/src/routes/productos.ts:98` demuestra que `precio_base` también nace como precio comercial. Por ello **estas correcciones no validan una valorización contable real**. No hay selección arbitraria de método. Falta costo de ventas automático completo para ventas POS/fiados, retorno físico y costo en devoluciones, una política uniforme de inventario negativo y validación del stock por bodega frente al global. El servicio de factura descuenta stock sin el mismo chequeo condicional de disponibilidad usado por POS. Debe definirse la política antes de extenderlo o certificar existencias. Los costos de ensambles heredados se conservan.

Las referencias tipadas nuevas validan pertenencia en el alta, pero no constituyen FK polimórficas con validación inversa de todos los borrados/ediciones futuros. Referencias antiguas ambiguas y asientos `CV-*` sin referencia requieren revisión. No se enlazaron por texto ni se eliminaron históricos.

## 7. Reportes, diagnóstico e IA

`financialSnapshot` abre transacción `REPEATABLE READ READ ONLY`, filtra tenant/corte, agrupa en PostgreSQL con `numeric`, conserva cadenas decimales, devuelve cuentas/saldos y lista asientos vacíos/desequilibrados. Se expone solo bajo autenticación, autorización contable y nivel de plan en `/api/contabilidad/diagnostico-financiero`. Un parámetro `tenant_id` suministrado por cliente no sustituye la empresa autorizada; se probó acceso cruzado.

El contraste de stock operativo actual contra kardex hasta un corte es diagnóstico: **no reconstruye un saldo inicial histórico**. El resultado no es un estado financiero certificado ni un dataset automáticamente confiable para IA. Requisitos antes de IA: costo fiable, reglas de origen/corte, permisos por producto/rol, provenance, conciliación/ajustes históricos aprobados, límites de volumen/exportación y auditoría de cada acceso. No se llama a ningún modelo.

`docs/sql/FIN-001-diagnostico.sql` contiene consultas en transacción de solo lectura para asientos vacíos/desequilibrados, números y referencias repetidos, cuentas cruzadas, diferencias stock/kardex, referencias ambiguas y costos antiguos sin enlace. Requiere UUID de empresa previamente autorizado; nunca debe ejecutarse con un tenant inferido por un modelo. Se ejecutó únicamente sobre el historial sintético y detectó exactamente los dos asientos inconsistentes sembrados (`historical-diagnostics.log`). No hay conclusiones sobre datos reales.

Los balances y exportaciones existentes no se migraron a la nueva capa en esta tarea. Conservan acumulaciones `Number`, agrupaciones y supuestos previos; deben contrastarse contra snapshots y auxiliares antes de presentarse como definitivos. No existe prueba de todos los informes con datos históricos reales.

## 8. Pruebas y resultados verificables

Herramientas: Node **22.23.5**, pnpm **11.13.1**, PostgreSQL **16** efímero. Instalación `pnpm install --frozen-lockfile --offline`, con lockfile sin cambios y sin descargas nuevas. BD QA `doravia_test_fin001`, endpoint loopback; otra BD separada `doravia_test_fin001_history` para actualización histórica. El runner existente exige autorización de reinicio del esquema QA y nunca apunta a producción.

| Validación | Resultado | Tiempo de pared observado | Evidencia |
|---|---|---|---|
| frozen-install | exit 0 | 0.81 s | `final-frozen-install.log` |
| typecheck-api | exit 0 | 9.87 s | `final-typecheck-api.log` |
| typecheck-erp | exit 0 | 10.58 s | `final-typecheck-erp.log` |
| typecheck-pos | exit 0 | 4.28 s | `final-typecheck-pos.log` |
| typecheck-migration | exit 0 | 1.63 s | `final-typecheck-migration.log` |
| unit | exit 0 | 10.28 s | `final-unit.log` |
| postgres | exit 0 | 28.99 s | `final-postgres.log` |
| migration-repeat-1 | exit 0 | 1.59 s | `final-migration-repeat-1.log` |
| migration-repeat-2 | exit 0 | 1.69 s | `final-migration-repeat-2.log` |
| build-erp | exit 0 | 7.01 s | `final-build-erp.log` |
| build-pos | exit 0 | 8.95 s | `final-build-pos.log` |

Resultados finales: **412/412 unitarias en 27 archivos** (396 anteriores + 16 nuevas) y **234/234 PostgreSQL en 8 archivos** (194 anteriores + 40 nuevas). Las 40 nuevas incluyen parametrización de importes y de notas. Los logs negativos de triggers/rollback son esperados; el exit 0 y el resumen final determinan éxito.

Cobertura nueva:

- Saldo correcto, rechazo de saldo incorrecto/fracciones de centavo/NaN/negativos, encabezado vacío, commit diferido y rollback.
- Doce números contables concurrentes y ocho reservas documentales concurrentes; no se observó duplicación en esos escenarios.
- Reintentos simultáneos de asiento de factura, fallos de líneas y reintento posterior.
- Inmutabilidad de encabezado/líneas, traslado desde legado, promoción no revisada y reclasificación de cuenta.
- Reversión exacta y única bajo cuatro solicitudes concurrentes; cuentas/reversiones ajenas rechazadas.
- Períodos cerrados y cierre concurrente; cierre anual restringido sin modificar libro.
- Aprobación/pago de gasto y edición posterior rechazada; recibo total de factura y cancelación de CxC.
- Recepción repetida, rollback por ítem ajeno y conservación de la fuente de costo.
- POS idempotente PR #6, descuento aplicado una vez, anulación con fallo de asiento revierte stock/estado y reintento funciona.
- Fiado/abonos concurrentes sin sobreabonar; clave de abono y referencia propia; devolución repetida, tributaria restringida y anulación tras devolución bloqueada.
- Salida de factura/costo idempotentes y período cerrado sin cambiar stock.
- Conciliación exclusiva, deshacer sin cambiar importe, rechazo por signo/cuenta/tenant y ausencia de enlaces parciales.
- Notas crédito/débito locales con fuente/empresa y asiento protegido, sin emisión fiscal.
- Snapshot decimal y aislamiento multiempresa; diagnóstico sin reparación de legados.

Pruebas de regresión PAY-002, SUB-001, SEC-003/004 y POS permanecen dentro de las suites originales; su éxito no significa que se emitieran documentos ni cobraran pagos. No se probaron credenciales/proveedores reales.

**Conservación:** `test-preservation.json` compara por AST y hash el texto de todas las funciones de pruebas preexistentes: 33 archivos, todas las callbacks intactas. Tres `afterAll` dejan las fixtures contables en la BD QA para respetar inmutabilidad; se conserva la retirada de triggers de fallo y cierre de servidores. El runner limpia el esquema QA en la siguiente ejecución. No se borraron casos, omitieron pruebas ni desactivaron triggers para conseguir éxito.

Landing estática: **6 scripts inline con sintaxis válida y 7 páginas con HTTP 200**, sin errores JS ni recursos locales fallidos; navegación Chromium con conexiones externas abortadas (`landing-validation.json`). No existe build de landing equivalente a Vite; se verificó su contenido estático.

Interfaces compiladas: **6 escenarios Chromium**, todas las API simuladas: trial/gracia/suspensión ERP, cobertura independiente POS, suspensión POS y nuevo recibo de factura con selección de banco/actualización de estado. `ui-validation.json` registra los resultados. Esto no reemplaza un E2E con proveedor fiscal ni una revisión completa de UX.

## 9. Rendimiento y escalabilidad

Los tiempos anteriores son mediciones de ejecución QA completa, **no throughput, latencia por cliente, comparación antes/después ni capacidad de carga**. No se ejecutó k6 ni se infiere soporte de 50/10.000 empresas.

Costos previstos: una transacción por unidad financiera; queries de propiedad, lock advisory y lookup de idempotencia; un registro de resultado por clave; sumatoria de líneas al commit; bloqueo compartido de cuenta/período e índices únicos. El lock por evento/documento limita reintentos del mismo efecto; el cierre bloquea escrituras financieras de su empresa. Colisiones de `hashtext` pueden serializar operaciones no relacionadas, no conceden acceso. El contador contable ya serializaba tenant/año antes; el contador documental ahora persiste su reserva.

Riesgos sin medir: espera de pool bajo ráfagas, deadlocks entre operaciones con varios productos/cuentas, crecimiento de respuestas idempotentes, costo de reportes sin paginación y snapshot prolongado/retención MVCC. Deben medirse con volumen, cardinalidad, duración de lock, explain/analyze, pool/CPU/memoria y planes de consulta antes de dimensionar infraestructura. No se añadieron caché, workers, proveedor ni dependencia externa.

## 10. Requisitos para facturación y nómina electrónica

No se tocaron endpoints, firmas ni credenciales Plemsi/Bold. No se habilitaron webhooks. Facturación electrónica mantiene la llamada externa y luego efectos locales separados: `apps/api/src/services/factura.service.ts:264`. Falta un proceso durable de confirmación/efectos/reconciliación que conserve el resultado externo y nunca reemita ciegamente después de una caída. Una transacción PostgreSQL no puede deshacer una aceptación DIAN.

Nómina conserva reservas de cupo SUB-001 para no reenviar tras una interrupción, pero captura errores del asiento y actualiza período aparte; hay secuencial electrónico `count()+1` en `apps/api/src/services/nomina.service.ts:363`. **No es el consecutivo de asiento contable; sigue pendiente resolverlo con contrato fiscal y alcance de numeración aprobados.** Requiere identificadores externos persistidos por empleado, secuencia segura, reconciliación de estado y efectos locales recuperables, validación especializada de devengos/deducciones/provisiones/aportes, notas de ajuste y cierres. Esta tarea no declara cumplimiento de DIAN, NIIF ni legislación laboral.

## 11. Riesgos, bloqueos y próximos pasos

| Prioridad | Pendiente / bloqueo | Dependencia y criterio para resolver |
|---|---|---|
| P0 | Fuente de costo ambigua; COGS POS/fiados y devoluciones físicas incompletos | Fundador + contador aprueban método, costos iniciales, ensambles y negativos; movimientos y auxiliares cuadran con libro bajo concurrencia/rollback. No decidir por alias de precio. |
| P0 | Recuperación fiscal externa/local de factura, notas y nómina | Contratos reales/habilitación validados en sandbox; persistencia durable e idempotencia por evento; caída tras aceptación no causa reemisión ni efectos perdidos. |
| P0 | Escritores heredados y asientos v0, especialmente depreciación de activos | Inventariar/especificar cada escritor, migrar a unidad de trabajo protegida y probar fallos; no afirmar cobertura global por tener un trigger opt-in. |
| P0 | Cierre anual / reglas contables sin validar | Contador aprueba cuentas de resultado/costos, utilidad/pérdida, fechas y reapertura. Mantener 409 hasta probar igualdad patrimonial y reversos. |
| P0 para retry seguro | Creaciones financieras sin clave estable en clientes antiguos | Adoptar `Idempotency-Key` por intención en ERP/POS; reenvío con misma clave devuelve el mismo resultado, contenido diferente rechaza; evitar duplicar emisión al reejecutar flujo externo. |
| P1 | Retenciones, anticipos, pagos parciales, notas sobre facturas ya pagadas y anulación parcial | Especificación contable/comercial; validar asiento contra saldo real y auxiliares, no solo saldo global. Flujo de recibo total mantiene restricciones. |
| P1 | Stock global/bodega, negativos de factura, apertura y corte | Política aprobada y pruebas cruzadas con movimientos concurrentes; no inferir stock histórico de un saldo operativo actual. |
| P1 | Reportes antiguos usan Number y grupos/supuestos separados | Reutilizar capa decimal y validar estados financieros/cartera contra fixtures de referencia aprobadas por contador. |
| P1 | Histórico inconsistente / referencias sin validación inversa completa | Diagnóstico autorizado en staging anonimizado, revisión especializada y plan de ajustes preservando historia; no reparación por heurística. |
| P1 | Cierres bancarios, reaperturas y política de matching completo | Pruebas de cierre vs match, saldo inicial/final y movimientos sin libro; aprobación de diferencias. |
| P1 | Retención y tamaño de resultados idempotentes, métricas/locks | Política de retención, métricas y carga; no borrar claves activas ni sacrificar trazabilidad. |
| P0 externo previo | INT-002 y automatizaciones productivas pendientes | Verificación externa de infraestructura antes de publicar; esta tarea no las resolvió ni publicó ramas. |

Para revisión del parche: mantener las restricciones, revisar fuentes versionadas y política de reversión, contrastar diagnósticos, y ejecutar los comandos documentados en un PostgreSQL QA autorizado. Para producción: resolver los P0 y validar datos/configuración reales mediante un procedimiento posterior autorizado. No basta con cambiar el estado de esta tarea a completado.

## 12. Archivos modificados

- `apps/api/src/__tests__/financial-integrity.integration.test.ts`
- `apps/api/src/__tests__/financial-money.test.ts`
- `apps/api/src/__tests__/pos-commercial.integration.test.ts`
- `apps/api/src/__tests__/pos-transactional-integrity.integration.test.ts`
- `apps/api/src/__tests__/tenant-data-integrity.integration.test.ts`
- `apps/api/src/lib/money.ts`
- `apps/api/src/routes/conciliacion.ts`
- `apps/api/src/routes/contabilidad.ts`
- `apps/api/src/routes/facturas.ts`
- `apps/api/src/routes/gastos.ts`
- `apps/api/src/routes/inventario.ts`
- `apps/api/src/routes/notas-credito.ts`
- `apps/api/src/routes/notas-debito.ts`
- `apps/api/src/routes/pos.ts`
- `apps/api/src/services/consecutivo.service.ts`
- `apps/api/src/services/contabilidad.service.ts`
- `apps/api/src/services/financial-operation.service.ts`
- `apps/api/src/services/financial-query.service.ts`
- `apps/api/src/services/inventario.service.ts`
- `apps/web/src/pages/FacturaDetalle.tsx`
- `docs/FIN-001-ACCOUNTING-INTEGRITY.md`
- `docs/sql/FIN-001-diagnostico.sql`
- `packages/db/src/financial-integrity.ts`
- `packages/db/src/migrate.ts`
- `packages/db/src/schema/contabilidad.ts`
- `packages/db/src/schema/inventario.ts`

No se modificaron manifiestos, lockfile, precios, planes, workflows ni configuraciones de proveedores. Los nuevos SQL son aditivos/diagnósticos; ninguna migración destruye datos.

## 13. Restauración, evidencia y bundle

Se genera un bundle completo de la rama local (no depende de bundles anteriores), se verifica con `git bundle verify`, se clona en directorio independiente y se ejecuta `git fsck --full`. `bundle-clone.log`, `bundle-fsck.log`, `bundle-source-match.json` y `DELIVERY.json` acreditan SHA y coincidencia de todos los archivos versionados. Los bundles anteriores no se modifican; sus huellas se contrastan por separado.

Restauración orientativa sin publicar: `git clone fin-001.bundle doravia-fin001`; comprobar rama/SHA con `git rev-parse HEAD` y ejecutar `git fsck --full`. Las pruebas QA usan Node22/pnpm11.13.1, un PostgreSQL efímero propio y `DATABASE_URL_TEST` loopback. Nunca reutilizar una URL productiva para el runner que reinicia el esquema.

Recomendación: **GO de revisión técnica local; NO-GO de producción y NO-GO para afirmar integridad global o habilitación fiscal.** El entregable conserva y demuestra las correcciones implementadas, y deja explícitas las capacidades parciales y bloqueadas.
