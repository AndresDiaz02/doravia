# INT-002: staging integrado sin efectos externos

Preparación y pruebas locales; ninguna autorización de push/provisión/despliegue está implícita.

## Ejecutar verificación aislada

Instalar Node22.23.5, pnpm11.13.1, PostgreSQL16.16, Python3, util-linux/iproute2 y Chromium fuera del aislamiento; ejecutar instalación congelada con un store/virtual-store local accesible. Después:

```sh
INT002_OUTPUT=/workspace/int-002-evidence/isolated-final \
INT002_WORK_DIR=/dev/shm/int002-work-final \
INT002_PRIVATE_DIR=/dev/shm/int002-private-final \
PG_BIN=/ruta/postgresql/16/bin \
scripts/int002/isolated-run.sh
```

Elegir directorios nuevos al repetir. El script verifica namespaces de red/PID, oculta sockets host de /run y /tmp mediante mounts privados, levanta únicamente loopback y retira capabilities antes de ejecutar Node/PostgreSQL/navegador. No necesita sudo en el entorno local verificado. Si el kernel impide namespaces/mounts, falla: no hay fallback sin aislamiento. No demuestra aislamiento permanente de Render ni un sandbox completo frente a todos los canales de un host compartido.

Logs persistentes en OUTPUT; fixture/DB/secretos sintéticos regenerables fuera de evidencias. El proceso no puede descargar paquetes: preparar el cache antes. Para Actions se prepara un workflow sólo de validación de esta rama, sin secrets o despliegues; su ejecución requiere push autorizado y confirmación de presupuestos/retención de artefactos. Los runners remotos y la disponibilidad exacta de PG16.16/Chromium aún no se han probado.

## Builds destinados a los recursos existentes

```sh
INT002_REMOTE_BUILD=true INT002_OUTPUT=/workspace/int-002-evidence/remote-build \
node scripts/int002/build-staging.mjs
```

Sólo construye; no publica. URLs explícitas de profiles/staging/deployment-targets.json. Artefactos ERP apps/web/dist, POS apps/pos/dist, landing OUTPUT/landing-staging. Ningún secreto se pasa al frontend.

## Render

Build: `pnpm install --frozen-lockfile --prod=false && pnpm --filter @workspace/api build`.
Start: `pnpm --filter @workspace/api start:staging`.
Health/readiness: `/ready` (también /health); liveness `/live`.
Usar profiles/staging/render.env.example, binding firmado y trust anchor independiente como archivos privados de Render. JWT, cifrado y URL del rol restringido se custodian por gestor de secretos; clave de firma y URL operador nunca en runtime/build. No basta guardar variables: el bootstrap comprueba OID, owner, nonce, permisos, credenciales y siete empresas sintéticas.

Para firmar storage=/tmp/doravia-staging/storage con el loader oficial, el directorio privado del operador es /tmp/doravia-staging. Antes de destruir ese controlador, el material privado debe copiarse a custodia persistente aprobada y verificarse. En Render sólo se montan binding/public trust y secretos runtime; la clave privada de firma no se monta. El nuevo arranque recrea storage privado desde el binding previamente verificado, sin migrar, seed o habilitar workers.

No ejecutar contra Neon hasta autorización específica y evidencia externa de aislamiento/custodia. Migrador OPS002 y loader INT002B siguen siendo los oficiales. No sustituir conexión PostgreSQL directa/TLS verify-full por SQL HTTP ni inventar evidencia de firewall. /ready sólo comprueba DB/schema/almacenamiento; no certifica fiscalidad, rentabilidad ni producción.

## Corrección Actions del 14 de diciembre de 2026

La primera ejecución remota confirmó TLS1.3/hostname Neon sin credenciales ni SQL, pero el runner rechazó uid_map antes de iniciar las suites. En Actions se utiliza INT002_NAMESPACE_MODE=sudo: sudo crea únicamente namespaces de red/mount/PID y montajes privados, sin crear user namespace; setpriv cambia al UID/GID no cero del runner, elimina grupos suplementarios y todas las capabilities y fija no-new-privileges antes de ejecutar las aplicaciones. No se ejecutan PostgreSQL, Node o Chromium como root. El modo local user se conserva; no existe fallback sin aislamiento.

La prueba nativa antes/después verifica IPv4 e IPv6 sin rutas, únicamente loopback, sockets host ocultos, UID/GID no root, capabilities efectivas/permitidas/bounding/ambient vacías y NoNewPrivs. El proof final se ejecuta también si falla una prueba. Las suites y migraciones heredadas usan sólo PostgreSQL sintético local; no se autoriza ninguna migración remota. No hay artefactos/cache remoto publicados: resultados de comandos, conteos y pruebas de aislamiento se imprimen mediante allowlist en logs gratuitos. Los archivos privados de runtime, usuarios y bindings no se imprimen.

Contenedores con --network=none serían una alternativa, pero requerirían preparar imagen y controlar exposición del socket Docker y montajes. El namespace privilegiado de preparación evita esa infraestructura adicional. Esto no resuelve el aislamiento permanente de un futuro hosting.

Las primeras ejecuciones con sudo validaron aislamiento y typechecks; la suite OPS001 reveló dos fixtures que asumían /workspace en cualquier host. Ahora utilizan la raíz real del checkout y el parámetro root ya existente del verificador de persistencia. Se conservan las aserciones de capacidad insuficiente, presupuesto inválido y rechazo de almacenamiento volátil; no cambia código productivo ni se omiten tests.

## Hostname Linux candidato (14/12/2026)

Se permite exclusivamente https://api-staging.doraviasoft.com para la clave api de binding/permiso firmado y VITE_API_URL en modo staging. No es un permiso de emisión, contratación, provisión ni despliegue; los secretos y firmas siguen siendo obligatorios. Los demás hosts de doraviasoft.com y el API productivo Render permanecen bloqueados. No se concede la excepción a ERP/POS/landing. Se rechazan HTTP, puertos no canónicos y hostname con punto final. Configuración sin secretos: profiles/staging/linux.env.example. No se modifican los targets históricos de Render como si ya hubieran migrado.
