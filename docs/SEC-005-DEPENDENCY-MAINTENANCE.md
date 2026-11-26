# SEC-005 — Mantenimiento y actualización segura de dependencias

Fecha: 26 de noviembre de 2026. Repositorio: `AndresDiaz02/doravia`.
Base comprobada: `fix/sec-004-tenant-data-integrity`, SHA `5b23730930e714704a35c3ad4c8882e1a1eecd1d`.
Rama local: `fix/sec-005-dependency-maintenance`.
El SHA final y los hashes del bundle se entregan en el manifiesto externo al commit.

## Resumen y decisión

**GO para revisión e integración posterior controlada de SEC-005.** Se resolvieron las alertas críticas y altas tanto de producción como de desarrollo en la auditoría ejecutada. Las alertas moderadas restantes siguen visibles y requieren tratamiento. Esto no convierte en GO el lanzamiento comercial: continúan los condicionantes de SEC-004 y el bloqueo externo de INT-002.

No se hizo push, PR, merge hacia main, despliegue ni conexión a producción. Se conservaron todos los archivos anteriores de aplicación, autorización, migraciones y pruebas. Solo cambian manifiestos, configuración local de dependencias, lockfile, tres archivos nuevos de pruebas y este informe. No se integró PR #1.

## Auditoría antes y después

Se ejecutaron `pnpm audit --json` y `pnpm audit --prod --json` contra el registro público, sin ignore rules ni exclusiones de seguridad. Las alertas son entradas de módulo/advisory del árbol resuelto: no equivalen a vulnerabilidades explotables demostradas ni necesariamente a CVE diferentes. El alcance producción incluye los workspaces web y POS, además de API/DB.

| Alcance | Momento | Críticas | Altas | Moderadas | Bajas | Total |
|---|---|---:|---:|---:|---:|---:|
| Producción, AUD-001 | Auditoría anterior | 1 | 9 | 32 | 2 | 44 |
| Producción, SEC-005 | Antes | 1 | 9 | 32 | 2 | 44 |
| Producción, SEC-005 | Después | 0 | 0 | 10 | 0 | 10 |
| Producción + desarrollo | Antes | 4 | 16 | 45 | 3 | 68 |
| Producción + desarrollo | Después | 0 | 0 | 11 | 0 | 11 |

La medición inicial coincide con las 44 alertas de AUD-001 (`/workspace/doravia-audit-report/informe.txt:84` y su `evidencias/dependencies-audit.json`). Se conserva una copia del JSON anterior. Los resultados actuales completos están en `before-prod.json`, `before-all.json`, `after-prod.json`, `after-all.json`. Audit termina con código 1 mientras queden alertas: no se alteró ese comportamiento para aparentar un resultado sin hallazgos.

Las críticas iniciales eran proxy-addr, Vitest y dos entradas de tinypool. La eliminación de Nodemailer quita su árbol vulnerable sin introducir otro transporte; el transporte realmente utilizado ya era Resend. La versión oficial de SheetJS corrige los dos rangos afectados de XLSX sin sustituir todas las APIs de exportación/importación.

## Dependencias directas y herramientas

Las versiones siguientes son **resueltas**, no solo rangos declarados. La lista por workspace y alcance está en `direct-changes.json`; el árbol final y rutas transitivas en `after-tree.json` y `dependency-paths.json`.

| Paquete | Anterior → actual | Alcance y justificación |
|---|---|---|
| express | 4.22.2 → 4.22.3 | Producción API; parche de Express 4, conservando rutas, middleware y tipos 4. No se migra a Express 5. |
| multer | 2.2.0 → 2.5.0 | Producción API; corrige los rangos afectados de uploads, incluidos abortos, nombres de campos y límites. Se conservan memoryStorage y límite de 5 MiB. |
| xlsx | 0.18.5 npm → 0.20.3 oficial CDN | Producción API; evita Prototype Pollution/ReDoS de versiones antiguas, conservando la API SheetJS usada por la aplicación. |
| nodemailer | 9.0.5 → eliminado | No hay imports ni uso SMTP en el código. `email.service.ts` utiliza Resend. Evita actualizar a Nodemailer 10 sin una necesidad funcional. |
| @types/nodemailer | 6.4.24 → eliminado | Tipos sin consumidor después de verificar que Nodemailer tampoco tenía consumidor. |
| vitest | 2.1.9 → 4.1.12 | Desarrollo API. 2.x tiene alerta crítica y las correcciones posteriores de mocks exigen ≥4.1.11; 3.2.7 todavía queda dentro de ese rango moderado. La actualización mayor se justifica y se valida con todas las pruebas. |
| vite | 5.4.21 → 6.4.6 | Desarrollo ERP/POS; parches no disponibles en Vite 5 para rangos detectados. Vite 6 satisface Vitest 4 y plugin React 4. Se evita saltar a Vite 8. |
| vite, peer de Vitest | indirecto Vite 5 → directo dev 6.4.6 en API | Selección explícita del peer requerido por Vitest; evita que el test runner resuelva automáticamente otra rama mayor. No es una nueva dependencia de producción. |
| postcss | 8.5.15 → 8.5.33 | Desarrollo ERP/POS; corrige lectura de sourcemaps/rutas. También se actualizan sus copias transitivas afectadas. |
| react-router-dom | 6.30.4 → 6.30.6 | Producción ERP/POS; corrige el aviso de open redirect/XSS con parche de la misma rama. Dos alertas de react-router requieren 7.x y permanecen documentadas. |
| drizzle-kit | 0.28.1 → 0.31.11 | Desarrollo DB; sustituye el esbuild principal vulnerable del CLI por una rama corregida. Al ser pre-1.0 se considera cambio potencialmente incompatible. Se validaron bootstrap de schema, todas las pruebas PostgreSQL y migraciones repetidas. No se alteró Drizzle ORM ni el esquema fuente. |
| packageManager | sin pin → pnpm@11.13.1 | Raíz; coincide con CI y permite repetir la selección del gestor. No cambia workflows ni configuración de proveedores. |

Archivos: `apps/api/package.json:22`, `:26`, `:31`, `:46`; `apps/web/package.json`, `apps/pos/package.json`, `packages/db/package.json`, `package.json` y `pnpm-lock.yaml`.

### Parches transitivos controlados

`pnpm-workspace.yaml:9` fija únicamente selectores y ramas afectadas, dentro de sus mayores existentes. Actualizar manifiestos directos conservaba algunas resoluciones antiguas. No se utilizó `audit fix --force`, una actualización global a latest ni overrides mayores de OpenTelemetry/UUID/esbuild.

| Dependencia | Resolución inicial → seleccionada | Motivo |
|---|---|---|
| express→proxy-addr | 2.0.7 → 2.0.8 | GHSA-jqcg-44mw-7w3h, crítica de confianza IPv4/IPv6. |
| express→body-parser | 1.20.5 → 1.20.9 | Rangos DoS y límites de parsing. Se mantiene rama 1.20. |
| qs | 6.15.2 → 6.16.2 | Parsing de arrays/bracket keys y rangos DoS corregidos. |
| postcss | 8.5.15 → 8.5.33 | Evita conservar copias transitivas de PostCSS con sourcemaps vulnerables. |
| nanoid | 3.3.15 → 3.3.20 | Generadores con bucles ante tamaños inválidos. Mantiene rama 3. |
| browserslist | 4.28.4 → 4.28.7 | Crecimiento de memoria y tratamiento de estadísticas no confiables. |
| source-map-js | 1.2.1 → 1.2.4 | DoS con secciones de sourcemaps. |
| ip-address | 10.4.0 → 10.7.6 | Clasificación de IPv6, subredes y límites de diagnóstico; mantiene mayor 10. |
| baseline-browser-mapping | 2.10.38 → 2.11.0 | Terminación del proceso con entradas inválidas; mantiene mayor 2. |
| postcss-selector-parser | 6.1.4 → 6.1.5 | Parche de la copia transitiva afectada; mantiene mayor 6. |

Las selecciones y sus integridades están versionadas en el lockfile; no ocultan los advisories. Revaluar estos selectores cuando sus padres incorporen las correcciones para no congelar indefinidamente paquetes innecesariamente.

## Revisión de paquetes prioritarios y alcanzabilidad

- **proxy-addr/Express/body-parser:** usados por la API. `apps/api/src/index.ts` configura trust proxy=1; no se demostró que esa configuración concreta sea explotable por la vulnerabilidad de subredes mal expresadas. Sí se reprodujo el defecto de la biblioteca 2.0.7 con direcciones de documentación y se verificó su corrección en la dependencia que carga Express. `proxy-regression-before.json`, `proxy-addr-advisory.json`, `dependency-proxy.test.ts` y pruebas HTTP acreditan la diferencia. La topología real de proxies/rate limiting sigue fuera de esta validación local.
- **Multer/XLSX:** utilizados efectivamente en importación de clientes/productos; XLSX también en exportaciones y reportes. Se ejecutan los routers reales con JWT y datos sintéticos. Los límites de filas/columnas y las cabeceras prohibidas de `lib/spreadsheet-import.ts` siguen intactos.
- **Nodemailer:** era una dependencia de producción sin uso detectado; eliminada con sus tipos. El envío de correo continúa en `services/email.service.ts:1` con Resend 6.16.0. Las pruebas simulan su SDK; no se envió correo real.
- **Autenticación:** bcryptjs 2.4.3 y jsonwebtoken 9.0.3 no tuvieron alertas en esta auditoría y no se actualizaron innecesariamente. Se conservaron las pruebas SEC-003 y se añadieron login, contraseña incorrecta, refresh de un solo uso y token renovado aceptado por authenticate.
- **PostgreSQL:** postgres 3.4.9 y drizzle-orm 0.45.2 permanecen sin cambios y sin alertas propias detectadas. `packages/db/src/client.ts` usa postgres-js; el advisory de instrumentación `pg` de Sentry no significa que ese sea el driver de Doravia. Las dependencias del CLI Drizzle se evalúan como desarrollo, no como una actualización del driver ni del esquema.
- **PDF:** PDFKit 0.15.2 permanece sin cambios. Se generó una factura PDF real mediante el servicio de aplicación, verificando encabezado `%PDF-`, cierre `%%EOF` y contenido no vacío; ese buffer se entrega al transporte Resend simulado.

## SheetJS, procedencia y alternativas evaluadas

La publicación npm de `xlsx` sigue en 0.18.5. Se adoptó la distribución oficial versionada `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`, con versión 0.20.3 y SHA512 en `pnpm-lock.yaml:3042`. El CDN respondió 200 y pnpm descargó el artefacto; la instalación limpia lo verificó con la integridad bloqueada. No se suprimieron alertas de XLSX ni se cambió de nombre el paquete para eludir el scanner. La ausencia de alertas no certifica ausencia de futuros fallos.

Se consideraron ExcelJS 4.4.0 y el reempaquetado `@e965/xlsx` 0.20.3. ExcelJS requeriría adaptar APIs de lectura/escritura síncronas, plantillas y todas las exportaciones, además de auditar su propio árbol. El reempaquetado añade otro publicador a la confianza del suministro sin aportar una versión distinta a la oficial utilizada. Se conserva SheetJS oficial para minimizar cambios funcionales. No se declara que un sustituto sea seguro solo por su nombre o mantenimiento aparente.

Riesgo operativo: una instalación sin caché necesita disponibilidad del CDN oficial. No se vendorizó un binario dentro del repositorio. La prueba frozen se realizó desde caché íntegra, por lo que demuestra reproducibilidad offline con esa caché, no disponibilidad futura del CDN.

## Alertas restantes y tratamiento recomendado

Producción conserva 10 entradas moderadas; desarrollo añade una de esbuild. Se incluyen rangos, versiones, todas las rutas del árbol y URLs en `remaining-advisories.json`. Ninguna está ignorada o marcada como resuelta.

| Módulo instalado | Versión corregida informada | Evaluación y tratamiento |
|---|---|---|
| uuid 8.3.2, por node-cron 3.0.3 | ≥11.1.1 | El aviso afecta límites de buffers en v3/v5/v6. Las llamadas observadas de node-cron son uuid.v4 (`node-cron/src/scheduled-task.js:19`, `storage.js:11`). No se reemplaza UUID mayor debajo de un consumidor antiguo. P2: actualizar node-cron en tarea separada, ensayando timezone, solapamientos y ejecución duplicada. No se afirma que el scheduler global quede auditado. |
| react-router 6.30.6, dos advisories | ≥7.18.0 | Uno afecta navegación/open redirects y otro hidratación SSR. ERP/POS son SPA Vite; no hay despliegue SSR validado. El aviso de navegación requiere revisar destinos no confiables, aunque el parche de react-router-dom ya elimina otro aviso. P1: migración explícita a Router 7 con pruebas de navegación, redirects, permisos y enlaces manipulados. No se fuerza por override bajo Router 6. |
| @opentelemetry/core 1.30.1, por Sentry 8.55.2 | ≥2.8.0 | Baggage con asignación no acotada. Sentry es condicional a SENTRY_DSN (`index.ts:4`), cuyo estado productivo no se consultó. P1: actualizar Sentry/OTel conjuntamente y validar propagación, límites y rendimiento con transporte simulado; comprobar configuración real antes del lanzamiento. No se trata como inocua por ser transitoria. |
| @opentelemetry/instrumentation-pg 0.50.0 | ≥0.73.0 | Parte del aviso compartido de SQL/instrumentación. Doravia usa postgres-js, no pg; verificar integraciones efectivamente activas y datos capturados. P1 junto con Sentry. |
| @opentelemetry/instrumentation-mysql2 0.45.0 | ≥0.67.0 | Incluida por Sentry, sin imports de aplicación a mysql2 identificados. P1: actualizar SDK y revisar captura sensible; no sustituir el paquete aisladamente bajo el SDK antiguo. |
| @opentelemetry/instrumentation-knex 0.44.0 | ≥0.65.0 | Misma familia; sin uso directo de Knex identificado. Mismo tratamiento. |
| @opentelemetry/instrumentation-mysql 0.45.0 | ≥0.67.0 | Misma familia; sin uso directo identificado. Mismo tratamiento. |
| @opentelemetry/instrumentation-mongoose 0.46.0 | ≥0.67.0 | Misma familia; no es el ORM de Doravia. Mismo tratamiento. |
| @opentelemetry/instrumentation-tedious 0.18.0 | ≥0.40.0 | Misma familia; no es el driver de Doravia. Mismo tratamiento. |
| esbuild 0.18.20, solo desarrollo, loader legado de drizzle-kit | El audit final informa ≥0.24.3 | La copia principal de Drizzle fue actualizada, pero `@esbuild-kit/esm-loader→core-utils` mantiene esta copia. No se usa como servidor público en las pruebas. P2: sustituir/retirar el loader legado desde una versión compatible del CLI. No forzar esbuild 0.25 debajo de una API 0.18 sin validar. No exponer Studio/servidores de desarrollo a redes no confiables. |

Fuentes: el inventario JSON contiene GHSA-w5hq-g745-h8pq, GHSA-wrjc-x8rr-h8h6, GHSA-337j-9hxr-rhxg, GHSA-8988-4f7v-96qf, GHSA-qqmp-wf37-98f9 y GHSA-67mh-4wv8-2f99. Las seis instrumentaciones son entradas por paquete del mismo advisory; no se cuentan como seis CVE independientes.

## Validación por grupos y final

Las actualizaciones y las pruebas funcionales/finales se ejecutaron con **Node 22.23.5 y pnpm 11.13.1**, coincidiendo con el mayor Node 22 y la versión exacta de pnpm de `.github/workflows/ci.yml`. La auditoría inicial utilizó las herramientas presentes al abrir el entorno (Node 24.22.3/pnpm 11.25.0); las auditorías posteriores y la instalación reproducible utilizaron el toolchain de CI. No se cambió el workflow, no se ejecutó CI remoto y no se valida aquí otra versión de Node 22. Se usó PostgreSQL 16 efímero, literal loopback y base `doravia_test_sec005`; las barreras del runner existente no se deshabilitaron.

| Etapa | Validación y resultado |
|---|---|
| Grupo 1: runtime y XLSX | 339 unitarias existentes, typecheck API, 5 nuevas de documentos; PostgreSQL 111/111 después de corregir una expectativa nueva que confundía `creados` con `importados`. Ningún cambio de aplicación para ajustar esa prueba. |
| Grupo 2: herramientas/frontend | 344 unitarias y 111 PostgreSQL aprobadas con Vitest 4; auditoría intermedia conservada. |
| Grupo 3: transitivas | 344 unitarias y 111 PostgreSQL aprobadas; auditoría final 0 críticas/altas. |
| Instalación limpia | `pnpm install --frozen-lockfile --offline` en `/tmp/sec005-repro` sin node_modules iniciales: 515 paquetes de caché, 0 descargas, exit 0; SHA256 del lockfile idéntico antes/después. |
| Typecheck API / ERP / POS en copia limpia | PASS / PASS / PASS |
| Unitarias finales en copia limpia | **347/347**, 24 archivos: 339 anteriores + 8 nuevas |
| PostgreSQL final desde bootstrap limpio | **111/111**, 5 archivos: 107 anteriores + 4 nuevas |
| Build ERP / POS en copia limpia | PASS / PASS |
| Migraciones repetidas | Dos ejecuciones adicionales con exit 0 después del bootstrap y suite; sin cambios al código de migraciones |
| Landing | 6 scripts inline de páginas HTML compilados; 7 páginas locales en Chromium con HTTP 200, título/cuerpo, sin errores JavaScript ni recursos locales fallidos. Toda red externa bloqueada, incluida Google Fonts. No se probaron formularios contra servicios reales. |
| Preservación | 26 archivos anteriores de prueba idénticos byte a byte; todo el código anterior de API/DB/shared/ERP/POS y workflows sin modificaciones |

Las nuevas pruebas son:

- `dependency-documents.test.ts`: round-trip XLSX con tildes, ceros iniciales e importes; rechazo de varias hojas; factura PDF real; adjunto por Resend simulado; escaping y error de transporte simulado.
- `dependency-imports.integration.test.ts`: importación real de clientes XLSX y productos CSV con aislamiento; actualización de cliente; datos binarios, archivo >5 MiB, campo inesperado y JWT inválido; login/refresh/reutilización rechazada; JSON normal, inválido y demasiado grande; parsing de un salto proxy.
- `dependency-proxy.test.ts`: dos prefijos IPv6 que no deben confiar en IPv4 arbitraria y conservación de subredes IPv4/mapped IPv6 válidas. Se carga el proxy-addr transitivo de Express, sin introducir otra dependencia de producción.

Se conservaron las 27 pruebas de SEC-003, las 65 de SEC-004 y las 15 POS anteriores. Las ocho exportaciones de SEC-004 también pasan con SheetJS actualizado. No hubo envío de correo real, llamadas fiscales, datos de empresas reales ni uso de credenciales productivas.

Evidencias: `final-checks.json`, `final-*.log`, `frozen-install.json`, `landing-validation.json`, `preservation.json`. La suite Vitest 4 advierte de un `vi.mock` anidado ya existente en `plemsi-multi-tenant.test.ts`; pasa actualmente, pero debe subirse al nivel de módulo antes de una versión que lo prohíba. No se editaron ni deshabilitaron esas pruebas para evitar la advertencia.

## Riesgos de compatibilidad y límites

1. Vitest y Vite cambian de mayor; se verificaron tipos, fixtures, mocks, PostgreSQL y builds reales. Esto no sustituye pruebas completas de navegador ERP/POS con todos sus roles y dispositivos. Router se conserva en 6.
2. El CLI Drizzle cambia una versión pre-1.0; la prueba de `push` se limita al bootstrap QA existente. No autoriza ejecutar `push --force` contra una base real, ni valida todos los workflows de Studio/generación. Se conserva el procedimiento de staging y backup anterior.
3. SheetJS depende de un CDN externo versionado y el scanner no asegura inmunidad futura. Reauditar antes de una publicación autorizada.
4. Las moderadas Sentry/Router no desaparecen por su baja alcanzabilidad aparente. Resolver o aceptar explícitamente el riesgo con evidencias de configuración antes del lanzamiento.
5. El primer arranque de PostgreSQL estuvo bloqueado por espacio local. Se limpiaron únicamente node_modules de snapshots temporales y cachés regenerables; los bundles/evidencias se conservaron. Se reutilizó un contenedor QA local detenido y se creó una base nueva exclusiva. No se modificó infraestructura externa.
6. La validación final no mide carga, concurrencia SaaS a escala, integraciones SMTP reales, entrega Resend, DIAN ni automatizaciones productivas. Los bloqueos de INT-002 y las limitaciones de SEC-004 permanecen.

## Archivos y entrega

Modificados: `package.json`, `apps/api/package.json`, `apps/web/package.json`, `apps/pos/package.json`, `packages/db/package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`.
Nuevos: las tres pruebas descritas y este documento.

La entrega externa contiene el informe, auditorías antes/después, árbol y cambios resueltos, logs, validación reproducible, manifiesto con SHA final y SHA256, bundle Git completo de SEC-005 y copias de los bundles INT-001, SEC-003 y SEC-004. Sus hashes originales siguen coincidiendo. El bundle nuevo debe verificarse con `git bundle verify`, clonación aislada y `git fsck --full`. Ningún artefacto fue enviado a GitHub o a un proveedor de despliegue.
