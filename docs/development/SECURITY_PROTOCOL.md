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


## OPS-003D — Protocolo incremental adoptado (2026-12-09)

Adoptado por autorización expresa del apartado3 de OPS003D. Se conservan íntegros los antecedentes. Para futuras entregas esta sección prevalece sólo sobre las instrucciones históricas de empaquetado acumulativo; no sustituye controles de seguridad, QA, recuperación o autorización.

### Custodia de respaldos históricos

Todo archivo histórico se trata como código y evidencia privados. Revisar metadatos, rutas de extracción, patrones de secretos, material binario y procedencia antes de exportar. No afirmar ausencia de secretos sólo por regex, archivos .env excluidos o uso de datos sintéticos. Credenciales de fixtures nunca se reutilizan como secretos operativos. No modificar históricos para sanearlos sin una tarea autorizada; si aparece una credencial real, bloquear su exportación ordinaria y preparar tratamiento privado autorizado sin imprimirla.

No publicar backups ni crear enlaces anyone-with-link. Mantener Google Drive u otro destino con acceso restringido y verificar permisos efectivos/inherencia antes de subir. Claves de backups, credenciales operativas, tokens de sesión y material privado de recuperación se custodian aparte, mediante canal privado autorizado; nunca se añaden al ZIP general. Las claves de backups cifrados no pueden descartarse aunque el archivo cifrado pase SHA256.

Toda retirada local exige lista cerrada individualizada y aprobación expresa posterior para IDs/rutas/hashes concretos. Revalidar identidad, tamaño, hash, acceso y respaldo inmediatamente antes de actuar. Operar sólo por archivo exacto aprobado: sin recursión, comodines ni limpieza indiscriminada. Discrepancias excluyen el archivo afectado. No retirar bundles originales, repositorios, evidencias individuales, informes, manifiestos, claves ni documentación histórica.

### Precisiones de custodia y trazabilidad adoptadas

Antes de una transferencia comprobar cuenta, cuota, privacidad efectiva del destino y capacidad binaria. Una herramienta de perfil no acredita cuota. Ausencia de un campo no equivale a ilimitado, cero uso o permiso concedido. Si la cuota no está expuesta, requerir evidencia de la cuenta proporcionada por el propietario antes de subir archivos.

Mantener un manifiesto de recuperación con ID real de archivo Drive (distinto del ID de carpeta), URL observada, ruta/hash/tamaño originales, MIME binario, permisos antes/después, fecha, tamaño/hash de descarga independiente y CRC/manifiesto internos aplicables. Marcar por archivo pendiente/subido/no verificado/verificado/excluido; nunca sustituir un estado pendiente por éxito inferido. Una descarga temporal verificada puede usar SHM si las copias original y remota permanecen intactas. No incluir claves de recuperación ni material privado de autenticación.

La autorización de transferencia no autoriza modificar originales, sobrescribir archivos de Drive preexistentes, publicar enlaces, retirar bundles ni borrar ZIP locales. Cada retirada requiere autorización posterior individual con ruta, SHA256, ID/destino externo verificado, fecha de la verificación y bloques potenciales. Conservar registros de fallos y restaurabilidad.


## INT-002B — Staging explícito y entrega incremental (2026-12-09)

Staging: trust anchor independiente, clave de firma fuera del API, JWT/cifrado/DB/storage propios; inventario sin leer valores de credenciales y rol sin DDL ni escritura fiscal. Egress de proceso complementario al firewall externo. No montar secretos reales, no confiar sólo en nombre/dominio. CORS exacto; proveedores, correo, contratación y pagos bloqueados.


## FE-002 — Contratos fiscales multiproveedor locales

Reutilizar FE001/COM002/FIN001-002 e INT002B; proveedor desconocido falla, capacidades externas no documentadas permanecen bloqueadas. Configuración candidata versionada no activa emisión; credenciales reales y production no se admiten. Conservar siete recursos históricos, dos ajustes nuevos sólo declarados; sin cupos prestados. Probar autorización vigente, concurrencia, cifrado sintético y costos NULL. Conservar evidencias fallidas y entrega incremental; no publicar claves ni volver a empaquetar bundles históricos. INT002 remoto sigue aplazado; NOM004 y COM003 no iniciadas. Ver docs/FE-002-PROVIDER-INTEGRATION.md.


## COM-003 — 10 de diciembre de 2026

COM003 revalida actor antes de replay idempotente. Auditorías nuevas de comisiones/reembolsos son locales sintéticas, bloqueadas en staging. Sin desembolsos ni credenciales reales.


## NOM-004 — 10 de diciembre de 2026

NOM004: origen fiscal cifrado estricto, bindings inmutables, permisos salariales/fiscales vigentes, descargas auditadas y sin secretos en recibos/logs. CUNE/XML solo simulados; maestros salariales numéricos pendientes.


## FE-003 — 12 de diciembre de 2026

FE003: transporte heredado limita HTTPS/orígenes/rutas, redirecciones, TLS y tamaño. Mensajes/logs sin cuerpos privados. Credenciales reales no consultadas ni usadas; staging continúa bloqueando HTTP externo.


## COM-004 — 12 de diciembre de 2026

COM004 cotizaciones: precio sólo servidor, campos permitidos, clave persistente y hash; revalidar acceso antes de replay. Bolsa por tenant/NIT/periodo, nunca propietario. Contador exento de plaza no exento de permisos. Sin activación fiscal/Bold/IA ni secretos en entregas.


## AI-004 — 12 de diciembre de2026

AI004: claves cifradas con decryptEncrypted estricto, revisiones/eventos inmutables, revocación; no secretos en informes/logs/ZIP. Inventariostaging y loader cubren credential singular/plural y prefijosDeepSeek/Mistral. Datos personales, financieros y del modelo nunca son permisos. No liberar incertidumbre ni reenviar generación.


## INT-002 — Integración desde AI004

INT002: namespaces red/PID/mounts, sóloloopback, sockets hostocultos, capdrop/no-new-privs para fixtures. Evidencia local no prueba egressoRender. No habilitar hostingremoto por bloquearfetch; TLSverify-full y operador separado del runtime.
