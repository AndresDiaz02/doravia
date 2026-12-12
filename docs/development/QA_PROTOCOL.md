# Protocolo QA

Node22 y pnpm11.13.1, instalación frozen-lockfile. Conservar todas las fuentes y casos heredados; no omitir ni debilitar tests. PostgreSQL16 efímero y bases exclusivas locales identificables. Coordinar reset/migraciones/suites con advisory lock por base; ejecución secuencial cuando compartan esquema. Nunca migrar mientras un servidor QA usa esa base. Datos sintéticos y proveedores simulados. Typechecks API/ERP/POS/migraciones, suites completas unitarias/PG, builds, landing, migraciones repetidas, compatibilidad histórica y navegador real. Guardar logs exitosos y fallidos persistentemente. Separar exactitud aritmética, contrato simulado, semántica de modelos, accesibilidad parcial y calidad productiva. El incidente AI001 de tablas ausentes conserva causa no probada; no declararlo resuelto sin evidencia.


Restricciones permanentes: sin push, PR, merge hacia main, despliegue, producción, datos/credenciales reales, cobros, emisiones, contratos externos o IA facturable salvo autorización posterior explícita y específica. No alterar precios, contratos históricos, políticas contables, cierres o bloqueos FE002. Ningún simulador acredita cumplimiento legal/fiscal o calidad semántica real.

Lección NOM001 (recuperación diciembre2026): las suites heredadas contienen fixtures de noviembre y algunas combinan Date de JavaScript con reloj PostgreSQL. Conservar fallos del reloj real y comparar con un reloj QA sincronizado **que avance** en ambos procesos. No congelar el paso del tiempo: caducidad, leases, tarifas y retención deben conservar sus comprobaciones temporales. No desactivar TLS ni validaciones para ajustar fechas; el reloj JavaScript de pruebas no cambia el reloj nativo TLS. QA001 debe convertir esos fixtures en datos temporalmente explícitos y portables; hasta entonces el GO local no implica CI portable con fecha real.


## OPS001 — resolución temporal comprobada
La lección NOM001 anterior se conserva como incidente histórico. OPS001 convierte SEC004 a fechas de documento/asiento y rangos explícitos mediante DORAVIA_QA_REFERENCE_DATE, y AI003 a fechas explícitas enero/noviembre/fecha actual de DB y límites Bogotá. Dos suites completas669/669 pasan con reloj real5 diciembre2026, referencias2026-01-20 y2026-11-26, sin libfaketime ni NODE_OPTIONS. No afirmar cobertura de todas las fechas futuras. Conservar las50 fuentes heredadas; solo esos dos fixtures cambian de forma autorizada. Nuevas pruebas OPS no debilitan aserciones. Instalar frozen antes de lanzar suites, no reemplazar dependencias mientras corren.

Ejercicios de caos, backup y migraciones usan bases exclusivas; nunca correr reset mientras un servidor QA/backup/migrador usa esa base. Backup/fingerprints requiere origen quiescente. Conservar también errores de configuración de comandos y ensayos fallidos. La historia sobre18 tablas preservada contiene0 asientos legacy: no usar esa comprobación vacía como validación contable v0.


## OPS002 — invariancia completa
Distinguir suites API de contratos Node. Base OPS001:803 unitarias+669PG+5backup=1477. Conservar las52 fuentes heredadas byte a byte. Reset exclusivamente sintético incluye public y doravia_migrations bajo el mismo lock QA; sin journal limpio una corrida podría reconocer falsamente un bootstrap anterior. Comparar todas las151 tablas aplicables y3 del journal en restore+repeat, incluyendo filas/columnas/constraints/índices/secuencias y digest de funciones/triggers/enums. No usar18 tablas sin asientos como evidencia general. Distinguir cambios administrativos esperados de adopción de escrituras de negocio, que deben ser cero. Conservar logs de checksums intermedios y fallos esperados, identificar evidencia final. Nunca usar push/seed para reparar drift histórico.

## SCALE002
Las pruebas de carga deben registrar cardinalidad y densidad, roles, usuarios únicos, empresas activas, VU objetivo/ejecutados, mix, think time, percentiles y errores. Diferenciar respuesta HTTP de integridad financiera y saturación de limitadores. No ejecutar suites/builds/generadores simultáneamente con mediciones. Conservar errores del generador y repeticiones; una mejora SQL no implica capacidad productiva. Usar bases exclusivas, límites de disco/memoria y proveedores simulados.

## NOM002
Comparar bases históricas completas antes/después y tras restauración; declarar tablas pobladas frente a vacías. Preservar fixtures NOM001 y todas las fuentes heredadas. Ensayar cupos, pagos concurrentes, rollback, período cerrado, referencias y privacidad. Medir3/10/25/50/100 empleados con BD exclusiva, sin suites/builds simultáneos; tres repeticiones no son SLA ni capacidad productiva. Navegador real con API loopback, pool sintético válido y red externa bloqueada; no retirar middleware ante403 del fixture. Conservar errores de almacenamiento y selectores.


## NOM003

NOM003: corpus independiente de aritmética racional, cambios de vigencia, NULL, incapacidades, vacaciones y recargos; conservar 1578 pruebas previas y sus archivos byte a byte. Probar CAS, idempotencia, rollback, reversión de pagos simulados y journals, quincenas y privacidad. Conservar fallos iniciales de migración/fixture/selectores/contratos y su corrección; navegador contra API local real con toda red externa bloqueada.


## QA001A — preparación comercial local

QA001A: preservar899 unitarias+731PG+21contratos Node de NOM003; añadir14 regresionesPG sin editar fuentes heredadas. Construir primero y después navegar: reconstruir dist mientras un navegador carga chunks puede provocar fallos de harness; conservar logs y repetir la evidencia afectada. Esperar contenido después de estados Cargando; capturas tempranas son evidencia de carga, no recorridos terminados. Diferenciar formularios navegador de operaciones API, devoluciones monetarias/físicas/fiscales y registros seed frente a signup bloqueado. No certificar WCAG ni todas las combinaciones de rol/plan a partir de heurísticas.


## QA001B — estabilización local

QA001B: conservar64 fuentes de pruebas heredadas byte a byte y1665casos. Entrega local927unitarias+763PG+21Node=1711, más17casos navegador y42observaciones POS separadas. Probar54routers incluyendo health, errores/rollback/otraempresa, búsquedas>200, respuestas obsoletas,6tamaños-temas de foco/overflow y0px² superposición de cobro. No debilitar una aserción de foco: conservar fallo y corregir. Los documentos con fecha7 no se reinsertan después de movimientos del8 para eludir BACKDATED; usar una nueva intención de fecha explícita válida y conservar el rechazo. Indicadores de idempotencia exigen éxito e ID, no dos undefined iguales.

## INT-002A — Validación de preparación

Preservar 1711 pruebas heredadas y añadir regresiones de bloqueo de configuración. Diferenciar exit esperado de guard fallido y regresión real. Usar PostgreSQL16 exclusivo por suite y lock de ejecución; conservar rechazos por lock, logs fallidos y finales. Comparar todas las tablas aplicables y definiciones al restaurar, con alcance poblado del fixture explícito. Validar Node22/pnpm11.13.1/frozen install, typechecks, Node contracts, landing offline, builds y migraciones repetidas. CI remoto sólo puede declararse aprobado con URLs/SHA/resultados realmente ejecutados.


## OPS-003D — Protocolo incremental adoptado (2026-12-09)

Adoptado por autorización expresa del apartado3 de OPS003D. Se conservan íntegros los antecedentes. Para futuras entregas esta sección prevalece sólo sobre las instrucciones históricas de empaquetado acumulativo; no sustituye controles de seguridad, QA, recuperación o autorización.

### Verificación de respaldo y restaurabilidad

Para una copia externa verificar archivo binario sin conversión, nombre, tamaño, SHA256 y CRC del ZIP tras descarga independiente. Contrastar cada entrada aplicable con el manifiesto de la entrega. El checksum confirma igualdad; no acredita por sí solo seguridad ni restaurabilidad.

En una operación autorizada independiente, clonar el bundle completo en directorio vacío y ejecutar git fsck --full, comprobar SHA/refs y archivos. Para bases cifradas probar recuperación en PostgreSQL16 sintético exclusivo con la clave por canal separado; registrar migraciones, tablas/definiciones/journal y límites de la evidencia. Nunca restaurar a producción ni ejecutar automáticamente código, scripts o migraciones extraídos. Conservar fallos y no declarar completo lo no ejecutado.

Después de una retirada individual autorizada: medir df antes/después, verificar22bundles originales o el inventario vigente, ejecutar git fsck, comprobar conservación de evidencias/historial y referencias externas y recalcular presupuesto. st_blocks sólo es potencial, no recuperación medida. Distinguir permisos actuales, descargas históricas verificadas, metadatos de manifiestos sin hashes y recuperación operacional. No ejecutar suites/builds/migraciones en auditorías que los prohíban ni presentar resultados heredados como nuevos.

### Precisiones de custodia y trazabilidad adoptadas

Antes de una transferencia comprobar cuenta, cuota, privacidad efectiva del destino y capacidad binaria. Una herramienta de perfil no acredita cuota. Ausencia de un campo no equivale a ilimitado, cero uso o permiso concedido. Si la cuota no está expuesta, requerir evidencia de la cuenta proporcionada por el propietario antes de subir archivos.

Mantener un manifiesto de recuperación con ID real de archivo Drive (distinto del ID de carpeta), URL observada, ruta/hash/tamaño originales, MIME binario, permisos antes/después, fecha, tamaño/hash de descarga independiente y CRC/manifiesto internos aplicables. Marcar por archivo pendiente/subido/no verificado/verificado/excluido; nunca sustituir un estado pendiente por éxito inferido. Una descarga temporal verificada puede usar SHM si las copias original y remota permanecen intactas. No incluir claves de recuperación ni material privado de autenticación.

La autorización de transferencia no autoriza modificar originales, sobrescribir archivos de Drive preexistentes, publicar enlaces, retirar bundles ni borrar ZIP locales. Cada retirada requiere autorización posterior individual con ruta, SHA256, ID/destino externo verificado, fecha de la verificación y bloques potenciales. Conservar registros de fallos y restaurabilidad.


## INT-002B — Staging explícito y entrega incremental (2026-12-09)

INT002B: probar firma/nonce/OID/rol/privilegios/dataset, login legítimo con locks SEC003, CORS y bloqueo HTTP/TCP, permisos de workers firmados, loader/repetición/autorización de primer provisionamiento y compatibilidad productiva. Navegador real con API local y datos sintéticos; distinguir simulación de proveedor real. Conservar fallos y sus correcciones; no omitir heredadas.


## FE-002 — Contratos fiscales multiproveedor locales

Reutilizar FE001/COM002/FIN001-002 e INT002B; proveedor desconocido falla, capacidades externas no documentadas permanecen bloqueadas. Configuración candidata versionada no activa emisión; credenciales reales y production no se admiten. Conservar siete recursos históricos, dos ajustes nuevos sólo declarados; sin cupos prestados. Probar autorización vigente, concurrencia, cifrado sintético y costos NULL. Conservar evidencias fallidas y entrega incremental; no publicar claves ni volver a empaquetar bundles históricos. INT002 remoto sigue aplazado; NOM004 y COM003 no iniciadas. Ver docs/FE-002-PROVIDER-INTEGRATION.md.


## COM-003 — 10 de diciembre de 2026

COM003 conserva fuentes heredadas, fixtures rechazados y logs de fallo. 1099 unitarias, 809 PostgreSQL, 21 contratos; navegación API real local. No equivale a certificación comercial.


## NOM-004 — 10 de diciembre de 2026

NOM004: conservar fuentes heredadas y fallos. Probar aceptación perdida, efectos locales fallidos, concurrentes, ajustes, rechazo consumido sin asumir gratuidad, privacidad y restauración quiescente. Navegación API real local no es certificación DIAN.


## FE-003 — 12 de diciembre de 2026

FE003 distingue contratos HTTP locales de sandbox no ejecutado. Conservar fallos y fuentes heredadas. No interpretar ok HTTP como aceptación ni inventar idempotencia remota. Revalidar actor/tenant en diagnóstico.


## COM-004 — 12 de diciembre de 2026

COM004: conservar2010heredadas;2061pruebas verificadas (1185unitarias/855PG/21Node);45controles navegador. Guardar fallos y restauraciones158/167tablas. Costos desconocidos NULL, escenarios no son evidencia de tarifas o rentabilidad real.


## AI-004 — 12 de diciembre de2026

AI004: preservar2061heredadas y fuentes; contratosHTTP controlados no son llamadas/benchmarks reales. Probar cachewrite/razonamiento sin doble conteo, permisos, TLS, privacidad, reservas, recuperación, costos y restauración. Guardar fallos de marcadores sintéticos que coincidían con contexto, sin relajar seguridad.


## INT-002 — Integración desde AI004

INT002:2118tests aprobados,46navegador,namespaceantes/después; preservar2110heredadas/82fuentes. Histórico158/current169tablas restauradas. Guardar fallosumask/mountCLI/backupsintético/TLSNeon. CIremoto no ejecutado.
