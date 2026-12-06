# OPS-002 — Integridad de migraciones y protección de credenciales

5 diciembre2026. Base OPS001 `67bcee0b7e8e3ced388312f37116a047ff0ac7bc`. Rama `fix/ops-002-migration-integrity`. SHA final y hashes verificables en DELIVERY.json. Sin push, PR, despliegue, producción, credenciales reales, cobros, emisiones, IA facturable o FE002. Se conservan los15 bundles originales y todas las fuentes de pruebas heredadas.

## Resultado ejecutivo

El migrador deja de reproducir backfills de negocio cada vez que arranca la API. Inicializa bases vacías mediante una unidad atómica, registra identidades/checksums y reconoce unidades completadas sin volver a escribirlas. Las bases históricas pobladas **no se adoptan por inferencia**: requieren evidencia explícita de una estructura conocida. La adopción declara solamente estructura, nunca ejecución de transformaciones históricas. Un checksum o esquema diferente bloquea la operación.

Se elimina de la ruta ejecutable la copia de Plemsi plaintext a una columna llamada encrypted y su habilitación automática. La lectura fiscal y las altas de claves usan envoltura AES-GCM estricta. Existe un componente interno de transición revisada por empresa, con HMAC, identidad de aprobación, transacción y auditoría; **no tiene endpoint ni ejecución automática**.

GO técnico e integridad **locales**, dentro de los escenarios sintéticos documentados. GO de controles locales de seguridad; NO-GO de seguridad externa, operación y producción hasta revisión de datos, roles, custodia de claves e infraestructura. Las pruebas no aprueban políticas contables/laborales ni habilitación fiscal.

## Auditoría integral

Se extrajeron mediante AST los268 literales SQL del migrador original; se conservan en migration-matrix.json con referencia al SHA OPS001 y línea original. Matriz CSV/HTML incluye también ubicación actual y checksum SHA256.

| Grupo | Cantidad | Tratamiento |
|---|---:|---|
| DDL y validaciones estructurales |249| Código congelado en migrations/legacy-structure.ts; solo bootstrap con base vacía, nunca sobre datos históricos por repetición |
| Defaults iniciales heredados |6| initial-seeds.ts, solo en la misma transacción de bootstrap vacío; sin cambiar valores ni aprobar normativa |
| Backfills/transformaciones históricas |13| Catálogo deferred-transformations.json; estado blocked, sin SQL ejecutable ni flag de aprobación genérica |
| Instaladores SEC/PAY/SUB/COM/FIN/FE/AI/NOM/OPS |12| Conservados; anidados mediante savepoints en bootstrap, checksums y registro; no volver a ejecutarlos sobre bases históricas |
| Esquema Drizzle inicial |1 snapshot| SQL versionado generado con drizzle-kit0.31.11 desde los modelos existentes, sin leer configuración .env ni contactar servicios |

No confundir DDL con seguridad de repetición. Por ejemplo, las conversiones de fechas de remisiones solo son admisibles aquí con tablas vacías; DROP NOT NULL de Bold es la nulabilidad heredada para registro posterior al pago, no un borrado de datos. No se agregan DROP TABLE/COLUMN ni reparación destructiva sobre históricos. Los instaladores contienen funciones/triggers con UPDATE/DELETE como parte de controles de negocio: eso no significa que el migrador ejecute esas operaciones sobre documentos.

### Hallazgos específicos

Las líneas siguientes pertenecen al migrador **original en el SHA OPS001**; el archivo actual es un dispatcher pequeño.

| Operación original | Referencia original | Riesgo | Corrección / estado |
|---|---|---|---|
| INSERT product_subscriptions desde tenants | migrate.ts:53, legacy0005 | Crear derechos a partir de estado legado en cada arranque | Diferida; ninguna inferencia de contratación nueva |
| Backfill consecutivos por máximo de asientos | migrate.ts:152, legacy0031 | Reescritura de contadores y mezcla con recuperación histórica | Diferido; escritores FIN existentes conservados, sin recalcular históricos |
| Creación de hub interno | migrate.ts:249, legacy0048 | Alta comercial/administrativa fuera de migración estructural | Diferida; no crear empresas durante arranque |
| Correcciones de identificaciones de clientes | migrate.ts:490–493, legacy0114..0117 | Reparación global por identificador, sin alcance/consentimiento por empresa | Diferidas, no normalización heurística |
| Estados de citas | migrate.ts:573–575, legacy0143..0145 | Conversión de datos existente | Diferida, requiere especificación y diagnóstico |
| Vigencia interna a100 años | migrate.ts:597, legacy0158 | Cambio de política/vigencia por ejecución técnica | Diferido; no alterar contratos/vigencias |
| Copia de clave Plemsi y habilitado=true | migrate.ts:623, legacy0169 | Plaintext, formato ambiguo y activación automática | Eliminada del SQL ejecutable; transición interna explícita y lectura estricta |
| Backfill plan_features | migrate.ts:691, legacy0188 | Crear permisos desde JSON histórico durante arranque | Diferido; permisos/planes existentes intactos |
| sec004_integrity_installation UPSERT | tenant-integrity.ts:180 | Cambiar installed_at/hashes cada ejecución | Instalador solo inicial; adopción conserva fila completa |
| Defaults contables, tributarios y nómina | legacy0129/0197/0227/0229/0230/0232 | Sembrado mezclado con DDL, valores no son nueva validación especializada | Separados y permitidos solo en vacío; los valores heredados no se modifican |

### Otras rutas auditadas

- packages/db/package.json: `push` y siete comandos seed ahora pasan por scripts/run-db-command.mjs. Exigen URL explícita loopback, base doravia_test_*, PostgreSQL16 real y aprobación QA. El push además rechaza tablas públicas con filas. Fuera de ese ámbito se bloquean; no existe ruta CLI de seed productivo habilitada por esta tarea.
- scripts/run-api-postgres-integration.mjs: conserva su lock de reset y suites serializadas; el reset sintético incluye doravia_migrations para que un journal de una corrida anterior no falsee la inicialización. No se elimina ninguna prueba.
- p0-pos-postgres.yml declara los consentimientos explícitos de su PostgreSQL efímero; sus aserciones no cambian. Render sigue invocando db:migrate; no ejecuta seeds/push. Su arranque sobre una base histórica sin evidencia ahora falla de forma segura.
- Los módulos seed/index, prod, contador, demo, sync-pos-demo, sync-demo-cosecha, nomina-pruebas y clientes-productos-dian se auditan como operaciones administrativas/sintéticas, con INSERT/UPSERT y en algunos casos UPDATE; no se ejecutaron. seedCommercialPlans permanece insert-only y se conserva byte a byte, incluida su prueba heredada de derechos históricos.
- drizzle.config.ts sigue siendo configuración de desarrollo; el wrapper push usa una configuración temporal que solo toma la URL explícita del proceso, evitando cargar .env. Invocar directamente archivos o herramientas por fuera de los comandos protegidos es una acción privilegiada, no una frontera de autorización contra un administrador con acceso al repositorio.

## Registro versionado y exclusión

Nuevo esquema administrativo `doravia_migrations`, separado de las151 tablas de aplicación:

- `entries`: ID estable, checksum, kind, state, evidencia, digest estructural, rol DB y timestamp. Estados applied/adopted_structure. UPDATE/DELETE bloqueados por trigger. La fecha de adopción es la fecha del registro actual, no la fecha inferida de una transformación antigua.
- `attempts`: UUID, unidad, checksum, running/completed/failed/interrupted, tiempos y código seguro. El fallo no registra SQL, parámetros ni secretos.
- `deferred`:13 identidades/checksums blocked, sin fecha de ejecución. Bloqueadas no equivale a aplicadas.

Identidad principal `ops002/0001-initial-bootstrap`; cada sentencia estructural y default inicial tiene ID congelado derivado de su posición original, no de un ordenamiento dinámico. Los12 instaladores se registran individualmente. La definición principal incluye hashes de SQL, fuentes de instaladores y catálogo COM002; modificación de una definición completada produce MIGRATION_CHECKSUM_MISMATCH antes de efectos.

La sesión advisory directa heredada de OPS001 cubre verificación, bootstrap y adopción. Cada unidad incorpora además un advisory xact lock y relectura de su entrada dentro de la transacción; dos callers concurrentes no ejecutan dos veces el callback. No se mantiene una transacción abierta para HTTP: no hay llamadas externas en migraciones.

Un bootstrap nuevo es una sola transacción, incluidos DDL, defaults, instaladores, registros y digest final. Los begin() de instaladores se adaptan a SAVEPOINT. Antes de modificar una base con esquema vacío de Drizzle se bloquean sus tablas en orden estable con ACCESS EXCLUSIVE y se vuelve a comprobar que no tienen datos. Se cierra así la carrera entre la inspección de vacío y la primera escritura. Una base sin tablas crea su SQL inicial dentro de esa misma transacción. No ejecutar bootstrap mientras una aplicación atiende usuarios.

Un SIGKILL deja running en el registro de intentos, pero PostgreSQL revierte el DDL/datos de la transacción. El siguiente dueño del lock marca el intento huérfano interrupted y recupera la unidad. Un slot aplicado solo hace verificación; no cambia timestamps, suscripciones, consecutivos ni flags.

Para futuras versiones: añadir unidades nuevas con IDs/checksums nuevos y revisión de alcance; no editar ni recalcular la identidad de una definición aplicada, no borrar journal ni usar adopción para ocultar un checksum distinto. Las fuentes del bootstrap quedan congeladas por dependencia: una modificación posterior requiere una estrategia de nueva versión revisada, no un force. Esta entrega implementa la versión inicial y el contrato de unidades, no una herramienta automática para aprobar cambios de negocio futuros.

## Adopción histórica

Sin journal y con datos, el comportamiento normal es MIGRATION_BASELINE_REVIEW_REQUIRED, sin escrituras públicas. No se interpreta CREATE IF NOT EXISTS como prueba de que los datos fueron transformados.

La adopción requiere un JSON explícito con versión1, SHA OPS001, digest estructural exacto conocido, reviewer_id UUID, aprobación schema_only_no_data_transforms y acknowledgement de diferidos. El digest de referencia proviene únicamente de la copia sintética restaurada y verificada de OPS001. Se comprueban columnas/tipos/defaults, constraints, índices, funciones, triggers, enums y especificaciones de secuencias. El documento es una atestación administrativa, **no una firma criptográfica ni autenticación de un revisor humano**. Los reviewer_id de QA son sintéticos.

Solo una estructura idéntica a la referencia conocida se admite en esta versión. Otras estructuras, versiones parciales o divergentes se bloquean; requieren análisis y migración específica, no modificar la referencia para conseguir aprobación. La adopción solo agrega metadata privada y registra adopted_structure; no reproduce los13 backfills ni los defaults o instaladores históricos. Una base compatible estructuralmente puede contener inconsistencias históricas: la adopción no certifica sus datos, credenciales ni contabilidad.

## Credenciales: diseño y compatibilidad

AES-256-GCM heredado: IV aleatorio12 bytes, tag16, master32 bytes base64 y formato hex IV:tag:ciphertext. Se reutilizan las primitivas; se valida representación completa, límites, bytes y autenticación. Se conserva la compatibilidad general `decrypt(plaintext)` porque existe una prueba y contrato no fiscal heredado; **las claves fiscales ya no pasan por ese fallback**.

- credentialFormat distingue missing, gcm_v1, plaintext_candidate y ambiguous. No declara que una forma sea un token válido de Plemsi: la sintaxis real del proveedor sigue pendiente. Textos con separadores/controles o formatos dudosos se restringen para revisión.
- decryptCredential exige envelope válido y autenticado con la clave vigente. No trata texto plano, un tag incorrecto o una clave antigua como una credencial utilizable.
- encryptCredential rechaza envelopes como entrada y limita el presupuesto a8192 bytes de plaintext; el límite del envelope incluye su sobrecarga. No cifrar dos veces. El helper general conserva el roundtrip del payload vacío; una credencial vacía sigue bloqueada.
- get-plemsi-credentials, credenciales de nómina y configuración fiscal usan la frontera estricta. PATCH /empresa/plemsi deja de habilitar automáticamente el proveedor. Conserva el estado previo y no devuelve ni los últimos bytes del ciphertext; devuelve solo formato/configurada. No se modifica ninguna habilitación real.

`credential-transition.service.ts` es un componente interno para un futuro procedimiento autorizado: tenant explícito, fuente elegida, HMAC ligado a tenant y valor, aprobación UUID y reviewed explícito. Bloquea cambio de fuente, destino ocupado, dos fuentes posibles, formato ambiguo, aprobación reutilizada con contenido distinto o clave no autenticable. Bloquea por empresa, actualiza únicamente el almacenamiento de la clave y elimina el campo legacy solo si esa fuente fue aprobada. Preserva ambiente, habilitado, plan y suscripciones. Escribe una identidad de auditoría inmutable en la misma transacción; fallo de auditoría revierte el cifrado. Repetición concurrente aplica una vez.

La autorización operacional del futuro ejecutor **no la concede reviewed=true**. No hay endpoint ni CLI de transición masiva; un proceso autorizado debe comprobar la aprobación y rol del operador antes de llamar este componente. El rol DB queda registrado y la aprobación referencia su expediente. No desplegarlo como acción de usuario sin ese control.

### Rotación y recuperación

El cambio de token del proveedor se obtiene y verifica externamente mediante una tarea autorizada; aquí no se llama al proveedor. La rotación criptográfica ensayada usa una clave anterior explícita y la clave actual, sin modificar process.env ni descifrar dos veces por heurística. Una clave anterior desconocida requiere recuperación/custodia, no cifrar el ciphertext como si fuera plaintext.

**No rotar el master global con este helper fiscal aislado.** Ese master también protege IA, documentos, evidencia de nómina y otros datos; una rotación global necesita inventario completo, ventana/compatibilidad de lectores, custodia y recuperación de todas las clases cifradas. Keyring/key_id y AAD por tenant no se incorporan destructivamente en esta tarea. El envelope v1 no contiene esa vinculación; el aislamiento depende de autorización y consultas por empresa, y el HMAC de transición evita reutilización accidental entre tenants. No se afirma protección contra un administrador de DB/master comprometido.

## Evidencias y validación

Las fuentes de las52 pruebas heredadas y los cinco contratos de backup se conservan byte a byte; no se cambian aserciones. El total heredado es1477:803 unitarias +669 PostgreSQL +5 contratos Node, no1477 tests API.

Resultados finales y logs exactos en DELIVERY.json/test-results.json. Los primeros ensayos válidos se conservan junto a los finales. `release-drill`, `release-history` y los logs finales identifican la definición final; fixtures de desarrollo con checksums anteriores se conservan, no se adoptan automáticamente ni se borran para dar verde.

Validaciones realizadas: bootstrap desde base sin tablas y desde esquema Drizzle vacío; concurrencia de migradores reales; SIGKILL/rollback/recuperación; rollback de transición; formatos/clave incorrectos; aislamiento; route administrativo real; repetición y restore seguido de migración; suites completas API; contratos Node; instalación frozen Node22/pnpm11.13.1; typechecks API/ERP/POS/migraciones; builds ERP/POS; landing y navegador local. Las pruebas con proveedores simulados no validan contratos externos.

Comparaciones históricas abarcan las151 tablas públicas con conteos y hashes de filas, columnas, constraints, índices y estados de secuencias. Se comprueba además digest de funciones/triggers/enums y las tres tablas del registro. Al adoptar se permite únicamente la creación esperada de metadata administrativa; en las repeticiones y tras restore ni siquiera esa metadata cambia. No se vuelve a usar el alcance de18 tablas como prueba de invariancia completa.

El dump cifrado AES-GCM y sus huellas se conservan; la clave queda fuera del ZIP/Git en /workspace/ops-002-private/backup.key, modo0600. La comparación declara la canonización estrecha heredada OPS001 de un cast de arrays de literales PostgreSQL; conserva definiciones crudas y no elimina predicates. No se mide RPO/RTO productivo ni PITR externo. El backup no acredita roles/ACL productivos ni objetos/adjuntos externos.

## Riesgos y decisiones pendientes

1. Bases reales no inspeccionadas: formatos, duplicados, credenciales legacy, versiones y datos inconsistentes desconocidos. No hay autorización para consultarlas en esta tarea.
2. Bases diferentes de la referencia OPS001 se bloquean; preparar diagnóstico/migración específica en staging autorizado. No ejecutar push/seed para corregir un bloqueo.
3. Separar rol DDL/journal del rol runtime y revisar grants/TLS/IAM externos. El propietario de DB puede alterar triggers/journal; no se afirma resistencia frente a ese actor privilegiado.
4. Revisar el expediente y autorización humana antes de una transición; clave global y registros cifrados completos requieren plan de rotación específico. El fallback general no fiscal aún existe por compatibilidad, no habilitarlo para credenciales nuevas.
5. Restricciones FE002, políticas financieras/laborales, cierre anual y demás bloqueos OPS001 permanecen. No se conceden precios, planes o nuevos derechos por migración.
6. Los15 bundles históricos siguen intactos; el ZIP original COM002 continúa no recuperado, su contenido recuperado se preserva como tal. Incidentes AI001/AI002/NOM001 conservan su estado documentado.
7. Presupuestos/locks/consultas de inspección son mediciones locales. SCALE002 debe evaluar tiempos de adquisición, catálogo de schemas, cardinalidad y contención. No se promete capacidad productiva.

Los P0 de repetición de backfills y de copia/uso fiscal plaintext están corregidos en la ruta local implementada, con pruebas específicas; no se declara saneado ningún dato real ni completada una rotación/habilitación externa.

## Alcances adicionales de la revisión final

Los bundles estructurados de credenciales de pagos (services/pagos/index.ts, providers/bold.ts y routes/pagos-cotizacion.ts) también pasan por decryptEncrypted, sin fallback plaintext; se retira el preview de sufijos. No se cambian contratos, cobros, firmas ni habilitaciones de webhooks, ni se realizan solicitudes reales. La lógica de esos circuitos heredados no se declara auditada integralmente por OPS002: PAY/COM y validación de contratos mantienen su alcance y bloqueos.

Readiness OPS001 sigue verificando presencia de tablas y conexión, no cada checksum. El arranque Render configurado ejecuta migrate antes de API y falla si el journal no es válido. Ejecutar API.start o un CLI directamente por fuera de esa ruta es una acción administrativa que requiere haber validado previamente el migrador; el navegador local acredita disponibilidad HTTP, no aprobación automática de la historia. No se da un GO externo por una respuesta200 de /ready.

Las fuentes de SQL estructural y los seis defaults fueron comparadas contra su AST original:255 cuerpos idénticos. No se alteran valores de planes, políticas ni controles FIN/SEC/FE para lograr compatibilidad.

## Recuperación del entorno —6 diciembre2026

La implementación y las mediciones finalizaron el5 diciembre. El entorno se reinició antes del empaquetado final: se perdieron únicamente el runtime/dependencias y PostgreSQL efímeros de /dev/shm. Se conservaron repositorio, cambios,15 bundles, logs completos, capturas, backup cifrado, clave separada y las pruebas ya terminadas. Se verificaron nuevamente hashes y resultados persistentes. No se reconstruyó código ni se atribuyen nuevas ejecuciones de suites al6 diciembre. La pérdida del runtime no acredita recuperación externa: el restore fue comprobado antes del reinicio y su evidencia/archivo están intactos. Ver recovery-2026-12-06.json. Un intento adicional de lectura con Chromium nativo se bloqueó y se terminó tras espera acotada; la causa no está establecida y se conserva stderr/incidente. El HTML actualizado pasó lectura estática de268 filas/13 diferidas. No se atribuye éxito de navegador nuevo al6 diciembre; las comprobaciones funcionales completas y capturas del5 siguen preservadas.

## Resultados finales verificables

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Unitarias |824 aprobadas,37 archivos;803 heredadas+21 nuevas | unit-delivery.log |
| PostgreSQL |683 aprobadas,17 archivos;669 heredadas+14 nuevas | postgres-delivery.log |
| Contratos Node backup |5 heredados aprobados, fuente intacta | contracts-delivery.log |
| Contratos Node comandos |6 nuevos aprobados | contracts-delivery.log |
| Total |1507 API +11 contratos =1518 | test-results.json/DELIVERY |
| Frozen install |Node22.23.5, pnpm11.13.1, aprobado | frozen-install-final.log |
| Typechecks |API, ERP, POS y migraciones aprobados | typecheck-*-delivery.log |
| Builds |ERP/POS aprobados | build-erp-delivery.log/build-pos-delivery.log |
| Navegador/landing |18 checks comerciales/sintaxis, red externa bloqueada | browser/commercial-browser-regression.json |
| API real |390/1280px, readiness200, métricas sin auth401, SIGTERM0 | browser/operations-browser.json; shell comercial interceptado |
| Inicialización, concurrencia, SIGKILL |DDL/datos revertidos, recuperación1 efecto | release-drill/migration-drill-results.json |
| Historia |151 tablas sin cambios; sin evidencia rechazada | release-history/adoption-results.json |
| Restore+migrate×2 |151 públicas+3 registry intactas | release-history/restore-followup-results.json |
| Protección de comandos |push poblado y seed fuera de QA rechazados | command-negative-checks.json |
| URL faltante |Exit1, sin carga implícita .env | explicit-url-check.json |
| Heredadas |52 fuentes idénticas,0 eliminadas;5backup intactos | inherited-tests.json |

Los rechazos esperados no se cuentan como suites fallidas: se preservan sus exit1 y códigos. Se conserva el primer intento de generación de SQL con flags incompletos, corregido con dialect/schema explícitos; no se ocultó ese log. Los fixtures intermedios conservan checksums de sus definiciones temporales; la prueba final usa release-drill/release-history y no borra los anteriores. Sigue abierto el warning vi.mock heredado.

**Decisiones:** GO técnico local; GO integridad local para los escenarios demostrados; GO controles locales de seguridad y NO-GO de seguridad externa; NO-GO operacional; NO-GO producción. No es autorización para integrar, desplegar, adoptar una base real o ejecutar una transición. El journal no certifica datos históricos ni normativa. Informe, matrices y runbook deben revisarse junto con los fallos y limitaciones.

## Referencias actuales
- `packages/db/src/migrate.ts:1`.
- `packages/db/src/migrations/runner.ts:5,8`.
- `packages/db/src/migrations/registry.ts:4,6,7,13,15`.
- `packages/db/src/migrations/bootstrap.ts:6,7,8,9,11`.
- `packages/db/src/migrations/schema-evidence.ts:3,5,6,16`.
- `apps/api/src/services/encryption.ts:3,4,5,6,8,11`.
- `apps/api/src/services/credential-envelope.ts:4,5,6,7,9,10`.
- `apps/api/src/services/credential-transition.service.ts:6,7,8`.
- `apps/api/src/routes/empresa.ts:307,334,350,373`.
- `scripts/run-db-command.mjs:4,6,7`.
- `scripts/run-api-postgres-integration.mjs:83`.
