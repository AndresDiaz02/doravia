# QA-001B — Estabilización funcional y experiencia de usuario

## Dictamen ejecutivo

**GO técnico local condicionado para revisión y preparación de staging. NO-GO para comercialización y producción. QA-001 final no está completada.**

Base exacta QA001A: `4e3632fdfe0345ee93a2fd763aa15f7e983559a4`. Rama local: `fix/qa-001b-functional-stabilization`. SHA final y hashes en DELIVERY.json. Verificados los20bundles anteriores, árbol limpio inicial y git fsck. No hubo push, PR, despliegue, producción, credenciales/datos reales, cobros, emisiones o IA facturable. No se ejecutaron NOM004 ni FE002; ningún precio, plan o política contable/laboral/fiscal fue modificado.

Se estabilizaron las fronteras de error Express, selectores de formularios, foco de diálogos y los defectos de ancho/superposición de QA001A. Se conservan pendientes externos y capacidades parciales de QA001A: esta tarea no convierte pantallas o endpoints en productos completos.

## Estabilidad de la API

`apps/api/src/lib/safe-router.ts` protege registros públicos de Express4 mediante safeHandler, Router y safeApplication. Se migraron53routers funcionales y el router operacional health: **54routers**; inventario funcional de502registros get/post/patch/use/etc en async-handlers.json, más health documentado por separado. Se mantiene orden, arrays, anidamiento, aridad4 de middleware de error, route-builder y get de configuración. Un WeakSet evita envolver dos veces al registrar mediante route-builder.

Rechazos incluso undefined/null/false se convierten en error de petición; no se confunden con next() exitoso ni dejan la conexión esperando. Next no se llama dos veces. Fallos después de headersSent se delegan al error handler de Express sin intentar otro JSON. Esto no vuelve atómicas promesas detached:29expresiones void fueron inventariadas. Audit tiene catch interno best-effort; correos y tareas IIFE tienen catch explícito. No se declara un outbox de correo nuevo ni entrega garantizada.

Los errores de PostgreSQL que llegan a la frontera se clasifican sin SQL o parámetros: formato/longitud/valor400; conflicto de integridad409. JSON inválido400, límites de carga413, otros errores inesperados500 genérico. Los catches existentes pueden conservar respuestas500/422 propias; no se afirma clasificación universal de todos los errores de todos los campos.

Los envoltorios propios de IA y nómina también devuelven la cadena de promesas: un error dentro de su catch ya puede llegar a la frontera. Si hay headers enviados, no intentan un segundo JSON.

`record-input.ts` usa columnas Drizzle para validaciones de esquema en escrituras seleccionadas de clientes, productos, proveedores y creación de cuentas. No se aplica antes del parser multipart ni bloquea importaciones. No cambia precisión, cálculos o reglas tributarias. publicErrorMessage evita enviar errores Drizzle/Postgres anidados y mensajes de credenciales; conserva explicaciones de negocio sin esos datos.

**OPS001 permanece activo:** hooks de unhandledRejection/uncaughtException y apagado seguro no cambiaron. En ops/http.ts sólo cambió la importación de fábrica; readiness, límites y observabilidad permanecen. Errores fuera de una petición siguen pudiendo ser fatales: no se desactivó el apagado para aprobar pruebas.

## Transacciones, integridad y rutas alternativas

No se reescribió el motor FIN001/002, PAY002, SUB001, FE001 o nómina. preservation.json compara64fuentes heredadas y66archivos protegidos, catálogo, migraciones, lockfile, cifrado, servicios de sesión/suscripciones/pagos y archivos legales. Las pruebas nuevas provocan un fallo PostgreSQL después de una escritura sintética y exigen rollback completo; otra empresa sigue obteniendo200 y sus registros propios. La API real devuelve400 para UUID inválido, otraempresa200 y readiness200 sin exponer SQL.

La auditoría de rutas financieras conserva financialProtocol/financialOperation, tenant references, períodos e idempotencia de los servicios existentes. Ver async-handlers.json y matriz-rutas-criticas.csv. Un wrapper de errores no añade una transacción a una operación heredada; no se declaran reparados todos los históricos o módulos administrativos por esta frontera.

Se cerró una ruta alternativa de consultas/sincronización externa Plemsi: prueba de conexión y folios requieren frontera de contrato FE002; sincronización automática de resolución sólo puede pasar por fixture local legado explícito. Dos regresiones con credencial sintética cifrada exigen409 y cero llamadas al proveedor simulado. No se habilitó proveedor, no se cambió resolución fiscal real y no se efectuaron consultas externas. La configuración local por sí sola no concede habilitación.

## Búsquedas y formularios

RemoteRecordSelect reutiliza API, autenticación y recursos existentes. Búsqueda se aplica antes de paginar, con máximo50por petición de UI y tope200de API; Ver más carga páginas. Debounce250ms, indicador de carga, error visible y secuencia de respuesta evitan reemplazar una consulta reciente con una antigua. El contexto de usuario/rol/empresa reinicia resultados; no existe caché de permisos ni tenant elegido por el cliente.

Se integró en cotizaciones (cliente/producto), factura (cliente/producto), inventario (producto), gasto (proveedor) y ajuste manual (cuenta). Proveedores y plan de cuentas admiten q/page/limit y conservan el contrato array de consumidores existentes; consultas sin parámetros conservan compatibilidad. Las cuentas del sistema tenantNULL siguen legítimamente disponibles y las ajenas quedan excluidas. Nivel mínimo del selector conserva el filtro>=3 existente, sin nueva regla contable.

Búsquedas por229, más allá de los primeros200, y selección ArrowDown/Enter se verificaron para clientes/productos/proveedores/cuentas. Una respuesta228 retrasada no sustituye229; fallo de red explícito muestra mensaje. El texto no se transforma automáticamente en UUID seleccionado. Los servicios vuelven a validar pertenencia al persistir. Los defaults comerciales y fórmulas previas de precio no cambiaron.

Latches síncronos complementan disabled en cotización/gasto/factura/asiento. Doble clic síncrono en cotización produce una petición201. No se afirma idempotencia durable de todo documento no financiero tras recarga/respuesta perdida: esa limitación permanece documentada. Las claves financieras persistentes existentes no se sustituyen ni regeneran arbitrariamente.

## Experiencia y accesibilidad básica

El Dialog compartido conserva props y estilo. El dialog nativo provee semántica modal/inert y se añadieron nombre, botón de cierre accesible, Escape, retorno al disparador y recorrido circular Tab/ShiftTab. La primera prueba detectó que el foco abandonaba el ciclo; se conservó el fallo y se corrigió sin relajar la aserción. Se verificaron6combinaciones1280/820/390×claro/oscuro,18Tab por combinación, Escape y retorno de foco.

El panel fundador usa encabezado flexible, navegación envuelta y main acotado:6observaciones sin desbordamiento de documento. La ayuda AI del POS permanece disponible en navegación en lugar de flotar sobre el carrito. Una primera variante en el pie aún recortaba la zona de cobro y fue descartada; se conservan42observaciones de ese intento y42finales. Las6medidas finales de intersección ayuda/cobro son0px². La navegación horizontal POS preexistente se conserva.

Etiquetas verificadas: tema móvil/escritorio, cierre/paso de tutorial y campos/retirada de ítems de cotización. Los casos usan builds reales, API local, PG sintético y temas configurados como preferencias de usuarios sintéticos. Las capturas no acreditan una paleta oscura completa en todos los componentes del fundador. No se realizaron estudios con usuarios, contraste instrumental ni lector de pantalla humano; no se declara conformidad WCAG completa.

Comparación en comparacion-UX.csv/json, before-provenance.json y HTML. Donde no existía captura820 previa, se conserva la métrica y se indica ausencia; no se inventa imagen ni solapamiento numérico anterior.

## Consistencia comercial y legal

Se corrigió el ejemplo inequívoco de “ERP Raíz,3usuarios,facturación ilimitada” y el tooltip de prestación en Cotizaciones. Slugs origen/raiz y flags como facturacion_ilimitada son identificadores históricos que deben conservarse. Su presencia técnica no habilita ilimitados.

Privacidad y términos permanecen byte a byte sin modificar. Wompi aún aparece en privacidad; propuestas-comerciales-legales.md contiene una propuesta separada y requisitos de aprobación. No se sustituyó automáticamente por Bold operativo ni se aprobaron cláusulas legales. Catálogo16planes/4paquetes, precios, límites, snapshots y bloqueos siguen intactos.40cotizaciones API y14observaciones landing mensuales/anuales verifican consistencia; botones de compra permanecen deshabilitados.

## Validaciones y recuperación

**927unitarias +763PostgreSQL +21contratos Node =1711pruebas aprobadas.** Se conservan1665heredadas y se añaden28unitarias/18PG. Los17casos de navegador y42observaciones POS son evidencia adicional, no se suman a1711. Logs de todos los intentos, fallos y corridas finales se preservan. `validation-summary.json` identifica el último log por verificación; validation-final.json conserva una corrida intermedia anterior a los refinamientos, no se presenta como única evidencia final.

Typechecks API/ERP/POS/migraciones, builds ERP/POS, instalación congelada, contratos Node, landing y migraciones repetidas aprobados. Node22.23.5, pnpm11.13.1, PG16.16. Bases distintas y exclusivas para regresiones, navegador e historia; no hubo reset/migración mientras un servidor usaba esa misma base. Providers y datos exclusivamente simulados/sintéticos; llamadas HTTP no locales denegadas antes de conexión.

Restaurado dump sintético NOM003 original y repetida migración dos veces:158tablas públicas, datos/digests, columnas, constraints, índices y secuencias iguales. Es el mismo fixture histórico disponible utilizado por QA001A; no un dump de producción ni una cobertura poblada de cada tabla. Migrador y checksums no cambiaron.

Los recorridos relevantes de QA001A se repitieron: maestros, cotización seleccionando cliente nuevo por teclado, gasto, recepción candidata, venta/caja local, devolución monetaria/cierre, comprobante idempotente, conciliación parcial, exportación, denegaciones, fundador, AI simulada, borrador nómina y Nova independiente. La recuperación PAY002 offline vuelve de READY a APPLIED y repetir reconciliación no extiende vigencia. No se certifica devolución física/fiscal, CXP integral, conciliación bancaria real, nómina legal o IA semántica real.

## Incidentes y límites

- Runtime SHM anterior perdido: se recuperaron dependencias y PG; ningún bundle/evidencia original se movió a almacenamiento volátil. Node/pnpm son herramientas reproducibles, distintas de entregables históricos.
- pnpm11 ignoró variables npm_config en la instalación fría y agotó temporalmente el disco con caché parcial. Se retiraron únicamente dependencias/caché regenerables, se fijó configuración explícita y se repitió instalación frozen. No se eliminaron históricos. Ver install-capacity-incident.json y pnpm-partial-cache-recovery.json.
- PG necesitó librerías ICU/LDAP y cliente16 en runtime temporal; se conservan fallos y recuperación. No se cambió el sistema productivo.
- Primera navegación usó un nombre de pestaña incorrecto (“Ajustes” frente a “Ajuste manual”): corregido sólo el selector del harness. No se cambió el producto para aprobarlo.
- La repetición de recepción con fecha7diciembre después de una venta del8 fue correctamente rechazada BACKDATED_VALUATION_REVIEW_REQUIRED. Se conservó el rechazo y se verificó una nueva recepción explícita del8; no se cambió la política ni se reparó el pasado. El indicador de repetición exige ahora ID real y201, para no confundir dos ID ausentes con éxito.
- Se conservan el foco que escapaba y la primera colocación del dock que falló. Una reconstrucción ERP coincidió con un recorrido anterior, contrario a la coordinación deseada; se repitieron los recorridos de aceptación después de terminar los builds. No se usa ese intento como prueba final del diseño.
- ZIP original COM002 sigue no recuperado; su contenido recuperado se conserva identificado. No se declara recuperado el original.
- Wrapper y validación no certifican cada catch/payload, todo DTO, todos los roles/planes o todas las operaciones históricas. La aprobación final requiere QA001 y staging autorizado.

## Backlog y staging

Matriz defectos-backlog.csv/json distingue correcciones locales de bloqueos P0externos: proveedor fiscal, Bold/costos/impuestos/contratos, políticas contables y laborales, privacidad/IA, infraestructura y QA001final. Se mantienen pendientes módulos parciales de QA001A que exigirían políticas nuevas. checklist-staging.md prepara revisión y separación de ambientes; no constituye autorización de despliegue.

Orden propuesto:1 revisión de este bundle y CI autorizado;2 preparación de staging separado y verificación de automatizaciones/secretos/backups;3 resolver dependencias externas y políticas;4 QA001final con recorridos y especialistas;5 decisión comercial/productiva explícita. No retirar guards sólo para completar un recorrido.

## GO/NO-GO separados

| Dimensión | Dictamen | Alcance |
|---|---|---|
| Técnico local | GO condicionado a revisión | Tests/typechecks/builds y bundle verificable; no habilita staging automáticamente |
| Funcional | GO para tramos estabilizados; NO-GO integral | Matriz de recorridos y bloqueos previos conservados |
| Seguridad | GO limitado a regresiones locales; NO-GO final | Aislamiento/errors verificados; no pentest integral ni aprobación externa |
| UX | GO básico local; NO-GO certificación final | Foco/ancho/búsquedas/dock medidos; usuarios/lector/contraste pendientes |
| Comercialización | NO-GO | Compras/altas y capacidades no validadas siguen bloqueadas |
| Producción | NO-GO | Sin autorización ni validación externa; QA001final pendiente |

Nómina mantiene lanzamiento posterior; AI real, fiscalidad y políticas de cierre/valorización no reciben aprobación por esta tarea.

## Archivos y entrega

changed-files.txt enumera todos los archivos; changes-complete.patch permite revisión. Sin migraciones ni dependencias nuevas. Scripts reproducibles en scripts/qa001b; scripts QA001A intactos. Protocolos permanentes/ROADMAP actualizados. Entrega: informe MD/HTML móvil, matricesCSV/JSON, inventario de handlers, comparación/capturas, propuestas legales, backlog, checklist staging, logs, DELIVERY.json, SHA, bundle completo, clon independiente/fsck y ZIP con20bundles anteriores más nuevo y SHA256 externo.
