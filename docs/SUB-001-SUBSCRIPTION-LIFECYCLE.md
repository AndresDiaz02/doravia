# SUB-001 — Suscripciones, vigencias y permisos por producto

Fecha: 27 de noviembre de 2026. Repositorio: AndresDiaz02/doravia.
Base verificada: `fix/pay-002-bold-payment-integrity`, `a3dd20124372ab159cd54c50271375a4023ba63d`.
Rama local de entrega: `feat/sub-001-subscription-lifecycle`. El SHA final y el SHA256 del bundle se consignan en el manifiesto externo de entrega para evitar autorreferencias del commit.

## 1. Resultado ejecutivo y alcance

Se implementa un ciclo por producto integrado con la transacción de efectos de PAY-002. La autorización consulta membresías y usuarios vigentes mediante SEC-003 y evalúa después la cobertura comercial del producto. Una suscripción vencida no deshabilita la empresa ni los usuarios ni borra registros.

Las reglas propuestas de 7 días de prueba y 3 de gracia son configurables y quedan capturadas al crear la prueba/aplicar un pago. Existen períodos mensuales y anuales internos verificables; los endpoints públicos conservan el bloqueo mensual/cuotas y el bloqueo productivo de checkout/webhook de PAY-002. Implementar períodos internos no certifica la contratación con Bold.

**GO para revisión e integración local posterior**, sujeto a los resultados verificables del manifiesto. **NO-GO para lanzamiento comercial o habilitar cobros productivos**: siguen pendientes contrato Bold, decisiones comerciales, infraestructura INT-002 y revisión de contratos históricos. No se hizo push, PR, merge a main, despliegue, cobro ni conexión a producción.

## 2. Arquitectura y separación de conceptos

| Concepto | Fuente y comportamiento |
|---|---|
| Empresa habilitada administrativamente | `tenants.activo` y `account_status`. No se usan para representar una mora por producto. Una empresa deshabilitada conserva el bloqueo de SEC-003; un pago no la rehabilita automáticamente. |
| Usuario/membresía/rol | SEC-003 sigue siendo autoridad de sesión. Un usuario deshabilitado o una membresía revocada no acceden siquiera a las rutas de recuperación. |
| Suscripción | Fila única `(tenant_id, product)` de `product_subscriptions`, con fechas, ciclo, origen, gracia y razón de suspensión. |
| Permisos de usuario | RBAC existente después de validar sesión y antes de ejecutar el módulo. Un producto contratado no concede un rol. |
| Funcionalidades | Plan del producto vigente y sus `plan_features`; se componen únicamente coberturas utilizables. Se conservan los identificadores `erp`, `pos`, `facturacion`, `nomina` y el código de plan `origen`. |
| Consumo | Usuarios propios activos, bodegas activas, empleados activos, facturas creadas y reservas/uso IA; cupo de documentos de nómina separado. No se suman arbitrariamente cupos de varios planes. |
| Pago | Estado confirmado del proveedor separado del estado de aplicación local de PAY-002. La misma referencia no vuelve a extender fechas ni generar comisiones. |
| Historia | `subscription_transitions`: estado anterior/nuevo, motivo, empresa, suscripción, pago, actor manual y detalles del período aplicado. |

`services/subscription-lifecycle.service.ts:24` resuelve coberturas; `:60` define rutas de recuperación; `:73` asigna productos a operaciones; `:88` crea pruebas; `:96` renueva dentro de la transacción de PAY-002; `:112` reconcilia estados; `:131` aplica restricciones manuales; `:149` adopta contratos históricos.

No se implementó RLS global, caché de autorizaciones ni infraestructura externa adicional. No se añadieron dependencias ni se modificó el lockfile.

## 3. Diagrama de estados y transiciones

```mermaid
stateDiagram-v2
    [*] --> trial: prueba configurada
    trial --> active: pago confirmado y aplicado
    trial --> grace: fin de prueba
    active --> active: renovación idempotente
    active --> grace: fin de vigencia
    grace --> active: pago confirmado y aplicado
    grace --> suspended: fin de gracia
    suspended --> active: pago aplicado / suspensión por vencimiento
    active --> suspended: restricción manual auditada
    trial --> suspended: restricción manual auditada
    suspended --> trial: restauración manual con prueba todavía vigente
    suspended --> grace: restauración manual con gracia todavía vigente
    active --> archived: decisión explícita del fundador
    grace --> archived: decisión explícita del fundador
    suspended --> archived: decisión explícita del fundador
```

`archived` no ejecuta borrado ni fija retención definitiva. Su recuperación automática está bloqueada a la espera de una decisión comercial. El estado histórico `cancelled` se interpreta como archivado para acceso y no puede rehabilitarse mediante suspender/restaurar. Una suspensión manual nunca se levanta por pago ni por cron.

Las fechas son autoridad para acceso aunque un cron no haya corrido: `lib/subscription-policy.ts:14`. Los intervalos son semiabiertos: al llegar exactamente a `ends_at` empieza gracia; al llegar a `ends_at + grace_days` se suspende. Si el proceso estuvo apagado durante toda la gracia, puede registrar una transición directa a suspendido sin inventar ejecuciones intermedias.

## 4. Matriz de permisos por estado y producto

| Estado del producto | Operaciones propias | Otros productos vigentes | Mi plan/sesión | Soporte | Renovación | Exportaciones |
|---|---|---|---|---|---|---|
| trial | Según rol, funciones y cupos | Sí | Sí | Sí | Administrador por canal validado | Según rol |
| active | Según rol, funciones y cupos | Sí | Sí | Sí | Administrador por canal validado | Según rol |
| grace | Según rol, funciones y cupos restantes | Sí | Sí | Sí | Administrador por canal validado | Según rol |
| suspended por vencimiento | No | Sí | Sí | Sí | Administrador; reactiva al aplicar pago | GET explícitos para admin/contador |
| suspended manual | No | Sí, si no hay restricción de empresa | Sí | Sí | El pago queda en revisión; no levanta la restricción | GET explícitos para admin/contador |
| archived/cancelled | No | Sí, según coberturas legítimas | Sí | Sí | Requiere revisión; no se autoactiva | GET explícitos para admin/contador |
| usuario/membresía deshabilitados | No | No para esa sesión | No se elude SEC-003 | Sin excepción de sesión | No | No |

La recuperación usa una lista expresa de rutas/métodos, no una excepción general para contadores o cajeros. Un contador conserva su empresa seleccionada al exportar; un cajero no obtiene exportaciones contables ni control de pagos. Los exports conservan sus filtros de empresa y controles de SEC-004.

En empresas históricas v1 se conserva compatibilidad de autenticación de routers POS/nómina. Sus montajes productivos siguen exigiendo `requireProductoActivo` / `requireNominaActivo` (`index.ts`); una prueba nueva demuestra que esa compatibilidad no permite saltarlos. En v2 la selección del producto se exige también en autenticación. No se habilitó ningún módulo adicional a una empresa histórica sin revisar su cobertura.

## 5. Vigencias y renovación

- Prueba nueva: `SUBSCRIPTION_TRIAL_DAYS=7`; gracia nueva: `SUBSCRIPTION_GRACE_DAYS=3`. Valores inválidos fallan; no cambian retroactivamente fechas de contratos existentes.
- Mensual: un mes de calendario UTC; anual: doce meses de calendario UTC. Se conserva la hora y se ajusta al último día del mes: 31 de enero → 28/29 de febrero; 29 de febrero + un año → 28 de febrero. `subscription-policy.ts:36`.
- Renovación anticipada de cobertura contratada: comienza en `max(ahora, ends_at)` y añade un período. No se pierde el tiempo restante. `subscription-policy.ts:46`.
- Renovación vencida: comienza al aplicar el pago; no se factura retroactivamente la interrupción ni se inventan intereses o prorrateos.
- Primera conversión de prueba: el período pagado comienza al aplicar el pago; no se contabilizan como días comprados los días gratuitos restantes. Cualquier incentivo para acumular esos días requiere aprobación comercial.
- Una anualidad financiada en cuotas no es un contrato mensual. `cuotas` permanece bloqueado; no concede un año por una cuota sin una regla validada.
- La mensualidad exige precio mensual explícito preexistente; no se inventa un precio a partir de la anualidad. La mensualidad de nómina y la comisión mensual de contador siguen bloqueadas si no hay regla aprobada.
- Cambios de plan con prorrateo ambiguo y reactivaciones de empresas deshabilitadas conservan las restricciones de PAY-002.

PAY-002 bloquea la fila de pago y empresa antes de aplicar la suscripción y registra el resultado en la misma transacción. La transición incluye el identificador del pago y las fechas exactas. Una interrupción revierte suscripción/auditoría/cupos/comisión, conservando la confirmación del proveedor. Los fallos técnicos permanecen `RETRY`; solo las restricciones comerciales explícitas se clasifican `BLOCKED`. No hay HTTP dentro de esa transacción.

## 6. Consumo, concurrencia y trabajos recuperables

`packages/db/src/subscription-lifecycle.ts` instala guards PostgreSQL para que una comprobación previa en API no permita exceder límites por carreras. Bloqueo compartido de empresa antes de resolver el producto y advisory lock por empresa/recurso antes de contar e insertar. Se conservan índices tenant/fecha para facturas e IA. Los contadores no se reinician por pagar otra vez dentro del mismo mes/año.

| Recurso | Semántica conservada | Control concurrente |
|---|---|---|
| Usuarios | Usuarios propios activos; membresías externas conservan su tratamiento vigente | Inserción/reactivación bajo guard PostgreSQL |
| Bodegas | Bodegas activas | Inserción/reactivación bajo guard PostgreSQL |
| Empleados | Empleados con estado activo; requiere producto nómina | Inserción/reactivación bajo guard PostgreSQL |
| Facturas | Documentos creados por mes/año calendario UTC, incluidos borradores según guard existente | Inserción en la transacción; ambos topes |
| IA | Reserva antes de HTTP; soporte no consume cupo documental; estados reservado/completado/liberado | Inserción serializada antes del proveedor; fallos inciertos conservan reserva |
| Nómina electrónica | Documentos reservados antes de emisión; no doble reserva del mismo período | Empresa → licencia vigente → período → actualización condicional de pool |

Los recursos compartidos usan el plan vigente prioritario ERP/POS/facturación/nómina según las reglas ya aplicadas en el backend, sin sumar cupos comerciales no aprobados. Debe aprobarse cómo licenciar miembros externos y combinar cupos entre productos antes de ampliar esa política.

Los writes de cuota admiten READ COMMITTED (arquitectura actual) o SERIALIZABLE; REPEATABLE READ se rechaza para evitar conteos con snapshot antiguo. Los errores de SERIALIZABLE requieren reintento de la operación completa; no se ocultan ni se concede cupo por el error.

`jobs/trial-expiry.ts` delega en la reconciliación central cada cinco minutos. Procesa lotes acotados y bloquea empresa/suscripción; ejecuciones repetidas no generan otra transición o aviso para el mismo cambio. La transición y el enqueue son atómicos; si falla el enqueue, el siguiente intento recupera la transición. No cambia `tenants.activo`.

`jobs/nomina-renovacion.ts:6` solo avanza un pool vencido si existe un período anual financiado y aplicado por PAY-002. El pago anticipado no repone cupos inmediatamente. Al llegar a su frontera, el cron aplica una vez el arrastre 2× ya existente y mueve la fecha, incluso con dos workers. No crea una anualidad gratuita por alcanzar una fecha. Los pools sin prueba de pago quedan para revisión.

`jobs/notification-dispatch.ts:12` reclama con token y lease, libera la transacción antes del HTTP, usa una clave estable de idempotencia y actualiza solo si conserva el lease. El ack debe contener identificador de proveedor; una simulación queda `sent_stub` con `sent_at=null`. No configurado o fallo: permanece recuperable, sin afirmar entrega. El enqueue también deduplica la fila in-app.

**Límite de garantía externa:** la unicidad de cola/in-app y de transiciones está probada. La entrega exactamente una vez de correo tras un crash entre aceptación del proveedor y persistencia local depende de la garantía y ventana de idempotencia de Resend. No se certificó ese contrato mediante envío real. Debe validarse la ventana y fijar revisión manual para intentos ambiguos fuera de ella; no se declara una garantía absoluta de ausencia de duplicados externos.

Una reserva IA o nómina con resultado externo incierto se mantiene y exige conciliación/revisión. No se libera ni se reenvía automáticamente una posible emisión fiscal. Esto protege el límite, pero una herramienta de resolución operativa permanece pendiente; no es una certificación nueva de nómina/DIAN.

## 7. PR #1: revisión y reutilización selectiva

Se revisó el diff real de `origin/pr-1`, head `62b3409bb8202242d39bdd1881011262f1e7f6b8`, base original `d76a4940d106ed7821afa310fefbf3389187fd9d`. Evidencia: `pr-1.diff` en la entrega. No se fusionó ni se hizo cherry-pick del PR.

| Componente del PR | Decisión |
|---|---|
| Comparaciones de fechas de `services/subscription.service.ts` | Adaptadas a helpers puros por producto y política configurable 7/3; pruebas nuevas de fronteras y calendario. |
| Transición bajo row lock y auditoría | Reutilizado el patrón, con auditoría por suscripción/pago y orden de locks compatible con PAY-002. |
| Procesamiento acotado / SKIP LOCKED de trabajos | Adaptado para cola con lease y recuperación; no se conserva una transacción durante HTTP. |
| Trial 15 días / gracia 7 días | Descartados; contradicen la propuesta actual. |
| Estado global de tenant para suspensión de un producto | Descartado; bloquearía productos independientes y chocaría con SEC-003. |
| Exención general de contador/cajero | Descartada; la recuperación tiene rutas y métodos explícitos. |
| `sent_stub` con fecha de enviado | Descartado; simulación no equivale a entrega. |
| Reactivar devolviendo sin extensión si ya estaba activo | Descartado; perdería renovaciones anticipadas. |
| Año fijo sin resolver mensualidad/cuotas | Descartado; ciclos diferenciados y financiación restringida. |
| Archivado como política definitiva de retención | No adoptado; se conserva información y se exige decisión comercial. |
| Rutas Bold anteriores y tests con suposiciones antiguas | No copiados; se conserva PAY-002/PR #4 y se añaden regresiones compatibles. |

## 8. Archivos y cambios de esquema

Nuevos: `lib/subscription-policy.ts`, `lib/subscription-errors.ts`, `services/subscription-lifecycle.service.ts`, `services/subscription-metrics.service.ts`, `packages/db/src/subscription-lifecycle.ts`, `components/SubscriptionStatus.tsx` y las dos suites `subscription-policy.test.ts` / `subscription-lifecycle.integration.test.ts`.

Modificados: autenticación y middleware de producto/nómina; guards de plan; rutas auth/mi-plan/fundador/IA/usuarios/bodegas/facturas; servicios PAY-002/productos/correo/notificaciones/IA/nómina; jobs de vencimiento, notificaciones y cupos; `index.ts`; ERP AppLayout/MiPlan/Register/FundadorAdmin; POS App; esquemas de tenants, product_subscriptions, cola, uso IA y período de nómina; migrador y `.env.example`.

El archivo `changed-files.txt` de la entrega enumera las rutas exactas. Los 31 archivos de pruebas preexistentes permanecen byte por byte iguales: `test-preservation.json`.

Migración aditiva y atómica del bloque SUB-001, con advisory lock de instalación y timeouts: añade clasificación de modelo/empresa, ciclo/origen/gracia/importe recurrente/primer pago/motivo, historial de transiciones, FK compuesta empresa/suscripción, índices, leases de cola y reservas. No elimina, renombra ni recorta datos. El migrador aborta si falla SUB-001, no oculta el error en la comprobación posterior de drift.

Históricos quedan en versión 1, origen `legacy`, ciclo `legacy_unknown`, gracia 0 e importe recurrente nulo. No se reinterpreta `activo` ni se extienden fechas automáticamente. Nuevos trials y altas pagadas usan v2. El fundador puede adoptar explícitamente las fechas existentes, con actor y auditoría, sin inventar un pago ni añadir gracia retroactiva. No se infiere MRR de filas históricas solo porque tengan un precio de catálogo.

Se construyó otra base efímera desde el esquema de PAY-002 y se insertó una empresa/suscripción sintéticas. Los hashes de sus campos de negocio fueron idénticos antes de actualizar, después y tras repetir:

- Empresas: `8a8a447cf8045ccbf26f0bd23fd9186c`.
- Suscripciones: `4f3c7e0c39e9b2dc25273f07f9114f33`.

`legacy-seed.json`, `legacy-upgraded.json`, `legacy-repeated.json` prueban esa compatibilidad sintética; no prueban que los datos de producción estén limpios. Despliegue futuro: inventario de versiones/fechas/estados, backup probado y adopción revisada; no ejecutar `db:push --force` sobre producción. Los resets/push del runner se limitaron a bases QA locales desechables verificadas.

## 9. MRR y panel fundador

`services/subscription-metrics.service.ts:4` separa:

- MRR: contratos de origen pago, estado activo, fecha vigente, empresa administrativamente habilitada e importe/ciclo conocidos. Mensual íntegro; anual dividido por doce. Excluye pruebas, gracia, vencidas, suspendidas, archivadas e históricos sin clasificación.
- ARR: MRR × 12, distinto de caja.
- Cobros del mes: ledger Bold con confirmación validada persistida y COP; aplicación local separada, incluidos pendientes de aplicar.
- No se calcula deuda como MRR menos caja: una anualidad cobrada de una vez invalida esa resta.
- MRR nuevo/churn histórico queda nulo y visible como «Sin histórico verificado», en vez de inventarlo desde altas/bajas de empresa. Las transiciones nuevas almacenan términos del pago para una evolución posterior de cohortes.
- El pipeline de retención muestra su valor de catálogo como referencia, explícitamente «no MRR».

Prueba: un pago anual sintético de 1.200 incrementa caja en 1.200 y MRR en 100. Contratos anual 1.200 y mensual 200 suman MRR 300; trial y vencidos no lo aumentan. Estas cifras son fixtures de pruebas, no precios nuevos de Doravia.

ERP muestra cobertura, ciclo, fechas y gracia por producto, recuperación y límites. POS muestra su propia cobertura e impide presentar operaciones al detectar suspensión; no borra turnos ni caché. El backend sigue siendo autoridad aunque la vista tarde hasta 60 segundos en refrescar. Fundador muestra estados, fechas, adopción histórica y suspensión/restauración auditadas.

## 10. Validación reproducible

Entorno aislado `/tmp/sub001-repro`, copiado y comparado contra todos los fuentes locales. Node **22.23.5**, pnpm **11.13.1**, PostgreSQL **16** en loopback. Bases exclusivas `doravia_test_sub001` y `doravia_test_sub001_legacy`. Sin credenciales productivas ni proveedor real.

| Validación | Resultado verificado |
|---|---|
| Instalación offline con frozen-lockfile | 515 paquetes reutilizados; lockfile intacto |
| Typecheck API | Aprobado |
| Typecheck ERP mediante tsc --noEmit | Aprobado |
| Typecheck POS mediante tsc --noEmit | Aprobado |
| Typecheck instalador SUB-001 | Aprobado |
| Unitarias | 396: 353 anteriores + 43 nuevas |
| PostgreSQL | 194: 143 anteriores + 51 nuevas |
| Build ERP / POS | Aprobados |
| Migraciones repetidas en QA | Dos ejecuciones y prueba histórica con hashes conservados |
| Landing estática | 7 páginas en Chromium y scripts inline; no tiene build de paquete |
| Interfaces de suscripción | 5 escenarios Chromium, todas las APIs simuladas y red externa bloqueada |
| Bundle | verify, clonación independiente y fsck --full; resultados en manifiesto externo |

El manifiesto `final-checks.json` y los logs finales contienen los comandos, tiempos y códigos de salida de estas comprobaciones. Los fallos intermedios se conservaron; se corrigieron serialización SQL de fechas, fixtures incompletas, una sintaxis PL/pgSQL, clasificación de errores reintentables y compatibilidad de sesión legacy. No se deshabilitaron pruebas ni se cambiaron expectativas de las suites previas. Se conserva una advertencia previa de Vitest sobre un mock hoisted en `plemsi-multi-tenant.test.ts`.

Cobertura nueva: inicio/fin trial y gracia; calendario mensual/anual; pago repetido y concurrente; renovación anticipada y vencida; independencia ERP/POS/nómina; restricciones manuales; archivado; recuperación autorizada; usuario deshabilitado; contador multiempresa y header de empresa falsificado; FK de auditoría cruzada; límites concurrentes de usuarios/bodegas/empleados/facturas/IA y reservas de documentos de nómina; reactivación de recurso; crons repetidos; interrupción y rollback; recuperación de pago; enqueue sin duplicados; leases, simulación y falta de ack; cupos futuros financiados; MRR/caja; login y refresh legítimos en suspensión comercial.

## 11. Rendimiento y escalabilidad

El resolver agrega una consulta de suscripciones con plan y, cuando existen filas, una consulta agrupada de funcionalidades. No consulta una vez por producto. El contexto calculado se reutiliza en los middlewares posteriores; los guards de emisión pueden volver a resolver para validar al escribir. Las membresías siguen consultándose, sin caché que retarde revocaciones.

Los locks de consumo serializan el mismo recurso de la misma empresa; empresas distintas no comparten la clave, salvo colisiones conservadoras del hash de advisory lock. Los conteos usan índices de empresa/fecha; su costo sigue creciendo con el volumen mensual/anual y deberá medirse con datos representativos. Los jobs acotan lotes a 100 (máximo 500 en reconciliación) y la entrega a 25 por tick. Un fallo no convierte una suscripción vencida en vigente: el acceso calcula fechas sin depender del cron.

Las pruebas con 5–6 writes concurrentes validan integridad, no capacidad para 10.000 empresas. No se ejecutó una prueba de carga SaaS completa ni se certifican throughput, memoria o SLA. Antes de escalar: instrumentar tiempos/esperas de locks, tamaño/antigüedad de colas, reservas inciertas y estados de pagos, y ejecutar k6 con mezclas reales y límites de pool. El pool actual no se cambió.

## 12. Decisiones comerciales y riesgos pendientes

| Prioridad | Pendiente / tratamiento |
|---|---|
| P0 lanzamiento | Validar contrato Bold, identidad/importe/moneda y webhook con evidencia oficial y sandbox; conservar 503 productivo hasta entonces. |
| P0 lanzamiento | Aprobar modalidad mensual, anual financiada, comisiones mensuales y cambios de plan; no habilitar lo ambiguo. No se cambiaron precios. |
| P0 adopción | Revisar contratos históricos, `activo=false`, fechas/ciclo y origen de pago. No rehabilitar automáticamente una empresa deshabilitada por razones desconocidas. |
| P0 publicación | Resolver verificaciones externas Render/Cloudflare de INT-002; no se comprobó su configuración operativa desde esta tarea local. |
| P1 operación | Validar ventana de idempotencia de correo y resolución de entregas ambiguas; la ausencia de duplicados externos tras cualquier crash no está certificada. |
| P1 operación | Herramientas auditadas para conciliar reservas IA/nómina y pagos `BLOCKED`, con evidencia del proveedor antes de liberar cupos o reenviar. |
| P1 comercial | Aprobar combinación de cupos compartidos, miembros externos, zona horaria de cortes, tratamiento de gracia en métricas financieras e incentivo por días gratuitos restantes. Hoy se usa cómputo conservador documentado. |
| P1 métricas | Cohortes/churn por eventos históricos y conciliación de cobros por fuera de Bold. No inferirlos desde catálogos ni marcas manuales de pago. |
| P1 seguridad operativa | Las rutas históricas privilegiadas de activación manual conservan sus efectos v1; v2 bloquea reiniciar prueba y asignar cupo de nómina desde esos accesos. Revisar y retirar esos flujos al completar adopción. |
| P2 UX | Botón de exportación directa durante suspensión y flujo de soporte/renovación específico de POS; hoy la API permite exports autorizados y la vista indica Mi plan/soporte sin inventar cobros. |
| P2 arquitectura | Planificar paginación/índices y pruebas de carga del panel fundador al crecer; no atribuirle capacidad medida que no existe. |

No se definieron políticas de devolución, retención definitiva, prorrateo, financiación o renovación automática con cargo. No se unificaron nombres comerciales Nova/Órbita/Satélite. No se modificaron proveedores fiscales ni se integró PR #1.

## 13. Entrega y recomendación

El paquete externo contiene este informe, diff de PR #1, diff final, lista de archivos, comandos/resultados, pruebas de preservación y migración, comprobaciones visuales, manifiesto de hashes y el bundle SUB-001 completo. Conserva también los cinco bundles anteriores con sus hashes originales.

Recuperación: verificar SHA256, `git bundle verify sub-001.bundle`, clonar su rama a un directorio nuevo y ejecutar `git fsck --full`. El bundle es completo; no exige recuperar primero una base incremental. No importarlo sobre main ni hacer push/despliegue como parte de esta tarea.

La implementación puede revisarse e integrarse posteriormente con controles de CI, sin sustituir las validaciones externas pendientes. El lanzamiento comercial permanece **NO-GO** hasta resolver los P0 indicados y las garantías operativas exigidas para la modalidad que se vaya a vender.
