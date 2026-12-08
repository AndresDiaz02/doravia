# Protocolo de seguridad

Revalidar usuario, empresa, membresía, rol, permiso y suscripción en servidor; no confiar en tenant_id o permisos del cliente/modelo. Aislar datos, documentos, trabajadores y exportaciones. Usar esquemas estrictos y SQL parametrizado. Cifrar credenciales y evidencia salarial sensible con servicios existentes; no logs con salarios, identificaciones, tokens o cuentas. Confirmación humana no equivale a autorización autónoma. Revalidar antes de efectos e idempotency replay; historial revocado no se reutiliza. Ningún ejecutor financiero del modelo. Costos desconocidos no son cero. Aplicar límites temporales, de filas, archivos, concurrencia y presupuesto.


Restricciones permanentes: sin push, PR, merge hacia main, despliegue, producción, datos/credenciales reales, cobros, emisiones, contratos externos o IA facturable salvo autorización posterior explícita y específica. No alterar precios, contratos históricos, políticas contables, cierres o bloqueos FE002. Ningún simulador acredita cumplimiento legal/fiscal o calidad semántica real.


## OPS001 — privacidad operacional
Registrar solo campos permitidos y request_id generado en servidor; nunca argumentos console heredados, SQL/params, tokens, salarios, conversaciones o documentos. Métricas globales solo fundador y no-store. Sentry debe reconstruir eventos sin payloads privados; transporte externo requiere evaluación autorizada. Clave AES de backup aleatoria0600 fuera de Git/ZIP y custodia separada; checksum no sustituye autenticidad ni IAM. No ampliar acceso a pg_stat_activity o DDL del runtime sin revisión.


## OPS002 — credenciales y journal
Credenciales fiscales y bundles de credenciales de pagos usan descifrado autenticado estricto; nunca el fallback plaintext general. No cifrar un envelope como plaintext, no habilitar proveedor al guardar clave, no exponer sufijos. Formatos ambiguos, tags/keys incorrectos y fuentes duplicadas se bloquean. Transición interna requiere empresa, HMAC, fuente y aprobación; reviewed no autentica un operador y no existe endpoint/CLI masivo. La autorización de un ejecutor futuro debe verificarse por separado. Rotación global del master requiere todas las clases cifradas, custodia y mantenimiento; un helper fiscal no la completa. Separar roles DDL/journal/runtime externamente antes de GO productivo.

SCALE002: excluir tokens de sesiones sintéticas de los paquetes; usar IP literal loopback y prefijo exclusivo de base. La revisión de tenant_id en respuestas de carga es complementaria a pruebas negativas de autorización; no acredita por sí sola aislamiento completo.

## NOM002
PDF, exportaciones, resúmenes, configuración y conciliación salarial exigen autorización vigente. No incluir bases ni salarios en eventos/logs. Pago contable simulado no confirma banco. Configuración de revisión no habilita proveedor ni herramientas salariales externas. Fuente documental y revisión humana no otorgan permisos nuevos.


## NOM003

NOM003: bloquear vistas/exportaciones legadas de períodos corregidos. Autorización salarial vigente también para previews, reversión, borradores PILA y candidatos de cifrado. Maestros salariales numéricos NO están cifrados por snapshots; transición deshabilitada y sin reescritura. Errores de rutas/servicio legado no deben transportar SQL, params, salarios o identificaciones a logs/Sentry.


## QA001A — preparación comercial local

QA001A: navegador y API de QA deben bloquear HTTP externo antes de conexión; construir POS con VITE_API_URL loopback explícita porque vacío utiliza fallback Render. Sesiones sintéticas fuera de ZIP; no guardar tokens en capturas/logs. Mantener denegación404 en contexto ajeno y cambio de empresa legítimo mediante autorización del servidor. Express4 requiere propagar rechazos async por router: no desactivar controles fatales para ocultarlos.


## QA001B — estabilización local

QA001B: error de petición recuperable se clasifica sin SQL/params/credenciales; headersSent se delega sin segundo JSON. Mantener hooks fatales OPS. Configuración local Plemsi no permite consulta/sincronización externa sin frontera fiscal vigente. Validar tenant en servidor aunque un selector envíe UUID. Preferencias de tema sólo de cuentas sintéticas durante QA; sesión/token privado fuera de ZIP.

## INT-002A — Aislamiento previo a integración

Staging requiere DB, roles, JWT/cifrado, storage, backups, frontend/API, dominios y secrets propios, sin env groups productivos. Proveedores fiscales, Bold, IA y correo reales ausentes; crons y webhooks deshabilitados. Sólo VITE_API_URL/VITE_ERP_URL/VITE_POS_URL públicos en builds. Guardas locales rechazan destinos remotos, claves externas, NODE_OPTIONS heredado y dotenv no revisados (inventario de nombres). No inspeccionar ni imprimir secretos reales. Credenciales persistidas requieren procedimiento sintético específico; el wrapper no arranca API/worker ni certifica esos datos.
