# INT-002B — Runtime de staging simulado

## Alcance y límites

Implementación local desde INT002A a4cff470ca188a0d87a6bc890721b16b0b542cc4, conservando OPS003D documental 40635ac94f7e0bf946af1f43a217a711c87f9057. Sin push, PR, despliegues, CI remoto, recursos remotos ni proveedores reales. NODE_ENV=production optimiza ejecución; DORAVIA_ENV=staging define propósito. Ninguna variable autoriza fiscalidad, cobros o contratación.

## Arquitectura

```mermaid
flowchart LR
 O[Operador autorizado / clave de firma fuera del runtime] --> B[Manifest de instancia firmado Ed25519]
 B --> P[Preload: configuración y barrera de red]
 P --> V[Bootstrap: prueba DB OID/rol/nonce/hash y credenciales ausentes]
 V --> API[API restringida]
 API --> DB[(PostgreSQL exclusivo / rol sin DDL)]
 ERP[ERP staging] --> API
 POS[POS staging] --> API
 LP[Landing staging CSP / formularios bloqueados] --> API
 DB --> W[Workers FE001 y AI001 sólo con alcance firmado]
 X[Producción / proveedores facturables] -. bloqueado .-> API
```

## Matriz de entornos

|Propósito|NODE_ENV|Base de autorización|Efectos externos|Trabajadores|
|---|---|---|---|---|
|Desarrollo heredado|development/no definido|Controles existentes; sin nueva excepción|Políticas existentes|Políticas existentes|
|Pruebas|test|DB sintética y guards heredados|Simuladores según fixtures|Local y explícito|
|Staging|production|Firma, identidad real DB, nonce, permisos, dataset sintético|HTTP/fetch y TCP fuera del DB prohibidos; correo/pagos/alta bloqueados|Vacío por defecto; sólo ai/fiscal firmados|
|Producción|production|Restricciones productivas anteriores|Sin nueva habilitación|Sin cambio|

Un valor desconocido/contradictorio falla. Ausencia de contexto staging no se interpreta como aprobación. Las optimizaciones no sustituyen assertDianConfiguration. Un manifest firmado es una autorización del operador, no prueba autónoma del aislamiento de su proyecto cloud; las comprobaciones externas siguen siendo obligatorias.

## Configuración y credenciales

Binding v1 exacto: instance UUID, database.host/port/name/role/oid/nonce/owner, cuatro origins distintos, hashes de JWT y cifrado, storage separado, lista de workers. Al arrancar, storage debe existir como directorio canónico sin symlinks ni escritura por grupo/otros. JSON firmado con Ed25519; archivos regulares no escribibles por grupo/otros, sin symlinks y <=64KiB. Clave privada del operador fuera del API; trust anchor público gestionado por separado. API verifica marcador DB, huella del trust anchor y ausencia de privilegios elevados/DDL/creación de objetos. No basta el nombre de la DB o dominio. El rol tiene SELECT y DML por columna, sin credenciales fiscales ni escritura del marcador; tenants sólo SELECT y UPDATE(onboarding_completado) necesario para SELECT FOR SHARE de SEC003. No se cambia la lógica de sesiones.

|Variable|Naturaleza|Condición staging|
|---|---|---|
|DORAVIA_ENV / NODE_ENV|Públicas operativas|staging / production|
|DATABASE_URL / DATABASE_COORDINATION_URL|Secretos servidor|Mismo destino/rol vinculado; coordinación direct; remoto TLS verify-full (certificado y hostname)|
|STAGING_BINDING_FILE / STAGING_TRUSTED_PUBLIC_KEY_FILE|Rutas servidor|Envelope firmado y trust anchor independiente|
|JWT_SECRET / ENCRYPTION_KEY|Secretos servidor|Exclusivos, distintos, hashes vinculados; cifrado32bytes|
|STAGING_PROVIDER_MODE|Operativa|simulated|
|DIAN_PROVEEDOR / DIAN_AMBIENTE / NOMINA_MODO|Operativas|stub / 2 / pruebas|
|OPS_CRONS_ENABLED / NOTIFICATION_EMAIL_DISPATCH_ENABLED / SEED_DEMO|Operativas|false explícito|
|STAGING_API_URL / APP_URL / STAGING_POS_URL / STAGING_LANDING_URL|Públicas|Cuatro orígenes exactos; HTTPS salvo loopback|
|ALLOWED_ORIGINS|Pública|Exactamente ERP, POS, landing firmados; sin wildcard/dominios productivos|
|OPS_STORAGE_PATH|Ruta servidor|Separada; no repositorio/evidencias|
|VITE_API_URL / VITE_ERP_URL / VITE_POS_URL|Sólo build público|Explícitas; ninguna otra VITE autorizada|
|STAGING_LANDING_URL|Sólo build público|Explícita; CSP sin formularios ni terceros|
|FUNDADOR_EMAILS / FUNDADOR_PIN|Servidor privado|Sólo identidad ficticia y PIN exclusivo; no frontend|
|Credenciales Plemsi/Bold/Wompi/IA/correo/telemetría|Prohibidas|Ausentes, incluyendo inventario persistido|
|DATABASE_MIGRATION_URL / STAGING_OPERATOR_DATABASE_URL / NODE_OPTIONS|Prohibidas en runtime|Ausentes|

El inventario consulta existencia y permisos de columnas api_key/secret_key/webhook_secret/credentials y flags fiscales; nunca selecciona sus valores. Es deliberadamente conservador: columnas nuevas equivalentes deben incorporarse a la revisión. No audita secretos reales ni certifica ausencia absoluta de información sensible en recursos externos. El operador puede alterar una DB: requiere custodia y aislamiento de roles fuera del API.

## Migración OPS002

Nueva identidad int002b/0006-staging-runtime-binding con checksum propio. Sólo schema doravia_runtime y tablas binding/synthetic_tenants; no cambia tablas públicas ni precios/suscripciones/credenciales. No modifica checksums históricos. El registro de tenants sintéticos es una lista de atestación independiente y sólo lectura para runtime, cotejada al arrancar contra los tenants públicos; no reescribe históricos ni instala RLS. Migraciones requieren rol operador exclusivo y lock OPS002. API no migra ni ejecuta seeds al arrancar. Una base histórica sin atestación nunca puede arrancar como staging.

## Loader sintético reproducible

1. Verificar recursos separados, privacidad, TLS con validación de certificado/hostname y restricciones de red; conservar aprobaciones externas. Crear base VACÍA y aplicar migraciones versionadas usando operador separado. No usar dumps de clientes.
2. Local: ejecutar CLI staging-fixture.ts --local-directory /ruta/privada sobre loopback con nombre doravia_stage_int002b_*. No configura nada automáticamente en startup.
3. Remoto PREPARADO, NO EJECUTADO: aprobar permiso de primer provisionamiento firmado Ed25519 con purpose empty-synthetic-staging-provisioning, identidad exacta DB (host/port/name/role/OID/owner), cuatro origins, directorio privado, nonce y vencimiento <=24horas; incluir hashes de las evidencias de separación de recursos, aislamiento de red y revisión de custodia. Esos hashes referencian evidencia humana externa, no una prueba cloud ejecutada por el software. Trust anchor por canal independiente. Firmar bytes JSON.stringify(permit), envelope {permit,signature(base64)}. No usar una bandera de bypass.
4. CLI de referencia: staging-fixture.ts --approved-authorization PERMISO.json --trusted-public-key TRUST.pem --private-directory /ruta/privada. DATABASE_URL sólo operador para esta operación explícita. Verifica firma/alcance/vigencia y DB real ANTES de escrituras. No ejecutar remotamente sin autorización y evidencia de recursos exclusivos. No ejecutar este comando con DORAVIA_ENV=staging, pues necesita privilegios de provisionamiento; proceso distinto del API.
5. Loader transaccional con advisory lock exige cero tenants, cero planes y cero marcador; inserta los16 PLAN_SEEDS oficiales SIN actualizar filas previas, siete empresas ficticias y suscripciones sintéticas, usuarios, clientes/servicios/bodegas/caja/empleado y tres membresías legítimas del contador. No emite, cobra, contabiliza ni infiere costos. No activa planes/compras reales. Repetición sobre la misma atestación devuelve already_loaded; estados parciales/ambiguos se rechazan.
6. Los archivos runtime-env.json/synthetic-users.json/clave privada son material local privado de fixture; nunca incluir en ZIP. Separar la clave de firma y credenciales de prueba del montaje API. Sólo binding/trust anchor públicos y secretos de runtime exclusivos son necesarios para arrancar. El fixture local de esta entrega es regenerable y vive en SHM; los originales históricos, claves de backup y evidencias permanecen persistentes.
7. Si DB commit ocurre pero falla escritura de archivos, NO volver a sembrar ni inventar una recuperación: bloquear y revisar la instancia; para un fixture vacío descartable, reprovisionar en NUEVA DB autorizada. No borrar clientes ni reescribir datos para repararlo.

## Simuladores

|Capacidad|Control staging|Prueba y límite|
|---|---|---|
|FE001|Binding comprobado + settings enabled/simulated/provider=simulated|Mismos contratos FE001, no aceptación DIAN real; legacy fiscal fixture prohibido|
|AI001|Binding comprobado + gateway/políticas/presupuestos previos|No API facturable; modelos y tarifas comerciales siguen bloqueados. Tenant AI preparado, sin créditos definitivos ni política comercial activada|
|Nómina candidata|Binding comprobado + políticas laborales versionadas previas|Empleado ficticio; no aprobación normativa ni proveedor|
|Correo|delivered=false|Nunca marca como entregado un correo omitido|
|Bold/Wompi/registro/propuestas|Middleware503 + barrera de red|No checkout, webhook, alta ni comunicación externa|
|Crons|false obligatorio|No excepción por flags de proveedor|
|Workers|[] firmado por defecto|authorizeLocalSimulatedWorkers limita ai/fiscal; actualiza hash DB + firma y exige reinicio; scope no permite proveedores reales|

La barrera de red en proceso bloquea fetch/http/https y Socket.connect fuera de host/puerto DB firmado antes de importar servicios comerciales. Es defensa complementaria, NO firewall del host ni garantía contra ejecución arbitraria de código nativo o manipulación por administrador. Requiere egress externo deny-by-default y no montar secretos productivos.

## Frontend y CORS

Vite --mode staging exige DORAVIA_ENV=staging, cuatro URLs distintas y explícitas, sin dotenv no revisado ni secretos servidor. MODE staging elimina fallback API productivo. Builds ordinarios conservan su comportamiento anterior. POS no registra service worker en staging para evitar caché de interfaz obsoleta. Usar origen nuevo exclusivo, no reciclar origen productivo con un service worker previo. Banner inequívoco sintético; respuestas API X-Doravia-Environment y X-Doravia-Simulated. Landing generada conserva catálogo fuente y añade CSP/aviso, URLs explícitas y form-action none; no prueba terceros externos.

## Operación, teléfono y checklist externo

Desde el celular el fundador puede revisar paneles del proveedor y guardar capturas de identidad/proyecto/roles/URLs; no colocar valores secretos en conversaciones ni informes. Revisar GitHub Apps/webhooks/Actions y filtros de rama, Cloudflare Pages/Workers/preview, Render autoDeploy/preview/env groups, Netlify deploy hooks, Neon proyecto/branch/roles, permisos de almacenamiento/backups y facturación. Deshabilitar automatizaciones productivas mediante su propio proceso autorizado antes de cualquier push. La configuración del repositorio no acredita el estado externo. Mantener pipelines dormidos y jobs de validación sin deploy; no se modificaron workflows para habilitar despliegues.

Pendiente humano: validar recursos exclusivos y red, custodiar trust anchor/claves, autorización externa de push/CI y posterior despliegue staging. No son aprobaciones concedidas por este informe. Sin cuotas/tarifas verificadas no se inventan costos de Render/Neon/Cloudflare. No se contrataron servicios.

Readiness primero: /health y /ready según OPS001; /api/runtime/status debe indicar simulated=true, fiscal_authorized=false, commercial_authorized=false y workers=[] por defecto. CORS sólo origins firmados; comprobar login/refresh legítimos, aislamiento, bloqueo de rutas y proveedor. Health no autoriza operaciones comerciales. Métricas/logs mantienen redacción OPS001/QA001B.

## Rollback y recuperación

Detener API/workers, conservar logs sin secretos y snapshots privados autorizados. Volver al commit compatible sin downgrade destructivo; no quitar registro ni modificar checksum aplicado. Restaurar sólo en NUEVA DB sintética aislada con rol operador; la identidad OID/nonce/firma anterior NO vale para la DB restaurada. Reaprobar y emitir binding nuevo bajo procedimiento de custodia; no editar el marcador desde API. Si firma, inventario de credenciales, permisos u origen contradicen el manifest, fallo cerrado y revisión, nunca bypass. FE002/NOM004, políticas contables/laborales y cuotas/créditos/contratación definitivos permanecen pendientes.

## Validación y alcance de evidencia

Ver informe de entrega y JSON/logs persistentes para cifras reales. Se ejecutan regresiones completas, PostgreSQL16 exclusivo, contratos Node, typechecks API/ERP/POS/migraciones, builds ordinarios y staging, landing, restauración de fixture NOM003 y repetición de migraciones, navegador Chromium con API local real y datos ficticios en1280/820/390. La autorización firmada remota se verifica sintéticamente; NO se ejecutó contra cloud ni CI remoto. La restauración compara todas las tablas públicas y sus definiciones, incluyendo vacías; cobertura poblada limitada al fixture histórico. No equivale a restauración de datos reales ni capacidad productiva.

El driver postgres3.4.9 desactiva rejectUnauthorized con sslmode=require: por eso staging remoto exige sslmode=verify-full y prohíbe NODE_TLS_REJECT_UNAUTHORIZED/NODE_EXTRA_CA_CERTS heredados. Se comprobó la implementación del driver y validación sintética de configuración; no se probó un certificado cloud real.
