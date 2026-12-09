# Preparación local INT002A

`node scripts/staging/preflight.mjs --profile profiles/staging/remote-design.json`
retorna exit2/bloqueos. No existe modo remoto ejecutable ni flag para aprobarlo.
Los archivos *.example no se aplican a hosting. No invocar comandos de deploy.

Para pruebas locales exclusivamente, usar PG16 sintético en 127.0.0.1:55438 y
base doravia_test_int002a_guard vacía. El perfil fija esos destinos y cuatro
orígenes locales diferentes. No reutilizar credenciales ni datos productivos.
Las tres URLs DATABASE_URL, DATABASE_MIGRATION_URL, DATABASE_COORDINATION_URL
deben ser explícitas y apuntar a esa misma base. No añadir parámetros URL.

Entorno permitido para el wrapper:
- NODE_ENV=test, DIAN_PROVEEDOR=stub, NOMINA_MODO=pruebas;
- OPS_CRONS_ENABLED=false y todos los proveedores/email/telemetría externos ausentes;
- MIGRATION_CONNECTION_MODE=direct; JOB_COORDINATION_CONNECTION_MODE=direct;
- VITE_API_URL=http://127.0.0.1:8997;
- VITE_ERP_URL y APP_URL=http://127.0.0.1:8987;
- VITE_POS_URL=http://127.0.0.1:8988;
- ALLOWED_ORIGINS exactamente ERP,POS y http://127.0.0.1:8989;
- OPS_STORAGE_PATH=/workspace/int-002a-evidence/synthetic-storage;
- PATH local Node22/pnpm11.13.1; LD_LIBRARY_PATH si PG requiere librerías locales.

No poner secretos en argumentos, scripts, logs ni historial de terminal.
Preparar el entorno desde un mecanismo local privado autorizado con valores
sintéticos. El guard sólo emite códigos e identidad hash de destino.

Con ese entorno, las únicas operaciones son:

```
node scripts/staging/preflight.mjs --profile profiles/staging/local-synthetic.json
node scripts/staging/preflight.mjs --profile profiles/staging/local-synthetic.json --probe-local
node scripts/staging/preflight.mjs --profile profiles/staging/local-synthetic.json --migrate-local
node scripts/staging/preflight.mjs --profile profiles/staging/local-synthetic.json --build-local
```

El probe es read-only, max1, timeout acotado y exige identidad PG16 local.
La migración reutiliza journal/locks/checksums OPS002; no ejecuta seeds ni
adopciones históricas. El build pasa sólo tres VITE públicos y rutas de tooling,
rechaza dotenv no revisados y usa preloader HTTP local. No arranca aplicación.
No inspecciona credenciales persistidas ni impide comandos directos fuera del
wrapper. El preloader no es firewall ni valida todos los transportes posibles.

Regresión: test int002a-staging-safety.test.ts con fixtures puros; guard-drill
usa base guard exclusiva y el runner de suites usa int002a_regression; histórico
usa int002a_history. No ejecutarlos contra otras bases. Los drills escriben logs
con flag wx para preservar ejecuciones; no sobrescribirlos al repetir. Elegir
una carpeta nueva revisada/etiqueta explícita para una ejecución posterior.
Los comandos reproducibles de suites están registrados en validation-final.json.

No usar este procedimiento como despliegue staging: el arranque production,
CORS y compatibilidad de motores simulados remotos siguen pendientes. Consultar
docs/INT-002A-STAGING-READINESS.md y los runbooks entregados antes de cualquier
paso externo, que requiere autorización adicional.

## INT002B: procedimiento independiente, sin retirar el bloqueo INT002A

El perfil remote-design anterior sigue dormido y devuelve exit2. INT002B añade
runtime staging explícito compatible con NODE_ENV=production, binding firmado,
verificación DB y loader de autorización específica. Ver
[documentación](../../docs/INT-002B-STAGING-RUNTIME.md). Las nuevas plantillas
runtime-bindings.env.example y provision-permit.json.example son referencias
inválidas hasta configuración y revisión humana; no activan hosting ni proveedores.
Nunca usar un manifest autofirmado como prueba de aislamiento externo. El trust
anchor debe aprobarse independientemente de quien configura el API. No copiar
secretos del operador al proceso de aplicación ni al entorno de build.
