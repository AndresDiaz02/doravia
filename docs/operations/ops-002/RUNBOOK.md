# OPS-002 — Runbook de migración, adopción y credenciales

Solo loopback sintético durante esta tarea. Staging/producción requieren autorización posterior específica; no interpretar este documento como permiso. Preservar evidencia, código, claves y snapshots sin imprimir valores.

## Antes de una ejecución

Verificar SHA, DELIVERY, hashes de15 bundles, árbol limpio, espacio e inodos. Reservar próximo artefacto +64MiB; no borrar históricos. Node22, pnpm11.13.1, PostgreSQL16. Cargar URL explícita por canal seguro; db:migrate **no lee .env automáticamente**. DATABASE_MIGRATION_URL debe ser conexión directa confirmada; no basta una etiqueta. Mantener la política de lock OPS001. No mantener servidor QA/migrador/reset usando la misma base.

## Base nueva

Usar una base realmente vacía y exclusiva. `pnpm --filter @workspace/db migrate` inicializa esquema SQL versionado, defaults heredados y controles en una transacción. No usar seed de producción. ACCESS EXCLUSIVE y relectura bloquean una carrera con escritores sobre un esquema Drizzle vacío; si hay datos, aborta. La inicialización no es una reparación de una base histórica vaciada parcialmente.

Después revisar entries/checksums/digest, comprobar readiness y ejecutar los escenarios autorizados. Una repetición debe devolver already_applied sin modificar datos ni timestamps. El push antiguo solo es una herramienta QA: exige loopback/doravia_test_*, consentimiento y ausencia de filas; nunca sustituye al migrador histórico.

## Base histórica sin journal

1. Esperar MIGRATION_BASELINE_REVIEW_REQUIRED. Conservar ese fallo esperado. No añadir force ni borrar datos/journal.
2. En un futuro staging autorizado obtener snapshot completo con backup/custodia y ventana sin DDL concurrente. Revisar datos, credenciales y policies independientemente de la estructura.
3. Comparar estructura con referencia conocida en ops001-schema-reference.json y código exacto. Si difiere, detenerse y diseñar unidad nueva; no editar el hash para hacerla coincidir.
4. El revisor autorizado prepara un JSON de metadatos (versión1, SHA de base, digest, reviewer_id UUID, aprobación schema_only_no_data_transforms y acknowledge_deferred=true). Nunca incluir claves/contraseñas/documentos. Los JSON de QA no constituyen aprobación humana para staging.
5. Ejecutar migrador con `--adopt-evidence=/ruta/expediente.json` únicamente en el ámbito ya autorizado. Revisar adopted_structure y13 deferred blocked. Nada declara ejecutados backfills antiguos.
6. Comparar todas las tablas públicas y estructura antes/después. La adopción agrega tres tablas administrativas privadas; otras diferencias requieren investigación. Repetir dos veces y comprobar invariancia, incluido journal.

## Checksum, drift o interrupción

MIGRATION_CHECKSUM_MISMATCH: no reescribir ni borrar entrada. Verificar código exacto y restaurar la definición congelada; una modificación válida requiere nueva versión revisada. SCHEMA_DRIFT_REVIEW_REQUIRED: comparar metadatos y mantener bloqueo; no reparar con push.

Tras SIGKILL, el lock desaparece al morir la sesión y el DDL/datos no confirmados se revierten. Reejecutar misma identidad/checksum después de verificar que no exista otro dueño. El intento previo pasa a interrupted y la nueva unidad completa una vez. Un fallo persistente guarda failed; no usar un ID nuevo para eludir el error. DDL incompatible con transacción requeriría diseño explícito adicional; esta versión no introduce CREATE INDEX CONCURRENTLY ni HTTP.

## Transición fiscal futura autorizada

No hay comando automático de transición. Mantener proveedores/habilitación como estaban. Revisión debe establecer empresa, fuente única, formato, expediente y custodio de claves sin imprimirlas. Si hay dos fuentes, destino ocupado, formato ambiguo, tag inválido o master desconocido, detener la transición y preservar ambos valores de manera segura; no copiar ni recifrar por heurística.

Un ejecutor posterior autorizado debe comprobar rol/aprobación real, obtener HMAC ligado a tenant, bloquear registro, comprobar que la fuente no cambió, llamar el componente interno y verificar transacción/auditoría. Cualquier fallo posterior al UPDATE revierte clave y registro. Revisar ausencia de plaintext en la fuente aprobada sin mostrarlo. No confundir formato gcm_v1 con validación del token por Plemsi.

Nueva clave del proveedor: contratación/rotación externa quedan fuera de esta tarea. Rotación del master: inventariar todas las tablas cifradas, incluidos IA/nómina/fiscal/bancos; planificar lectores, mantenimiento, backup y restauración antes del cambio. No rotar solo claves fiscales y luego cambiar el master global. Los ensayos con previousKey explícita son sintéticos, no autorización de rotación real. Evitar modificación global de process.env durante concurrencia.

## Restauración

Usar archivo AES-GCM y checksum confiable; clave0600 en custodia separada, nunca ZIP/Git. Restaurar en base nueva con pg_restore, sin --clean. Comparar151 tablas y3 registry tables, constraints, índices, secuencias y digest estructural. Con journal restaurado, ejecutar migración dos veces: debe reconocer la unidad sin reproducir backfills ni cambiar la instalación SEC004. Sin journal, vuelve a aplicar el procedimiento de adopción; no inventar marcas de ejecución.

Las copias comparadas deben estar quiescentes. No usar agregación completa de JSON sobre tablas productivas grandes sin planificación; QA local no prueba ese costo. Medir RPO/RTO con todo el recorrido externo autorizado, incluidos objetos, permisos y claves. Ante pérdida de master, no tratar ciphertext como plaintext para “recuperarlo”.
