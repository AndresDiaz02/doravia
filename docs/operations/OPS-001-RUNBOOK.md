# OPS-001 — Runbook de incidentes y recuperación

Ningún paso autoriza acceso a producción o despliegue. Hoy ejecutar solo en loopback sintético. Para staging/producción obtener autorización específica, rol limitado, copia verificada y ventana aprobada; registrar responsable, evidencia, alcance, inicio/fin y reversibilidad.

## Preparación

1. Confirmar SHA, rama, Node22, pnpm11.13.1 y PostgreSQL16. Leer docs/development. Verificar los14 hashes originales y espacio con statfs/df; reservar próximo artefacto estimado más margen. Nunca borrar históricos para continuar. No almacenar originales/logs en /dev/shm; allí solo runtime reproducible.
2. Mantener claves fuera de logs, Git, ZIP y carpetas compartidas. Validar URL por destino permitido sin imprimirla. No inferir que un hostname distinto de -pooler es directo: confirmar modo con proveedor y administrador.
3. Separar bases para suite, historia y restore. El runner QA mantiene lock del reset durante toda la suite; no migrar ni ejecutar otra suite contra esa base simultáneamente. PGintegration serializa archivos con triggers de fallo; conserva concurrencia dentro de casos.

## Diagnóstico

- Obtener request_id devuelto al cliente; buscarlo en logs estructurados sin pedir documentos, salarios ni tokens. Examinar /live y /ready; /ready no acredita proveedores ni políticas fiscales. No exponer métricas a Internet.
- Fundador autorizado puede consultar /api/fundador/operaciones (no-store). Si503 revisar conexiones/timeout, almacenamiento y estado de DB. Las métricas HTTP se pierden al reiniciar; exportador/retención externos siguen pendientes.
- DB caída: no reiniciar compulsivamente cada réplica, evitar tormenta de conexiones. Mantener readiness503 y liveness200; comprobar red/certificados/cupo externo con acceso autorizado. No ampliar pools como primera respuesta.
- Disco bajo: detener nueva operación de empaquetado/backup antes de agotar espacio. Preservar archivos fallidos. Mover únicamente cachés/dependencias reproducibles fuera del presupuesto persistente, nunca evidencia original a RAM. Reanudar después de medir capacidad.

## Trabajo detenido o proceso terminado

- SIGTERM inicia draining y dispone15s; comprobar si el host concede al menos ese plazo. Un SIGKILL omite cleanup: los servicios FE/AI/PAY/SUB recuperan por estados persistentes e identidades existentes.
- Cron running con lease vencida no significa huérfano. La sesión advisory es autoritativa; inspeccionar propietario sin cancelar sesiones ajenas automáticamente. Al morir realmente la sesión otro reconciliador obtiene lock y registra interrupción. No borrar filas completed ni generar nueva identidad para evitar duplicados.
- Fiscal desconocido: consultar/reconciliar únicamente según contrato seguro; no reenviar para corregir stock/asiento. Mantener revisión manual FE001 y bloqueo de proveedor real FE002. IA ambigua retiene reserva conforme AI001. Nómina requiere autorización laboral/contable vigente, nunca ocultar fallo de causación.
- Los tres crons heredados restringidos no se reactivan con un cambio de env; necesitan outbox/identidad por período y revisión específica.

## Migración fallida/concurrente

- Usar DATABASE_MIGRATION_URL directo y MIGRATION_CONNECTION_MODE=direct solo después de verificarlo. Mantener preparefalse, pool de migración pequeño y rol DDL separado del rol runtime como requisito externo.
- Si MIGRATION_COORDINATOR_BUSY, esperar operación vigente; no ignorar el lock ni lanzar drizzle push --force fuera de base efímera. Drift/error detiene proceso con exit1. No levantar API sobre esquema parcialmente migrado.
- Conservar log, SHA y versión. La operación OPS es aditiva; no usar rollback destructivo. Restaurar en nueva base aislada y comprobar antes de cualquier cambio de conexión autorizado.

## Ensayo de backup/restore sintético

Con variables locales sin imprimir credenciales:

```sh
node --test scripts/ops-backup-safety.test.mjs
# DATABASE_URL_TEST apunta a loopback y base doravia_test_* quiescente.
# OPS_RESTORE_DATABASE debe ser una base nueva doravia_test_* distinta.
# OPS_BACKUP_DIRECTORY bajo /workspace; OPS_BACKUP_KEY_FILE fuera de entregables.
# PG_BIN contiene pg_dump/pg_restore de PostgreSQL16.
node scripts/ops-backup-restore.mjs
```

Mantener clave0600 en custodia separada y un manifest SHA autenticado por canal independiente. Verificar AES-GCM y SHA antes de aceptar contenido; checksum solo no sustituye control de acceso. Restaurar en nueva base sin --clean, comparar151 tablas/metadatos y luego probar integridad/roles/endpoints sobre la copia, nunca sobre el origen. Los tests de negocio ejecutados antes del dump acreditan el origen sintético; no se afirma que la suite completa se haya ejecutado contra el restore sin reset.

Para recuperación externa futura: documentar retención/PITR según contrato real, copia cifrada fuera de cuenta/región, custodia/recuperación de clave, inventario de objetos externos, roles mínimos y ejercicio sin propietario superusuario. Medir RPO por último punto recuperable y RTO de todo el recorrido con DNS/autorización/aplicación. Proponer objetivos solo tras aprobación; los1.278s locales no son compromiso productivo.

## Reproducción de evidencias

Instalar frozen. Ejecutar unitarias, luego PG con DORAVIA_QA_REFERENCE_DATE=2026-01-20 y otra vez2026-11-26. No usar fake clock global de NOM001; el reloj PostgreSQL permanece real. Ejecutar typechecks según CI y builds. `scripts/ops-chaos-drill.mts` requiere DATABASE_URL sintético distinto de suites activas y OPS_DRILL_OUTPUT persistente **nuevo**, usa una tabla propia y SIGKILL de su único hijo; repetir con base/output nuevos. Nunca usarlo contra una aplicación operativa.

Mantener logs de cada intento. Generar bundle completo, verificar con clone independiente, git fsck --full y comparación de archivos; verificar SHA256 de todos los anteriores. ZIP excluye claves y sesión JWT de navegador. No introducir contenido personal real.

Incidente OPS001: no migrar una copia restaurada para intentar igualar texto de CHECK. El dump puede redistribuir casts de arrays de literales; conservar definiciones crudas y comprobar equivalencia estrecha con evidencia. El migrador heredado contiene backfills y no garantiza invariancia de todas las tablas: revisar específicamente subscriptions/tenants/plan_features/consecutivos y metadatos antes de ejecutarlo externamente. La comparación histórica18 tablas no cubre todos esos efectos.

Antes de migración externa revisar backfill Plemsi en migrate.ts:623: columna con nombre encrypted no acredita cifrado. No imprimir valores, no habilitar proveedor, no migrar claves reales hasta procedimiento de cifrado/rotación autorizado. Ping keep-awake con fallos agotados ahora deja exit1; no ejecutarlo desde esta tarea para probar producción.
