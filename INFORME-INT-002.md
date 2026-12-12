# INT-002 — Integración de staging

## Resultado ejecutivo

Base AI004 `76a480351278ef7995775a218c9417fbbd8b1531`, rama local `feat/int-002-staging-integration`. Se reutilizó el stack existente y se verificó íntegramente con PostgreSQL16.16, API real, ERP, POS y landing dentro de un namespace de red del kernel sin salida externa. **2.118pruebas aprobadas** (1.229unitarias,868PostgreSQL,21contratosNode),46comprobaciones de navegador, builds y typechecks. Se conservan las2.110heredadas,82fuentes anteriores idénticas,29bundles y todos los checksums/migraciones/catálogos.

**Staging remoto todavía NO está desplegado.** No se hizo push, PR, merge, migración/provisión remota, configuración de servicios ni gasto. No se modificó main. Hay dos bloqueos comprobados: conexión directa Neon no establecida desde este workspace y aislamiento de salida permanente de Render no acreditado. La aprobación de una operación externa no sustituye esos requisitos.

## Estado remoto comprobado en lectura

- GitHub: repositorio público; main protegido y SHA `b3bcf1fa97074978afa29e4cd5261e1f76948662`, coincidente con mainlocal. No se consultaron secretos ni se ejecutó CI remoto.
- Render `srv-dcdg48u8bjmc738p82pg`: servicio existente doravia-api-staging, planfree, suspendido, AutoDeployoff y previews off. Rama configurada aún INT002B. Build/start son placeholders503. Se leyeron únicamente nombres de variables: faltan secretos/binding/rol runtime; no se verificaron valores privados.
- Neon `dark-shape-36730892`, rama `br-bitter-smoke-bdq1wnwv`, DBdoravia_staging: PostgreSQL16.16, cero tablas públicas por SELECTvía conector. Proyecto free_v3. Operador doravia_staging_owner es dueño, con CREATE ROLE/DB y BYPASSRLS: **prohibido usarlo en API**. Se necesita rol restringido generado por el loader oficial. No se pidió contraseña ni se cambió rol alguno.
- Cloudflare: los tres proyectos doravia-erp-staging, doravia-pos-staging y doravia-landing-staging existen, sourceNULL, latest_deploymentNULL. No se crearon duplicados ni publicaron assets.
- El SELECTvía conector Neon no prueba conexión PostgreSQL directa del workspace. La prueba sin credenciales envió como máximo PostgreSQL SSLRequest; DNS resolvió, pero no se estableció TLS y el error final fue Network is unreachable. No hubo autenticación ni SQL en esa prueba. Ver NEON-DIRECT-TLS-PROBE.json.

No se contactaron aplicaciones productivas. Las automatizaciones externas de producción deshabilitadas en tareas anteriores no se presentan como revalidadas en esta tarea; antes de un push se debe confirmar que esa configuración externa se mantiene. Las comprobaciones actuales se limitaron a staging y metadatos GitHub.

## Cambios concretos implementados

1. `scripts/int002/isolated-run.sh`, namespace-setup.py y network-proof.py: namespaces nuevos de usuario, red, mounts y PID; sólo loopback, sin ruta externa. /run y /tmp se ocultan mediante mounts privados, evitando acceso al socketDocker del host. No se borran ni trasladan originales. Se retiran capabilities y se activa no-new-privileges antes de ejecutar aplicaciones. Prueba nativa con sockets Python, independiente de fetch/Node, confirma TCPexternoIPv4/IPv6 bloqueado, loopback útil y estado inicial/final idéntico. No es certificación de sandbox completo frente a todos los canales de un host compartido.
2. `validate.py`: crea un PostgreSQL sintético exclusivo, instala/verifica dependencias congeladas desde cache, ejecuta suites completas, typechecks, builds y migraciones, crea siete empresas por el loader oficial, inicia el API con rol restringido y binding, navega ERP/POS/landing y repite loader. No conectaNeon ni usa secretosremotos. Falla si faltan namespace/capacidades requeridas; no hay fallback sin aislamiento.
3. `start:staging` y `staging-storage.ts`: verifican contexto y binding antes de recrear almacenamiento efímero privado. No siguen symlinks ni reparan permisos inseguros, no sobrescriben archivos, no migran ni ejecutan seeds. Se probó cold-start eliminando únicamente el directorio vacío recién generado del fixture, no archivos históricos. Arranque productivo original intacto.
4. Buildguard amplía la prohibición de claves DeepSeek/Mistral/Google; nuevos tests independientes. Catálogos, precios, permisos y políticas financieras/laborales/fiscales permanecen intactos.
5. Builds para las URLs de staging existentes, con URLs explícitas, sin fallback productivo ni secretos del servidor. Landing con banner sintético/CSP/formularios bloqueados. Los artefactos locales de URLsloopback se validaron con navegador; los destinados a los dominios remotos se compilaron sin publicarlos. No se simula que el API remoto funciona.
6. Workflow `.github/workflows/staging-validation.yml`: sólo push a esta rama, token contentsread, checkout sin persistir credenciales, sin secrets ni despliegues. Instala Node22.23.5/pnpm11.13.1; exige PG16.16 y navegador compatible. Primero puede probar TLSstaging sin credenciales; después valida sólo recursos sintéticos locales aislados. Artefactos sólo logs, retención1día. No se ejecutó remotamente. Los requisitos del runner, disponibilidad de paquetes y cuotas siguen sin validar allí.

No se añadió migración: todas las fases FE003/NOM004/COM004/AI004 ya forman parte de la base. No se duplicó outbox, ledger, gateway, autenticación o infraestructura cloud.

## Integración posterior a INT002B

|Componente|Verificación real local|Límite conservado|
|---|---|---|
|FE003|Readiness/configuración y seguimiento fiscal ERP/POS; regresiones de recuperación|Sin Plemsi real, DIAN, mandato o emisión|
|NOM004|Suite PostgreSQL mensual/revisiones/ajustes y privacidad heredada completa|Sin ampliar reglas laborales ni transmisión|
|COM004|Catálogo, precios candidatos, cotización servidor sin compra, fundador y landing|Sin contratación/cobros/precios definitivos|
|AI004|Registro de proveedores y diagnóstico en navegador; contratos/budgets/privacidad en suites|Sólo simulación/HTTPcontrolado; ninguna APIfacturable|
|SEC/FIN/PAY/SUB/OPS|Suites heredadas completas, permisos y propiedad verificadas|Sin regresiones deliberadas o cambios comerciales|
|INT002B|Siete empresas, rol restringido, CORS, binding, workersvacíos y loaderrepetido|Sin saltar firma o aislamiento externo|

## Arquitectura y aislamiento

`Operadorautorizado → migradorOPS002/loaderINT002B → DBexclusiva+atestación+rolrestringido → bindingEd25519 → APIstaging → ERP/POS/landing explícitos`.

La ejecución comprobada es temporal: PostgreSQL, API y navegador comparten sólo loopback dentro del namespace; no pueden llegar a Neon u otros sistemas. El rol de API no tiene DDL, privilegios del operador ni escritura de credenciales/atestación. Crons, workers y comunicaciones externas deshabilitados; se conservan bloqueos funcionales y comerciales.

GitHub Actions puede reutilizar esta prueba temporal. No es servidor de staging permanente ni reemplaza controles Render. La conectividad de aprovisionamiento a Neon requiere un controlador que permita exclusivamente su destino PostgreSQL con TLSverify-full y custodia aprobada. Un proceso con red completamente cerrada no puede aprovisionarNeon; no se afirma lo contrario.

Renderfree no ofrece evidencia aquí de namespaces/firewall de salida administrables por aplicación. Su ipAllowList del API describe ingreso, no egress. Private Network/PrivateLink tampoco demuestra por sí solo deny-by-default hacia proveedores. **No reactivar Render basándose sólo en los bloqueos Node o una firma.** Hace falta confirmación verificable del proveedor o un hostLinux administrable que implemente el aislamiento permanente. No se creó ni contrató ese host. Si se elige sustituir el hosting de API, reutilizar Neon/Pages existentes y mantener Render suspendido, sin dos APIs activas o bases duplicadas.

## Presupuesto: máximo300000COP/mes

|Opción|Costo comprobado/pendiente|Decisión|
|---|---|---|
|Recursos staging existentes|Render yNeon en free comprobados; Pages free según antecedente, billing no inspeccionado|Reutilizar; sin gasto nuevo realizado|
|Actions runner estándar público|Documentación oficial indica cómputo gratuito para repos públicos; repo público verificado|Validación temporal candidata; confirmar presupuesto0 y cuotas de artefactos antes de ejecutar|
|Render instancia512MB/0,5CPU|Página consultada anuncia7USD/mes; impuestos/FX pendientes|Mejorar capacidad no demuestra aislamiento de salida|
|Linuxpropio/VMadministrable|Cotización, disco, backups, tráfico, IPyoperación desconocidos|Alternativa para namespace/firewall permanente; requiere autorización y cotización total≤300000COP|

No se inventa tarifa de VM ni se convierte desconocido en cero. Un cambio a Renderpago no se aprueba automáticamente. Un runner efímero no es solución persistente. No se presenta el rendimiento local como capacidad productiva.

## Configuración ejecutable de referencia

RecursoAPI ya existente: https://doravia-api-staging.onrender.com.
Build: `pnpm install --frozen-lockfile --prod=false && pnpm --filter @workspace/api build`. Se requiere toolingTS/tsx; no omitir devDependencies en el build actual.
Start: `pnpm --filter @workspace/api start:staging`.
Readiness `/ready` o `/health`, liveness `/live`; readiness no certifica fiscalidad ni seguridad externa.

Plantilla exacta `profiles/staging/render.env.example` con cuatro origins y CORS explícitos. Montar binding firmado como /etc/secrets/binding.json y trustanchorindependiente como /etc/secrets/trusted-public.pem; deben ser archivos seguros regulares, sin symlinks. Storage firmado /tmp/doravia-staging/storage. JWT/cifrado/DBruntime/FUNDADORPIN exclusivos en gestor de secretos, nuncafrontend, Git, logs o ZIP. La clave de firma y la URLoperador no se montan enRender.

El loader existente firma storage como `<directorioprivado>/storage`; para ese objetivo se prepara en /tmp/doravia-staging en el controlador autorizado. **Antes de destruir el controlador se necesita custodia persistente verificada** de materialprivado. No dejar única copia en /tmp ni artefactosGitHub. Binding y trustanchor se distribuyen por canales controlados; no basta autofirmar evidencia de aislamiento.

Migraciones y loader son manuales oficiales con permisoEd25519, identidad real, nonce, vigencia≤24h y hashes de separación/red/custodia. No se modifica el permiso para evadir controles. TLSverify-full con endpointdirecto, hostname/certificado verificados. APIusa rolrestringido distinto del operador. No usarconectorSQLHTTP como reemplazo del migrador que requiere sesión/lock directos.

ERP/POSbuild `scripts/int002/build-staging.mjs` con INT002_REMOTE_BUILD=true; assets apps/web/dist, apps/pos/dist. Landing en remote-build/landing-staging. Destinos en profiles/staging/deployment-targets.json. Sólo DirectUpload autorizado futuro; no Gitconnect nuevo ni publicación en esta entrega.

## Validaciones y evidencias

2.118tests =1.229unitarias+868PostgreSQL+21Node;8nuevas de storage/buildguard. Las46comprobaciones Chromium usan APIreal y PostgreSQLsintético, anchos1280/820/390, sin interceptarAPI. Registro/cobros/webhook/producciónCORS bloqueados. Coldstart firmado exitoso y loaderrepetido devuelve already_loadedtrue, siete tenants. Namespaces verificados antes/después, sin egress nativo y sin capabilitiesefectivas.

Migración desde vacía y dos repeticiones, typechecksAPI/ERP/POS/migrador, buildsAPI/ERP/POS/landing y restauración histórica158tablas/actual169tablas comprobadas bajo aislamiento. Los fixtures no representan todos los posibles históricos reales. Restaurar DBcambia OID/atestación: no arrancar usando un bindingviejo; el drill no lo hace. Ver TEST-RESULTS.json y pruebas de restauración.

Fallos preservados: primera fixture de permisos no reproducía0777porumask (se fijó chmodexplícito, no se relajó aserción); mountCLI rechazó usuario no-root pese a capacidades delnamespace (se usaron syscalls locales con pruebas y posteriorcapdrop); primerbackup copió una contraseña sintética de referencia incorrecta (se corrigió usando URLautorizada del entorno, sin imprimirla). La conexiónNeondirecta sigue fallida, no se cuenta como aprobación. Nada se ocultó ni se contabilizan reejecuciones dos veces.

No hay pruebas CIremotas, migraciones Neon o despliegue remoto aprobados. Ningún proveedor real, correo/WhatsApp, cobro o emisión fue usado. No se modificaron políticas de retención ni precios.

## Autorizaciones externas exactas y siguiente paso mínimo

**Primer paso seguro propuesto, aún no ejecutado:** autorizar push exclusivo de esta rama en el SHAfinal de DELIVERY.json, sinforce, main/PR/merge. Ese push ejecutará el nuevo workflow de validación y pruebaTLSsincredenciales, sin migraciones o despliegues. Antes, confirmar que siguen apagados los autodeploys externos y que Actions/artefactos no pueden generar cobros (presupuesto0/cuota disponible). No requiere claves Neon/Render/Plemsi/IA.

**No autorizar todavía reactivarRender.** En paralelo, se necesita evidencia de una política de egresspermanente del hosting o autorización específica para evaluar una alternativaLinux dentro del presupuesto, sin contratar hasta cotización. La prueba Actions sólo resuelve el ámbito temporal si realmente pasa.

Después de conectividad, aislamiento y custodia verificados, se podrá solicitar autorización acotada para: migrador+loader oficiales únicamente doravia_staging/enproyectoIDindicado; generar rol/binding/secretos exclusivos; actualizar sólo servicioRenderexistente y montar secretos; desplegar/reactivar sólo staging; DirectUpload sólo tresPagesexistentes; smoke/readiness/rollback. Son operaciones externas de escritura y requieren autorización futura específica. No se infiere esa autorización del objetivo general.

## Recuperación y rollback

Mantener Render suspendido y los placeholders si las comprobaciones no se cumplen. No hay escritura remota que revertir en esta entrega. Para la integración futura, suspender primeroAPI/worker y conservar evidencia; restaurar snapshot/dump únicamente en destino autorizado, nunca datos productivos; reaplicar migraciones versionadas y generar nueva atestación/binding trasrevisión. No hacer reset destructivo o vaciar tablas para "reintentar". Revertir frontend al deploymentanterior de staging no revierte DB. No tocar producción/main.

Entrega OPS003incremental: bundleactual completo, nuevas evidencias/informes/manifiestos, PAYLOAD-SHA256 y SHAexternoZIP. Se conservan29bundles; no se recopian dentroZIP. Claves/binding/dumps sintéticos fueraGit/entrega; fuentes ylogs históricos intactos. Incidente delZIPoriginalCOM002 no se declara recuperado. SHAfinal/clone/fsck en DELIVERY.json.

|Dictamen|Resultado|Alcance|
|---|---|---|
|Aislamiento local temporal|GO|Namespaces y prueba nativa antes/después, sólofixtures|
|Aislamiento remoto permanente|NO-GO|Render egresso no acreditado|
|Staging local integrado|GO|Stack y regresiones reales locales|
|Staging remoto|NO-GO|Sin provisión/despliegue autorizado y controles pendientes|
|Validación remota/CI|NO-GO pendiente|Workflow preparado, no ejecutado|
|Producción|NO-GO|Fuera de alcance; bloqueos fiscales/comerciales intactos|

## Archivos de esta entrega

- `.github/workflows/staging-validation.yml`
- `INFORME-INT-002.md`
- `apps/api/src/__tests__/int002-final.test.ts`
- `apps/api/src/cli/staging-start.ts`
- `apps/api/src/runtime/staging-storage.ts`
- `docs/INT-002-STAGING-INTEGRATION.md`
- `profiles/staging/deployment-targets.json`
- `profiles/staging/render.env.example`
- `scripts/int002/README.md`
- `scripts/int002/browser.mjs`
- `scripts/int002/build-staging.mjs`
- `scripts/int002/current-restore.mjs`
- `scripts/int002/history-proof.mjs`
- `scripts/int002/isolated-run.sh`
- `scripts/int002/namespace-setup.py`
- `scripts/int002/network-proof.py`
- `scripts/int002/probe-neon.py`
- `scripts/int002/provision-browser.mts`
- `scripts/int002/restore.py`
- `scripts/int002/validate.py`
- `.gitignore`
- `apps/api/package.json`
- `docs/development/DELIVERY_PROTOCOL.md`
- `docs/development/DEVELOPMENT_PROTOCOL.md`
- `docs/development/QA_PROTOCOL.md`
- `docs/development/ROADMAP.md`
- `docs/development/SECURITY_PROTOCOL.md`
- `scripts/staging/build-policy.mjs`
