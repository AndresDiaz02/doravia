# FE-001 — Integridad fiscal, emisión recuperable y arquitectura

## Resultado y alcance verificable

Base FIN-002 `6499981d51a10cccf07b4069134801fd39005eee`, bundle recibido con SHA256 `a09031942bae1f037ab6932022d4b15099c7fcdfab638468112c02db18679ff0`. Rama local `fix/fe-001-fiscal-integrity`. Ascendencias FIN-001 y COM-002 y `git fsck --full` verificadas; nueve bundles anteriores conservados. SHA final y hash del bundle en `DELIVERY.json` externo para evitar una referencia circular al propio commit.

Se implementó un núcleo PostgreSQL durable y se validó mediante simulación. No está habilitada la emisión real, ninguna contratación ni un webhook productivo. No se afirma cumplimiento DIAN, NIIF ni habilitación fiscal. Las garantías financieras y el catálogo heredados no se atribuyen a esta tarea.

**Resultados finales de las suites:** 531 unitarias y 395 PostgreSQL = **926 pruebas aprobadas**. Se conservaron las 489+327 anteriores y se añadieron 42+68. Fuentes de todas las suites heredadas idénticas byte a byte. Pruebas ejecutadas en PostgreSQL16 local y datos sintéticos, Node22.23.5 y pnpm11.13.1. Logs, comandos, duración y limitaciones en evidencias. El GO local no es GO fiscal, comercial o productivo.

## Diagnóstico inicial y llamadas externas

`matriz-fiscal.csv/json` contiene 30 componentes con referencia exacta, comportamiento anterior, implementación y bloqueo. `initial-call-inventory.json` conserva las ubicaciones antes de editar; `inventario-llamadas-externas.json` amplía el inventario final, incluidos adaptadores antiguos.

Los helpers Plemsi de facturas, notas, equivalente POS y nómina devolvían `ok:true` después de HTTP2xx; esto no prueba aceptación DIAN. La factura realizaba HTTP y luego efectos locales separados; la venta POS ya había descontado inventario antes del envío fiscal. Nómina tenía un `count()+1` muerto y un contador efectivo en configuración; se eliminó el código muerto, pero el escritor heredado efectivo no se declara migrado. Documento soporte es un prototipo local detrás de `FEATURE_DOC_SOPORTE`, sin transmisión verificada. Aliaddo/MATIAS contienen contratos por ajustar; el stub heredado retorna aceptación ficticia marcada STUB. No se usaron ni se validaron esos adaptadores.

Las rutas heredadas de emisión/reenvío, notas, POS, resolución y nómina reciben una barrera fail-closed. Se preserva una excepción para fixtures históricos solo en BD literal loopback `doravia_test_*`, con evidencia FIN002 y sin scopes FE001. No habilita el circuito real. Los helpers antiguos permanecen auditados, no se convierten en prueba fiscal ni se sustituyen contratos sin documentación.

## Arquitectura, outbox y recuperación

```mermaid
flowchart TD
 U[Usuario autorizado y empresa vigente] --> P[Preparar snapshot cifrado e inmutable]
 P --> T[TX PostgreSQL: número + cupo + reserva stock + documento + outbox]
 T --> W[Worker SKIP LOCKED / lease y fencing]
 W --> S[TX corta: dispatch marker + cupo enviado]
 S --> H[Proveedor fuera de transacción]
 H --> R[TX: resultado normalizado + evidencias]
 H --> Q[Timeout o caída: consulta misma identidad]
 Q --> R
 Q --> M[Sin consulta segura: revisión manual]
 R --> A[Aceptación fiscal comprobada / simulada marcada]
 A --> E[Outbox efectos locales]
 E --> L[TX FIN001/2: ingreso + stock + kardex + COGS + estado]
 L --> C[Completado + marcador único]
 E --> M
```

El contrato externo y los efectos locales tienen trazabilidad separada. Los jobs `send`, `reconcile` y `effects` se insertan en PostgreSQL; no se agregó Redis. Claim con `FOR UPDATE SKIP LOCKED`; índice parcial de ready, lease de120s, token de fencing, única tarea leased por documento y orden documento→job en las operaciones posteriores. Se confirma el claim antes de procesar y nunca se mantiene la transacción de envío/consulta/evidencias durante HTTP. La validación actual del simulador es local; FE002 debe mantener ese requisito para cualquier adaptador futuro.

Una marca durable `send_started_at` se guarda antes de llamar al proveedor. No puede borrarse. Después de esa marca, la recuperación consulta la misma identidad o exige revisión; no crea otro número ni vuelve a enviar, incluso si el proveedor devuelve no encontrado. Caer entre la marca y la llamada también produce revisión/consulta conservadora. No se promete entrega externa exactamente una vez; sin consulta inequívoca puede requerirse intervención manual.

Máximo cuatro intentos automáticos por fase (esquema permite configurar1–10), backoff exponencial con jitter y techo3600s. Intentos agotados van a revisión; una recuperación manual exige motivo, autorización y clave idempotente, deja evento y razón cifrada. Las pruebas incluyen un proceso hijo que sale con código87 después de la aceptación simulada; la aceptación persiste en el proveedor simulado PostgreSQL independiente. Otro trabajador consulta, recupera y completa con **un envío**. No hay cron o trabajador productivo nuevo activado; existe CLI QA acotada y la función para futuros despliegues controlados.

## Estados y transiciones

Fuente única en `packages/shared/src/fiscal.ts`: draft, validation_pending, prepared, queued, sending, unknown, confirmation_pending, accepted, rejected, effects_pending, completed, manual_review, cancelled_before_send. Matriz exacta exportada a CSV y JSON. No hay unknown→queued ni completed→sending. Una revisión previa al envío puede volver a validación solo si la marca de dispatch es nula. Accepted exige pasar por efectos; completed exige el marcador local. Fiscal_status es independiente y una decisión aceptada/rechazada no se degrada por confirmaciones tardías. El estado comercial, los asientos y el inventario siguen en sus entidades propias.

No se anula localmente un documento fiscal aceptado. Las fuentes e ítems preparados quedan congelados mediante triggers, incluyendo reasignaciones de ítems. Las notas tienen identidad propia y original aceptado, inmutable y de la misma empresa/producto. Devolución monetaria/física y nota fiscal siguen siendo operaciones distintas; FE001 no las fusiona ni habilita sin política.

## Numeración, identidad y resoluciones

`fe001_scopes` vincula empresa, tipo, resolución, prefijo, rango, vigencia, hash de términos y próximo número explícitamente revisado. La reserva bloquea la fila, valida resolución propia activa, cambios de términos, fechas y agotamiento, y participa en la misma transacción de preparación. Los scopes y el contador no se reescriben hacia atrás. Una cancelación previa al envío libera cupo/reserva física, pero conserva el número. Nunca se infieren reglas sobre huecos o reutilización DIAN.

Solo se adopta una nueva factura creada por el circuito FE001. La importación automática de facturas históricas está bloqueada. La marca de origen tiene FK compuesta diferida con la factura y no queda huérfana. El contador de nómina heredado no se utiliza para el nuevo scope sintético; la migración completa por empleado sigue en NOM001. No se presume que una resolución de factura autorice todos los tipos: el binding de otros tipos es exclusivamente de ensayo y requiere validación FE002.

## Confirmación, adaptadores y Plemsi

Contrato `FiscalProvider`: capacidades explícitas, validar configuración, preparar, enviar, consultar, recuperar evidencias. Resultado común: accepted/rejected/pending/unknown/transport_error/authentication_error/configuration_error/validation_error. Se exige coincidencia de empresa por documento interno, identidad, hash, proveedor, referencia y evidencia verificable. El mapeo candidato contempla CUFE/CUDE/CUDS/CUNE según tipo y no usa un único identificador universal. Los valores SIM nunca son evidencia real y no se proyectan al CUFE de la factura heredada.

**Verificado localmente:** existen helpers y documentación interna Plemsi, credenciales cifradas por empresa, armado de payloads y pruebas con mocks. **No verificado externamente:** autenticación y endpoints vigentes, semántica de aceptación/rechazo, identificadores, consulta inequívoca, idempotencia de envío, evidencia/XML firmado/PDF, webhook/firma, numeración por tipo, habilitación y costos. Por ello todas las capacidades del adaptador Plemsi nuevo permanecen false y sus métodos fallan explícitamente FE002. No se inventaron endpoints de recuperación. El proveedor determinista simulado usa una transacción separada para representar el estado remoto durable.

El HMAC de pruebas es un contrato exclusivamente simulado, no la firma de Plemsi. Las confirmaciones duplicadas y fuera de orden se auditan y no degradan el resultado ni repiten cupo/efectos. La ruta real de webhook responde409 y no acepta confirmaciones externas.

## Integración por producto y efectos locales

**Nova:** API de borrador nuevo con cliente y productos propios, importes decimales calculados en servidor, numeración, cupo anual, envío simulado, consulta, evidencia y PDF de seguimiento. No genera ERP contable. La consola muestra historial; el formulario comercial completo de preparación/edición todavía no está conectado al núcleo nuevo. No se habilitaron altas.

**Órbita:** factura de servicios y factura física sintéticas probadas. Preparación física exige política FIN002 candidata, costo conocido y bodega, bloquea productos/balances y reserva disponibilidad. Otras salidas FIN002 descuentan las reservas. Después de aceptación durable, ingreso, salida de inventario, kardex, COGS, estado y `fe001_effects` se confirman en una única transacción. Un fallo revierte solo efectos locales y reintenta esa fase. Si faltan cuentas, costo, período abierto o política, se conserva la aceptación y se requiere recuperación; no se reenvía factura.

**Satélite:** exige venta completada, asiento v1 y valorización previa cuando hay ítems físicos. Solo agrega seguimiento fiscal; no vuelve a contabilizar/despachar. Se corrigió además un desfase temporal detectado por regresión: el timestamp creado de la venta se establece explícitamente y ese mismo valor guía la fecha de valorización; antes el reloj de BD y el de aplicación podían producir ingreso y COGS en días distintos.

Notas, documento soporte, nómina y ajustes comparten identidad/cola/evidencia en simulación, pero sus efectos se mantienen `restricted`: aun con aceptación simulada pasan a revisión manual y no se declaran completados. Notas fiscales, devoluciones complejas, factura solicitada por comprador POS, contingencia, retenciones/anticipos/pagos parciales y tratamientos no definidos siguen bloqueados. FIN002 valorización y cierre anual no reciben aprobación automática.

## Cupos y costos COM002

Se adoptan directamente `commercial_resource_accounts`, `commercial_usage` y `commercial_usage_events` para los siete tipos. No hay ledger duplicado. Reserva en preparación, sent antes de dispatch, accepted/rejected consumen una vez. Unknown conserva la reserva. Solo se libera antes de enviar; rechazo no se presume gratuito. Anulación posterior a envío no libera ni recicla cupo automáticamente: requiere política contractual y flujo fiscal pendiente.

Para Nova se conserva el límite anual histórico finito; se adopta el uso anterior y se distinguen borradores FE001 para evitar doble conteo. El guard SUB001 mantiene producto/suscripción vigente y límites para escritores antiguos; solo las facturas con marca propia adoptan su consumo en el nuevo ledger. ERP/POS requieren cuenta explícitamente revisada; no se activaron cupos candidatos, paquetes, precios, financiación ni créditos adicionales. Ninguno de los16 planes o4 paquetes fue modificado.

`cost_minor` admite NULL únicamente para tipos fiscales; NULL nunca se presenta como costo cero. `spent_minor` suma el subtotal conocido y las métricas muestran separadamente las operaciones de costo desconocido, no rentabilidad real. La contabilización de costos fiscales definitivos y su política deben validarse con FE002/COM. No se alteran contratos históricos.

## Seguridad, evidencias e interfaces

Autorización vigente SEC003/4 reutilizada en preparación, envío y recuperación. Los lectores HTTP pasan por authenticate y los datos se filtran por tenant; relaciones compuestas/guardas rechazan fuentes ajenas. Contador multiempresa conserva sus accesos legítimos y requiere permisos DIAN y contables para recuperar; no se confía en tenant recibido de un webhook. Si el actor original pierde permisos antes del envío, se detiene; su identidad no se reescribe para eludir esa decisión. La reasignación formal de operador permanece pendiente.

Snapshots y evidencias AES256GCM con llave existente; hash SHA256, append-only, metadatos sin contenido secreto. Descarga con ownership, no-store, attachment y nosniff; XML se entrega como texto seguro, no URL pública. Tamaño de evidencia limitado a1MiB. Rotación/backup de llave, retención documental y almacenamiento de evidencias reales deben definirse; la base cifrada sin llave recuperable no basta para restaurar. No se publicaron ni usaron secretos reales.

ERP y POS tienen seguimiento con estados comprensibles, indicadores inequívocos de simulación, consulta GET sin reenvío e historial. ERP permite solicitar recuperación con razón y clave persistente por intención. Se probó pérdida de respuesta y recarga conservando la misma clave. El detalle/listado de factura marcan la simulación; PDF heredado también. Se bloquea correo y WhatsApp de facturas simuladas. Panel fundador agrega estados, intentos, antigüedad y costos desconocidos; no publica compradores ni tasas o latencias inventadas. No hay capacidad de carga medida.

## Esquema, migraciones y compatibilidad

Installer transaccional aditivo `packages/db/src/fiscal-integrity.ts`, invocado después de FIN002 y antes del chequeo de drift. Crea settings, scopes, drafts, draft_origins, documents, stock_holds, jobs, events, evidence, effects, simulated_remote y transitions, sus índices/guardas/FK. No habilita settings reales ni convierte documentos históricos. Se amplía el CHECK comercial para released y se permite NULL fiscal con CHECK específico; no se eliminan controles para pasar pruebas. `estado_dian=simulado` es un valor técnico explícito en el tipo TS sobre varchar existente.

Migración repetida dos veces sobre datos de pruebas y dos veces sobre una BD histórica sintética separada: huellas de12 tablas y2 asientos versión0 conservadas, sin promoción/reparación histórica. No se ejecutó un push de esquema contra históricos ni producción. El reset de esquema se limita al runner efímero existente validado por IP y nombre de base. Fuentes comerciales protegidas y lockfile idénticos a FIN002. Planificar staging autorizado, respaldo y tiempo de bloqueo DDL antes de un despliegue; no hay mediciones productivas de esa operación.

## Pruebas, limitaciones y decisiones

926 pruebas finales: 531 unitarias y395 PostgreSQL. Typechecks API/ERP/POS/migraciones, builds ERP/POS, instalación congelada, migraciones repetidas e históricos aprobados en logs. Suite fiscal: transiciones, duplicados, numeración concurrente, rangos/vigencia/cambio de resolución, aislamiento, contenido inmutable, cupos, stocks reservados, dos workers, lease expirado, HTTP exitoso sin aceptación, rechazo, timeout, consulta segura/desconocida, muerte real del proceso, rollback contable/inventario, evidencia pendiente, límites de reintento, recuperación manual idempotente, POS sin doble efecto, notas/soporte/nómina restringidos y regresión de permisos/pagos/suscripciones/catálogo.

Navegador Chromium móvil sobre builds reales con API interceptada: seguimiento ERP, recuperación con respuesta perdida/recarga, panel fundador y POS; pruebas de navegación no equivalen a sandbox fiscal. Regresión landing/catálogo18 comprobaciones, sin contratación ni tráfico externo permitido. Matriz móvil se comprueba separadamente. Se registra la advertencia heredada Vitest sobre mock no top-level en plemsi-multi-tenant; no se debilitó esa prueba. Fallos iniciales y correcciones se conservan en logs: disponibilidad reservada cambió un mensaje heredado (se acotó al caso con reservas); relojes POS diferentes corregidos; fixture nota débito requería borrador explícito; doble conteo de borradores corregido con adopción explícita del ledger. No se retiraron pruebas.

Limitaciones: sin conexión a sandbox/prod, sin contratos externos vigentes, sin infraestructura/CI remotos verificados ni ensayo de carga/memoria/p95, sin prueba DIAN/NIIF/retención legal. No se usa IA externa ni se modificó financialSnapshot. La cola recuperable requiere ejecución operativa posterior, supervisión y alerta; código local durable no demuestra operación productiva.

**GO técnico local condicionado** para revisión e integración controlada posterior del núcleo y simulador; no es cierre integral de todos los flujos. **NO-GO fiscal**, **NO-GO comercial fiscal** y **NO-GO productivo**. Mantener FE001_FISCAL_LOCAL_RECOVERY_REQUIRED en rutas que no tienen reemplazo equivalente validado. No se retira ningún bloqueo global para permitir emitir.

## Requisitos prioritarios para FE002 y NOM001

FE002: obtener contratos oficiales/versiones; demostrar aceptación/rechazo y consulta por identidad estable sin reenvío, idempotencia, firmas/webhooks y evidencia; habilitación y resolución por tipo/empresa; validar XML/PDF/QR e identificadores; contratos de cupos/costos incluido rechazo; seguridad/rotación/retención; integrar adaptador real con pruebas de sandbox autorizadas, alertas y despliegue de worker sin duplicaciones. Validar contingencia POS y transformación a factura, notas y efectos originales. No basta con activar un flag del simulador.

NOM001: cálculo/validación especializados, período y empleado, secuencia autorizada, lotes y resultados por detalle, efectos locales aprobados, CUNE/ajustes, evidencias y consumo, comunicación de errores, integración con contratos FE002. Compartir el outbox no termina nómina.

Antes de producción: aprobar políticas FIN002, conciliar costos y datos históricos en staging autorizado, revisar condiciones tributarias, integrar formularios seguros de preparación y notas, validar infraestructura INT002, ejecutar CI remoto y pruebas de carga con escenarios medidos, monitoreo/backup/restore con llave, y aprobación especializada. No se inventan plazos legales, costos ni capacidades de proveedor.

## Referencias exactas e inventarios

- **Factura Nova**: `apps/api/src/services/fiscal/invoice-draft.ts:25`. FE002, habilitación, altas comerciales y validación tributaria.
- **Factura Órbita servicios**: `apps/api/src/services/fiscal/effects.ts:5`. FE002, cuentas, impuestos y políticas aprobadas.
- **Factura Órbita inventario**: `apps/api/src/services/fiscal/prepare.ts:73`. Valorización FIN002 pendiente de aprobación; FE002.
- **Satélite equivalente POS**: `apps/api/src/services/fiscal/effects.ts:29`. Contrato equivalente, contingencia y notas FE002.
- **POS solicitud factura comprador**: `apps/api/src/services/fiscal/prepare.ts:62`. Definir conversión sin doble ingreso, impuestos y contrato FE002.
- **Nota crédito**: `apps/api/src/services/fiscal/prepare.ts:54`. Política fiscal/contable, devoluciones acumuladas y contrato FE002.
- **Nota débito**: `apps/api/src/services/fiscal/prepare.ts:152`. Aplicación funcional y política de notas; default heredado permanece inventariado.
- **Documento soporte**: `apps/api/src/routes/documentos-soporte.ts:9`. Migrar módulo comercial al motor; contrato/tipos tributarios no validados.
- **Nómina individual**: `apps/api/src/services/fiscal/prepare.ts:159`. NOM001 cálculo, validación, efectos y FE002.
- **Ajuste nómina**: `apps/api/src/services/fiscal/prepare.ts:40`. NOM001 y contrato de notas por empleado.
- **Outbox PostgreSQL**: `apps/api/src/services/fiscal/worker.ts:36`. Despliegue de trabajador y SLA pendientes; no cron productivo nuevo.
- **Lease y recuperación**: `apps/api/src/services/fiscal/worker.ts:48`. No garantizar exactamente una recepción externa sin contrato proveedor.
- **Idempotencia**: `packages/db/src/fiscal-integrity.ts:40`. Importación de documentos históricos bloqueada; revisión necesaria.
- **Confirmación normalizada**: `apps/api/src/services/fiscal/contracts.ts:69`. Mapeo de identificadores por tipo es candidato; validar contrato real.
- **Numeración y resoluciones**: `apps/api/src/services/fiscal/numbering.ts:23`. Aprobación del siguiente inicial; huecos, rangos por tipo y normativa desconocidos.
- **Cupos COM002**: `apps/api/src/services/fiscal/quota.ts:6`. No se activan candidatos mensuales ni adicionales; costos desconocidos NULL.
- **Cupos anuales Nova**: `apps/api/src/services/fiscal/prepare.ts:93`. Reconciliar uso inicial y período en staging autorizado.
- **Evidencias y XML**: `apps/api/src/services/fiscal/queries.ts:24`. Custodia, retención, rotación/backup de llaves y XML firmado real FE002.
- **PDF**: `apps/api/src/routes/fiscal.ts:113`. Validación de representación gráfica fiscal y QR reales FE002.
- **Webhooks**: `apps/api/src/services/fiscal/worker.ts:317`. No es firma Plemsi; validar autenticidad, replay, identidad y retención.
- **Credenciales multiempresa**: `apps/api/src/services/get-plemsi-credentials.ts:13`. FE002 pruebas sandbox y rotación; no se usaron secretos reales.
- **Autorización**: `apps/api/src/services/fiscal/authority.ts:7`. Revocación antes del envío bloquea; reasignación de actor requiere diseño, no mutar auditoría.
- **Consulta y UI ERP/POS**: `apps/web/src/pages/Fiscal.tsx:3`. Preparación gráfica completa de formularios y recuperación de notas sigue parcial.
- **Panel fundador**: `apps/api/src/services/fiscal/queries.ts:96`. No hay métricas de producción ni medición de capacidad.
- **Plemsi**: `apps/api/src/services/fiscal/providers.ts:9`. Send, lookup, idempotencia, evidencia y firma no verificados externamente.
- **Adaptadores Aliaddo/MATIAS/stub heredados**: `apps/api/src/services/dian/index.ts:65`. No seleccionables como proveedor productivo validado; revisión FE002.
- **Compatibilidad FIN001/2**: `apps/api/src/services/fiscal/effects.ts:6`. No se aprueba costo ni cierre anual; ajustes complejos permanecen bloqueados.
- **Rutas heredadas**: `apps/api/src/middleware/fiscal-runtime.ts:5`. Excepción conserva suites antiguas; no habilita despliegue ni proveedor real.
- **Distribución simulada**: `apps/api/src/routes/facturas.ts:22`. Proveedor correo real no fue llamado.
- **Cron consumo anterior**: `apps/api/src/jobs/reset-consumo-dian.ts:9`. Revisar automatización heredada en FE002/operación antes de producción.

Consultar `archivos-modificados.json`, `resultados-pruebas.json`, `validation-final.json`, `historical-compatibility.json`, `compatibilidad-fuentes.json`, `DELIVERY.json`, `MANIFEST-SHA256.json`, bundle y ZIP. Estos identifican resultados reales y la verificación independiente. El ZIP incluye los nueve bundles previos sin alterarlos.


## Rendimiento y operación pendiente

La preparación serializa por empresa la reserva conjunta de cupo y numeración; no se afirma que sea suficiente para un volumen determinado. Los índices tenant/state, ready, expired y reservas held evitan barridos globales en las operaciones habituales. Las consultas de consola están acotadas (hasta100 documentos y100 eventos por detalle); los agregados de fundador necesitan seguimiento con volumen real. Las pruebas de dos trabajadores, stock concurrente y numeración validan corrección, no throughput. No se midieron carga, p95, memoria ni capacidad de50–10.000 empresas. Deben medirse duración de transacciones y conflictos de locks, antigüedad de cola, agotamiento de intentos, costo de cifrado/evidencias y capacidad del pool antes de operar. Lease120s y lote20 son parámetros locales de implementación, no un SLA validado.

La matriz de flujos y efectos, el inventario ampliado de llamadas, requisitos pendientes y fuentes consultadas acompañan la entrega. El informe AUD-001 original no está disponible como entrega independiente; se consultó la auditoría maestra disponible y las evidencias transmitidas por FIN001/2. Esa limitación no se sustituye por afirmaciones sobre contratos externos.

Las mutaciones nuevas del router fiscal exigen Idempotency-Key válida incluso para empresas con excepción heredada FIN002. Recuperación y cancelación también la exigen en el servicio; esa excepción no se propaga a operaciones nuevas. La prueba HTTP verifica explícitamente la respuesta428 sin clave bajo compatibilidad heredada.
