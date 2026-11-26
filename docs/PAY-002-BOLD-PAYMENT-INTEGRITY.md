# PAY-002 — Activación transaccional y recuperación de pagos Bold

Fecha: 26 de noviembre de 2026. Repositorio: `AndresDiaz02/doravia`.
Base verificada: `fix/sec-005-dependency-maintenance`, `bd9627b4ba01ebc47fd41bfe9cb6db4a9750bd92`.
Rama local: `fix/pay-002-bold-payment-integrity`. SHA final y hashes del bundle en el manifiesto externo al commit.

## Resultado ejecutivo y decisión

**GO para revisión técnica del cambio local. NO-GO para cobros y activación comerciales reales.** La recuperación transaccional está implementada y validada con PostgreSQL y Bold simulado, pero falta validar el canal real completo que acredita moneda/importe/referencia/comercio. Los casos comerciales ambiguos y el histórico quedan restringidos. No se declara que todos los criterios estén acreditados para producción por tener las pruebas locales aprobadas.

El voucher oficial documenta referencia, total y estado, pero su ejemplo no aporta moneda. El adaptador no inventa una moneda ni acepta un campo no documentado para acreditar ese dato. El parser de eventos firmados conoce el contrato público y se prueba con secretos sintéticos, pero **no está conectado al endpoint HTTP**. El webhook responde 503 en todos los entornos. Las nuevas compras responden 503 con `NODE_ENV=production` y cuando faltan llaves configuradas. No se ha habilitado ninguna vía de cobro productiva ni modificado configuración externa.

Se conservaron las 347 unitarias y 111 PostgreSQL anteriores, con 29 archivos de prueba idénticos. Totales nuevos: **353 unitarias y 143 PostgreSQL**, incluyendo 6 unitarias y 32 PostgreSQL añadidas. Sin push, PR, merge, despliegue, bases productivas, cobros reales o credenciales reales de Bold. No se integró PR #1.

## Diagnóstico del flujo anterior

Evidencia estática del SHA base: `apps/api/src/routes/bold.ts`, conservado íntegro en `baseline-bold-route.ts.txt`.

- `/intent` obtenía el importe desde el plan en DB y generaba la firma del botón; la referencia autenticada dependía de un timestamp. El ciclo no se persistía explícitamente en esa ruta, mientras el flujo público sí lo guardaba.
- El status autenticado guardaba `estado=APPROVED` antes de ejecutar `activarPlan`. Esa función realizaba varias escrituras y llamaba al servicio de producto usando el cliente global. Una caída después del primer UPDATE dejaba el pago aprobado sin una aplicación local completa. La siguiente consulta solo activaba cuando el estado anterior no era APPROVED.
- Dos consultas concurrentes podían leer el mismo estado pendiente y ejecutar dos renovaciones. La comisión se generaba en fire-and-forget fuera de la operación de activación, sin clave de pago única.
- El status público actualizaba el estado sin activar. Una consulta pública a una referencia asociada a una empresa podía adelantar APPROVED y hacer que la ruta autenticada omitiera posteriormente la activación.
- La activación confiaba en el estado remoto; no vinculaba todos los campos monetarios al intento registrado. El webhook productivo estaba bloqueado, pero el handler de desarrollo aceptaba un body sin validación y escribía directamente el estado.
- PR #4 ya protegía el registro con secreto aleatorio, hash, email ligado, caducidad y consumo transaccional único. Creaba empresa/usuario, pero no incluía toda la activación por producto en esa misma transacción.
- `ResultadoPago.tsx` aceptaba `status=approved` de la URL y anunciaba activación sin consultar al servidor. También equiparaba APPROVED a plan activado.

Estos hallazgos se fundamentan en el orden de las instrucciones del código anterior. No se ejecutó el flujo antiguo contra Bold ni producción. Las pruebas nuevas inyectan interrupciones/fallos sintéticos para demostrar las garantías del flujo corregido.

## Arquitectura implementada

```mermaid
flowchart LR
  I[Compra registrada y snapshot] --> C[Consulta al proveedor fuera de transacción]
  C --> V[Validación de referencia, importe, moneda y compra]
  V --> B[BLOCKED o LEGACY_REVIEW]
  V --> P[Confirmación persistida]
  P --> R[READY o RETRY con lease]
  P --> U[AWAITING_REGISTRATION y prueba PR4]
  R --> T[Transacción local única]
  U --> T
  T --> A[Suscripción, vigencia, comisión, APPLIED e historial]
  T --> F[Rollback de efectos; intento fallido persistido]
  F --> R
```

La frontera de confirmación se confirma en DB antes de intentar los efectos locales. Si el proceso termina entre ambas fases, READY permanece en la cola. La segunda transacción bloquea primero el pago y después la empresa; todas las referencias para esa empresa se serializan. La renovación, suscripción, addons/pool correspondiente, comisión y resultado APPLIED se confirman juntos. Ninguna llamada HTTP al proveedor ocurre dentro de estas transacciones.

El servicio de producto acepta un ejecutor transaccional opcional; sus demás consumidores conservan el cliente y comportamiento por defecto. El camino ERP de pago utiliza la misma ventana calculada para empresa y suscripción de producto, evitando que ambas reflejen horizontes distintos para el mismo pago. No se alteraron precios ni la fórmula monetaria de `lib/bold-monto.ts`.

Para una empresa nueva, el consumo del secreto, la empresa, el administrador, la asociación del pago y la activación del producto quedan en una sola transacción. El pago inicial no añade un segundo año ni una comisión de renovación. La entrega de sesión y el email de bienvenida siguen después del commit. Si se pierde esa respuesta, el comprador puede iniciar sesión con la contraseña elegida; la referencia nunca emite credenciales por sí sola.

Archivos principales: `services/bold-payment-integrity.service.ts:16`, `:34`, `:54`, `:100`, `:166`, `:179`, `:233`; `routes/auth.ts:187`; `services/product-subscription.service.ts:34`.

## Estados y trazabilidad

Se mantiene `bold_payments.estado` como estado del proveedor, separado de `application_state`.

| Estado local | Significado y siguiente paso |
|---|---|
| PENDING | No hay aprobación completa validada. PROCESSING/PENDING/NO_TRANSACTION_FOUND no activan nada. Rechazos se conservan sin efectos; el polling automático se limita a estados remotos pendientes. |
| READY | Confirmación monetaria completa y compra válidas, empresa ya asociada. Elegible para aplicación local. |
| AWAITING_REGISTRATION | Pago validado sin empresa. Solo puede completarse con la prueba PR #4 del comprador. El worker no inventa identidades ni contraseñas. |
| RETRY | Error transaccional recuperable. Aprobación conservada, efectos revertidos, reintento con backoff y sin límite terminal que descarte el pago. |
| APPLIED | Resultado local confirmado. Repeticiones devuelven el estado existente y no aplican efectos otra vez. |
| BLOCKED | Diferencia de referencia/importe/moneda/producto, evidencia incompleta o regla comercial sin resolver. No hay activación automática. Conserva la evidencia para revisión. |
| LEGACY_REVIEW | Pago previo a PAY-002. APPROVED antiguo no permite conocer qué efectos locales se aplicaron. No se vuelve a ejecutar automáticamente. |

`bold_payment_events` recibe eventos de compra creada, observaciones, inicio de aplicación, recuperación de lease, fallo, resultado aplicado e intentos de registro. Se guardan estados, número de intento, código y resultado; no cuerpos de proveedor con datos de tarjeta ni secretos del comprador. La aplicación solo añade eventos; no existe un endpoint de edición o eliminación de esta bitácora. La política de retención y los privilegios operativos de DB deben revisarse antes de producción.

`purchase_snapshot` conserva plan UUID/slug, producto, ciclo, importe, moneda y condiciones de features/cupo. Cambios en precio o condiciones posteriores no se aplican silenciosamente a una compra anterior: requieren revisión. La confirmación completa se guarda por separado, y su evidencia, vínculo de empresa y resultado aplicado quedan protegidos por trigger contra reescrituras incompatibles. `bold_response` nuevo se limita a campos permitidos; no se imprimen respuestas completas de error del proveedor.

## Correspondencia e idempotencia

- Importe comparado como unidades monetarias mínimas enteras mediante BigInt, sin tolerancias por redondeo flotante. El total de la respuesta debe corresponder exactamente al monto registrado.
- Se exige COP y evidencia de moneda; no se infiere por referencia, total, callback ni plan. La referencia debe coincidir y el identificador de transacción debe estar presente.
- Producto y plan se derivan de la compra inmutable y del catálogo verificado. No se toma el producto, empresa o importe enviados por el cliente para autorizar efectos.
- `SELECT ... FOR UPDATE` por pago, estado APPLIED y lease con token impiden repetición del mismo pago. El bloqueo de empresa serializa pagos distintos legítimos sin perder renovaciones.
- Una transacción Bold no puede vincularse a dos pagos mediante el índice único parcial de transaction_id. Una comisión no puede repetirse para bold_payment_id y su FK compuesta exige la misma empresa.
- El consumo del secreto mantiene email/hash, caducidad, pago aprobado, plan/monto/moneda, empresa nula y uso previo nulo como predicados atómicos. La expiración se comprueba con reloj PostgreSQL al consumir. Los errores del registro no devuelven SQL ni hashes.
- Un cambio posterior del estado remoto no vuelve a aplicar ni revierte automáticamente un pago ya aplicado. Se conserva como anomalía; anulaciones/reembolsos necesitan una regla separada.

## Reconciliación y recuperación

`jobs/bold-payment-reconciliation.ts` se registra al iniciar la API y ejecuta cada minuto `reconcileBoldPayments`. No requiere nuevas dependencias o infraestructura. Cada réplica puede programarlo: la autoridad es PostgreSQL, no el booleano local que evita solapamientos del mismo proceso.

El lote por defecto es 25 y el máximo es 100. READY/RETRY elegibles tienen prioridad. Se reclama la fila con `FOR UPDATE SKIP LOCKED`, token UUID y lease de tres minutos; el intento iniciado se confirma antes de aplicar. Un proceso interrumpido deja un lease que puede recuperarse al expirar. Un ejecutor antiguo no puede borrar el lease de otro token. El resultado APPLIED y la liberación del lease se confirman con los efectos locales.

El polling externo adicional está **apagado por defecto** y solo se solicita con `BOLD_PAYMENT_POLLING_ENABLED=true`. No se modificó esa variable en ningún proveedor. Cuando se usa, reclama una referencia inmediatamente antes de su consulta, evitando expirar un lote entero mientras espera llamadas anteriores. El HTTP mantiene el timeout existente de 15 s y queda fuera de transacción. Los timeouts quedan registrados y programan nueva consulta.

Las aplicaciones locales tienen lock timeout de 5 s y statement timeout de 30 s por sentencia; no es un límite total de duración de transacción. Un fallo revierte todos los efectos y persiste RETRY/código en otra transacción. El backoff crece hasta 15 minutos. Si la DB está caída y tampoco puede guardar el fallo, permanece el lease anterior y la cola se recupera cuando vuelva DB y expire el lease.

Consultas de diagnóstico, de solo lectura y sin secretos:

```sql
SELECT application_state, count(*) FROM bold_payments GROUP BY application_state;
SELECT id, estado, application_state, attempt_count, last_error_code, next_attempt_at,
       lease_until, confirmed_at, applied_at
FROM bold_payments WHERE application_state IN ('READY','RETRY','BLOCKED','LEGACY_REVIEW');
SELECT kind, provider_state, application_state, attempt, code, created_at
FROM bold_payment_events WHERE payment_id = '<id-del-pago>' ORDER BY created_at, id;
```

No se debe forzar APPLIED, borrar eventos, ampliar vigencias a mano, alterar transacciones Bold o quitar constraints para resolver casos bloqueados. El histórico necesita un procedimiento autorizado de acreditación/importación que distinga efectos ya aplicados; PAY-002 no ofrece una puerta pública para reescribir su snapshot.

## Contratos Bold revisados y habilitación pendiente

Fuentes públicas oficiales revisadas el 26/11/2026, sin entrar al panel del comercio ni usar llaves:

- https://developers.bold.co/pagos-en-linea/boton-de-pagos/consulta-de-transacciones
- https://developers.bold.co/webhook

El endpoint existente `GET /v2/payment-voucher/<referencia>` y la autenticación x-api-key coinciden con la documentación del botón. Se escapa la referencia en la URL. La consulta no se declara válida para enlaces de pago. La documentación advierte de visibilidad diferida y de una ventana de consulta de 24 horas; por ello no se promete recuperar una confirmación nunca persistida si DB/proveedor permanecen indisponibles más allá de esa ventana. Debe existir un canal autenticado duradero y un procedimiento de conciliación con evidencia del comercio.

El contrato público del evento aporta moneda/total, payment_id, merchant_id y metadata.reference. La verificación documentada utiliza HMAC-SHA256 hexadecimal sobre Base64 del cuerpo crudo, comparado con x-bold-signature. `lib/bold-signed-observation.ts` implementa ese verificador aislado, exige el comercio esperado y soporta SALE_APPROVED/SALE_REJECTED; se prueba con claves y bytes sintéticos. No se inventaron variantes de endpoints o firmas.

El helper anterior de `services/pagos/providers/bold.ts` firma bytes sin la conversión Base64. Sus pruebas existentes no validan el contrato oficial. Pertenece al flujo genérico de pagos de clientes/cotizaciones, no a la ruta de suscripción corregida: no se modificó ni se usa como fuente de confirmación de PAY-002. Su revisión sigue siendo un bloqueo de seguridad independiente.

Antes de conectar el parser al HTTP/habilitar compras reales se requiere: fixture auténtica del comercio debidamente redactada; validar llave y rotación, merchant_id y selección del producto de integración; captura de bytes crudos antes del parser JSON; comprobación de firmas correctas/alteradas; semántica de total, moneda y propinas; duplicados y orden de eventos; políticas oficiales de reintentos/fallback; persistencia antes de ACK y procedimiento de reconciliación. No basta poner una bandera en true ni simular un HMAC para acreditar una integración real.

## Esquema y compatibilidad

`packages/db/src/bold-payment-integrity.ts` es un instalador incremental aditivo, ejecutado desde `migrate.ts` antes de comprobar drift. Añade columnas de control/evidencia/lease a bold_payments, bold_payment_events e índices de cola/historia. Añade bold_payment_id nullable en comisiones_contador, unicidad por pago y FK de empresa/pago. No borra ni renombra datos de negocio.

El bloque PAY-002 es atómico, con advisory lock de migración, lock timeout de 5 s y statement timeout de 60 s por sentencia. No convierte todo el migrador histórico en una única transacción. Las FK/CHECK nuevas quedan validadas. Un identificador Bold duplicado aborta la instalación: no se adivina cuál fila es correcta.

Cuando application_state no existía, los pagos previos reciben LEGACY_REVIEW. Después, el default para nuevas compras es PENDING. No se deduce APPLIED por fechas ni se atribuyen comisiones históricas sin evidencia. Los triggers impiden modificar compra/propiedad/evidencia aplicada; los registros anteriores siguen necesitando un procedimiento controlado para acreditar su snapshot antes de cualquier reanudación. Esa intervención no se ejecutó sobre datos reales.

Prueba desde SEC-005: esquema antiguo construido en otra base QA; dos aprobaciones con un transaction_id intencionadamente duplicado. La migración falló con exit 1, retuvo ambas filas y revirtió su bloque. Se corrigió solo la fixture sintética, volvió a ejecutarse, quedaron ambas en LEGACY_REVIEW y la reconciliación no extendió su vigencia. La repetición conservó hash de datos. Evidencia: `legacy-migration.json`, `legacy-duplicate-rejected.log`, `legacy-valid.log`, `legacy-repeat.log`. No demuestra que los datos reales estén limpios.

## Dependencias con SUB-001

| Caso | Tratamiento actual y dependencia |
|---|---|
| Pago anual ERP del mismo plan | Se conserva la extensión preexistente desde max(hoy, fin actual), una vez por pago. La suscripción de producto refleja esa ventana. |
| Registro inicial anual | Un año y activación del producto, sin segundo año ni comisión de renovación. Se conserva la política previa de no generar esa comisión en este registro. |
| Producto independiente nuevo o ya vencido | Se conservan los efectos existentes de POS/facturación/nómina y su período anual. |
| Renovación anticipada de producto independiente activo | BLOCKED: SUB-001 debe definir desde qué fecha, acumulación y cupos. No se acorta ni extiende vigencia por suposición. |
| Cambio de plan ERP activo | BLOCKED salvo el camino de trial ya distinguido por el modelo. SUB-001 debe definir upgrade/downgrade y prorrateo. Se conserva el cómputo ERP previo al salir del trial; requiere confirmación comercial. |
| Mensual/cuotas | No se crean compras nuevas con esos ciclos mientras la aplicación anterior pretendía dar un año indistintamente. El resolver y todos los precios permanecen sin cambios; la política de vigencia/cobro debe resolverla SUB-001. |
| Comisión | Se conserva 15% anual/tipo renovación para la ruta ERP existente, con una sola membresía contador activa elegible. Varias afiliaciones activas bloquean atribución; SUB-001 debe definir prioridad, categoría inicial/renovación y reglas plurianuales. |
| Empresa suspendida/inactiva | Un pago no reactiva por sí solo una empresa inactiva. SUB-001 debe distinguir suspensión manual de vencimiento y definir quién puede levantarla; se conserva el pago en BLOCKED. |
| Secreto de registro expirado/perdido | No se relaja PR #4 ni se cobra de nuevo. Falta el procedimiento autenticado de recuperación de identidad/credencial; la evidencia del pago se conserva. No se puede prometer autorregistro automático en ese caso. |
| Pagos y comisiones históricos | Conciliación autorizada con evidencia antes de importar/activar. El estado APPROVED antiguo no es suficiente. |
| Anulación/reembolso | No hay reversión automática de vigencia/comisión; necesita política y eventos verificados. |

Estos bloqueos son restricciones explícitas, no nuevos precios ni una implementación encubierta de PR #1 o SUB-001.

## Pruebas y validación

Entorno: Node **22.23.5**, pnpm **11.13.1**, PostgreSQL **16**, base exclusiva `doravia_test_pay002` y otra base legacy en loopback. No se usaron parámetros que permitieran alcanzar una DB remota. La instalación y validación final se ejecutaron en una copia limpia `/tmp/pay002-repro`.

| Validación | Resultado |
|---|---|
| Frozen-lockfile offline desde copia sin node_modules | PASS; hash del lockfile idéntico y sin dependencias añadidas |
| Typecheck API / ERP / POS | PASS / PASS / PASS |
| Typecheck explícito del nuevo instalador DB | PASS |
| Unitarias | 353/353, 25 archivos: 347 anteriores + 6 nuevas |
| PostgreSQL combinado desde bootstrap limpio | 143/143, 6 archivos: 111 anteriores + 32 nuevas |
| Builds ERP / POS | PASS / PASS |
| Migraciones repetidas | Dos ejecuciones finales adicionales, exit 0 |
| Migración desde SEC-005 con colisión histórica sintética | Rechazo seguro, rollback y conservación; posterior instalación válida sin replay |
| Landing | 6 scripts inline compilados y 7 páginas Chromium con HTTP 200, sin errores de página/recursos locales; red externa bloqueada |
| Pantallas de pago en Chromium | 5 escenarios: URL falsificada no activa; APPLIED correcto; registro bloqueado; secreto ausente sin recomendar otro pago; formulario solo con estado apto. Todas las API simuladas, sin reenvío al origen productivo compilado. |
| Preservación | 29 pruebas anteriores byte a byte; auth.service/middleware SEC-003, factura/inventario y guardas SEC-004, resolver de precios, dependencias, lockfile y workflows intactos |

La suite nueva `bold-payment-integrity.integration.test.ts` acredita: aprobación/activación; estados pendientes y rechazados; ocho confirmaciones concurrentes; pagos diferentes para la misma empresa; interrupción entre persistir y aplicar; recuperación y reconciliación repetida; lease vivo/expirado; importe/moneda/referencia incorrectos; contrato voucher insuficiente; transaction_id repetido; conflicto de estado posterior; timeout; referencia inexistente sin consultar al proveedor; JWT revocado, empresa suspendida y acceso cruzado; tenant/importe del checkout impuestos por servidor; rollback de comisión/vigencia/suscripción; registro concurrente y secreto correcto/incorrecto/expirado; rollback del consumo y empresa cuando falla activación; productos independientes; snapshot mutado/catálogo cambiado; checkout productivo bloqueado; solicitud al proveedor sin lock de pago; afiliación contable ambigua; FK y unicidad financieras.

Las confirmaciones positivas del proveedor simulado se construyen con estructura de evento oficial y HMAC/Base64 usando secretos sintéticos; pasan por el parser aislado antes de aplicar. Para los estados pendientes se usa la observación simulada equivalente. Los triggers de fallo de pruebas se crean únicamente para fixtures y luego se retiran; no se deshabilitaron las guardas reales. Los errores financieros se inyectaron sin producir efectos fuera de PostgreSQL QA.

La advertencia existente de Vitest sobre un vi.mock anidado sigue sin modificar su prueba y no hace fallar la suite. No se ejecutó CI remoto, prueba con credenciales reales, validación del panel Bold, dump de staging ni carga de rendimiento. No se afirma capacidad/SLA por estos resultados.

## Riesgos pendientes y criterios de salida

**P0 antes de cobros reales:** canal de confirmación monetaria validado y conectado de forma segura; fixtures oficiales del comercio y captura raw-body; conciliación de histórico y colisiones; política de recuperación de credencial de registro; decisiones SUB-001 sobre los casos restringidos. Verificar también los bloqueos externos de INT-002 y los condicionantes de SEC-004. La guardia de checkout depende de que el entorno productivo se identifique correctamente con NODE_ENV=production; esa configuración externa no se inspeccionó ni modificó.

La garantía demostrada es que una confirmación completa ya persistida en READY/RETRY puede reanudarse sin duplicar efectos, y que diferencias/ambigüedades no activan permisos. No se certifica recuperación automática de aprobaciones históricas inciertas, pagos sin moneda acreditada, secretos expirados o confirmaciones remotas nunca guardadas durante una indisponibilidad prolongada. Esos casos permanecen visibles y bloqueados, con requisitos para resolverlos; no se declaran cumplidos artificialmente los criterios comerciales.

El almacenamiento de eventos necesita monitoreo/retención; las colas necesitan alertas de antigüedad y errores. Los índices/locks deben ensayarse con volumen representativo antes de escalar. La entrega de sesión/email posterior al commit requiere login del comprador si se pierde la respuesta; no se reexpiden credenciales a quien conozca la referencia.

## Archivos y entrega

Nuevos: `apps/api/src/lib/bold-confirmation.ts`, `lib/bold-signed-observation.ts`, `services/bold-payment-integrity.service.ts`, `jobs/bold-payment-reconciliation.ts`, dos pruebas PAY-002, `apps/web/src/lib/bold-payment-status.ts`, `packages/db/src/bold-payment-integrity.ts` y este informe.

Modificados: `apps/api/src/index.ts`, `routes/bold.ts`, `routes/auth.ts`, `services/bold.service.ts`, `services/product-subscription.service.ts`; `apps/web/src/components/PagoBold.tsx`, `pages/ResultadoPago.tsx`, `pages/RegistroPostPago.tsx`; `packages/db/src/migrate.ts`, `schema/bold_payments.ts`, `schema/comisiones_contador.ts`.

Evidencias externas: logs completos, matriz `final-checks.json`, contratos `provider-contract-review.json`, migración legacy, comprobaciones de UI/landing, preservación y manifiesto. Los bundles INT-001, SEC-003, SEC-004 y SEC-005 se conservan con sus hashes originales. El bundle PAY-002 completo se verifica mediante `git bundle verify`, clonación aislada y `git fsck --full`; el manifiesto identifica su SHA y SHA256. No se publica nada como parte de esta entrega.
