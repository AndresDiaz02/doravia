# AI-004 — Integración de proveedores y monetización de Doravia AI

12 de diciembre de2026. Base COM004 `c4429a776df1674a0f281d2b2341698a4bac7b73`; rama `feat/ai-004-provider-integration`. SHA final y hashes en DELIVERY.json externo. Se preservan28bundles y2061pruebas heredadas. Sin push, despliegues, cambios en main, migraciones remotas, datos reales, cobros, emisiones ni llamadas facturables.

## Resumen ejecutivo

Se amplió el gateway existente, sin un segundo asistente, cola, ledger o motor de autorización. Hay adaptadores HTTP documentados de OpenAI, Gemini, Anthropic, DeepSeek y Mistral, validación de respuestas, privacidad, revisiones cifradas, selección de modelo por política, protección económica y recuperación durable. Se reutilizan conversaciones, herramientas deterministas, borradores y permisos AI001/002/003; catálogo y márgenes COM004 permanecen intactos.

**No se ejecutó ninguna generación externa.** Sólo consultas GET a documentación oficial, contratos HTTP controlados y proveedores simulados. No se usaron credenciales reales. Referencias de modelo y tarifas documentadas no son una decisión definitiva, garantía de disponibilidad, calidad o aceptación comercial.

GO técnico local para el alcance preparado. Integración externa, privacidad con datos reales, rentabilidad verificada, comercial y producción: NO-GO. Staging y producción continúan bloqueados para proveedores reales. Una revisión de laboratorio exige autorización específica futura y datos exclusivamente sintéticos; no habilita producción.

## Auditoría y reutilización

| capacidad | referencia | heredado | accion | estado |
|---|---|---|---|---|
| Gateway | apps/api/src/services/ai/gateway.ts:1 | AI001 encola, autoriza, preserva intención y contexto | Se conserva; admite revisión externa explícita, selección de ruta autorizada y costo máximo | Implementado local |
| Worker | apps/api/src/services/ai/worker.ts:1 | Leases, timeout, liquidación y recuperación simulada | Reutilizado; evidencia externa cifrada antes de liquidar y recuperación sin generación | Verificado con contratos HTTP controlados |
| Proveedores | apps/api/src/services/ai/providers.ts:1 | Simulador durable y candidatos sin red | Se conservan; cinco dialectos documentados en external-adapters.ts | Sin llamada real |
| Modelos | apps/api/src/services/ai/registry.ts:1 | Registro AI001 inmutable | Cinco referencias documentadas añadidas deshabilitadas; no selección definitiva | Calidad/disponibilidad externa pendientes |
| Tarifas | apps/api/src/services/ai/economics.ts:1 | Tarifas AI001 versionadas, FX y costo decimal | Sin segundo registro; medición de caché particionada y techo para texto sin productos adicionales | Documentación no equivale a factura |
| Routing | apps/api/src/services/ai/routing.ts:1 | Modelo por tarea en política AI001 | Ruta opcional por menor costo autorizado que cumpla calidad/privacidad; sin retry/fallback | Probado local; políticas deshabilitadas |
| Créditos | apps/api/src/services/ai/ledger.ts:1 | Ledger COM002, cuentas global/tenant/conversación | Intacto: reserva/consumo/liquidación existente; ambiguos retenidos | Regresión aprobada |
| Conversaciones | apps/api/src/services/ai/assistant.service.ts:1 | AI002 historial privado, paginación, cuatro mensajes de contexto | No duplicado; etiqueta diferencia respuesta externa y simulación | Permisos/revocación heredados conservados |
| Asistente contextual | apps/api/src/services/ai/knowledge.ts:1 | Guías y navegación versionadas, contexto autorizado | Reutilizado sin memoria global ni rutas arbitrarias | Implementado heredado |
| Herramientas | apps/api/src/services/ai/tools.ts:1 | Consultas autorizadas, máximo dos por operación | Preconsultas deterministas existentes; sin herramienta financiera ejecutable por modelo | No herramientas nativas autónomas |
| Finanzas | apps/api/src/services/financial-query.service.ts:1 | FIN001/002 y AI003 snapshots/indicadores deterministas | Intacto; el proveedor explica resultados con fuentes y limitaciones | No nuevos cálculos contables |
| Ventas y comparaciones | docs/AI-003-FINANCIAL-INTELLIGENCE.md:1 | AI003 agregados y comparaciones con calidad de datos | Reutilizados; no enviar todos los movimientos ni duplicar ventas fiscalizadas | Consultar herramientas heredadas |
| Imágenes | apps/api/src/services/ai/png.ts:1 | Validación real PNG, límites y normalización | Payload imagen documentado Gemini/Anthropic; gateway externo bloquea imágenes hasta coste total acotado | Simulación local vigente; OCR real no validado |
| Estructuras | apps/api/src/services/ai/privacy.ts:1 | Esquema review-required de campos nullable | JSON mode OpenAI/Gemini/DeepSeek/Mistral con validación estricta; Anthropic nativo pendiente | No inventa campos faltantes |
| Borradores/propuestas | apps/api/src/services/ai/assistant.service.ts:1 | AI002 revisión, versiones, hash y aprobación humana | Se conserva; ejecutor general bloqueado | Sin escrituras financieras |
| Privacidad | apps/api/src/services/ai/external-policy.ts:1 | Minimización y aislamiento AI001/002 | Revisión por revisión/modelo/tarea; clase financiera independiente; detección conservadora de PII libre | Datos reales bloqueados |
| Credenciales | apps/api/src/services/encryption.ts:1 | AES256GCM, decryptEncrypted estricto | Revisiones cifradas inmutables y eventos, rotación/revocación; no importación de claves antiguas | Sólo fixtures sintéticos utilizados |
| Staging | apps/api/src/runtime/bootstrap.ts:1 | Binding firmado y aislamiento INT002B | Inventario y loader cubren credential singular/plural; prefijos DeepSeek/Mistral bloqueados | Sin reabrir INT002 |
| Panel fundador | apps/web/src/components/AIProviderPanel.tsx:1 | Métricas AI001/AI002/AI003 y controles existentes | Consulta fuentes/modelos/rutas/tarifas/revisiones sin secretos; kill por modelo/proveedor/tarea | Interfaz local |
| Economía comercial | packages/shared/src/ai-commercial.ts:1 | COM004 catálogo y motor de contribución | Costo por tarea, FX, techo/recomendación70/80 y recargas candidatas | Nunca aprobación comercial |
| Catálogo y precios | packages/shared/src/commercial-launch-catalog.ts:1 | COM004 16 planes/4paquetes candidato | Intacto; sin cambios de derechos, precios ni contratos | Conservado |

## Arquitectura

`API autenticada → authorizeAI/entitlements vigentes → política por tarea → modelo/tarifa versionados → revisión externa específica → privacidad/minimización → reserva AI001/COM002 global/tenant/conversación → worker lease → adaptador HTTP → evidencia cifrada → validación → costo decimal → liquidación única → conversación privada`.

Herramientas empresariales continúan calculando agregados deterministas y referencias antes de la explicación. Máximo dos herramientas por operación, cuatro mensajes previos, sin SQL arbitrario. No se ejecutan herramientas nativas del proveedor ni escrituras financieras. El modelo no cambia tenant, permisos, precio, plan, pagos, nómina, inventario o contabilidad. Borradores y propuestas siguen sujetos a revisión humana AI002. Cuentas por pagar y nómina que estaban restringidas permanecen restringidas.

No se agregó Redis, vector DB, SDK nuevo ni infraestructura externa. HTTP mediante fetch de Node22. Se mantiene Anthropic heredado a través de legacyAIClient y gateway; no se reactivan invocaciones dispersas antiguas.

## Contratos de proveedor y capacidades reales

| proveedor | modelo_documentado | habilitado | calidad_real | contexto |
|---|---|---|---|---|
| openai | gpt-6-luna | False | No evaluada | NULL hasta revisión por modelo |
| gemini | gemini-4-carbon | False | No evaluada | NULL hasta revisión por modelo |
| anthropic | claude-haiku-5-5 | False | No evaluada | NULL hasta revisión por modelo |
| deepseek | deepseek-flash | False | No evaluada | NULL hasta revisión por modelo |
| mistral | mistral-small-latest | False | No evaluada | NULL hasta revisión por modelo |


Destinos fijos: OpenAI `https://api.openai.com/v1/chat/completions`; Gemini `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`; Anthropic `https://api.anthropic.com/v1/messages`; DeepSeek `https://api.deepseek.com/chat/completions`; Mistral `https://api.mistral.ai/v1/chat/completions`.

Autenticación: Bearer para OpenAI/DeepSeek/Mistral; x-goog-api-key para Gemini; x-api-key y versión2026-10-21 para Anthropic, según documentación consultada. No hay URL base suministrada por usuario, query de claves o redirect autorizado. Fetch conserva TLS verificado y falla si NODE_TLS_REJECT_UNAUTHORIZED=0. Identificador de modelo validado, respuesta limitada131072bytes, texto4096caracteres, salida configurada256tokens. No SDKretry ni generación paralela para buscar mejor respuesta.

Texto normalizado en los cinco adaptadores. JSON mode localmente implementado y validado para OpenAI/Gemini/DeepSeek/Mistral usando el esquema Doravia de campos nullable, missing, uncertainties, warnings y revisión humana. Anthropic estructurado nativo permanece pendiente; no se anuncia como implementado. Payload PNG documentado preparado para Gemini/Anthropic; OpenAI/DeepSeek/Mistral visión no se habilita en estos adaptadores. El gateway real bloquea imágenes hasta demostrar costo máximo completo por modelo. PDF/JPEG/WEBP/audio no se amplían ni se anuncian OCR real por mocks.

Streaming de proveedor, herramientas nativas, lookup externo y batch no se habilitan. La UI conserva los estados progresivos locales AI002; no se confunden con streaming de tokens real. Capacidad declarada false corresponde al adaptador, no necesariamente a una limitación global del proveedor.

La respuesta debe terminar correctamente; truncamiento, rechazo, herramientas inesperadas, modelo servido diferente, JSON inválido, ausencia de referencia o consumo incompleto llevan a revisión/resultado desconocido. El identificador realmente devuelto se conserva; alias que resuelvan a otra versión requieren pinning/revisión antes de liquidar. No se presupone que un alias mantiene tarifa o comportamiento.

## Fuentes técnicas y tarifas

Ver sources/INDEX.json: URL inicial/final, código HTTP, tamaño/hash y fecha. Las19consultas de documentación fueron accesibles; los snapshots completos de create/overview se usan para contratos. La captura inicial genérica de Anthropic tiene límite3MB y puede estar truncada: no se usa como única evidencia. Los snapshots son evidencia documental del día, no contrato o disponibilidad garantizada.

| provider | model | input | output | cache | currency | unit | tier | source | note |
|---|---|---|---|---|---|---|---|---|---|
| openai | gpt-6-luna | 0.10 | 0.50 | 0.01 | USD | per_million_tokens | Standard | https://developers.openai.com/api/docs/pricing | Cache writes and fast/batch tiers excluded; Ultrafast promotions end February2027 for other models. |
| gemini | gemini-4-carbon | 4 | 20 | 0.20 | USD | per_million_tokens | Paid Standard | https://ai.google.dev/gemini-api/docs/pricing | Thinking included in output; January12 2027 cache-write surcharge1.25x announced; additional tools unknown. |
| anthropic | claude-haiku-5-5 | 0.10 | 0.50 | 0.01 | USD | per_million_tokens | Standard prompts up to100000tokens | https://platform.claude.com/docs/en/about-claude/pricing | 5minute cache write0.125;1hour0.20; above100000tokens separate prices; regional premiums not included. |
| deepseek | deepseek-flash | 0.3 | 1.2 | 0.006 | USD | per_million_tokens | Peak conservative | https://api-docs.deepseek.com/quick_start/pricing | Offpeak0.15input/0.6output/0.003cache; alias routes toDeepSeek-V4.1-Flash-1017; billed tools additional. |
| mistral | mistral-small-latest | None | None | None | USD | per_million_tokens | unknown selected alias/version | https://mistral.ai/pricing | Public example Large0.5/1.5 does not prove Small alias tariff; do not substitute. |


Son precios documentados, no costos observados de una factura ni tarifas definitivas2027. Mistral Small alias queda NULL: el ejemplo público de Large no demuestra su tarifa. Se diferencian Standard/Paid, peak/offpeak, caché y contexto. Gemini anuncia desde12enero2027 escritura de caché1,25×input para Gemini4; OpenAI anuncia fin de promoción Ultrafast de otros modelos en febrero2027. No se trasladan promociones/tarifas batch a servicio interactivo Standard.

Cada tarifa operativa conserva el registro AI001 inmutable: proveedor, modelo, versión, moneda, fuente, conocimiento, valid_from/valid_to y simulated. No se insertan tarifas reales activas durante esta tarea. Antes de autorizar un modelo se debe confirmar endpoint/modelo/versión, tarifas y vigencias, límites por cuenta, razonamiento, caché/escritura/TTL, imágenes, herramientas, impuestos, moneda y cambios anunciados. No se asume contexto ni rate limit universal a partir de un plan comercial; MODELOS.json conserva desconocidos.

## Enrutamiento

La política existente fija modelo/tarifa por tarea. Como extensión opcional, hasta cinco rutas explícitamente autorizadas se evalúan antes de enviar, por costo máximo, calidad mínima, clases de datos, modelos permitidos e interruptores. Se elige la de menor costo que cumpla todas las condiciones; no la más barata sin privacidad/calidad. Sin ruta autorizada se bloquea. No se escalan ni reenvían solicitudes ambiguas a otro proveedor.

ENRUTAMIENTO.json prepara consultas simples, empresariales, financieras, avanzadas, imágenes, extracción, informes, clasificación y soporte. Sus modelos, presupuestos y alternativas no aprobadas permanecen NULL/vacíos/deshabilitados. El registro documentado no equivale a modelo disponible. Para tareas comerciales futuras de borradores y resúmenes se reutiliza conversation/report con política autorizada; no se cambia el vocabulario de tareas históricas ni sus prompts.

## Privacidad y credenciales

| provider | training | retention | geography | required | source |
|---|---|---|---|---|---|
| openai | API no se usa para entrenamiento por defecto salvo opt-in documentado | Logs de abuso hasta30días salvo excepciones; ZDR requiere aprobación; store:false no equivale ZDR | Pendiente validar entidad contratante, región y transferencias internacionales | Revisión contractual y privacidad específica; sólo laboratorio sintético autorizado | https://developers.openai.com/api/docs/guides/your-data |
| gemini | Diferenciar Paid y Free; tabla Paid indica no mejora de productos, no usar Free confidencial | Condiciones Paid, región, retención y modalidad por confirmar antes de datos reales | Pendiente validar entidad contratante, región y transferencias internacionales | Revisión contractual y privacidad específica; sólo laboratorio sintético autorizado | https://ai.google.dev/gemini-api/terms |
| anthropic | Condiciones contractuales específicas pendientes de revisión | No se infiere retención del proveedor por retención local | Pendiente validar entidad contratante, región y transferencias internacionales | Revisión contractual y privacidad específica; sólo laboratorio sintético autorizado | https://platform.claude.com/docs/en/api/overview |
| deepseek | Pendiente revisión especializada; candidato sólo contenido no sensible | No se asume confidencialidad o residencia a partir de compatibilidad OpenAI | Pendiente validar entidad contratante, región y transferencias internacionales | Revisión contractual y privacidad específica; sólo laboratorio sintético autorizado | https://api-docs.deepseek.com/ |
| mistral | Modalidad/plan y tratamiento empresarial por confirmar | No usar modalidad gratuita para contenido confidencial sin evidencia | Pendiente validar entidad contratante, región y transferencias internacionales | Revisión contractual y privacidad específica; sólo laboratorio sintético autorizado | https://docs.mistral.ai/ |


Sólo laboratorio sintético explícitamente autorizado en development/test con base loopback permitida por AI001. Staging/production se rechazan independientemente de la presencia de claves o revisiones. El binding firmado y aislamiento de INT002B permanecen intactos; se extendió el inventario de credenciales y los permisos del loader para cubrir credential singular/plural, y se prohíben variables DeepSeek/Mistral en staging. Los controles locales no demuestran aislamiento remoto ni reabren INT002.

Las revisiones por tenant/proveedor usan AES256GCM existente y lectura estricta decryptEncrypted, sin fallback plaintext. Son inmutables; rotación crea versión nueva. Eventos append-only disabled/approved_lab/revoked conservan evidencia. La aplicación sólo prepara revisiones deshabilitadas; no se publica endpoint que apruebe consumo externo. Se revalida tenant, proveedor, modelo, tarea, vencimiento, consentimiento explícito, privacidad, modalidad paga, calidad y presupuesto. No se reutilizan claves heredadas. Claves cifradas no se retornan en diagnósticos ni métricas.

Minimización elimina campos innecesarios como email, identificación, salario, banco, secretos. Contenido libre con patrones personales se bloquea conservadoramente; nunca se afirma anonimización completa. La clase business necesita aprobación, la financial requiere revisión independiente y permisos contables. Personal/employee/credential/restricted no se habilitan. La clave activa tampoco puede aparecer en el contenido enviado. Documentos, imágenes y texto son datos no confiables separados del sistema; el servidor valida toda herramienta. No hay memoria global ni envío de bases completas.

## Consumo, fiabilidad y recuperación

Antes de reservar: autorización, suscripción/plan, tarea, modelo, privacidad, tarifa vigente, costo máximo y tres presupuestos. Se usa el ledger comercial existente, no un sistema paralelo. Las reservas y la operación son atómicas, con clave persistente y hash. Cambiar contenido bajo la misma clave se rechaza; revocación se revalida antes de enviar y al consultar.

La operación pasa reserved→dispatched bajo lease; no se mantiene transacción abierta durante HTTP. Concurrencia y límites heredados, timeout máximo30segundos y lease60segundos. Interruptores por proveedor, modelo y tarea; circuito de protección candidato abre tras cinco resultados desconocidos del proveedor en60segundos, sin reintento automático. No constituye SLA ni prueba de carga.

La respuesta externa recibida se guarda cifrada antes de liquidar. Si el worker cae después de esa persistencia, recuperación valida y liquida esa misma respuesta sin nueva generación. Si cae antes de persistir, o se pierde la respuesta, no existe lookup externo verificado: queda revisión manual, reservas retenidas y sin nuevo envío. No se simula una consulta externa para reparar una respuesta real. HTTP401/429/500 se clasifican conservadoramente como posiblemente facturables; no se imprime su cuerpo o credenciales ni se presume costo cero.

Consumo normalizado separa entrada, salida, lectura y escritura de caché. OpenAI cache_write_tokens se descuenta del prompt para evitar desaparición/doble conteo; razonamiento ya incluido en completion_tokens no se suma otra vez. Gemini suma candidatos y pensamientos a la salida facturable, caché se separa del prompt; si la evidencia es incompleta el costo permanece desconocido. Anthropic distingue input, output y ambas cachés. Los tokens de imagen facturados como entrada no se vuelven a cobrar por imagen. El límite económico real de imágenes sigue bloqueado hasta revisión específica.

Liquidación exacta usa tarifa y FX versionados, redondeo conservador a centavos. Costo desconocido, exceso, identidad de modelo no comprobada o esquema inválido no libera la reserva. La cancelación después de envío no garantiza costo cero. La recuperación no duplica crédito, mensaje, asiento o efecto financiero. No se autoriza ejecución autónoma.

## Monetización conjunta y recargas

`ai-commercial.ts` reutiliza launchScenario COM004. Créditos comerciales, tokens y dinero se mantienen separados. Pesos candidatos por tarea son editables conceptualmente y no fijan equivalencia definitiva consulta/token. Créditos máximos matemáticos, recomendados, aprobados y contratados son campos separados: los últimos permanecen NULL.

CREDITOS-POR-PLAN.json contiene40filas de16planes/4paquetes×mensual/anual con costos obligatorios desconocidos: no produce una aprobación ficticia. RENTABILIDAD-CONJUNTA.json aporta160escenarios hipotéticos×FX3500/4000/4500/5000, tarifa documental conservadoraPlemsi246histórica2026, originales de nómina y diez documentos adicionales ilustrativos; no son nuevos cupos concedidos. Nómina exige empleados×meses originales, no se sacrifica su costo para financiar IA. Los costos de ajustes, impuestos, IA visual y tarifas fiscales2027 siguen pendientes.

COSTOS-POR-TAREA.json separa tasa USD por millón, tokens, cambio hipotético y reserva20% candidata. Extras0 sólo se usan como hipótesis explícita de sensibilidad de texto sin productos adicionales; no se convierten desconocidos a cero en costos operativos. El costo de millón de tokens no es costo de una consulta. El escenario no demuestra calidad semántica del modelo referenciado.

Presupuesto IA70 = ingreso neto×30% − pasarela − otros variables − costos fiscales explícitos − comisión de escenario; objetivo80 usa20%. Máximo de créditos = piso(presupuesto/costo máximo por crédito) cuando los costos son completos. Recomendación no excede techo80 ni80%delmáximo70; es candidata y no garantía. Reservar presupuesto a IA no elimina obligación fiscal, soporte/almacenamiento/infraestructura o impuestos. Se preservan precios, planes, bloqueos y snapshots históricos de COM004. Anualidad mantiene precio diez mensualidades por doce meses y MRR normalizado; no se confunde recaudo con ingreso reconocido.

RECARGAS-CANDIDATAS.json prepara100/500/1000unidades sin precio comercial por costos/vigencia pendientes. El simulador busca en centavos un precio que cubra costo máximo, comisión pasarela sobre bruto, IVA hipotético y margen70/80. No activa compra ni aumenta derechos del plan, y un resultado hipotético no aprueba tarifa, vencimiento o tratamiento tributario. No se aumenta ningún precio automáticamente.

Los planes que ya incumplían bajo hipótesis COM004 siguen identificados allí; aquí las matrices sólo marcan incapacidad conjunta bajo supuestos explícitos. No se deduce inviabilidad definitiva de un costo desconocido ni se revisa indiscriminadamente toda la lista de precios. Gratuito exige subsidio y límite global aprobado.

## Experiencia y panel fundador

El nuevo panel reutilizable en FundadorAdmin muestra proveedores, referencias documentadas, estado de tarifas y desactivación. Las métricas AI001 continúan agregando proveedor/modelo/funcionalidad/estado/costo/tokens/latencia; ahora distinguen si todo el conjunto es simulado. Diagnóstico no contiene conversaciones ni datos financieros individuales. El API administrativo permite economía conjunta y recarga candidata; no selecciona modelos desde el cliente comercial.

Se conserva el asistente unificado, historial privado, créditos/reservas/vigencia, PNG autorizado, fuentes/indicadores, propuestas y borradores. La etiqueta de mensajes distingue modelo externo no certificado de simulación. Sin rediseño general, app móvil nativa o nuevo asistente. Navegador real con API local y PostgreSQL sintético, escritorio1280/tablet820/móvil390; no se interceptó API. Las nuevas interfaces del fundador se capturan con datos locales y no son métricas productivas.

## Validación y limitaciones

Resultado final y logs reales en TEST-RESULTS.json. Node22, pnpm11.13.1, PostgreSQL16.16. Se preservan2061heredadas y sus fuentes. Nuevas pruebas de adaptadores HTTP, JSON, errores, tamaño, permisos, privacidad, TLS, ruta/costo, caché, credenciales, revocación, concurrencia, recuperación, circuito y economía. Las regresiones PAY/SUB/FIN/FE/COM/NOM permanecen; no se atribuyen a AI004.

Pruebas externas de nivelB: **cero**. NivelC producción fuera de alcance. No hay puntajes comparativos, exactitud semántica, OCR, latencias reales o facturas de proveedor. EVALUACIONES.json contiene resultados aritméticos independientes y criterios futuros, no benchmarks inventados. Las pruebas controladas no deben interpretarse como calidad semántica de un modelo; los conteos definitivos están en TEST-RESULTS.json.

Typechecks API/ERP/POS/migrador, builds oficiales, contratosNode, instalación congelada, landing8páginas, migraciones desde vacía/repetidas y restauraciones históricas/actuales. La restauración histórica compara158tablas proyectando adiciones esperadas; la actual compara169tablas. La cobertura poblada del fixture histórico es limitada a sus casos sintéticos, no a todos los históricos reales posibles.

Se conservan logs de todas las ejecuciones. La nueva protección detectó un marcador de credencial sintética que aparecía en el propio contexto de pruebas; se corrigieron esos fixtures utilizando claves ficticias distintas del contenido, sin relajar la guarda. Las ejecuciones fallidas no se cuentan como aprobadas. Los avisos heredados de Vitest sobre vi.mock se conservan, no se alteran pruebas ajenas para eliminarlos.

## Migración y custodia

Nueva migración aditiva OPS002 `ai004/0011-provider-integration`: ai004_provider_revisions, ai004_provider_events, índice de búsqueda, secuencia y triggers de inmutabilidad. No inserta claves, activaciones, precios, créditos o tarifas reales; no modifica checksums anteriores ni contratos. Congelar esta migración después de entregar. Se conserva el historial de28bundles y la base COM004.

Material privado del fixture queda fuera de Git/evidencias/ZIP. Runtime y dump sintético regenerable pueden estar enSHM; evidencias y originales permanecen persistentes. No se elimina ningún bundle o archivo histórico. Entrega incremental con bundle completo actual y nuevas evidencias, sin recopia física de28bundles. PAYLOAD-SHA256 verifica componentes y SHA256 externo verifica ZIP/CRC. Clon independiente y fsck completo en la entrega. No se afirma copia externa verificada de esta entrega nueva ni recuperación del ZIP original COM002.

## Ensayo externo pendiente: pasos ejecutables y presupuesto

1. El fundador selecciona cuenta/API paga de pruebas y modelo exacto, confirma contrato, retención/no entrenamiento, región y tarifas vigentes (incluidas caché/razonamiento/imágenes). No usar servicios gratuitos con contenido confidencial. Credenciales se proporcionan por gestor/archivo privado autorizado, nunca chat/Git/ZIP.
2. Autorizar por escrito proveedor/modelo/tareas, exclusivamente datos sintéticos, ventana, máximo por llamada/global y alcance. El presupuesto no queda aprobado por este informe. Propuesta de techo de ensayo: **10000COP como tope a aprobar**, no tarifa comprobada ni autorización de gasto. Calcular número de ensayos como piso(tope/costo máximo) tras confirmar todas las tarifas, impuestos y FX. Si costos son desconocidos no enviar.
3. Usar laboratorio local controlado y base exclusiva; no staging ni producción. Preparar revisión cifrada deshabilitada con prepareDisabledExternalRevision, luego aprobación humana/evidencia explícita, nueva versión de modelo verificada/pinneada, tarifaAI001 con vigencia y política por tenant/plan/tarea. No basta una clave o variable de entorno. No existe endpoint de aprobación automática.
4. Confirmar límite total facturable de salida/razonamiento256 y entrada4096; revisar normalización/TTL de caché. Imágenes no se desbloquean hasta límite de costo por modelo demostrado. Mantener fallback deshabilitado, herramientas financieras bloqueadas y reservas/presupuestos revisados.
5. Ejecutar corpus sintético a través de enqueueAI/processAI originales, con claves persistentes; registrar referencia real, consumo, costo estimado/observado, idioma, fuentes, revisión humana y errores. Comparar únicamente muestras equivalentes efectivamente ejecutadas.
6. Timeout/resultado ambiguo: no reenviar. Recuperar respuesta local cifrada si existe; si falta, consulta manual al proveedor/soporte para establecer consumo y autorización, sin inventar endpoint lookup. Revocar revisión y usar interruptores en incidente. No liberar costo ambiguo automáticamente.

No se ejecuta ninguno de esos pasos con credenciales o consumo externo durante esta tarea. Para habilitación con datos reales y producción hacen falta revisión especializada de privacidad, calidad, tarifas/FX/impuestos, límites comerciales y validación integralstaging. No se reabre INT002 ni se cierra FE003externo.

## Dictámenes

| Dimensión | Dictamen | Alcance |
|---|---|---|
| Técnico local | GO | Gateway ampliado, contratos HTTP, economía y recuperación sintética |
| Integración externa | NO-GO | Cero llamadas reales; autorización, credenciales y ensayo pendientes |
| Privacidad | GO sólo sintético / NO-GO datos reales | Revisión contractual, región, retención y minimización pendientes |
| Rentabilidad | NO-GO verificada | Tarifas documentales no son facturas; costos obligatorios y créditos por aprobar |
| Comercial | NO-GO | COM004 candidato, sin venta/recarga ni derechos definitivos |
| Productivo | NO-GO | Staging integral y autorizaciones pendientes; entorno real bloqueado |

Ver DELIVERY.json para SHA final, TEST-RESULTS.json para resultados y ARCHIVOS-MODIFICADOS.json para lista completa.

## Continuidad del entorno y resultados finales

Tras reanudar la sesión se perdió sólo el runtime y los fixtures sintéticos enSHM. El workspace original,28bundles, código y logs persistentes permanecieron intactos. Se regeneraron Node22.23.5, pnpm11.13.1 y PostgreSQL16.16; se reinstaló el mismo lockfile y se repitieron suites en bases nuevas. Ver RUNTIME-RECOVERY.md, postgres-final-contracts.log (intento fallido con dependencias ausentes), pg-runtime-recovery.log y las ejecuciones recuperadas. Ninguna ejecución con Node24se contabiliza como aprobación.

Las matrices/tarifas y métricas de fixtures no prueban generación externa. Los contratos controlados usan etiquetas de proveedor real para ejercitar la rama del adaptador; sus referencias, datos y transporte son sintéticos. Las banderas internas de esa rama no constituyen evidencia de consumo remoto ni factura.

## Conteos comprobados de entrega

1.221unitarias +868PostgreSQL +21contratosNode = **2.110pruebas aprobadas**;49nuevas (36unitarias/13PostgreSQL). Las2.061heredadas y80fuentes anteriores permanecen conservadas.46controles navegador; typechecks/builds/landing8páginas/migraciones/restauraciones aprobados. Ver TEST-RESULTS.json y logs recuperados.

## Archivos modificados

- `INFORME-AI-004.md`
- `apps/api/src/__tests__/ai004-providers.integration.test.ts`
- `apps/api/src/__tests__/ai004-providers.test.ts`
- `apps/api/src/services/ai/external-adapters.ts`
- `apps/api/src/services/ai/external-contracts.ts`
- `apps/api/src/services/ai/external-policy.ts`
- `apps/api/src/services/ai/provider-diagnostics.ts`
- `apps/api/src/services/ai/routing.ts`
- `apps/web/src/components/AIProviderPanel.tsx`
- `docs/AI-004-PROVIDER-INTEGRATION.md`
- `packages/db/src/migrations/ai-provider-integration.ts`
- `packages/shared/src/ai-commercial.ts`
- `scripts/ai004/browser.mjs`
- `scripts/ai004/build-staging.mjs`
- `scripts/ai004/current-restore.mjs`
- `scripts/ai004/generate.ts`
- `scripts/ai004/history-proof.mjs`
- `scripts/ai004/provision-browser.mts`
- `scripts/ai004/validate-landing.py`
- `apps/api/src/routes/fundador.ts`
- `apps/api/src/runtime/bootstrap.ts`
- `apps/api/src/runtime/config.ts`
- `apps/api/src/runtime/fixture.ts`
- `apps/api/src/services/ai/contracts.ts`
- `apps/api/src/services/ai/economics.ts`
- `apps/api/src/services/ai/gateway.ts`
- `apps/api/src/services/ai/management.ts`
- `apps/api/src/services/ai/registry.ts`
- `apps/api/src/services/ai/worker.ts`
- `apps/web/src/components/AICorePanel.tsx`
- `apps/web/src/pages/FundadorAdmin.tsx`
- `docs/development/DELIVERY_PROTOCOL.md`
- `docs/development/DEVELOPMENT_PROTOCOL.md`
- `docs/development/QA_PROTOCOL.md`
- `docs/development/ROADMAP.md`
- `docs/development/SECURITY_PROTOCOL.md`
- `packages/db/src/migrations/runner.ts`
- `packages/shared/src/index.ts`
