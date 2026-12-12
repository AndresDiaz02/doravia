# Roadmap técnico vigente

Objetivo de lanzamiento24 diciembre2026, condicionado a validaciones. Conservar INT001, SEC003/004/005, PAY002, SUB001, COM002, FIN001/002, FE001 y AI001/002/003. NOM001 prepara cálculos deterministas revisables, trazabilidad y fiscalización simulada; no constituye aprobación laboral, PILA o comercial. FE002 permanece pendiente de investigación/selección por fundador; no ejecutar. OPS001 debe validar persistencia, backups, secretos, recuperación, workers y despliegues. QA001 debe validar escenarios legales/contables con especialistas y datos sintéticos de referencia, privacidad salarial, accesibilidad y regresiones. SCALE002 debe probar cardinalidad, pool, carga y concurrencia, sin promesas basadas en mediciones locales. Pendientes: costo/aperturas, cierre anual, clasificación contable, AP/caja completa, modelos reales/tarifas/privacidad; no eliminar bloqueos por pasar tests. Portal contadores/referidos, app móvil y CRM avanzado aplazados.


Restricciones permanentes: sin push, PR, merge hacia main, despliegue, producción, datos/credenciales reales, cobros, emisiones, contratos externos o IA facturable salvo autorización posterior explícita y específica. No alterar precios, contratos históricos, políticas contables, cierres o bloqueos FE002. Ningún simulador acredita cumplimiento legal/fiscal o calidad semántica real.


## Actualización OPS001
Implementados localmente health/readiness acotados, límites de pool/SQL/HTTP, cierre controlado, coordinación de cuatro crons idempotentes, lock de migraciones, agregados privados, logs seguros y ensayo cifrado de restauración151 tablas. Se restringen crons recurrentes/cobro directo/reset DIAN legado hasta contar con identidad/outbox/política de período; no reactivar por conveniencia. Ver runbook y matriz de riesgos OPS001. GO técnico local condicionado a revisión; NO-GO operacional/seguridad productiva/producción por verificación externa pendiente.

QA001: escenarios de negocio/fallos y revisión especializada laboral, fiscal, financiera y privacidad; corregir warning vi.mock heredado sin perder pruebas. SCALE002: cardinalidad, pool13 conexiones potenciales/API + procesos auxiliares, contención/planes, p95/p99, timeouts y coordinación bajo carga; no atribuir capacidad a límites preventivos. OPS posterior/staging autorizado: IAM/TLS, credenciales, autoDeploy/dominos, host shutdown/restart, PITR y copias externas con custodia de claves, roles mínimos, adjuntos, SLO/RPO/RTO y costos reales. FE002 permanece exclusivamente pendiente del fundador.

Bloqueos descubiertos OPS001: revisión de backfills repetidos de migrate.ts y copia fiscal plaintext heredada a campo encrypted antes de migración externa. No se cambian políticas/credenciales para dar un GO artificial. El monitor keep-awake conserva reintentos y ahora falla con exit1 al agotarlos.


## OPS002
Implementados localmente journal inmutable por identidad/checksum, bootstrap atómico con revalidación de vacío bajo locks, adopción estructural explícita y13 transformaciones históricas diferidas. Repeticiones/restore no vuelven a modificar datos comerciales o financieros. Eliminados copia Plemsi plaintext y habilitación automática de la ruta migratoria; lectores fiscales/credenciales estructuradas de pagos estrictos. Configuración de clave no habilita proveedor. Nuevos componentes de transición/rotación son internos, sin endpoint y sin aprobación productiva. Push/seeds de comandos estándar quedan solo para QA sintético.

Pendiente autorizado/staging: revisión de cada base distinta, datos ambiguos, formatos y custodia/rotación global, separación de roles y permisos, backfills específicos con política aprobada y evidencia; no ejecutar FE002. QA001 conserva revisión laboral/financiera/fiscal/UX, SCALE002 pruebas de carga. GO local no equivale a operación o producción. Lectura general plaintext no fiscal sigue por compatibilidad y requiere inventario antes de cualquier migración amplia de información sensible.

## SCALE002
Índices aditivos para catálogos activos ordenados por nombre, generadores sintéticos y carga HTTP reproducible. Matriz de cardinalidad hasta10.000 empresas con concurrencia limitada según evidencia. Pendiente: carga externa representativa, escritura mixta por módulos, distribución real, CDN/TLS, disco durable, varias API, costos contratados y SLA/RPO/RTO aprobados. No modifica bloqueos FE002, laborales, contables o comerciales. Ver informe y runbook SCALE002 para alcance medido.

## NOM002
Ruta candidata versionada para períodos mensuales/quincenales y días parciales revisados, provisiones exactas con bases/acumulados explícitos, PDF simulado, conciliación local, pagos contables sintéticos y preparación restringida de ajuste FE001. Cupo de empleados comprobado transaccionalmente. Pendiente para nómina integral: incapacidad/licencias, vacaciones disfrutadas, recargos combinados, IBC/exoneraciones/solidaridad y transición pensional, retención completa, indemnizaciones/liquidación final, reconciliación quincenal/PILA, revisión de configuración errónea y reversión de pagos/ajustes fiscales. Revisión laboral/contable especializada y FE002 siguen bloqueando comercialización. OPS/QA deben validar custodias, roles, retención y escenarios normativos independientes. No sustituir estas decisiones por tests aprobados.


## NOM003

NOM003: implementadas políticas aritméticas candidatas de ausencia, recargo combinado, retención sobre base depurada y recuperación versionada de liquidaciones/pagos simulados. Conciliación conserva importes registrados; PILA y neto definitivo no se infieren. Pendientes: motor integral IBC/licencias/casos especiales, transición pensional individual, solidaridad>=16SMLMV, depuración retención/procedimiento2, calendario/aperturas y retiro integral, fiscalización de fuente V3/FE002, protección maestros numéricos, IAM/rotación/retención, UX de configuración/mapeo y revisión especializada laboral/contable. QA001 debe utilizar checklist NOM003; no declarar cierre integral por pruebas aprobadas.


## QA001A — preparación comercial local

QA001A local: catálogo búsqueda>200, errores físicos de longitud y manejo async productos corregidos; etiquetas loginPOS asociadas. Tramos navegador/API documentados; comercialización y producción NO-GO. Pendientes: selectores documentos>200, avisos privacidadWompi/ejemplo ilimitado, semántica/foco de diálogos, revisión de handlers async restantes, compras/CXP/conciliación completas, fiscal/Bold/infra externa, calidad/costos/privacidad IA. Nómina lanzamiento posterior con revisión especializada; no ejecutar NOM004 ni FE002. QA001 final y autorización de staging/producción son fases posteriores; ninguna se declara completada por QA001A.


## QA001B — estabilización local

QA001B: frontera Express de errores (53routers funcionales+health y middleware app), redacción de errores, validación acotada de esquema, búsquedas remotas en formularios, foco modal, ancho fundador y ayudaPOS estabilizados localmente. Texto operativo de cotización corregido; propuestas de privacidad/términos quedan sin aplicar. Pendientes QA001final: staging autorizado, revisión externa fiscal/Bold/infra, políticas contables/laborales/privacidad, modelos/costos IA, accesibilidad completa y recorridos parciales. Financiación/altas/créditos definitivos y proveedores reales siguen bloqueados; no ejecutar NOM004/FE002 ni autorizar producción por estos tests.

## INT-002A — Preparación local completada; integración externa bloqueada

Entregados guardas locales, ampliación de CI de validación, diseño dormido y runbooks. Pendiente antes de push: inventario externo de Git Apps/webhooks/preview builds/branch filters y autorización explícita. Pendiente antes de staging: modo remoto simulado seguro compatible con production, CORS específico, loader sintético remoto aprobado, recursos/secretos/storage aislados y CI remoto. No relajar guardas fiscales/IA. INT002 final y QA001 final siguen pendientes; FE002/NOM004 y aprobación fiscal/laboral/comercial/productiva fuera de alcance.


## OPS-003D — Protocolo incremental adoptado (2026-12-09)

Adoptado por autorización expresa del apartado3 de OPS003D. Se conservan íntegros los antecedentes. Para futuras entregas esta sección prevalece sólo sobre las instrucciones históricas de empaquetado acumulativo; no sustituye controles de seguridad, QA, recuperación o autorización.

### Archivo verificado y continuidad pendiente

OPS003C completó93archivos privados verificados mediante descarga completa, tamaño/SHA256:23ZIP originales,22bundles y48documentos/manifiestos/cierre. Los23ZIP pasan CRC y se comprobaron3578hashes internos. Esta prueba de fidelidad de bytes no es una nueva restauración operacional. Las claves de recuperación permanecen bajo custodia separada. El ZIP originalCOM002 sigue sin declararse recuperado.

OPS003D adopta la modalidad incremental por actualización aditiva de los cinco protocolos, sin código funcional ni cambios comerciales. Estado al adoptar:0ZIP retirados; lista cerrada Z01–Z23 preparada y revalidada, pendiente de aprobación expresa posterior individual. No retirar bundles, repositorios, evidencias, informes, manifiestos, claves o documentación histórica.

Después de cualquier retirada aprobada: medir recuperación real con df, verificar22bundles/Git/evidencias/referencias y recalcular presupuesto. INT002B permanece detenida hasta nueva instrucción y capacidad real suficiente. Push/PR/staging/producción mantienen autorizaciones y bloqueos propios.


## INT-002B — Staging explícito y entrega incremental (2026-12-09)

OPS003D: por autorización expresa posterior se retiraron23ZIP exactos de lista baac26575535b57e1e17066c40582cf558f1f6d0c5070ca50e7188c0ba2a41e4; recuperación df839757824bytes. Se conservaron22bundles, repositorio, evidencias y claves. Commit documental separado40635ac94f7e0bf946af1f43a217a711c87f9057. INT002B reanudada por autorización y capacidad suficiente: runtime staging simulado, identidad DB firmada, loader y frontend explícito. Push/CI/despliegue remoto aún pendientes de comprobaciones externas y autorización; INT002final no completada. FE002/NOM004, comercialización y producción siguen bloqueadas.


## FE-002 — Contratos fiscales multiproveedor locales

Reutilizar FE001/COM002/FIN001-002 e INT002B; proveedor desconocido falla, capacidades externas no documentadas permanecen bloqueadas. Configuración candidata versionada no activa emisión; credenciales reales y production no se admiten. Conservar siete recursos históricos, dos ajustes nuevos sólo declarados; sin cupos prestados. Probar autorización vigente, concurrencia, cifrado sintético y costos NULL. Conservar evidencias fallidas y entrega incremental; no publicar claves ni volver a empaquetar bundles históricos. INT002 remoto sigue aplazado; NOM004 y COM003 no iniciadas. Ver docs/FE-002-PROVIDER-INTEGRATION.md.


## COM-003 — 10 de diciembre de 2026

COM003 implementado localmente con solicitudes revisables, escenarios y auditoría candidata. Pendientes: tarifas/impuestos, escritor de comisión legado, prorrateo/cancelación/reembolso y aprobación comercial. INT002 remoto sigue pendiente; no se inicia NOM004.


## NOM-004 — 10 de diciembre de 2026

NOM004 implementa núcleo local de nómina electrónica simulada sobre snapshot aprobado. Pendientes: contrato/proveedor real, anexo/firma/CUNE, consolidación mensual quincenal, ajustes monetarios/cadenas, revisión laboral/contable/privacidad y costos/criterios comerciales. NO-GO fiscal/comercial/productivo. INT002 no se reabre.


## FE-003 — 12 de diciembre de 2026

FE003 resuelve hardening y diagnóstico local de Plemsi, proveedor principal. Pendiente contrato oficial accesible/exportado, sandbox autorizado, mapeos/firmas/CUNE/evidencias/webhooks y costos/bolsa NIT. NO-GO sandbox/fiscal/comercial/productivo. INT002 no se reabre.


## COM-004 — 12 de diciembre de 2026

COM004 local: catálogo candidato, simulador, cotizaciones, bolsa y contador exento preparados. Antes de venta: Plemsi2027/mandato/sandbox, Bold, tributación, costosAI004, costosvariables, comisión/prorrateo/30días y stagingintegral. Sin activación automática, sin reabrirINT002.


## AI-004 — 12 de diciembre de2026

AI004 local: cinco adaptadores documentados, autorización de laboratorio y economía preparados. Pendientes: selección/modelopin, claves autorizadas, privacidad/retención/región, tarifas y ensayo real con presupuesto explícito; imágenes necesitan costo máximo, Anthropic JSON nativo pendiente, créditos/recargas por aprobar. Sin activación comercial, fiscal o productiva ni reaperturaINT002.


## INT-002 — Integración desde AI004

INT002 localGO; pendiente pushautorizado+Actions/TLSsincredenciales y aislamientoegresspermanente. Después autorizaciónacotada provisiónNeon/rol/binding/custodia y desplieguesexclusivosstagingexistentes. Render suspendido hasta evidencia; no nuevasfases ni infraestructura duplicada; fiscal/comercial/producciónNOGO.
