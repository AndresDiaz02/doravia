# Protocolo de entrega

Verificar espacio e inodos antes de instalar, suites, builds y ZIP. Estimar necesidades y detener solo la operación afectada si falta capacidad. No borrar bundles/evidencias históricos; no mover originales a /dev/shm o volúmenes volátiles. /dev/shm se permite solo para PostgreSQL efímero o clon de verificación recreable. Poda de caché reproducible requiere verificar instalación congelada posterior. Logs progresivos en almacenamiento persistente. Conservar incidente AI002 de pérdida volátil: COM002 original ZIP NO recuperado; sus archivos recuperados deben identificarse como tales. Informe español con rutas/líneas, matrices, fuentes/vigencias, pruebas reales y fallos, riesgos/pendientes. Commit local trazable, DELIVERY.json, bundle completo verificado por clon independiente y git fsck --full; ZIP con bundles previos, manifiesto hashes y SHA256 externo para evitar autorreferencia. Separar GO técnico, laboral, contable, fiscal, seguridad, comercial y productivo.


Restricciones permanentes: sin push, PR, merge hacia main, despliegue, producción, datos/credenciales reales, cobros, emisiones, contratos externos o IA facturable salvo autorización posterior explícita y específica. No alterar precios, contratos históricos, políticas contables, cierres o bloqueos FE002. Ningún simulador acredita cumplimiento legal/fiscal o calidad semántica real.


## OPS001 — evidencia y custodia
Verificar SHA de base en DELIVERY y hashes de14 bundles previos antes/después. Conservar bundle completo nuevo y clon independiente con fsck --full y comparación de fuentes. ZIP con evidencias/logs fallidos, hashes y bundles, sin clave AES privada ni tokens de sesión de navegador. Original ZIP COM002 permanece no recuperado; no sustituir esa afirmación por su contenido recuperado. Estimar espacio antes de ZIP/builds/PG y detener operación afectada si falta; originales y logs siempre persistentes. RPO/RTO locales no son compromisos externos.


## OPS002 — entrega
Verificar15 bundles históricos contra DELIVERY, fuentes de pruebas y contratos de backup intactos. Guardar definición/checksums, matriz de268 sentencias y evidencia completa de bootstrap, adopción, concurrencia, SIGKILL y restore seguido de migración. SHA final, bundle completo, clon independiente/fsck, ZIP con15 anteriores y nuevo, SHA256 externo. Excluir claves de backup y sesiones; preservar intentos fallidos/intermedios sin presentarlos como evidencia de la definición final. No declarar recuperado el original ZIP COM002.

Recuperación OPS0026 diciembre2026: verificar evidencia persistente antes de repetir validaciones. /dev/shm puede perder runtime/PG/dependencias sin perder fuentes o logs. Si las suites ya completaron y sus resultados completos se preservan, documentar sus fechas reales; no presentar la inspección posterior como una nueva ejecución. No recrear ni sobrescribir implementación para rehacer un paquete.

SCALE002: entregar resultados parciales/fallidos junto a mediciones válidas, declarar escenarios no ejecutados y VU limitados. Conservar datos originales y hashes de bundles; tmpfs solo para datos sintéticos/dependencias reproducibles. No extrapolar capacidad o costos de producción desde carga local.

## NOM002
Conservar17 bundles previos, fuentes y evidencias; nuevo bundle y ZIP con hash externo. Separar GO técnico, laboral, contable, fiscal, seguridad, comercial y producción. Registrar agotamiento de disco por reinstalación involuntaria en clon y recuperación congelada; eliminar solo caché parcial reproducible, nunca originales históricos. El ZIP COM002 original sigue sin declararse recuperado. La matriz normativa debe identificar vigencias pendientes/compilaciones y no acreditar aprobación especializada.


## NOM003

NOM003: preservar los18 bundles originales con SHA256, ZIP con19 bundles incluido el nuevo, evidencias sintéticas y manifests. El ZIP original COM002 no se declara recuperado. Datos maestros heredados y capacidades parciales deben identificarse; GO técnico local no acredita nómina integral legal ni aprobación fiscal/comercial/productiva.


## QA001A — preparación comercial local

QA001A: conservar19 bundles previos, verificar SHA256, entregar bundle completo nuevo, clon independiente y fsck; ZIP incluye20 bundles en total y SHA256 externo. No declarar recuperado ZIP originalCOM002. Registrar también reinstalación de dependencias volátiles, capacidad/readiness y caches reproducibles eliminadas, sin eliminar originales/evidencias. DELIVERY final usa hash del commit, nunca inventar resultados o self-hash del ZIP.


## QA001B — estabilización local

QA001B: verificar20bundles previos y entregar21incluido el nuevo. Conservar logs fallidos/intermedios y evidencia final identificada; 158tablas restauradas incluyen vacías. Herramientas/dependencias reproducibles en SHM pueden perderse; nunca mover allí entregables originales. pnpm11 puede ignorar npm_config_*: fijar configuración de store/virtual-store por argumentos y userconfig para todo comando hijo, comprobar con frozen y evitar reinstalación involuntaria que agote disco. No incluir sesión/JWT/clave privada. ZIP originalCOM002 continúa no recuperado.

## INT-002A — Entrega y aprobaciones

Conservar los21 bundles previos y todos sus hashes, generar bundle completo nuevo con clon independiente/fsck y ZIP verificable, sin secretos. Mantener originales en almacenamiento persistente; SHM sólo runtime/test DB/clon regenerables. No declarar recuperado el ZIP original COM002. Separar GO preparación local, push remoto, staging y producción. Documentar aprobación A1 automatizaciones, A2 push/PR, A3 CI, A4 recursos/datos/compatibilidad, A5 deploy staging, A6 recuperación, A7 proceso productivo independiente. Una guía futura no otorga autorización.


## OPS-003D — Protocolo incremental adoptado (2026-12-09)

Adoptado por autorización expresa del apartado3 de OPS003D. Se conservan íntegros los antecedentes. Para futuras entregas esta sección prevalece sólo sobre las instrucciones históricas de empaquetado acumulativo; no sustituye controles de seguridad, QA, recuperación o autorización.

### Entrega incremental de evidencias y bundle completo

A partir de la adopción de este protocolo, cada etapa entrega un bundle Git COMPLETO y verificable de su revisión actual, las evidencias NUEVAS, informe Markdown y HTML, DELIVERY.json, manifiesto histórico y SHA256. El ZIP de la etapa sólo incluye ese bundle actual y esas evidencias nuevas. No reincorpora físicamente bundles, ZIP ni directorios históricos. Incremental describe el paquete de evidencias, no implica un bundle Git dependiente de etapas anteriores.

DELIVERY.json identifica esquema de entrega, SHA/base/rama, bundle completo y sus refs, hashes/tamaños, resultados realmente ejecutados y ubicaciones de los anteriores. El manifiesto histórico enumera todos los bundles y archivos de entrega, incluidos sus SHA256, tamaño, ubicación local original y ubicaciones externas verificadas. El hash del ZIP se entrega fuera del propio ZIP. Si el manifiesto contiene el hash de una entrega que lo incluye, publicar esa actualización como sidecar externo para evitar autorreferencia.

Un manifiesto, enlace o estado upload-completed no equivale a respaldo. Estado externo empieza no_verificado. Sólo se marca verificado tras readback de metadatos, descarga independiente y comparación SHA256, lectura íntegra del ZIP y revisión de su manifiesto. Un archivo ausente o inaccesible bloquea la afirmación de recuperación histórica completa.

Mantener los originales históricos sin reempaquetar, modificar ni eliminar. Toda retirada local requiere respaldo externo privado verificado y autorización posterior individual, con ruta, hash, tamaño, destino y estimación de bloques recuperables. La copia externa y su verificación no autorizan el borrado. No declarar recuperado el ZIP original COM002; identificar por separado su contenido recuperado.

Cada futura entrega contiene: bundle completo actual, evidencias nuevas, informe Markdown, informe HTML móvil, DELIVERY.json, manifiesto histórico de recuperación, ZIP incremental y SHA256 externo. No incorporar físicamente todos los bundles ni ZIP históricos en nuevos paquetes. No retirar nuevas entregas locales automáticamente.

Ancla privada OPS003C: https://drive.google.com/file/d/13ytkCZsDoqAuvHYOwiYH-jYUr7TCV7PW/view?usp=drivesdk ; SHA256:5a7ccfceac01c9916ae42eced3e328335a706a15e1fa29d42aed6fa0ec37be92. Carpeta: https://drive.google.com/drive/folders/1Z6KqqurKYXRGouEsiG7QuWLJeFEdwHq3 . Mantener acceso privado y verificación de integridad/recuperación; el índice no reemplaza los archivos ni claves separadas.

### Precisiones de custodia y trazabilidad adoptadas

Antes de una transferencia comprobar cuenta, cuota, privacidad efectiva del destino y capacidad binaria. Una herramienta de perfil no acredita cuota. Ausencia de un campo no equivale a ilimitado, cero uso o permiso concedido. Si la cuota no está expuesta, requerir evidencia de la cuenta proporcionada por el propietario antes de subir archivos.

Mantener un manifiesto de recuperación con ID real de archivo Drive (distinto del ID de carpeta), URL observada, ruta/hash/tamaño originales, MIME binario, permisos antes/después, fecha, tamaño/hash de descarga independiente y CRC/manifiesto internos aplicables. Marcar por archivo pendiente/subido/no verificado/verificado/excluido; nunca sustituir un estado pendiente por éxito inferido. Una descarga temporal verificada puede usar SHM si las copias original y remota permanecen intactas. No incluir claves de recuperación ni material privado de autenticación.

La autorización de transferencia no autoriza modificar originales, sobrescribir archivos de Drive preexistentes, publicar enlaces, retirar bundles ni borrar ZIP locales. Cada retirada requiere autorización posterior individual con ruta, SHA256, ID/destino externo verificado, fecha de la verificación y bloques potenciales. Conservar registros de fallos y restaurabilidad.


## INT-002B — Staging explícito y entrega incremental (2026-12-09)

INT002B usa ZIP incremental con bundle completo actual, evidencias nuevas, informes y DELIVERY/manifest histórico; no reincluir22bundles anteriores ni23ZIP archivados. Nunca incluir archivos privados del fixture, JWT, contraseñas, claves de firma/backup. Conservar índice Drive y autorizaciones de retirada; hashZIP externo y clon/fsck independientes.


## FE-002 — Contratos fiscales multiproveedor locales

Reutilizar FE001/COM002/FIN001-002 e INT002B; proveedor desconocido falla, capacidades externas no documentadas permanecen bloqueadas. Configuración candidata versionada no activa emisión; credenciales reales y production no se admiten. Conservar siete recursos históricos, dos ajustes nuevos sólo declarados; sin cupos prestados. Probar autorización vigente, concurrencia, cifrado sintético y costos NULL. Conservar evidencias fallidas y entrega incremental; no publicar claves ni volver a empaquetar bundles históricos. INT002 remoto sigue aplazado; NOM004 y COM003 no iniciadas. Ver docs/FE-002-PROVIDER-INTEGRATION.md.


## COM-003 — 10 de diciembre de 2026

COM003: 24 bundles históricos conservados y verificados por SHA256; nueva entrega incremental incluye solo bundle actual y evidencias nuevas. Clon independiente, fsck completo y SHA256 ZIP externo. Sin duplicar respaldos históricos.


## NOM-004 — 10 de diciembre de 2026

NOM004 entrega incremental: conservar25bundles históricos verificados; solo bundle completo actual y evidencia nueva en ZIP. Excluir claves/binding privados y dump sintético privado; SHA256 externo, clon independiente y fsck completo.


## FE-003 — 12 de diciembre de 2026

FE003 incremental: conservar26bundles históricos, no recopiarlos en ZIP. Bundle actual completo, evidencias nuevas y manifiesto; excluir claves/binding/dumps sintéticos privados. SHA256 externo y clon/fsck.


## COM-004 — 12 de diciembre de 2026

COM004: preservar27bundles históricos originales y manifiesto; ZIP incremental sólo bundle actual y evidencias nuevas. Verificar clon independiente/fsck, PAYLOAD-SHA256 y SHA256externo. Excluir binding/claves/dumps; no afirmar copia externa de nueva entrega sin verificación.


## AI-004 — 12 de diciembre de2026

AI004 incremental: conservar28bundles verificados y manifiesto. Sólo bundle completo actual+nuevas evidencias enZIP; SHA256 externo, PAYLOAD, CRC y clon/fsck. Excluir claves/bindings/dumps. No afirmar respaldo externo de nueva entrega sin verificarlo.


## INT-002 — Integración desde AI004

INT002: preservar29bundles y archivoshistóricos. Incremental sólobundleactual+nuevas evidencias/manifiesto, ZIPCRC/PAYLOAD/SHAexterno, clon/fsck. Excluir claves/binding/dumps. No asumir respaldo externonuevo.
