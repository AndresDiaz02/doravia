# AI-002 — Doravia AI: asistente empresarial y revisión humana

## Resultado ejecutivo

Se amplió el núcleo AI-001 existente para ofrecer una experiencia local utilizable: conversaciones privadas, historial y búsqueda paginados, títulos cifrados, ayuda contextual validada por servidor, carga PNG, respuestas estructuradas, revisión documental, borradores y propuestas con aprobación humana. El mismo componente se utiliza en ERP y POS y se puede abrir desde un panel lateral. No se creó otro gateway, ledger o sistema de autorización.

Base `3b54a81d62bca89657eeeab339177fc074a92f77`, rama `feat/ai-002-business-assistant`, bundle AI-001 SHA256 `c2b43d7d74290c29ffd9c1b53e6c1ba24d349f2b186749eb646a86620025f737`. Integridad y ascendencia FE001 verificadas; se conservan once bundles. SHA final y verificaciones en DELIVERY.json.

**Validación local:653 unitarias +551 PostgreSQL =1.204 pruebas**, conservando1.090 y agregando67 unitarias y47 PostgreSQL. Los44 archivos de pruebas existentes en la base (incluidos los42 anteriores a AI001) permanecen byte a byte idénticos. No hubo omisiones en las corridas finales. Todas las métricas de exactitud semántica y OCR reales permanecen desconocidas.

**GO técnico local condicionado** para revisión e integración posterior y comenzar AI003; no implica que todas las funcionalidades futuras estén completas. **GO de seguridad únicamente sintético local; NO-GO con datos/proveedores reales**, **NO-GO comercial**, **NO-GO productivo**. No se ejecutó FE002 ni se alteraron bloqueos fiscales/contables, precios, contratos o financiación.

## Auditoría y atribución

AI001 ya aportaba gateway, worker/outbox, adaptadores, liquidación de créditosCOM002, presupuestos y autorización vigente. Son reutilizados, no logros nuevos de AI002. Matriz `auditoria-ai001.csv/json`. Referencias:apps/api/src/services/ai/gateway.ts:26, apps/api/src/services/ai/worker.ts:23, apps/api/src/services/ai/ledger.ts:5, apps/api/src/services/ai/authorization.ts:9.

AI002 amplía: conversaciones/títulos/paginación en apps/api/src/services/ai/assistant.service.ts:22; guard de historial en apps/api/src/services/ai/assistant-access.ts:6; guías en apps/api/src/services/ai/knowledge.ts:23; formularios en apps/web/src/components/AIReviewForm.tsx:2; panel compartido en apps/web/src/components/AICorePanel.tsx:7. Las rutas heredadas inseguras de gramera, extracción antigua y dictado no se reabren.

## Arquitectura

```mermaid
flowchart TD
  ERP[ERP / Nova] --> UI[Panel compartido y lateral]
  POS[Satélite] --> UI
  UI --> R[API autenticada AI001 + rutas asistente AI002]
  R --> A[SEC003/4 + authorizeAI + stamps de contexto]
  A --> K[Guías versionadas / COM002]
  A --> C[Conversaciones y mensajes AI001]
  A --> G[Gateway AI001]
  G --> L[Reservas COM002 y presupuestos AI001]
  G --> W[Worker existente / proveedor simulado]
  W --> T[20 herramientas de solo lectura / FIN snapshot]
  W --> C
  R --> D[Borradores y propuestas cifrados AI002]
  D --> H[Revisión humana / aprobación versionada]
  H --> X[Ejecutor bloqueado]
  R --> S[SSE de estado y texto persistido; nunca nueva generación]
```

PostgreSQL sigue siendo la única infraestructura. No Redis, vectorDB, SDK, proveedor nuevo ni API facturable. No se mantienen transacciones abiertas durante llamadas externas. El motor y la liquidación AI001 permanecen intactos.

## Experiencia y contexto

Acceso global `/ai` en ERP y pestañaAI enPOS; panel lateral mediante diálogo nativo con foco y Escape, en apps/web/src/components/AIAssistantDock.tsx:4. Diseño responsivo y tema oscuro existentes. Errores comprensibles y simulación explícita. La disponibilidad requiere políticas/privacidad/créditos/presupuesto existentes; ninguna cantidad comercial nueva se activa.

14 guías `ai002-guides-v1` con fuentes reales, producto y restricciones. Pantallas:dashboard, clientes, productos, facturas, cotizacionesERP, gastos, compras, inventario, contabilidad, cartera, POS, cajas, configuración y nómina. El servidor rechaza pantallas desconocidas o de otro producto, valida features y autorización contable. No admite IDs, permisos o tenant enviados por cliente como contexto fiable. El catálogoCOM002 y sus16planes/4paquetes no cambian. `base-conocimiento.json` permite auditar las promesas; no se anuncia habilitaciónDIAN ni cotizaciónNova.

La ayuda es conocimiento determinista del software y respuestas del simulador; no inteligencia ni asesoría legal/tributaria acreditada. Registro público de catálogoCOM002, ayudas autenticadas y contenido privado están separados; no se publica información empresarial en las guías ni prompts privados. La guía no sustituye servicios de negocio.

## Conversaciones, privacidad y permisos

Empresa+usuario+producto delimitan las consultas. Retención vigente y todos los stamps históricos se validan antes de descifrar mensajes, resultados o artefactos. Cambios de rol, membresía, usuario, plan, capacidades y permisos contables impiden reutilizar contexto antiguo. Contadores multiempresa conservan solo accesos legítimos mediante SEC003/4. Nuevas rutas:apps/api/src/routes/ai-assistant.ts:13.

Títulos cifrados,20registros por página y máximo50. Búsqueda por títulos propios descifrados únicamente dentro de cada ventana; el cursor permite continuar si la coincidencia no aparece en la página actual. No busca todo el historial global ni aplica full-text externo. Historial paginado no aumenta el contexto del modelo:se conservan **cuatro mensajes**, con presupuesto calculado también para la guía y herramientas. No se envía todo el historial ni se guarda memoria global.

El archivo conserva mensajes y bloquea nuevos envíos. No se elimina físicamente información. Retención, consentimiento y transferencia a proveedores reales requieren aprobación. Se reusa el cifrado existente; restauración de llaves y privacidad jurídica no se certifican. `matriz-permisos.csv/json` detalla lecturas, adjuntos, descargas, revisiones y SSE. Las respuestas privadas usan no-store.

## Respuestas y herramientas

Texto escapado, tabla de campos nullable, advertencias, fuentes y datos estructurados se renderizan conReact (apps/web/src/components/AIResponse.tsx:2); nunca HTML, JavaScript, SQL o enlaces generados como acciones confiables. Las referencias son guías versionadas y resultados de herramientas autorizadas, con origen/corte/calidad/limitaciones. No se implementaron enlaces de navegación por registro empresarial; los IDs no habilitan por sí solos una acción.

Se reutilizan los20contratos:16consultables, incluidos gastos/cartera parciales, y4bloqueados:cuentas por pagar y3deNómina. Máximo2herramientas por operación; no se amplió. Inventario yPOS conservan límites y alcance de las consultas existentes; no hay buscador empresarial exhaustivo nuevo ni reposición automática. Las herramientas no escriben, no recibenSQL, destinatarios o tenant arbitrario. La consulta de turnos/finanzas exige permiso independiente. `financialSnapshot` y `financial-query.service.ts` se conservan idénticos, sin cálculo de balances a partir de texto. Costos desconocidos no se muestran como utilidad verificada; AI003 ampliará análisis.

## Documentos y revisión humana

PNG es el único formato habilitado localmente:≤1MiB comprimido,≤2048×2048, una imagen/página,8bits gris/RGB/RGBA no entrelazado. Firma, chunks, CRC y filtros se validan; la inflación está limitada al tamaño exacto esperado (máximo16.78MBaprox de píxeles y filas). Se rechazan expansión excesiva, truncamiento y codificaciones no verificadas. Metadatos textuales/EXIF/ICC se eliminan antes de almacenar el adjunto normalizado y enviarlo al simulador. apps/api/src/services/ai/png.ts:37. No es antivirus ni validación de cualquierPNG; memoria concurrente/capacidad requieren cargaSCALE002.

JPEG, WEBP, PDF y audio siguen bloqueados; no se instalaron parsers o SDK. Extensión yMIME del navegador no determinan confianza. El servidor valida contenido aunque laUI también compruebe firma y tamaño. Los adjuntos se consultan solo con usuario/empresa/tarea/stamp/retención vigentes (apps/api/src/services/ai/assistant.service.ts:79); no se incluyen base64 en listados o historial público. LaUI no mantiene imágenes/textos en almacenamiento persistente; solo claves/digests de intenciones en sessionStorage y los controles heredados de financial-intent.

Formulario de revisión:proveedor, identificación, fecha, número, moneda, conceptos, cantidad, valor unitario, subtotal, impuesto, total y advertencias. Los campos faltantes siguenNULL. La extracción simulada no inventa proveedor, identificaciones o importes:las correcciones son manuales. Procedencia diferencia unknown/human_entered_untrusted/human_corrected y cálculos deterministas. `validateReview` (apps/api/src/services/ai/assistant-contracts.ts:9) utilizaBigInt, cantidades6decimales e importes2decimales, redondeo half-up por línea, sumas exactas; rechaza incoherencias. No valida tasas ni reglas tributarias. Calidad aritmética completa no certifica veracidad. No se crean compras, gastos, pagos, inventario o asientos.

## Borradores, propuestas y aprobación

9tipos:cotización, descripción producto, comunicación cliente, concepto gasto, documento administrativo, formulario comercial, informe básico, reposición y sugerencia manual de gramera; además revisión documental. Cotización restringida aERP; reposición valida productos propios y featureinventario; propuestasNómina bloqueadas. Identidad,empresa,usuario,producto,tipo,origen,estado,versión,hash,vigencia y cifrado son persistentes.

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> reviewed: revisión de hash vigente
  reviewed --> approved: confirmación explícita
  reviewed --> draft: editar
  approved --> draft: editar invalida aprobación
  draft --> discarded: descarte lógico
  reviewed --> discarded: descarte lógico
  approved --> discarded: descarte lógico
```

La edición aumenta versión, cambia hash y limpia aprobación. Dos ediciones concurrentes de la misma versión no prosperan juntas. Un replay de aprobación antigua devuelve el estado actual, evitando presentar una aprobación invalidada como vigente. Hay auditoría inmutable sin contenido innecesario; los recibos de mutaciones conservan cifradas las respuestas anteriores. No hay visor completo de versiones históricas enUI. Descartar no elimina. DescargaJSON autorizada lleva avisoBORRADOR. apps/api/src/services/ai/assistant.service.ts:61; guardSQL:packages/db/src/ai-assistant.ts:15.

**Ninguna aprobación ejecuta una operación**. El endpoint de ejecución rechaza aun propuestas aprobadas. No emisión, pago, asiento, nómina, precio, compra definitiva o stock autónomo. Las futuras tareas deben llamar servicios de negocio existentes y revalidar permisos; el modelo jamás decide permisos.

## Idempotencia, cancelación y experiencia progresiva

Gateway/worker/ledgerAI001 siguen siendo autoritativos. LaUI persiste únicamente clave ydigest por intención/empresa/usuario; una respuesta perdida se recupera porGET privado `/intenciones/:key`, sin nueva generación. No rota claves automáticamente por recarga o error de red. Cambiar el contenido de una intención pendiente se rechaza. Reintento explícito conserva la misma clave. Los recibos de edición/borradores son idempotentes y transaccionales.

El protocolo localSSE (apps/api/src/routes/ai-assistant.ts:23) emite estado y,solo si ya existe resultado completo simulado, hasta4fragmentos de1024caracteres de texto persistido. Revalida autorización antes de cada fragmento; cada conexión termina. Reconectar solo relee. No es streaming de tokens deAnthropic/OpenAI/Gemini ni otra solicitud al proveedor. LaUI principal actualiza estados conGET y muestra respuesta completa; no reproduce tokens progresivos reales. Desconectar no genera otra operación. Cancelación previa libera segúnAI001; posterior no garantiza costo cero y conserva reservas ambiguas.

Dictado:contrato/avisos preparados, texto manual editable; sin micrófono, reconocimiento real ni consentimiento definitivo. Gramera:solo propuesta unknown/manual_review, sin persistir protocolos ni afirmar compatibilidad física; configuración manual existente preservada.

## Créditos, costos y fundador

LaUI muestra disponibles/reservados/consumidos/vigencia, presupuesto y desconocidos. Créditos no son tokens niCOP. No se activan cantidades definitivas, compra de paquetes o consumo ilimitado. Tarifas desconocidas no se toman como cero. El catálogo comercial y simulador económico AI001/COM002 no se alteran.

Fundador añade agregados de conversaciones, clases/estados de artefactos y eventos, sin contenido privado (apps/api/src/services/ai/assistant.service.ts:74). Mantiene métricas de operaciones/tokens/créditos/costos/errores/latencias y presupuestosAI001. Calidad real=NULL; ningún dato sintético se presenta como uso o rentabilidad productivos.

## Cambios de esquema y compatibilidad

Instalador aditivo `packages/db/src/ai-assistant.ts:3`:4tablas nuevas: ai002_profiles, ai002_artifacts, ai002_mutations y ai002_audit, sin otro ledger. Índices de paginación sobre conversaciones/mensajes AI001 y artefactos. Guard de revisión e inmutabilidad de auditoría/recibos. No renombra tablas, no recalcula costos ni promueve asientosv0, no borra históricos ni modifica contratos.

Las12tablas sintéticas históricas y2asientos versión0 conservan sus columnas previas y fingerprints tras2migraciones. Se importó el fixture histórico de soloQA a una base local nueva para no depender del disco limitado del entorno anterior. `historical-compatibility.json` documenta el alcance. No demuestra compatibilidad con todos los datos reales o aprobación contable.

## Validación e incidentes

Node22.23.5,pnpm11.13.1,instalación congelada. Typechecks API/ERP/POS/migraciones,653unitarias,551PostgreSQL,buildsERP/POS,landing,migraciones repetidas y pruebas de navegador. Los logs y resultados consolidados son evidencia definitiva, no los conteos heredados declarados. Se ejecutaron dos suites completas551/551; el bloqueo de sesión del runner abarca reset,push,migrate ysuite serializada. Otra corrida cooperante recibeQA_SCHEMA_IN_USE antes deDROP. Se usa unaDB exclusivaAI002; el historial usa otraDB sintética independiente. No ejecutar migraciones independientes concurrentes sobre esa mismaDB.

El incidenteAI001 de tablas ausentes se conserva en `antecedentes/AI-001-postgres-fallido.log`. Su causa exacta sigue sin probarse; no se atribuye a la falta de espacio nueva ni se declara corregida retroactivamente. AI002 tuvo una corrida con209fallos/80casos sin ejecutar porENOSPC y se interrumpió otra para liberar el entorno; los logs de esas ejecuciones previas al reinicio no se recuperaron del volumen volátil; los conteos son observaciones de la sesión anterior, no evidencia final conservada. Un intento conSHM Docker64MiB fue insuficiente. Se trasladó la ejecución aPostgreSQL16.16 local con datos enSHMdelhost (~4.9GiB), copiando binarios de la imagen ya instalada, sin red externa. El ZIP COM002 previo fue trasladado por error al volumen volátil y no sobrevivió al reinicio: su hash original ya no puede verificarse. Sus archivos de evidencia y bundle siguen disponibles y se incluyen como recuperación de contenido en el archivo sólido de la entrega, sin afirmar identidad byte a byte con aquel ZIP. Los once bundles anteriores permanecen íntegros en sus rutas originales. Esta configuración trust/loopback es exclusiva deQA y no un diseño productivo.

Dos pruebas nuevas inicialmente fallaron por uso incorrecto del argumento de processAI en el propiotest y selección recursiva del scriptpnpm desde el subproceso. Se corrigieron las pruebas nuevas para invocar el contrato real y el runnerNode directamente; no se debilitó una aserción ni se modificaron las44fuentes heredadas. El navegador detectó nombres accesibles variables en selección/textarea; se añadieron aria-label estables y se repitió el recorrido. Los registros anteriores al reinicio del entorno se perdieron al vaciarse /dev/shm; se conservan las observaciones descritas, pero no se presentan como logs recuperados. Las nuevas ejecuciones finales se repitieron y se guardaron en /workspace.

Navegador:builds reales, Chromium, datos sintéticos, APIsAI001/AI002 reales con PostgreSQL y worker simulado; solo endpoints auxiliares/shell deERP/POS interceptados. Tráfico externo bloqueado. Escenarios cubrenconsulta/herramienta, títulos/búsqueda/recarga, respuesta perdida sin segundoPOST,PNG/revisión, aprobación/corrección,descarga, móvil390,tablet820oscuro,panel/foco/Escape,fundador/cambioempresa yPOS. Capturas principales en screenshots/. Regresiones fiscal/comercial usanAPI interceptada y están marcadas. No se certifica accesibilidad completa, funcionamiento de lector físico, calidadOCR o inteligencia externa.

## Límites y riesgos restantes

- LLM/OCR/modelos/tarifas/privacidad ycréditos comerciales sin aprobación. La exactitud del simulador no valida un modelo real.
- PDF/JPEG/WEBP/audio bloqueados;PNG limitado deliberadamente. Sin antivirus ni hardware probado.
- Herramientas acotadas ygastos/cartera parciales; cuentas por pagar yNómina bloqueados. Sin análisis avanzadoAI003 ni nueva búsqueda global de recursos.
- No links de acción por registro, memoria permanente, streaming del proveedor o ejecuciones empresariales. UI usaGETdeestado y resultado completo.
- Paginación revalida contexto por fila/tarea y guías por permiso:hay costo de consultas; no se midió throughput,p95,memoria sostenida o capacidad empresarial. OPS/SCALE deben medir y optimizar sin permisos obsoletos.
- Locks deQA solo coordinan runners cooperantes; scriptsDDL externos pueden interferir. El incidenteAI001 sigue abierto como causa desconocida.
- Política final de retención/consentimiento,backup/restauración de llave,operación supervisada,rateHTTP/SSE,observabilidad yCIremoto pendientes.
- FIN002,valorización/aperturas/cierreanual,FE002 yNOM001 mantienen sus bloqueos. No se declara cumplimientoDIAN/NIIF/legal.

## Evaluación y siguientes tareas

Corpus sintéticoAI001 ampliado enJSON/JSONL; contratos defensivos, revisión aritmética e interfaz son reproducibles. Criterios de modelo real separados en `criterios-modelos-reales.json`:fidelidad a fuentes, campos correctos/NULL, respuestas sin evidencia,herramientas,latencia,costo,privacidad yrevisión. Resultados semánticos/OCR reales=NULL; proveedor y umbrales de calidad/costo a aprobar, no inventados. Ceroacceso indebido ycerowritesautónomos son criterios de seguridad deterministas.

AI003:reutilizarFINsnapshot y estos componentes, no balances desde texto. NOM001:validar cálculo,ciclo,permisos yPIIantes de herramientas. OPS001/SCALE002:worker,alertas,límites,retención aprobada,restauración ymediciones. El fundador mantieneFE002pendiente y decide proveedores/modelos. `requisitos-siguientes.csv/json`.

## Decisiones GO/NO-GO

Técnico:**GO local condicionado** para revisar e integrar posteriormente la experiencia sintética y continuarAI003. No completa funcionalidades restringidas arriba. Seguridad:**GO sintético local; NO-GO para datos o terceros reales** hasta revisión independiente,políticas yoperación. Comercial:**NO-GO** hasta modelos/calidad/costos/condiciones aprobados. Productivo:**NO-GO**; no autoriza push,PR,deploy niactivaciones.

Se entregan matricesCSV/JSON yHTMLmóvil,auditoría,guías,contratos,formatos,permisos,corpus,criterios,capturas,diagnósticos,archivos,cambiosdeesquema,resultados,DELIVERY,bundlecompleto yZIPcononcebundlesanteriores. Para conservar espacio persistente, los doce bundles (once anteriores y el nuevo) van agrupados dentro de bundles-completos.tar.xz, incluido en el ZIP; sus hashes individuales se verifican después de descomprimir. La verificación final incluye clonación independiente,fsckcompleto,comparación de archivos ymanifiestoSHA256.

## Revalidación tras reinicio del entorno

El reinicio de noviembre30 conservó el código y vació el volumen temporal. Se repitieron instalación congelada, typechecks, builds,653unitarias y dos suites completas de551PostgreSQL con logs persistentes. Las12tablas históricas y2asientosv0 se verificaron de nuevo. La pérdida de los logs anteriores y del contenedor ZIPCOM002 es una limitación de trazabilidad de esta entrega; no se oculta ni se declara recuperado el archivo original. El nuevo ZIP incluye su contenido disponible como recuperación y todos los bundles originales exactos. El incidenteAI001 sigue documentado con su log original en ai-001-evidence/postgres-final.log; su causa exacta continúa sin demostrar.

## Ajuste visual POS verificado

La revisión de capturas detectó que TailwindPOS no exploraba las clases de los cuatro componentes compartidos del asistente. Se amplió únicamente content en apps/pos/tailwind.config.ts para esos componentes, preservando el diseño existente. Se reconstruyó POS y se repitió la navegación sobre el build actualizado. Se conserva una muestra de contraste del botón principal (~7,10:1) y el árbol semántico del diálogo; no equivale a certificación completa ni prueba de lector de pantalla físico.
