# Auditoría de rendimiento SCALE-002

Fecha: 6 diciembre 2026. Referencias relativas a este commit. Las observaciones estáticas no son cuellos de botella medidos hasta contrastarlas con un perfil.

| Área | Evidencia | Diagnóstico y alcance |
|---|---|---|
| Clientes | `apps/api/src/routes/clientes.ts:32` | Página por limit/offset ordenada por nombre. El índice tenant/activo/nombre nuevo responde al plan medido; offset profundo requiere ensayo propio. Importación itera filas y consulta existencia (`:117`,`:141`): patrón por fila, no optimizado sin fixture funcional específico. |
| Productos | `apps/api/src/routes/productos.ts:35` | Mismo orden y paginación. Índice parcial medido. Importación `:180`,`:207` consulta por fila. No cambiar controles ni procesamiento parcial sin especificación. |
| Inventario | `apps/api/src/routes/inventario.ts:51` | Agrega y ordena listado completo sin página; kardex `:150` tampoco limita el historial completo, otro listado limita200 en`:189`. Empresa caliente con muchas referencias es riesgo de memoria/transferencia. Experimento separado con566.586 movimientos, sin costo aprobado. |
| Reportes/cartera | `apps/api/src/routes/reportes.ts:205` | Cartera selecciona obligaciones y ordena vencimiento `:228` antes de resumir. No prueba costo financiero completo. Otros reportes listan sin límite `:77`; candidatos para agregación/paginación según contrato. |
| Fundador | `apps/api/src/routes/fundador.ts:214` | Métricas globales recorren colecciones de empresas, gastos/actividad. Una consulta funcional con10.000 empresas no equivale a carga sostenida multiadministrador. No expone autorización como optimización. |
| Autorización | `apps/api/src/middleware/auth.ts:48`, `services/session-access.service.ts`, `lib/tenant.ts` | Revalidación de identidad/membresía, tenant/plan y productos en BD. Consultas repetidas candidatas a consolidación por petición, nunca caché de permisos obsoletos. No se optimizaron por falta de prueba de equivalencia específica. |
| Pool | `packages/db/src/connection-options.ts:3` | Default10, conexión5s, statement15s, lock5s. Readiness usa otro cliente max1 (`client.ts:34`). Observar presupuesto total por réplica/trabajador. No hay métrica directa del tiempo interno de espera de postgres.js; no inventarla desde duración HTTP. |
| Asiento manual | `apps/api/src/services/contabilidad.service.ts:192` | Defecto reproducido: validador global fuera del ejecutor consumía otra conexión mientras transacciones duplicadas ocupaban el pool. Corrección usa `executor ?? db`, conserva validación y transacción. Evidencia previa55P03 y posterior21 efectos de30 solicitudes. |
| Numeración | `services/contabilidad.service.ts:134`, servicios FIN001/002 | Contador por empresa/año serializa intencionalmente. Prueba de consecutivos únicos; no eliminar locks por velocidad. Distribución multiempresa y una empresa caliente deben medirse por separado. |
| Fiscal | `services/fiscal/worker.ts:39` | Claims persistentes con SKIP LOCKED, leases y token, recuperación `:49`. Heredado FE001, conservado. Sin benchmark de throughput fiscal; proveedor real bloqueado. |
| IA | servicios AI001/002/003 y ledger COM002 | Regresiones mantienen reservas, permisos y simulación; no hubo llamadas pagadas. No se midió capacidad de modelos o streaming externo ni cola IA sostenida. |
| Nómina | servicios payroll y suites NOM001 | Regresión determinista, transaccional, fechas y políticas restringidas. Capacidad de liquidación masiva no medida; no declarar nómina comercial validada por esta tarea. |
| Pagos/suscripciones | PAY002/SUB001 | Transacciones, claves, reconciliation y jobs heredados conservados en regresiones; sin cobros ni benchmark de proveedor. |
| Migraciones | `packages/db/src/migrations/runner.ts:9` | Ahora valida digest de última versión registrada y aplica versión aditiva. Bootstrap histórico intacto. Dos índices normales dentro del lock migratorio: mantenimiento externo pendiente. Prueba de151 tablas sin cambios de datos. |
| Frontend ERP/POS | builds Vite, `apps/web/src/lib/api.ts:14` | Medir tamaños/gzip por asset; no sumar como si todo se descargara inicialmente. Gráficos lazy y chunk compartido. Build predeterminado apunta a Render: navegador bloqueó red externa y se repitió con VITE_API_URL vacío para proxy local. No se cambió destino productivo. |
| Almacenamiento | tablas públicas y snapshots dataset |10.000 empresas,50.000 usuarios y≈784,5MB tras kardex sintético. Densidad corta, sin adjuntos/conversaciones/años acumulados. No es proyección de crecimiento real. Retención requiere política; no borrar historia. |
| Infraestructura | `render.yaml`, `wrangler.jsonc`, Netlify y `.github/workflows` | Configuración en código, no acredita cuentas operativas ni límites contratados. Sin consultas de cuentas/credenciales ni despliegues. No introducir Redis/Kubernetes/particiones sin necesidad medida. |

## Riesgos pendientes

P0 para afirmar capacidad: mezcla completa de escrituras y workers por producto, carga externa con disco durable/TLS/latencia real, concurrencias objetivo no ejecutadas, pruebas de múltiples instancias, costos y RPO/RTO operativos. La saturación250VU produce503 y falla objetivos candidatos.

P1: reportes sin paginación, importaciones por fila, distribución de tenants calientes, autorización repetida por petición, índices de colas según EXPLAIN con cardinalidad suficiente y métricas de espera internas. No añadir índices redundantes por intuición.

P2: estrategias de archivo/retención aprobadas, presupuesto de assets, perfil de navegación real, carga de fin de mes/nómina y campañas, varias regiones/CDN, escenarios prolongados con uso variable. Redis o particiones no son requisito demostrado.
