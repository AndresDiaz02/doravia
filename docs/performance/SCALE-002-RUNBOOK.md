# SCALE-002: operación y escalamiento

6 diciembre 2026. Solo validación local con datos sintéticos. No autoriza producción.

## Antes de una prueba
Verificar SHA y bundles contra DELIVERY, espacio persistente y tmpfs, Node22/pnpm11.13.1/PG16. Base exclusiva literal loopback `doravia_test_scale002_*`. Mantener evidencias originales persistentes, secretos sintéticos temporales fuera del paquete. No compartir bases entre migraciones/suites. No ejecutar builds, instalaciones o generadores durante mediciones. Registrar recursos, fechas, densidad, roles, VU objetivo y ejecutados. No desactivar autorización ni triggers.

## Investigación de saturación
Separar HTTP429 esperado del limitador de errores inesperados y de latencias exitosas. Revisar CPU de API/PG/generador, RSS, cgroup y pool. Observar `pg_stat_activity`, esperas Lock, idle-in-transaction, deadlocks y temporales; identificar consultas normalizadas, nunca valores sensibles. Revisar p95/p99 por ruta, éxito y mix. El muestreo de un segundo puede omitir picos. No aumentar conexiones sin presupuesto global: instancias × pool + trabajadores + migrador + observadores < capacidad disponible, con reserva administrativa.

## Índices
Los dos índices parciales nuevos mejoran `tenant_id`, activos y orden por nombre. Son aditivos, no sustituyen constraints ni índices de claves. El migrador exige versión/checksum/digest y lock existentes. CREATE INDEX ordinario puede bloquear escrituras; antes de una base externa, medir tamaño/tiempo/locks y acordar mantenimiento o diseñar una versión concurrente verificable. No editar el bootstrap congelado ni usar push para eludir el journal. Si hay drift, detener y revisar; no adoptar automáticamente.

## Umbrales candidatos de investigación
Lecturas p95≥500ms, escrituras locales p95≥1s, p99≥2s o errores inesperados≥1% requieren investigación; no son SLA aprobados. Cualquier pérdida, duplicado o cruce entre empresas bloquea avance. CPU sostenida próxima al límite, pool sin reserva, cola que no drena o crecimiento sin presupuesto justifican otro experimento, no una ampliación automática. Carga completa de 500–10.000 empresas permanece pendiente si VU se limitaron.

## Recuperación
Detener generador antes del presupuesto mínimo; conservar parciales y códigos de salida. Drenar API mediante SIGTERM. No matar PG durante una escritura salvo escenario sintético expresamente aislado. Recuperar workers con leases/identidades existentes, nunca reenviar resultados fiscales ambiguos. Conservar evidencias ante fallo del ejecutor. Reiniciar no demuestra ausencia de efectos duplicados: contrastar ledger, numeración y documentos.

## Etapas candidatas, no capacidad garantizada
50/100 empresas: un API y PG administrado con pool acotado; confirmar carga completa, escritura y backup. 500/1.000: ensayar al menos dos API y trabajador separado con presupuesto de conexiones compartido. 5.000/10.000: comparar mayor capacidad PG, varias API y workers separados tras pruebas externas; validar distribución de empresas calientes, red, persistencia, restauración y costos. Sin Redis/Kubernetes/particionamiento automático.

## Costos
Obtener cotizaciones oficiales por región y fecha: Render API/workers, Neon cómputo/almacenamiento/historial, Cloudflare alcance real, objetos/egreso, backups/observabilidad/dominios. Separar costos de IA, documentos fiscales, pagos, soporte y comisiones. Costo desconocido no es cero. No convertir CPU local a CU facturables de Neon ni extrapolar throughput linealmente. COP requiere tasa de cambio aprobada y tratamiento tributario.
