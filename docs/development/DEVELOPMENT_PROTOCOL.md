# Protocolo de desarrollo

Partir del SHA/bundle exacto indicado y verificar hash DELIVERY, ascendencia, git fsck --full, rama y árbol limpio. Crear rama local de tarea. Leer informes y AGENTS aplicables; no atribuir correcciones heredadas a la nueva tarea. Identificar flujos y contratos antes de editar. Reutilizar FIN, FE, COM, PAY, SUB y gateway IA; no crear ledgers comerciales paralelos. Políticas no verificadas permanecen deshabilitadas. Código y cambios de esquema aditivos, explícitos y trazables. Revisar vigencia normativa con fuentes oficiales; una consulta no sustituye revisión laboral/contable.


Restricciones permanentes: sin push, PR, merge hacia main, despliegue, producción, datos/credenciales reales, cobros, emisiones, contratos externos o IA facturable salvo autorización posterior explícita y específica. No alterar precios, contratos históricos, políticas contables, cierres o bloqueos FE002. Ningún simulador acredita cumplimiento legal/fiscal o calidad semántica real.


## OPS001 — límites operacionales
No equiparar configuración IaC con servicio activo. Mantener Node22/pnpm11.13.1. Presupuestar conexiones por proceso (negocio10+readiness1+coordinación2; CLI/migradores adicionales), deadlines y almacenamiento antes de ejecutar. Sesiones advisory requieren conexión directa comprobada; no declarar seguro un pooler por una variable de entorno. Relojes globales alterados no son necesarios para las suites OPS. Ver docs/operations/OPS-001-RESILIENCE.md.


## OPS002 — migraciones y backfills
La ruta de despliegue usa el migrador versionado. Definiciones aplicadas se congelan por ID/checksum; no editar checksum, journal ni referencia para eludir un bloqueo. DDL/defaults iniciales solo sobre base vacía revalidada bajo locks transaccionales. Históricos requieren adopción estructural con evidencia explícita; no implica ejecución de transformaciones. Reparaciones, semillas y políticas de negocio no son DDL automático. Ver docs/operations/ops-002. db:migrate requiere URL explícita y no carga .env. Push/seeds CLI son exclusivamente sintéticos y no inicialización productiva.

SCALE002: las optimizaciones requieren medición antes/después con cohortes y cardinalidad comparables. Añadir versiones de esquema posteriores, sin modificar bootstrap/checksums históricos. No cachear autorización ni debilitar consistencia para rendimiento.

## NOM002
Extensiones normativas candidatas deben convivir con NOM001-v1 y conservar snapshots históricos. Bases, días y acumulados desconocidos no se infieren. Configuración cifrada/inmutable; nuevas referencias contables mediante versiones OPS002 separadas. Mantener los casos esenciales no verificados bloqueados y distinguir fórmula aritmética de elegibilidad legal. Una cadena review no aprueba políticas. No llamar pnpm desde un clon con node_modules enlazado al workspace: puede reinstalar paquetes sobre el destino; usar ejecución Node/tsx directa y dependencias congeladas comprobadas.


## NOM003

NOM003: correcciones por nueva revisión cifrada con CAS de revisión/hash/run y motivo. Nunca sobrescribir políticas, novedades, acumulados, detalles aprobados o snapshots. Una corrección no recalcula automáticamente. Override de política solo candidato sintético en la nueva definición; el vínculo a la política original y snapshot permanece trazable.


## QA001A — preparación comercial local

QA001A: correcciones limitadas a defectos reproducibles de catálogo y etiquetas POS. No modificar precios, planes, políticas o bloqueos para completar un recorrido. Conservar fuente COM002, lockfile y checksums. Un endpoint/pantalla no acredita ciclo completo; documentar tramo dinámico frente a inventario estático.


## QA001B — estabilización local

QA001B: usar safe-router Router en nuevas rutas Express4 y safeApplication en app; conservar orden/guards, aridad de error y route-builder. Los catch de envoltorios IA/nómina deben devolver la promesa y no reenviar JSON si headers ya se enviaron. Auditar también health y tareas detached: una frontera de promesas no añade atomicidad/outbox. Escribir tests de falsy rejection, headersSent y recuperación entre empresas. No reemplazar políticas ni servicios financieros para completar un recorrido.

## INT-002A — Preparación local de staging (2026-12-08)

Antes de publicar cualquier rama, verificar las automatizaciones GitHub/Cloudflare/Render/Netlify en sus paneles, sin suponer que un workflow manual impide deploys por Git Apps. Requiere aprobación externa documentada y autorización separada de push/PR. Los refs cacheados no prueban el estado remoto. No reaplicar PR3–7 ya incorporados ni integrar PR1.

Usar scripts/staging/preflight.mjs sólo para preparación local sintética; remote-design permanece bloqueado. Las plantillas *.example no se aplican. El wrapper no intercepta comandos directos ni prueba aislamiento de servicios. No falsear NODE_ENV ni usar túneles para eludir restricciones loopback. Ver docs/INT-002A-STAGING-READINESS.md.


## OPS-003D — Protocolo incremental adoptado (2026-12-09)

Adoptado por autorización expresa del apartado3 de OPS003D. Se conservan íntegros los antecedentes. Para futuras entregas esta sección prevalece sólo sobre las instrucciones históricas de empaquetado acumulativo; no sustituye controles de seguridad, QA, recuperación o autorización.

### Presupuesto y continuidad incremental

Antes de cada etapa estimar consumo pico: cambios de código, dependencias regenerables, logs, evidencias, builds, base sintética, clon independiente, bundle actual y un único ZIP incremental, manteniendo reserva libre explícita. Las estimaciones se ajustan a tamaños medidos; no contar compresión o liberación de bloques como garantizadas. Evitar duplicación física de evidencias anteriores: registrar su referencia/hash y procedencia. No sustituir los originales de evidencia por enlaces rotos.

SHM sólo alberga runtime, dependencias regenerables, PostgreSQL sintético y clones recreables. Los únicos originales, logs persistentes, entregables, manifiestos y claves de recuperación nunca se trasladan a almacenamiento volátil. Si la capacidad es insuficiente, detener la operación afectada conservando el estado.

Referencia inicial de presupuesto: mantener al menos64MiB de reserva libre durante el pico, ampliable según tarea; no es un límite universal. Runtime/dependencias y descargas temporales de verificación son regenerables; estas últimas sólo pueden usar SHM si original y copia externa permanecen intactos. No instalar/reconstruir durante auditorías que lo prohíban. Reanudar otra tarea requiere instrucción nueva y capacidad comprobada.


## INT-002B — Staging explícito y entrega incremental (2026-12-09)

Usar propósito DORAVIA_ENV independiente de NODE_ENV. Staging optimizado exige manifest firmado, prueba DB y fixture exclusivo; no seeds/migraciones al arrancar API. Provisionamiento remoto sólo mediante autorización específica firmada y evidencia externa; no flags de bypass. Ver docs/INT-002B-STAGING-RUNTIME.md.


## FE-002 — Contratos fiscales multiproveedor locales

Reutilizar FE001/COM002/FIN001-002 e INT002B; proveedor desconocido falla, capacidades externas no documentadas permanecen bloqueadas. Configuración candidata versionada no activa emisión; credenciales reales y production no se admiten. Conservar siete recursos históricos, dos ajustes nuevos sólo declarados; sin cupos prestados. Probar autorización vigente, concurrencia, cifrado sintético y costos NULL. Conservar evidencias fallidas y entrega incremental; no publicar claves ni volver a empaquetar bundles históricos. INT002 remoto sigue aplazado; NOM004 y COM003 no iniciadas. Ver docs/FE-002-PROVIDER-INTEGRATION.md.


## COM-003 — 10 de diciembre de 2026

COM003 reutiliza catálogo, PAY002/SUB001 y ledger; solicitudes de cambios requieren revisión y no modifican derechos automáticamente. Precios candidatos sin aprobación unilateral.


## NOM-004 — 10 de diciembre de 2026

NOM004 autorizado: snapshot mensual revisado y contabilizado como fuente fiscal; nunca promover detalle antiguo de una revisión. Reutilizar outbox y ledger existentes. Quincenas requieren consolidación fiscal aprobada.


## FE-003 — 12 de diciembre de 2026

FE003: Plemsi principal por decisión del fundador; conservar adaptadores y un solo motor. Documentación oficial vinculada devuelve403: no promover endpoints heredados a contrato ni habilitar real por guardar API Key.


## COM-004 — 12 de diciembre de 2026

COM004 conserva el bootstrap y catálogo COM002 byte a byte. Nueva revisión candidata en extensión; selectores explícitos por versión. No alterar contratos, precios DB históricos ni checksums previos. La migración0010 queda congelada al entregar.


## AI-004 — 12 de diciembre de2026

AI004 extiende gateway/worker/AI001 registry. No segundo ledger/asistente. Proveedores documentados inactivos; sólo laboratorio sintético con aprobación por tenant/modelo/tarea/privacidad/presupuesto. Staging/production bloqueados. Migración0011 aditiva, congelar al entregar.


## INT-002 — Integración desde AI004

INT002 local integrado desdeAI004; reutilizar migrador/loader/binding existentes. Entrada start:staging crea storage sólo tras firma. No cambiar main ni desplegar sin autorización específica.
