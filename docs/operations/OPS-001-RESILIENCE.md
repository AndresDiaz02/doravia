# OPS-001 — Infraestructura, resiliencia y observabilidad

Fecha: 5 de diciembre de 2026. Repositorio AndresDiaz02/doravia. Base NOM-001 `5a24d0a740c22b9fab63b64027f4a1f1aeba7a3c`; rama local `feat/ops-001-operational-resilience`. SHA final y hashes en DELIVERY.json de la entrega. No se realizaron push, PR, despliegues, consultas de producción, emisiones, cobros o llamadas facturables. FE-002 continúa bloqueada.

## Resultado y límites

Se implementan controles locales de disponibilidad, cierre, recursos, exclusión de tareas, migraciones y privacidad operacional. Se conservan los 14 bundles anteriores y las 50 fuentes de pruebas heredadas; únicamente SEC-004 y AI-003 cambian sus fixtures temporales, como autoriza esta tarea. El catálogo, contratos, precios y políticas financieras/laborales permanecen intactos.

**GO técnico local** para revisión e integración posterior. **NO-GO operacional, de seguridad productiva y de producción** mientras falten las verificaciones externas y los bloqueos siguientes. Los controles locales de seguridad pasan sus escenarios sintéticos; no equivalen a una auditoría integral de infraestructura, TLS, IAM o secretos externos.

## Auditoría: configuración frente a operación comprobada

| Componente | Evidencia en repositorio | Verificado localmente | Pendiente externo / riesgo |
|---|---|---|---|
| Render | render.yaml: servicio Node, plan free, migraciones en preDeploy y start | Solo configuración, ninguna modificación remota | Región, instancia activa, autoDeploy, rama productiva, permisos, tolerancia a /ready, disco efímero, suspensión por inactividad; una sola API es punto único de fallo |
| Neon/PostgreSQL | packages/db/src/client.ts, docs/OPERACIONES.md | PostgreSQL16.16 sintético, conexiones limitadas y restauración | Proyecto, región, SSL/CA, pooler, límites contratados, PITR/retención, restauración remota y permisos reales desconocidos |
| Cloudflare | wrangler.jsonc, apps/landing/wrangler.jsonc, workflows deploy-* | Builds estáticos y revisión del control de despliegue | DNS, dominios, rutas, certificados, Workers Git integration y permisos no consultados |
| Netlify | apps/{landing,web,pos}/netlify.toml | Configuración Node22 | Proyectos activos, auto-publish/preview, dominios, duplicidad con Cloudflare y facturación desconocidos |
| GitHub Actions | .github/workflows/ci.yml y deploy-{erp,pos,landing}.yml | Revisión estática, comandos equivalentes locales | CI remoto no ejecutado; aprobación del environment production, secretos y branch protection no comprobados |
| Fiscal / AI | cli/fiscal-worker.ts, cli/ai-worker.ts, servicios FE001/AI001 | Suites y simuladores heredados, sin proveedores | No hay despliegue de workers verificado; contratos reales, credenciales e interruptores externos requieren validación |
| Archivos/evidencias | /workspace y scripts/ops-backup-restore.mjs | Persistencia durante esta sesión, hashes y copias independientes | /workspace no es una política externa de backups; no se prueba durabilidad ante pérdida total del entorno |

Los deploy workflows conservan activación manual, rama main, SHA explícito, concurrencia y environment production. ERP/POS pasan de pnpm10 a 11.13.1. Netlify cambia Node20 a22. CI añade typechecks ERP/POS/migraciones y contratos de seguridad de backup. No se autoriza publicar: integraciones Git externas podrían desplegar por fuera de estos workflows.

## Arquitectura operacional

```mermaid
flowchart TD
  C[Cliente / assets Cloudflare o Netlify] --> A[API Node22]
  A --> H[Liveness sin DB / readiness acotada]
  A --> L[Correlación UUID y logs de campos permitidos]
  A --> B[Pool negocio limitado + statement y lock timeout]
  H --> P[Pool independiente de sondeo: 1]
  B --> D[(PostgreSQL)]
  P --> D
  J[Crons idempotentes existentes] --> S[Coordinador conexión directa + advisory lock]
  S --> D
  W[Workers fiscales / AI simulados] --> O[Outbox y leases heredados]
  O --> D
  M[Migrador: sesión directa exclusiva] --> D
  D --> E[pg_dump sintético -> AES256GCM -> restore nueva base]
```

### Disponibilidad y recursos

- `/live` confirma proceso vivo; no consulta DB ni certifica facturación, pagos o IA. `/ready` y `/health` comprueban almacenamiento disponible y presencia de las tablas OPS001/FE001/NOM001 mediante sondeo independiente. El scope devuelto declara esta limitación: no prueba todas las migraciones ni disponibilidad de proveedores. Draining devuelve503, liveness sigue200.
- Pool negocio por defecto10, configurable1..50; pool sondeo1, coordinación2 por proceso. Migraciones añaden sesión de lock + sesión SQL por proceso. Presupuestar **13 conexiones persistentes potenciales por API**, más CLI/migradores y margen administrativo; pg_stat_activity cuenta todos los clientes de la base, no utilización exclusiva del pool. No sumar instancias sin revisar el límite real de Neon.
- Connect timeout5s, idle30s, lifetime1800s; statement timeout15s, lock5s. Sondeo connect2s/statement2s y deadline público2.5s, coalescido para evitar colas ilimitadas de probes. Cambiar límites requiere medir consultas reales. No se configura TLS inseguro en el cliente de aplicación.
- Admisión máxima200 solicitudes activas por proceso, devuelve503 Retry-After5. Es un presupuesto preventivo, **no capacidad medida**. Headers15s, request30s, keepalive5s. El timeout de socket no cancela automáticamente todo trabajo de negocio o llamada externa; las garantías específicas de los servicios heredados siguen siendo necesarias.
- SIGTERM/SIGINT deja de admitir trabajo, detiene crons, espera peticiones y trabajos registrados, cierra conexiones; presupuesto15s. Barrido de keep-alive evita esperar conexiones ya ociosas. Exceso de plazo/fatalidad termina con código1, sin ocultar el incidente. Tareas o efectos externos ambiguos deben recuperarse por sus ledgers, no por un supuesto rollback remoto.

### Crons, trabajadores y migraciones

Cuatro reconciliadores existentes se coordinan: suscripciones, pagos, notificaciones y renovación financiada de nómina. Un advisory lock de sesión por base/job impide solapamiento entre procesos; `(job,slot UTC minuto)` impide repetir un slot completado. La tabla `ops001_job_runs` retiene estado, token, tiempos y código seguro. Una lease diagnóstica vencida **no permite robar** un trabajo cuyo dueño conserve sesión. Un fallo permite reintento; al recuperar una sesión caída se identifica el intento huérfano. No se promete exactly-once externo: cada servicio conserva su idempotencia de dominio y sus estados ambiguos.

Exigir conexión directa `DATABASE_COORDINATION_URL` y `JOB_COORDINATION_CONNECTION_MODE=direct` fuera de loopback. No basta con cambiar una etiqueta para convertir un pooler en conexión directa. Se rechazan hosts pooler conocidos. Sin configuración comprobada el cron no arranca; `OPS_CRONS_ENABLED=false` lo deshabilita localmente. Máximo dos trabajos admitidos simultáneamente por proceso; no se encolan infinitamente. La recuperación entre slots se basa en reconciliación del estado pendiente, no en reproducir todos los ticks perdidos.

**Restricciones funcionales deliberadas:** la facturación recurrente antigua y alertas de cobro por correo directo quedan sin programación automática porque carecen de outbox/idempotencia suficiente. El reset mensual del contador DIAN antiguo queda bloqueado: no está vinculado al período y podría borrar un consumo nuevo. No se cambia el ledger COM002 ni se activan cupos candidatos. Pendientes explícitos antes de reactivar: identidad por período y operación, reservas/consumo fiscal coherentes, outbox de notificación y revisión de la política aplicable. Las funciones de facturación heredadas no se consideran reparadas por OPS001.

FE001/AI001 ya tenían outbox, leases, límites e idempotencia: se preservan, no se atribuyen a OPS001. Sus CLI cierran pools y omiten argumentos privados de logs. No se lanza un proveedor real.

`migrate.ts` adquiere lock de sesión **antes de DDL**, espera acotada30s (0..120s), libera incluso ante error. Usa conexión de migración directa (`DATABASE_MIGRATION_URL`, atestación `MIGRATION_CONNECTION_MODE=direct`). Conserva drift check, migraciones históricas y bloqueo de fallos. Dos migradores reales simultáneos finalizaron0; el test de lock verifica busy/release/reacquire. No se introducen DROP/TRUNCATE ni reparaciones históricas en la migración OPS: solo tabla e índice adicionales. Las tablas sintéticas creadas por el ensayo de caos se eliminan únicamente al finalizar ese ensayo, nunca datos de aplicación.

## Observabilidad y privacidad

Logs JSON con UUID generado en servidor, método, grupo de ruta cerrado, estado, duración, códigos de error y componentes permitidos. No se registran rutas con IDs, query strings, request bodies, tokens, SQL, parámetros, salarios, conversaciones o documentos. Las llamadas console heredadas se convierten en eventos genéricos sin interpolar argumentos; reduce detalle diagnóstico deliberadamente. Antes de añadir un nuevo campo revisar privacidad y cardinalidad. Sentry recibe eventos reconstruidos sin request/user/breadcrumbs/contextos privados; sin DSN durante validación, transporte externo no probado.

`GET /api/fundador/operaciones`, protegido por requireFundador/authenticate, devuelve agregados de estados de colas fiscales, pagos, suscripciones, IA, nómina y tareas, conexiones, RSS y buckets de latencia HTTP. Sin tenant_id, importes ni conversaciones. Respuesta no-store; error genérico503. Métricas HTTP solo de este proceso y desde su arranque, sin agregador externo ni series persistentes. Estado de DB usa timeout local2s; puede fallar con grandes cardinalidades y requiere SCALE002. No se implementa trazado distribuido completo ni panel gráfico nuevo: se entrega el endpoint de diagnóstico para el panel existente.

### Alertas propuestas, no activadas externamente

| Señal | Umbral candidato | Justificación / acción |
|---|---|---|
| Readiness falla | 3 sondeos consecutivos separados10s | Evitar reaccionar a un único cold start; verificar tolerancia del balanceador real |
| Cola vencida fiscal/AI | edad supera lease/backoff configurado +2 intervalos de reconciliación | Umbral deriva del servicio, revisar ambigüedad antes de reenviar |
| Resultado fiscal desconocido o efectos locales pendientes | al menos1 | Revisión prioritaria; nunca emisión automática para reparar contabilidad |
| Pool/conexiones | >80% del presupuesto contratado durante5min | Margen preventivo candidato, no capacidad medida; reservar administración y migraciones |
| Espacio | libre menor que2 veces el próximo artefacto estimado +64MiB | Presupuesto de tarea, no borrar históricos; mover solo cachés reproducibles con control |
| Latencia y5xx | 5xx>1% con al menos100 solicitudes/5min; p95 cruza SLO aún pendiente | Candidato para staging; no representa un SLO aprobado |
| Job running con lease vencida | inspección manual | Sesión viva puede estar trabajando; no robar lock ni repetir efectos |

## Backup y restauración comprobada

`scripts/ops-backup-restore.mjs` **solo admite PostgreSQL16 loopback literal y nombres doravia_test_***. Rechaza DNS/producción, destino existente/igual, claves inseguras, espacio insuficiente, sobrescritura y volúmenes volátiles para evidencia. Usa pg_dump custom sin owner/ACL, cifrado streaming AES256GCM y SHA256. No genera dump plaintext en disco. Restauración en base nueva sin --clean, verifica conteo/hash de todas las filas y columnas de151 tablas. El informe no contiene datos originales, únicamente hashes y metadatos sintéticos.

Resultado final: `backup-canonical/restore-result.json`, 151 tablas coincidentes; duración local1.278s, **no RTO productivo**. Backup AES cifrado1.815.764 bytes; SHA256 en informe y manifest. La clave aleatoria está fuera del repositorio/ZIP en `/workspace/ops-001-private/backup.key`, modo0600; no se imprime. Sin custodia segura de esa clave no existe recuperación útil. El ZIP no debe confundirse con almacenamiento remoto del backup.

Se prueban rechazo de corrupción por hash, destino no sintético, evidencia volátil y permisos de clave. El backup final se tomó con suites/migradores detenidos; el snapshot de pg_dump es consistente, pero las huellas independientes exigen fuente sintética quiescente. No ejecutar este fingerprint completo como diagnóstico productivo de grandes tablas.

**No demostrado:** PITR de Neon, cifrado gestionado/IAM real, backup fuera de la región, restore con rol productivo limitado, objetos/adjuntos externos, RPO/RTO contratado o recuperación ante pérdida de toda la cuenta. No se crea cron de backup de producción. Ver runbook para verificación externa autorizada posterior.

## Reproducibilidad y regresión

SEC004 fija fecha de emisión y asiento, y construye su rango de reporte desde `DORAVIA_QA_REFERENCE_DATE` (default2026-11-26). AI003 prueba expresamente enero, noviembre y fecha actual de PostgreSQL, con límites de Bogotá (05:00Z), sin confiar en timestamps default del día real. Mantiene todas las aserciones de separación de factura/POS. No se cambia código de negocio para hacer pasar esas pruebas, no se congela PostgreSQL ni se usa libfaketime/NODE_OPTIONS durante OPS.

Dos suites completas con SEC004 en2026-01-20 y2026-11-26, reloj nativo real5 diciembre2026: **669/669 en ambas**. Los tests AI003 siguen sus relojes de negocio controlados explícitos existentes, y sus fixtures nuevos no dependen de la fecha de ejecución. Esto no demuestra todas las fechas futuras de todos los tests; la configuración NOM y otras vigencias siguen sujetas a sus escenarios.

| Validación | Resultado real | Evidencia |
|---|---|---|
| Instalación frozen Node22.23.5/pnpm11.13.1 | Aprobada | frozen-install.log |
| Typecheck API/ERP/POS/migraciones | Aprobados | typecheck-api-final, *-corrected.log |
| Unitarias | 803 aprobadas, 36 archivos | unit-final.log; heredadas770 +33 OPS |
| PostgreSQL | 669 aprobadas, 16 archivos; dos fechas | postgres-reference-{january,november}.log; heredadas659 +8 OPS +2 casos AI003 |
| Contratos backup Node test | 5 aprobados adicionales | backup-safety-canonical.log |
| Total suites API | 1.472 aprobadas | 803+669; los5 contratos Node son adicionales, no se confunden con Vitest |
| Migraciones reales simultáneas | 2 procesos exit0 | concurrent-migrations.json y logs |
| Compatibilidad histórica |18 tablas, huellas intactas tras2 migraciones | historical-compatibility.json; fixture heredado tiene0 asientos v0: no prueba su contenido contable |
| Backup/restore completo sintético |151 tablas iguales | backup-canonical/fingerprints.json y restore-result.json |
| Caída SIGKILL + recuperación |1 efecto, sin duplicar | chaos-results.json; idempotencia sintética explícita, no proveedor |
| Agotamiento preventivo |10 conexiones ocupadas; readiness independiente | chaos-results.json; SQL pg_sleep interrumpido por57014 |
| Builds ERP/POS | Aprobados | build-{erp,pos}.log |
| Landing y navegador comercial |18 comprobaciones, red externa bloqueada | browser/commercial-browser-regression.json; shell APIs interceptadas |
| API real navegador390/1280px | readiness200, métricas sin auth401, SIGTERM exit0 | browser/operations-browser.json, capturas; PG real sintético |

Se conservan fallos: typecheck inicial por tipado de opciones PostgreSQL/Sentry corregido; comandos ERP/POS sin script y migraciones sin flags apropiados corregidos sin tocar paquetes; primer test shutdown reveló keep-alive; backup rechazó dirección inet con sufijo /32 y se corrigió a host(inet_server_addr()); ensayo de caos .ts compiló comoCJS, se corrigió extensión.mts. Logs originales no se sobrescribieron. La advertencia heredada de vi.mock anidado sigue abierta para QA.

## Riesgos y siguientes pasos

Ver `OPS-001-RUNBOOK.md` y `OPS-001-riesgos.csv`. P0 operacional externo: confirmar conexión directa real, presupuestos de conexiones, política de health/restart, duración de shutdown del host, backups fuera de cuenta y restore con credenciales limitadas, rama/autoDeploy y environments, secretos/rotación/TLS y acceso a métricas. P0 de negocio: fiscal FE002, políticas financieras/laborales y tarifas/modelos IA pendientes **no se resuelven aquí**. Funciones de cron heredadas restringidas requieren tarea específica antes de reactivación.

No se añaden Redis, Kubernetes ni servicios contratados. Una API y una base siguen siendo puntos únicos de fallo: el lock aporta coordinación, no alta disponibilidad. No hay mediciones de capacidad para50..10000 empresas; SCALE002 debe probar cardinalidad, p95/p99, contención, query plans, escrituras y límites reales. OPS requiere un ensayo en staging autorizado con terminaciones del host, errores de red y restauración externa antes de GO operacional.

## Índice verificable de código
- `apps/api/src/ops/http.ts:5,6,7,8,9,10` — referencias sobre el SHA final.
- `apps/api/src/ops/jobs.ts:5,8,11,12,13,14` — referencias sobre el SHA final.
- `apps/api/src/ops/logging.ts:2,9,10,12,14,15,17,18` — referencias sobre el SHA final.
- `apps/api/src/ops/shutdown.ts:2` — referencias sobre el SHA final.
- `packages/db/src/client.ts:30,34,40,41,43` — referencias sobre el SHA final.
- `packages/db/src/migration-lock.ts:2,4,5` — referencias sobre el SHA final.
- `packages/db/src/migrate.ts:1,2,1091,1188` — referencias sobre el SHA final.
- `packages/db/src/operational-resilience.ts:2` — referencias sobre el SHA final.
- `scripts/ops-backup-restore.mjs:4,5,6,10,11,12` — referencias sobre el SHA final.
- `scripts/ops-chaos-drill.mts:1` — referencias sobre el SHA final.
- `apps/api/src/routes/fundador.ts:28,1141` — referencias sobre el SHA final.
- `apps/api/src/__tests__/financial-intelligence.integration.test.ts:86,98` — referencias sobre el SHA final.
- `apps/api/src/__tests__/tenant-data-integrity.integration.test.ts:23,24,55,56,64,67,148,207` — referencias sobre el SHA final.

## Incidente adicional: representación de CHECK y backfills al restaurar

La ampliación de fingerprints a constraints, índices y secuencias detectó que pg_dump/restore distribuye un cast `varchar[] -> text[]` sobre los literales del CHECK `pay002_application_state_check`. No se eliminó el CHECK ni se relajó su predicado. El verificador ahora canoniza **únicamente** arrays de literales mayúsculos varchar a esa misma representación distribuida. Guarda ambas definiciones crudas y compara todas las demás propiedades, filas, columnas, índices y secuencias estrictamente. Un contrato Node prueba la transformación estrecha y que otros casts permanecen intactos. El ensayo SQL independiente comparó 7.776 combinaciones de estados, valores límite y NULL sin diferencias (`constraint-equivalence.json`); no es un comparador general de SQL. Resultado final en backup-canonical, con canonización declarada explícitamente.

**No utilizar migración como reparación ciega del restore.** En una copia sintética descartable se ensayó el migrador heredado después de restaurar: no corrigió esa representación y cambió huellas de `consecutivos_asientos`, `plan_features`, `product_subscriptions`, `sec004_integrity_installation` y `tenants`. Hay backfills históricos ejecutados por el migrador (migrate.ts:53,152,597,623) y metadatos de instalación; no son cambios introducidos por OPS001. La prueba sobre18 tablas/fixture de nómina sigue siendo válida en su alcance, pero **no** demuestra invariancia de151 tablas con datos de todas las suites. Este ensayo fallido se conserva; no se usó su copia para el respaldo final. Antes de cualquier migración externa revisar efectos de backfills sobre los datos concretos, separar migración de esquema y ajustes de negocio, y aprobarlos sin alterar políticas/contratos. OPS001 no cambia esa política heredada. Es un bloqueo operacional para promoción externa, no se oculta tras los tests aprobados.

## Revisión final de automatizaciones y credenciales heredadas

`keep-render-api-awake.yml` tiene un schedule de10min y consulta pública /live. No se ejecutó ni se consultó esa URL durante OPS001. Antes ocultaba el fallo final como warning con exit0: ahora, tras los cuatro reintentos acotados, produce error/exit1. No se configura un canal externo nuevo. Sigue siendo liveness, no prueba DB, workers ni SLO; el schedule solo existente en GitHub no acredita su ejecución real. `p0-pos-postgres.yml` conserva su suite aislada además del CI general. Deploy landing incorpora Node22; uso heredado de wrangler vía npx y actions fijadas a tags exige revisión de cadena de suministro antes de release.

**Bloqueo de seguridad heredado:** migrate.ts:623 copia una clave Plemsi legacy desde pos_config a una columna cuyo nombre dice encrypted, sin cifrarla y marcando habilitado en pruebas. No se encontraron ni consultaron credenciales reales; no se ejecutó FE002. La presencia del patrón en código no demuestra datos afectados externos, pero exige auditoría autorizada de formato y rotación/cifrado seguro antes de migrar datos reales. OPS no modifica credenciales, habilitación fiscal ni ese backfill sin una política de transición verificada. La protección de logs no subsana secretos almacenados incorrectamente. NO-GO de seguridad productiva permanece explícito.

Cierre de privacidad del migrador: se sustituyen fragmentos de SQL en logs por índices estáticos de sentencia; URL inválida produce código genérico sin incluir credenciales. Liberación del lock en finally independiente del cierre del cliente SQL. El monitor keep-awake se prueba con curl simulado: éxito0 y agotamiento1, sin contactar su destino público. La validación final vuelve a ejecutar typechecks y suites tras estos ajustes.
