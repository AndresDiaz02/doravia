import json,pathlib,html,csv
p=pathlib.Path('/workspace/scale-002-evidence');root=pathlib.Path(__file__).resolve().parents[2];rows=json.loads((p/'capacity.json').read_text());comp=json.loads((p/'comparison.json').read_text());res=json.loads((p/'resources.json').read_text());main=[r for r in rows if r['activity']==.1]
table='\n'.join(f"| {r['companies']:,} | {r['registered_users']:,} | {r['target_VUs']} | {r['executed_VUs']} | {r['active_companies']} | {r['p95_ms']:.2f} | {r['p99_ms']:.2f} | {r['rps']:.2f} | {r['unexpected_errors']} | {'Limitado' if r['target_capped'] else 'Hipótesis ejecutada'} |"for r in main)
phases=[]
for name in['sustained','spike','saturation','recovery']:
 d=json.loads((p/'resilience-final'/f'{name}-summary.json').read_text());phases.append(f"| {name} | {d['configured_VUs']} | {d['requested_seconds']} | {d['requests']} | {d['throughput_rps']:.2f} | {d['latency']['p95_ms']:.2f} | {d['latency']['p99_ms']:.2f} | {d['unexpected_errors']} | {d['statuses']} |")
pools=[]
for n in[5,10,20]:
 f=p/f'pool-release-{n}-dense-10000-summary.json'
 if f.exists():
  d=json.loads(f.read_text());pools.append(f"| {n} | {d['throughput_rps']:.2f} | {d['latency']['p95_ms']:.2f} | {d['unexpected_errors']} | {max(o['database']['connections']for o in d['observations'])} |")
report=f'''# SCALE-002 — Rendimiento y capacidad de Doravia

6 diciembre2026. Base OPS002 `fa3468c5351e25cf2296e93fb50d381539552af1`; rama local `feat/scale-002-performance-capacity`. SHA final y hashes en DELIVERY.json. Sin push, PR, despliegues, producción, datos reales, cobros, emisión fiscal ni IA facturable. FE002 y bloqueos comerciales/contables/laborales permanecen.

## Resultado ejecutivo

Se implementaron dos índices parciales medidos, una versión aditiva de esquema con digest, generadores sintéticos, medición HTTP y recursos, pruebas de resiliencia y regresiones. Se reprodujo y corrigió una espera circular de recursos del pool en asientos manuales: las validaciones usaban una conexión adicional fuera de la transacción recibida. No se redujeron controles, timeouts o precisión.

La matriz almacenó hasta10.000 empresas y50.000 usuarios. **Eso no demuestra5.000 usuarios concurrentes**. Los18 escenarios de lecturas duran12s cada uno y limitan a100VU; los objetivos mayores quedan no ejecutados. Un experimento250VU sin pausa produjo muchos503 y no cumple los objetivos candidatos. La recuperación posterior fue correcta en el mismo proceso.

**SCALE002 no acredita capacidad comercial/productiva completa.** Quedan cargas mixtas sostenidas de POS/facturas, nómina, IA y workers fiscales, varias instancias y entorno externo representativo. Se entregan sus restricciones en vez de inventar mediciones. Los objetivos p95/p99 y errores son candidatos, no SLA.

## Entorno y metodología

Node22.23.5, pnpm11.13.1 y PostgreSQL16.16. Cgroup2CPU (`200000 100000`) y8GiB,3CPU lógicas visibles AMD EPYC9V74. API con heap máximo1GiB y pool10; readiness independiente max1. PostgreSQL comparted_buffers128MB, max_connections100. API, PG y generador comparten host. PG usa tmpfs: **no mide disco durable, IOPS productivas, red, TLS, CDN o Neon real**. `environment-resources.json` guarda recursos exactos. Almacenamiento persistente comprobado antes de generar; originales permanecieron en/workspace, dependencias/datos reproducibles en/dev/shm.

Modelo cerrado de VU con pausas100ms±50%, semillas reproducibles. Existe omisión coordinada: no equivale a tasa de llegada constante. Distribución de carga: clientes35%, productos35%, facturas10%, inventario5%, cartera5%, ventas-mes5%, balance5%; vendedores sustituyen balance por productos para conservar permisos. Cohorte incluye empresa caliente y usuarios distribuidos. Cada VU usa usuario único; empresas activas se informan separadamente. No se desactivó autenticación; los tokens sintéticos preemitidos pasan revalidación de BD en cada solicitud. Login real se probó aparte, con bcrypt12; loopback tiene exención heredada de rate limit, no se extrapola a Internet.

Series de recursos cada segundo; pueden omitir picos y esperas cortas. Conexiones incluyen observador/readiness según momento. CPU cgroup incluye PG y generador; RSS API no es memoria total. Tiempo de espera interno del pool no se instrumentó directamente. Locks/idleTx/deadlocks/temporales son muestras o deltas PG; cero observado no prueba ausencia absoluta. Registros por petición, estados, latencias y recursos se conservan sin tokens ni cuerpos de clientes.

## Dataset

Generador `scripts/scale002/fixture.mts`: identidades deterministas, cinco usuarios por empresa, roles vigentes, planes canónicos insert-only sin modificar precios, suscripciones sintéticas,20–50 clientes y30–50 productos por empresa; empresa1 tiene10.000 clientes y20.000 productos.12–24 facturas por empresa con dos líneas de servicio, importes deterministas, estado fiscal simulado y resolución inicialmente inactiva. Cada empresa tiene un asiento sintético equilibrado versión1, sin declaración normativa. No se infieren costos desde precios.

A10.000 empresas:359.880 clientes,419.939 productos,179.988 facturas,359.976 líneas; tamaño antes de kardex488.504.343bytes. Experimento posterior separado:566.586 movimientos y784.522.263bytes; stock global/kardex sin diferencias en la verificación sintética. Costos explícitamente desconocidos, sin apertura de valoración aprobada. Esa densidad no representa años de operación ni adjuntos, conversaciones o nóminas masivas. Distribuciones son hipótesis heterogéneas, no calibración con datos reales. `dataset-*.json`, `storage-growth.json` e `inventory-density-results.json`.

## Matriz principal: actividad candidata10%

| Empresas almacenadas | Usuarios registrados | VU objetivo | VU medidos | Empresas activas | p95 ms | p99 ms | req/s | Errores | Alcance |
|---|---|---|---|---|---|---|---|---|---|
{table}

También se ejecutaron2% y20%; consultar capacity.csv/JSON y HTML. Cada fila es una medición real con VU informados; el escenario completo es **no ejecutado** cuando está limitado. No extrapolar linealmente a50–10.000 empresas productivas. La actividad de empresas calientes no es uniforme y el mix está dominado por lecturas paginadas.

## Línea base y optimizaciones

1. `query-probe.json`:40 repeticiones,3 calentamientos, empresa caliente, ensayo de índices dentro de transacción revertida y digest público intacto. Productos p95 SQL4,099→0,434ms; clientes2,033→1,048ms. EXPLAIN ANALYZE BUFFERS JSON disponible antes/después. Solo medición local caliente.
2. Índices `scale002_products_active_name`, `scale002_clients_active_name`: `(tenant_id,nombre) WHERE activo`; archivo `packages/db/src/migrations/performance.ts:4`. No se eliminaron índices de integridad. No se añadió índice hipotético a cada tabla.
3. HTTP con50 empresas y25VU, misma cohorte comparison-v1/semillas42–44, tres repeticiones12s: mediana p95 {comp['before']['median_p95_ms']:.2f}→{comp['after']['median_p95_ms']:.2f}ms; throughput {comp['before']['median_rps']:.2f}→{comp['after']['median_rps']:.2f}req/s. Rangos se solapan; mejora SQL más concluyente que HTTP, sin significación estadística o promesa productiva.
4. Manual contable `apps/api/src/services/contabilidad.service.ts:192`: validación de período y cuentas reutiliza executor. Antes: fallo55P03 con30 solicitudes y duplicados ocupando pool. Después:21 intenciones únicas,21 asientos equilibrados, números únicos, duplicados sin efectos extra, contenido distinto rechazado, rollback. No hubo pérdida monetaria demostrada en producción ni se accedió a ella. Prueba nueva20 duplicados simultáneos conserva una sola entrada.

La segunda optimización corrige integridad de ejecución bajo concurrencia; sus probes funcionales no representan throughput de escrituras sostenidas.

## Resiliencia: mismo proceso API,10.000 empresas

| Etapa | VU | Segundos | Solicitudes | req/s todas | p95 ms todas | p99 ms todas | Errores no200 | Estados |
|---|---|---|---|---|---|---|---|---|---|
{chr(10).join(phases)}

**Saturación falla**: throughput incluye respuestas503, no capacidad útil. Control de admisión200 en `apps/api/src/ops/http.ts:8` compatible con ese comportamiento. Se conservan latencias exitosas separadas en JSON. El máximo250VU se probó10s, no carga sostenida comercial. No se quitaron límites para mejorar números. Recuperación30s a25VU vuelve a respuestas correctas. Ninguna emisión fiscal externa participó.

## Inventario poblado y pool

Carga adicional a100VU durante20s tras poblar kardex:5.801 solicitudes,286,59req/s, p95426,67ms, p99553,25ms,0errores. Es un experimento con distinta densidad; no atribuir la diferencia a índices o extrapolarlo a escritura/costo de ventas.

Sweep release: mismo dataset denso,100VU,15s por configuración, una repetición; no basta para seleccionar un pool productivo.

| Pool | req/s | p95 ms | Errores | Conexiones máximas observadas |
|---|---|---|---|---|
{chr(10).join(pools)}

Las tres configuraciones release superan p95<500ms (≈530–548ms): **no cumplen ese objetivo candidato**. Subir de5 a20 conexiones no lo resuelve en estas repeticiones; no se recomienda un cambio productivo de pool basándose en ellas. La diferencia respecto al experimento denso20s muestra variabilidad entre ejecuciones cortas.

Se conserva un sweep exploratorio excluido por posible superposición con una prueba dirigida. Para múltiples API presupuestar suma de pools, probes, migradores y workers más reserva administrativa; max_connections100 local no es cuota contratada Neon. No se instrumentó tiempo de cola interno postgres.js.

## Alcance por módulo

| Módulo | Ejecución real | Lo que permanece sin demostrar |
|---|---|---|
| API/ERP | Lecturas autorizadas, catálogos, facturas listado, reportes y balance; pruebas HTTP financieras | Mezcla completa de escrituras prolongada y usuarios de Internet |
| Nova | Facturas/servicios y catálogo preservados en regresiones | Recorrido Nova independiente y proveedor fiscal bajo carga |
| POS | Builds, login navegador, regresiones transaccionales heredadas | Ventas POS sostenidas/concurrencia operativa de cajas a seis tamaños |
| Inventario | Kardex sintético566.586 filas, lectura y coherencia stock | Compras/traslados/COGS concurrentes con política aprobada y años de movimientos |
| Contabilidad | Executor real, duplicados, rollback y HTTP respuesta perdida | Cierres y variedad completa de escritores bajo carga sostenida |
| Nómina | Regresión completa NOM001, proveedor simulado | Capacidad masiva de cálculo/transmisión; aprobación laboral |
| IA | Regresiones AI001–003 sin llamada externa | Throughput de cola, reservas mixtas sostenidas y modelo real |
| Fiscal | Regresiones FE001 y bloqueos preservados | Carga propia de outbox y capacidades externas FE002 |
| Pagos/suscripciones | Regresiones PAY002/SUB001, mi-plan funcional | Carga mixta de checkout/reconciliación/cron a escala |
| Fundador | Métricas y operaciones sobre10.000 empresas, HTTP funcional | Uso concurrente sostenido y crecimiento histórico de actividad |
| Workers | Leases/recuperación/idempotencia en regresiones | Saturación compartida fiscal/IA/nómina/PAY, varias instancias |

No se usan regresiones funcionales como prueba de capacidad de estos módulos. Este alcance impide cerrar una afirmación de capacidad comercial global.

## Consultas, recursos y frontend

`query-statistics.json`: top30 consultas normalizadas acumuladas y planes; incluye generador/probes, no atribuir todo a endpoint. `resources.json`, gráficas SVG y muestras originales registran CPU/RSS, conexiones, locks, deadlocks y temporales. Auditoría detallada en `docs/performance/SCALE-002-AUDIT.md` con referencias exactas. Candidatos sin cambio: inventario completo, reportes/cartera sin paginación final, métricas fundadorO(N), consultas por fila de importación y autorización repetida. No cachear permisos revocados.

Assets reales ERP1.495.812bytes y POS868.835bytes totales, incluyendo chunks lazy; tamaños gzip por archivo en frontend-assets.json. No confundir total de build con descarga inicial. Navegación real en Chromium390/1280: ERP clientes con API local, POS login, landing y matriz; ocho escenarios sin errores JS finales. Capturas en browser-local. No se ejecutó venta POS desde navegador ni estudio de accesibilidad/UX. Duración incluye pausa fija del harness y no representa tiempo de usuario.

## Migración e historia

Versión `scale002/0002-active-catalog-order`, checksum estable. Bootstrap OPS002 permanece exactamente `b25f92813ecc783f09563547bba9c33faa19d791ef96126d00a007076810fc56`. Runner valida digest de última versión registrada antes de agregar nuevas. `performance-migration-proof.json`:151tablas, filas/columnas/constraints/secuencias invariantes, únicamente2índices nuevos; repetición sin cambios. Inicialización vacía y migraciones repetidas aprobadas. Migración ordinaria puede bloquear escrituras mientras crea índices: mantenimiento/ensayo externo requerido. Sin reparación histórica, adopción automática, cambio de claves o precios.

## Regresiones e integridad

Resultado final verificado en logs release:827unitarias,686PostgreSQL y21Node =1.534. Incluye íntegramente824/683/11heredadas y16nuevas. `preservation-final.json` compara byte a byte54fuentes TS heredadas y2fuentes Node, además de16bundles. Nuevas pruebas:3unitarias de versión/checksum,3PG de índices/journal/concurrencia y10contratos de seguridad del ejecutor.

Typechecks API/ERP/POS/migraciones, builds ERP/POS, instalación congelada y migraciones repetidas: consultar validation-final.json y logs release. La primera tanda PG y dos repeticiones fallaron en el fixture nuevo (campos/longitudes/fechas); se preservan685aprobadas y1fallida de esas ejecuciones, sin ocultarlas. Corrección solo de datos sintéticos, suite dirigida3/3 y suite final completa. Warning vi.mock heredado conservado, no deshabilitado.

HTTP: ocho logins legítimos simultáneos con p95≈2.561ms en repetición aislada: excede el objetivo candidato p99<2s; investigar CPU bcrypt sin reducir su factor ni seguridad. No representa una tasa sostenida de login. Ocho logins legítimos, ocho duplicados de una intención, contenido diferente422, respuesta perdida después de commit con mismo resultado al reintentar, acceso a cliente de otra empresa404 y tres consultas administrativas autorizadas. No son cobertura de todos los recursos o prueba de ausencia de cualquier cruce. Integridad financiera y aislamiento complementados por todas las suites heredadas.

## Capacidad e infraestructura progresiva

50/100: se ejecutó hipótesis10% local de lecturas. Candidato para ensayo externo: API única con pool acotado, PG administrado, worker recuperable y frontend estático/CDN. Confirmar memoria real, backups, escrituras y latencias de red antes de admitir clientes.

500/1.000: no se ejecutaron250/500VU objetivo; ensayar dos o más API y workers separados, coordinar pools/consecutivos/cron, PG con capacidad medida. No se garantiza que dos instancias basten.

5.000/10.000: solo cardinalidad y hasta100VU en matriz. Ensayar escalamiento horizontal, PG mayor, índices por planes reales y retención/archivo autorizados; medir2.500/5.000VU y escrituras. No hay evidencia para dimensionar un número exacto de instancias ni aprobar particiones/Redis/Kubernetes.

Render/Neon/Cloudflare/Netlify en código no acredita operación externa. No se consultaron consolas ni secretos. Documentación oficial pública consultada6dic2026: Neon Launch0,106USD/CUhora y0,35USD/GBmes (`https://neon.com/pricing`); Cloudflare Workers Paid mínimo5USD/cuenta/mes si se contrata (`https://developers.cloudflare.com/workers/platform/pricing/`). No es cargo obligatorio del frontend. Render pricing dinámico no permitió confirmar cotización del tamaño candidato; queda desconocida. No se reutilizan precios históricos como actuales.

Modelo en cost-model.json y cost-rates.csv: API+workers cotizados +usoPG+almacenamiento+backups+objetos+observabilidad+dominios+egreso. Desconocidos se representanNULL, nunca cero; costos por empresa y totalesCOP quedan indeterminados por falta de uso, cotización, FX e impuestos. Separar IA, fiscal, procesador, soporte y comisiones. No puede confirmarse presupuesto100.000–300.000COP ni rentabilidad desde esta prueba. Uso localCPU no se convierte directamente a CUhora Neon.

## Riesgos y acciones siguientes

P0 para capacidad/productivo: completar mezcla de escrituras/colas por módulo; carga externa representativa con datos sintéticos y recursos contratados; resolver saturación/latencia login sin debilitar seguridad; validar HA/persistencia/backup y costos. Contratos/políticas/FE002 siguen pendientes independientemente del rendimiento.

P1: paginación/agregación de reportes e inventario según contrato, importaciones por lote manteniendo controles, consolidación segura por petición de autorización, medir empresas calientes y más de una API, instrumentar espera real del pool. Priorizar por perfil, no por intuición.

P2: crecimiento multi anual, retención aprobada, trazas y observabilidad externas, presupuesto frontend, pruebas prolongadas y de red. Runbook: `docs/performance/SCALE-002-RUNBOOK.md`. Protocolos y ROADMAP actualizados.

## Decisión separada

- Técnico local: GO condicionado para revisión de cambios y suite final aprobada; **NO-GO para declarar íntegramente probada la capacidad comercial de SCALE002**.
- Rendimiento local: GO limitado a escenarios de lecturas que cumplen objetivos; NO-GO250VU/saturación y concurrencias objetivo no ejecutadas.
- Integridad: GO en los casos sintéticos probados; no certificación financiera o integridad universal bajo cualquier carga.
- Seguridad: GO local de regresión, sin relajación de permisos; NO-GO para acreditar seguridad de infraestructura externa no verificada.
- Operación: NO-GO productivo hasta pruebas externas, recursos, backup/restore, observabilidad y costos autorizados.
- Producción: NO-GO. Sin autorización de despliegue, fiscal, laboral o comercial derivada de esta entrega.

## Evidencias y entrega

Consultar INCIDENTES.md, logs iniciales/fallidos/finales, CSV/JSON, SVG, matriz móvil y capturas. Tokens temporales y dataset vivo se excluyen de ZIP. DELIVERY contiene SHA final, hash bundle completo y verificación por clonación independiente/fsck. ZIP incluye16bundles previos y bundle nuevo, no elimina originales. El ZIP original COM002 conserva su condición histórica de no recuperado; no se declara recuperado por preservar contenidos/bundle.
'''
(p/'INFORME-SCALE-002.md').write_text(report)
# Accessible complete report without markdown parser dependency: literal preformatted text, plus mobile matrix link.
(p/'SCALE-002-informe.html').write_text('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SCALE-002 informe</title><style>body{font:16px system-ui;max-width:1000px;margin:auto;padding:16px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;line-height:1.5}</style><a href="SCALE-002-matriz.html">Abrir matriz y gráficas adaptables</a><pre>'+html.escape(report)+'</pre></html>')
(root/'docs/performance/SCALE-002-RESULTS.md').write_text(report)
print('Spanish report generated; verify release results before delivery')
