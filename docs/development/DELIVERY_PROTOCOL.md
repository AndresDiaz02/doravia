# Protocolo de entrega

Verificar espacio e inodos antes de instalar, suites, builds y ZIP. Estimar necesidades y detener solo la operación afectada si falta capacidad. No borrar bundles/evidencias históricos; no mover originales a /dev/shm o volúmenes volátiles. /dev/shm se permite solo para PostgreSQL efímero o clon de verificación recreable. Poda de caché reproducible requiere verificar instalación congelada posterior. Logs progresivos en almacenamiento persistente. Conservar incidente AI002 de pérdida volátil: COM002 original ZIP NO recuperado; sus archivos recuperados deben identificarse como tales. Informe español con rutas/líneas, matrices, fuentes/vigencias, pruebas reales y fallos, riesgos/pendientes. Commit local trazable, DELIVERY.json, bundle completo verificado por clon independiente y git fsck --full; ZIP con bundles previos, manifiesto hashes y SHA256 externo para evitar autorreferencia. Separar GO técnico, laboral, contable, fiscal, seguridad, comercial y productivo.


Restricciones permanentes: sin push, PR, merge hacia main, despliegue, producción, datos/credenciales reales, cobros, emisiones, contratos externos o IA facturable salvo autorización posterior explícita y específica. No alterar precios, contratos históricos, políticas contables, cierres o bloqueos FE002. Ningún simulador acredita cumplimiento legal/fiscal o calidad semántica real.


## OPS001 — evidencia y custodia
Verificar SHA de base en DELIVERY y hashes de14 bundles previos antes/después. Conservar bundle completo nuevo y clon independiente con fsck --full y comparación de fuentes. ZIP con evidencias/logs fallidos, hashes y bundles, sin clave AES privada ni tokens de sesión de navegador. Original ZIP COM002 permanece no recuperado; no sustituir esa afirmación por su contenido recuperado. Estimar espacio antes de ZIP/builds/PG y detener operación afectada si falta; originales y logs siempre persistentes. RPO/RTO locales no son compromisos externos.
