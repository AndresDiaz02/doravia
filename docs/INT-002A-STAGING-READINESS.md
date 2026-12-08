# INT-002A — Preparación de integración remota y staging seguro

Fecha: 8 de diciembre de 2026. Repositorio AndresDiaz02/doravia. Base exacta QA001B `7af90b4ba76d6648d098d3304f1308c3cc8088e3`; rama local `feat/int-002a-staging-readiness`. SHA final y hashes en DELIVERY.json externo al commit para evitar autorreferencia.

## Dictamen

GO técnico para preparación local, sujeto a verificaciones finales en DELIVERY. NO-GO para push remoto, staging y producción. Esta entrega no publica ni despliega; INT002 final y QA001 final permanecen pendientes. No autoriza producción ni habilitación fiscal/comercial/laboral.

Las restricciones fueron conservadas: sin push, PR, merge main, deploy, acceso productivo, credenciales reales, datos reales, cobros, emisiones, consumo IA, FE002 o NOM004. Sin cambios de precios, planes o políticas. Las plataformas externas no se consultaron: la auditoría compara código y refs cacheados; no certifica la configuración ni el estado remoto actual.

## Qué cambió

Se añadió tooling de preparación en scripts/staging: perfiles locales y diseño remoto, validación fail-closed, probe local PG16 de sólo lectura, migración local con el migrador OPS002 y build frontend con entorno depurado. El perfil remoto devuelve bloqueo siempre; no existe un flag de aprobación para ejecutarlo. Las plantillas *.example son inertes. El guard no arranca API, workers, seeds ni contacta servicios de hosting/proveedores.

Sólo se amplió CI de validación: todos los 21 contratos Node existentes, landing offline y repetición de migración en DB de servicio efímera. No se alteraron triggers, permisos ni workflows de despliegue. Las guardas no interceptan comandos directos que el operador ejecute fuera del wrapper, no inspeccionan credenciales guardadas en tenants y no son un firewall. Usarlas no demuestra aislamiento externo.

La API, migrador, esquemas, servicios financieros/fiscales/IA/pagos/suscripciones y contratos comerciales existentes permanecen intactos. No se introdujeron dependencias ni servicios adicionales. Se añadieron regresiones independientes sin modificar fuentes heredadas.

## Bloqueos principales

El arranque API ejecuta assertDianConfiguration en apps/api/src/index.ts:95; services/dian/index.ts:26 considera NODE_ENV production como contexto que requiere proveedor real. No debe falsearse con NODE_ENV development en un despliegue remoto. Los motores sintéticos fiscales (services/fiscal/safety.ts:7,14) e IA (services/ai/registry.ts:17,20) sólo admiten loopback doravia_test_. CORS index.ts:108,116 añade dominios comerciales a la allowlist. Estos controles no se relajaron: se requiere implementación posterior autorizada para sandbox remoto y política CORS específica, sin habilitar proveedor real.

Los clientes ERP y POS conservan fallback a API Render productiva (apps/web/src/lib/api.ts:14; apps/pos/src/lib/api.ts:12); el wrapper exige VITE_API_URL explícita y separa los tres VITE públicos de los secretos runtime. Rechaza archivos dotenv no revisados mediante inventario de nombres, sin leer sus contenidos. NODE_OPTIONS heredado se rechaza; el child recibe un preloader HTTP local como defensa adicional. La plantilla Render no se puede arrancar; no se removieron bloqueos para hacerla pasar.

## Historial y conservación

DELIVERY base, fsck y 21 hashes previos fueron verificados. main local/origin main cacheado siguen b3bcf1fa97074978afa29e4cd5261e1f76948662; hay 44 commits acumulados hasta QA001B. El estado remoto actual es desconocido. PR3/4/5/6/7 ya son ancestros; PR1 no se incorpora. No se hallaron patch-id exactos duplicados entre commits no merge, sin afirmar equivalencia semántica. Ver git-audit.json, pr-cached-audit.json, history-main-base.txt y changed-since-main.tsv.

preservation.json cuenta todas las fuentes de pruebas heredadas que coinciden con el patrón documentado, incluidas suites Node; confirma bytes intactos. No se elimina información histórica. El ZIP original COM002 no se declara recuperado; su contenido recuperado y bundles permanecen conservados donde estaban. La evidencia original nunca se trasladó a volúmenes volátiles. SHM aloja sólo runtime, bases efímeras y clon independiente regenerables.

## Inventario de automatizaciones

| id | componente | disparador | riesgo | evidencia | externo |
| --- | --- | --- | --- | --- | --- |
| A01 | Actions ERP/POS/landing | workflow_dispatch; SHA completo en main | Deploy productivo manual; reviewers de environment desconocidos | .github/workflows/deploy-erp.yml:3,26,57,90; deploy-pos.yml:3,26,57,91; deploy-landing.yml:3 | No verificado; no ejecutado |
| A02 | CI | pull_request; push main | No despliega por sí mismo; integraciones de checks externas desconocidas | .github/workflows/ci.yml:3 | CI remoto no ejecutado |
| A03 | P0 POS | pull_request y manual | PostgreSQL efímero; revisar permisos/secretos antes del PR | .github/workflows/p0-pos-postgres.yml:3 | No ejecutado remotamente |
| A04 | Keep-awake | cron cada 10 minutos y manual | HTTP contra /live productivo; no dispararlo para probar staging | .github/workflows/keep-render-api-awake.yml:3 | Operación efectiva desconocida; no se consultó destino |
| A05 | Render API | Auto-deploy y rama no especificados en YAML | preDeploy y start ejecutan migración contra env del servicio | render.yaml:6,10,14,20 | Conexión Git, rama, deploy hooks y preview env desconocidos |
| A06 | Cloudflare Workers | Wrangler y posible Git integration externa | Nombres actuales doravia-erp y doravia-landing son compartibles con producción | wrangler.jsonc:3; apps/landing/wrangler.jsonc:3; worker-entrypoint.js:3 | Git branch controls, Pages/Workers y dominios desconocidos |
| A07 | Netlify ERP/POS/landing | Build/publish; reglas de rama no versionadas | Branch deploys, previews, build hooks e env heredadas; base/publish landing requiere revisión | apps/web/netlify.toml:1; apps/pos/netlify.toml:1; apps/landing/netlify.toml:1 | No verificado |
| A08 | Neon/PostgreSQL | DATABASE_URL; migración y coordinación pueden diferir | Un nombre staging no demuestra aislamiento físico, rol ni proyecto | packages/db/src/migrate.ts:4,7; render.yaml:24 | Proyecto, branch, roles, pooling, cuotas, backups y retención desconocidos |
| A09 | Workers/crons | Arranque API y CLI workers; leases PostgreSQL | Efectos duplicados o proveedores reales si se habilitan sin revisar | apps/api/src/index.ts; apps/api/src/cli/fiscal-worker.ts; apps/api/src/cli/ai-worker.ts | Sin workers remotos comprobados; OPS_CRONS_ENABLED=false local |

Las referencias exactas y líneas relevantes se conservan en configuration-citations.json y workflow-inventory.json. Los entrypoints Workers sólo sirven ASSETS, sin demostrar que los proyectos externos tengan esos bindings. El INT002 histórico ya estaba bloqueado por verificaciones manuales de hosting; un check Cloudflare/Netlify histórico no prueba destino, aislamiento ni automatización actual. No se disparó keep-awake productivo.

## Variables requeridas y protección

| grupo | variables | clasificacion | regla | fuente |
| --- | --- | --- | --- | --- |
| Base runtime | DATABASE_URL | Secreto servidor | Sólo base sintética exclusiva. No reutilizar URL/rol/host de producción. | packages/db/src/index.ts; scripts/staging/safety.mjs:28 |
| Migraciones | DATABASE_MIGRATION_URL; MIGRATION_CONNECTION_MODE | Secreto + modo servidor | Mismo destino sintético; conexión directa exclusiva; registro OPS002 y checksums intactos. | packages/db/src/migration-lock.ts; packages/db/src/migrate.ts:7 |
| Coordinación | DATABASE_COORDINATION_URL; JOB_COORDINATION_CONNECTION_MODE | Secreto + modo servidor | Mismo proyecto/base; sesiones directas para locks; no pool transaccional sin validación. | render.yaml:30; scripts/staging/safety.mjs:28 |
| Identidad | JWT_SECRET; ENCRYPTION_KEY; FUNDADOR_PIN; FUNDADOR_EMAILS | Privado servidor | Valores exclusivos nuevos cuando se autorice aprovisionar; nunca VITE, logs, ZIP ni heredados de producción. | render.yaml:34,36,42,44 |
| Frontend | VITE_API_URL; VITE_ERP_URL; VITE_POS_URL | Público build | Tres únicos VITE admitidos. Todos explícitos y de staging. Evitar defaults Render productivo. | apps/web/src/lib/api.ts:14; apps/pos/src/lib/api.ts:12; scripts/staging/safety.mjs:41 |
| Web | APP_URL; ALLOWED_ORIGINS | Público controlado servidor | Orígenes explícitos separados; sin wildcard. CORS actual suma marketing productivo: pendiente. | apps/api/src/index.ts:105,108,116 |
| Ejecución | NODE_ENV; PORT; OPS_CRONS_ENABLED | Configuración servidor | Local test/development; crons false. NODE_ENV=production requiere proveedor real: no usar development para ocultarlo en staging. | apps/api/src/services/dian/index.ts:26; scripts/staging/safety.mjs:24 |
| Fiscal | DIAN_PROVEEDOR; DIAN_AMBIENTE; DIAN_SOFTWARE_PIN; PLEMSI_*; MATIAS_*; ALIADDO_* | Proveedor y secretos prohibidos | stub sólo local; sin claves ni habilitación. No FE002. Las credenciales guardadas en tenants también requieren inventario sintético. | apps/api/src/services/dian/index.ts:22,26; scripts/staging/safety.mjs:9 |
| Pagos | BOLD_*; WOMPI_* | Proveedor y secretos prohibidos | Sin claves, cobros, polling ni webhooks. Sólo flags de webhook explícitamente false permitidos por guard. | scripts/staging/safety.mjs:9,19 |
| IA | ANTHROPIC_API_KEY; OPENAI_API_KEY; GEMINI_API_KEY; GOOGLE_API_KEY | Secretos prohibidos | Ausentes. Proveedor simulado local, ningún consumo facturable. | scripts/staging/safety.mjs:9; apps/api/src/services/ai/registry.ts:17 |
| Correo | RESEND_*; SMTP_*; SENDGRID_*; MAILGUN_*; NOTIFICATION_EMAIL_DISPATCH_ENABLED | Proveedor prohibido + control | Sin credenciales/endpoints externos. Despacho deshabilitado; no destinatarios reales. | scripts/staging/safety.mjs:9,22 |
| Simulación | FE001_ALLOW_SYNTHETIC; AI001_ALLOW_SYNTHETIC; NOM001_ALLOW_SYNTHETIC; NOMINA_MODO | Flags restringidos | Sólo fixtures loopback doravia_test_. No son permiso remoto ni aceptación fiscal. | apps/api/src/services/fiscal/safety.ts:7,14; apps/api/src/services/ai/registry.ts:17,20 |
| Almacenamiento | OPS_STORAGE_PATH; OPS_BACKUP_DIRECTORY; OPS_BACKUP_KEY_FILE | Rutas privadas y material de recuperación | Storage separado; sin enlaces simbólicos a evidencias. Clave backup fuera del ZIP y distinta por entorno. | scripts/staging/safety.mjs:30; scripts/ops-backup-restore.mjs |
| Seeds | SEED_DEMO; ROSE_SEED_PASSWORD; OPS002_INITIAL_DATABASE | Operación restringida | No ejecutar seeds de negocio. Guard rechaza SEED_DEMO=true. Futuro loader sintético remoto requiere revisión específica. | scripts/staging/safety.mjs:22; scripts/run-db-command.mjs |
| Deploy/telemetría | CLOUDFLARE_API_TOKEN; RENDER_API_KEY; NETLIFY_AUTH_TOKEN; SENTRY_DSN; OTEL_* | Secretos/endpoints prohibidos en esta tarea | Ausentes del proceso local. Las cuentas/IDs son metadatos a verificar por fundador, no habilitación. | scripts/staging/safety.mjs:9; .github/workflows/deploy-erp.yml:92 |

El inventario completo environment-source-inventory.json enumera únicamente nombres/rutas/líneas de referencias versionadas, sin valores; incluye fixtures y ejemplos. No es un inventario de valores operativos ni garantiza capturar accesos dinámicos. JWT/ENCRYPTION/founder jamás pasan al child del build; la prueba usa sentinelas sintéticos para comprobarlo. La guard exige las tres URLs DB coincidentes e identidad servidor local PG16, pero no sustituye controles de red/roles ni valida todos los secretos persistidos. Ninguna configuración remota se declara segura a partir de nombres.

## Matriz de riesgos

| id | nivel | hallazgo | estado | accion | fuente |
| --- | --- | --- | --- | --- | --- |
| INTA-P0-01 | P0 antes de push | Automatizaciones externas no verificadas | BLOQUEO | Fundador verifica Git apps/webhooks/build hooks, branch filters y previews en cada servicio antes de autorización | INT002 verificacion-pendiente.txt; automatizaciones.json |
| INTA-P0-02 | P0 antes de staging | Arranque production exige proveedor fiscal real | BLOQUEO | Tarea posterior: modo staging aislado y no facturable con pruebas, sin relajar controles productivos | apps/api/src/index.ts:95; services/dian/index.ts:26,43 |
| INTA-P0-03 | P0 antes de staging | Motores fiscales/IA simulados admiten únicamente loopback | BLOQUEO | Diseñar sandbox remoto verificable en tarea autorizada; no túneles ni cambiar flags para eludir guardas | services/fiscal/safety.ts:7; services/ai/registry.ts:17 |
| INTA-P0-04 | P0 antes de staging | CORS permite dominios comerciales fijos | PENDIENTE | Política específica de entorno y pruebas sin conceder orígenes productivos a staging | apps/api/src/index.ts:108,116 |
| INTA-P0-05 | P0 antes de staging | No existe loader remoto sintético aprobado ni inventario de secretos almacenados | BLOQUEO | Base vacía exclusiva, fixtures mínimos validados, sin copiar dumps reales o credenciales cifradas de producción | scripts/run-db-command.mjs; scripts/staging/safety.mjs:34 |
| INTA-P1-01 | P1 antes de build remoto | Frontend tiene fallback a API productiva | MITIGADO SÓLO EN BUILD LOCAL | Bindings explícitos, revisar artefactos/manifest y no usar workflows productivos para staging | apps/web/src/lib/api.ts:14; apps/pos/src/lib/api.ts:12 |
| INTA-P1-02 | P1 antes de PR | CI no ejecutaba todos los contratos Node ni validaba landing | CORREGIDO LOCAL | CI ahora incorpora 21 contratos Node, landing offline y migración repetida; falta CI remoto | .github/workflows/ci.yml |
| INTA-P1-03 | P1 operacional | Disco raíz inicialmente escaso | CONTROLADO LOCAL | Se limpiaron únicamente caches reproducibles documentadas; verificar capacidad antes de cada entrega | capacity-recovery.json |
| INTA-P1-04 | P1 seguridad | Wrapper no intercepta comandos directos ni valida todas las credenciales guardadas | LIMITACIÓN EXPLÍCITA | No arrancar API/worker remoto; wrapper no sustituye firewall, revisión ni controles de negocio | scripts/staging/safety.mjs:34,39 |
| INTA-P1-05 | P1 externo | Tarifas, cuotas, backups externos y capacidad desconocidos | PENDIENTE | Consultar cotizaciones oficiales fechadas; prueba restore en entorno autorizado; no SLA por resultados locales | COSTOS-INFRAESTRUCTURA.md |

## Validación real

Los logs se guardan progresivamente, con nombres exclusivos y lock para evitar suites incompatibles simultáneas. Una segunda ejecución fue rechazada por el lock; no se inició una segunda migración. Se conserva esa incidencia. Las primeras 45 pruebas de guardas pasaron; después se añadieron 5 casos para credenciales fiscales alternativas y flags de correo/seed. Los totales finales y resultados exactos se encuentran en VALIDACION.md y DELIVERY; los conteos iniciales no se presentan como conteos finales.

Guard drill: diez configuraciones/operaciones esperadas; probe read-only, migración inicial y repetida sobre DB exclusiva; invariancia pública y del journal tras repetición/rechazos. Guard build real ERP/POS completado sin secretos runtime y con HTTP externo bloqueado en el child. Sin llamadas facturables. Restauración histórica: 158 tablas comparadas, datos/columnas/constraints/índices/secuencias iguales después de dos migraciones; cobertura limitada al fixture, no a datos de clientes. No se añadieron migraciones ni se modificaron checksums históricos.

Node22.23.5, pnpm11.13.1, PostgreSQL16.16. Instalación frozen-lockfile comprobada. Typechecks API/ERP/POS/migraciones, suites API/PG/Node, builds, landing, migraciones repetidas e histórico quedan registrados por comando y exit real. Los tests de fallos esperados/503/rollback no son disponibilidad productiva. Las advertencias de build y de mocking heredadas se conservan, sin esconderlas ni convertirlas en errores de negocio.

## Diseño y procedimiento

Consultar ARQUITECTURA-STAGING.md, GUIA-FUNDADOR-MOVIL.md, CHECKLIST-EXTERNO.md, INTEGRACION-GIT.md, RECUPERACION-ROLLBACK.md y COSTOS-INFRAESTRUCTURA.md. Resumen: proyectos estáticos ERP/POS/landing exclusivos, API independiente, PG16 vacío con roles/secretos propios, storage/backups separados, PostgreSQL como cola, workers/crons apagados, proveedores simulados pendientes de compatibilidad remota. Ningún recurso se aprovisionó.

Aprobaciones: A1 verificación manual de automatizaciones antes de push; A2 autorización separada de push/PR draft; A3 revisión real de CI; A4 recursos/presupuesto/datos/secretos aislados y compatibilidad staging resuelta; A5 deploy staging explícito; A6 recuperación/cambio de destino; A7 proceso independiente productivo. Las guías no son permisos para ejecutar esas acciones ahora.

## Costos y límites de evidencia

No hay tarifas actuales verificadas, identidad de servicios, DNS, roles, snapshots externos, deploy hooks o credenciales revisadas. Costos desconocidos permanecen desconocidos. Se ofrecen opciones sin importes inventados y enlaces de consulta oficial. Ninguna prueba local implica capacidad, RPO/RTO ni SLA productivo. Los controles de FE002, NOM004 y políticas pendientes permanecen vigentes.

## Archivos y cierre

ARCHIVOS-MODIFICADOS.txt y el diff final enumeran los cambios exactos. No hay cambios de esquema. Se actualizaron protocolos permanentes y ROADMAP sin sustituir antecedentes. DELIVERY contiene SHA final, hashes, validaciones, preservation, estado de automatizaciones y límites. Bundle completo verificado por clon independiente y git fsck --full; ZIP con evidencias y los 21 bundles previos, manifiesto y SHA256 externo.

GO preparación local no equivale a GO push. NO-GO push hasta comprobaciones externas y autorización nueva. NO-GO staging hasta resolver los bloqueos de runtime/aislamiento, CI remoto y aprobación. NO-GO producción: fuera de alcance, sin QA/INT finales ni habilitaciones. No se declara INT002 final completada.


# Validación final INT-002A

Resultado: **977 unitarias + 763 PostgreSQL + 21 contratos Node = 1761 pruebas aprobadas**. Se preservan 1711 heredadas y se añaden 50 unitarias. Los diez casos de guard drill y tres anchos del informe son comprobaciones adicionales, no se suman al total de suites.

Node22.23.5 / pnpm11.13.1 / PostgreSQL16.16. Frozen install aprobado; cero dependencias y migraciones nuevas.

| Comprobación | Exit | Segundos |
| --- | --- | --- |
| typecheck-api-final | 0 | 10.937 |
| typecheck-erp-final | 0 | 10.789 |
| typecheck-pos-final | 0 | 4.593 |
| typecheck-migrations-final | 0 | 4.543 |
| unit-final | 0 | 16.16 |
| postgres-final | 0 | 80.298 |
| contracts-final | 0 | 0.189 |
| build-erp-final | 0 | 6.636 |
| build-pos-final | 0 | 5.253 |
| migration-repeat-final1 | 0 | 1.399 |
| migration-repeat-final2 | 0 | 1.483 |

Landing: ocho HTML, JavaScript y JSON-LD/local assets validados offline; scripts externos no descargados ni probados. Build guardado ERP/POS pasó además con entorno público depurado y preloader HTTP. Probe local de sólo lectura no cambió datos. Guard drill: diez resultados esperados, invariancia tras migración repetida y bloqueos. Histórico: restore sintético NOM003 de158tablas y dos migraciones sin cambios comparables; alcance poblado limitado al fixture.

HTML del informe probado con Chromium real a390,820,1280, filtro, Enter para abrir/cerrar secciones y sin overflow. No representa un recorrido de aplicación staging ni prueba de servicios remotos.

La ejecución verified inicial aprobó972unitarias (45nuevas),763PG y21Node antes de ampliar5casos. La ejecución final volvió a correr todo con977unitarias. Un intento simultáneo fue rechazado por lock y quedó en validation-lock-refusal.log; no se inició migración concurrente. No hubo fallos finales. Los warnings heredados y fallos simulados esperados permanecen en logs. CI remoto no ejecutado; no hay URL de CI/PR/despliegue.
