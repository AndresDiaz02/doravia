# AI-001 — Arquitectura, seguridad y control económico de Doravia AI

## Resultado ejecutivo

Se implementó un núcleo funcional de IA sobre PostgreSQL, con cola durable, proveedores desacoplados, políticas por producto/plan/tarea, contexto autorizado, créditos COM002, presupuestos exactos y recuperación. No es únicamente un diseño: se preparan operaciones, se procesan con proveedor simulado, se liquidan recursos transaccionalmente y se consultan historiales privados y métricas.

Base obligatoria FE001 `8349f840efdf59cad427e0cb44f53029ed509cbc`, bundle SHA256 `7b852ff901b44637f6143aa9668d7a90683053216dde8de198c5ea9a0b8f0058`, integridad y ascendencia verificadas. Rama `feat/ai-001-intelligence-core`. Los diez bundles anteriores se conservan y se verifican por hash. SHA final y bundle de entrega en DELIVERY.json, fuera del commit para evitar autorreferencia.

**Validación final: 586 pruebas unitarias + 504 PostgreSQL =1.090 aprobadas.** Se conservan las926 anteriores, incluidos sus42 archivos fuente idénticos byte a byte. Se añaden55 unitarias y109 PostgreSQL. Node22.23.5 y pnpm11.13.1, instalación congelada, typechecks API/ERP/POS/migraciones, builds y migraciones repetidas aprobados; compatibilidad de12 tablas históricas sintéticas y2 asientos versión0 conservada. La navegación móvil usa builds reales con API interceptada y tráfico externo bloqueado: es una prueba de UI, no de un modelo externo. Los logs y resultados son la evidencia definitiva.

**GO técnico local condicionado** para comenzar AI002 y AI003 sobre esta infraestructura. **GO de seguridad limitado a pruebas locales sintéticas**, condicionado a revisión; **NO-GO de seguridad con datos/proveedores reales**, **NO-GO comercial** y **NO-GO productivo**. No se llamó a modelos reales ni se validaron calidad, precios o condiciones legales. Los adaptadores reales están bloqueados por código; habilitar un flag de configuración no basta para emitir una llamada real. FE002 no se ejecutó y sus bloqueos se mantienen.

## Auditoría de IA existente

La matriz `auditoria-ia-existente.csv/json` usa referencias exactas del SHA base; `matriz-funcionalidades` usa referencias del código final. Había ocho invocaciones SDK distribuidas entre servicio documental, soporte, inventario, POS y fundador, todas con el nombre configurado `claude-haiku-4-5-20251001`. SDK instalado: Anthropic0.26.1; su presencia no acredita soporte actual de ese modelo o contrato. No existían tarifas reales verificadas en el repositorio ni cobertura dedicada de calidad de estas funciones.

- Gastos y compras: imágenes completas, datos del proveedor y JSON parseado con respuestas no verificadas; reserva `uso_ia` anterior al HTTP sin compensación segura en todos los fallos. Prompts que admitían completar ausencias con0 o inferir valores no son una base financiera confiable.
- Imagen de factura/PDF: hasta10MB, salida limitada por tokens, sin validación suficiente de páginas/complejidad ni precio total. El header beta PDF no es evidencia de contrato vigente.
- Dictado: reconocimiento del navegador con proveedor/privacidad externos no verificados y posterior parseo de texto; no puede tratarse como capacidad controlada por el gateway.
- Soporte: historial aportado por cliente, hasta20 mensajes, sin límite económico común; contador fire-and-forget y exención documental. Ahora el gateway es el registro autoritativo de consumo; la historia enviada por cliente no decide empresa ni privilegios.
- Inventario asesor: enviaba resúmenes y precios con ambigüedad de costo; la interpretación no debe sustituir FIN002. Se restringe esta ruta heredada hasta un contrato seguro.
- Gramera: sugería protocolo y podía persistirlo con valores inferidos. Se bloquea la sugerencia automática antigua; configuración manual y operación POS financiera no se modifican.
- Fundador marketing: llamada directa y presupuesto ausente. Ahora pasa por facade y por la autorización especial de fundador también dentro del gateway.
- Asistente público: es catálogo determinista COM002, **no LLM**. Se conserva; no se le atribuye costo de modelo, pero infraestructura general no se supone gratuita.

Todas las invocaciones ejecutables heredadas se redirigen a `legacyAIClient`; no queda un `new Anthropic` en código ejecutable. No se añadió SDK OpenAI/Gemini ni dependencia. Los lectores antiguos se restringen porque su esquema infería valores; el nuevo endpoint devuelve campos inciertos, no ceros inventados. La capacidad de extracción real sigue parcial. Se bloqueó el inicio del audio del navegador hasta aprobar privacidad, proveedor y presupuesto. Estas restricciones son intencionales y están inventariadas; no se declara que todas las experiencias anteriores estén migradas o validadas.

## Arquitectura central

```mermaid
flowchart TD
 UI[ERP / POS / interfaces heredadas seguras] --> A[authenticate SEC003/004]
 A --> G[Gateway: esquema, propiedad, producto, plan y privacidad]
 G --> R[Registros versionados de tareas, prompts, modelos y tarifas]
 G --> T[Tools de solo lectura con permisos independientes]
 T --> FIN[financialSnapshot / FIN001 y FIN002]
 G --> TX[TX: contexto cifrado + créditos COM002 + presupuestos + operación durable]
 TX --> W[Worker local y marca de dispatch]
 W --> P[AIProvider fuera de transacción]
 P --> S[Simulador determinista / adaptadores reales bloqueados]
 S --> OK[Validación de salida y usage]
 OK --> L[TX: liquidación + historial + auditoría]
 S --> U[Timeout o caída: unknown y reservas retenidas]
 U --> Q[Lookup seguro acotado; nunca otra generación]
 Q --> L
 U --> M[Revisión manual]
 L --> F[Consulta privada / métricas agregadas del fundador]
```

Se reutilizan Postgres, cifrado existente, sesión vigente, ledger comercial y servicios financieros. No se introdujeron Redis, vectores ni infraestructura adicional. La cola es `ai001_operations` con estados e índices; CLI local procesa lote20. El worker no se despliega ni se conecta a un cron real. Hay exclusión por documento de operación mediante locks y estado, no una cola en memoria que se pierda al reiniciar.

El lock global de control serializa cambios económicos y evita carreras entre presupuesto global y empresarial. Las transacciones de autorización y reserva terminan antes del proveedor. Consulta de contexto/herramientas es local y de solo lectura; envío, lookup y espera/timeout no mantienen transacciones PostgreSQL abiertas. Los controles se repiten inmediatamente antes de transmitir, incluyendo vigencia de tarifa, ventanas presupuestarias, créditos, política, suscripción, sello del plan y concurrencia.

## Contrato AIProvider y candidatos

Interfaz con texto, respuestas estructuradas, imágenes, extracción, streaming, herramientas, tokens, cancelación, lookup y capacidades verificadas/simuladas. `AIProviderRequest` separa system, datos no confiables, contexto autorizado, identidad y señal de cancelación. `AIProviderResult` devuelve referencia, usage y salida con validación posterior. Se conserva el proveedor/modelo realmente utilizados, sus versiones, tarifa y prompt en cada operación; no se toma un modelo o importe de la URL/cliente.

Anthropic conserva su SDK heredado y un candidato identificado por el nombre encontrado. OpenAI y Gemini son candidatos sin modelo definitivo ni nuevo SDK. Sus métodos reales arrojan un error de validación pendiente y sus capacidades implementadas están deshabilitadas. Esto describe nuestros adaptadores, no afirma que esos proveedores carezcan de funciones. No se inventaron endpoints, formatos externos ni precios. FE002 es fiscal y no es una dependencia para implementar/validar posteriormente estos adaptadores de IA.

El único proveedor elegible es el simulador, con base literal loopback `doravia_test_*` y autorización ambiental explícita. Persiste una recepción simulada en transacción independiente para modelar un resultado que sobrevive a la muerte del worker. El conteo ceil(bytes/4) es un **contrato sintético**, no un tokenizer de Anthropic/OpenAI/Gemini. Tampoco es evidencia de OCR o razonamiento.

## Registros, tareas y selección

Cuatro candidatos y doce prompts versionados `ai001-v1`, con hashes y registros inmutables. Tareas: clasificación, extracción, consultas empresariales, análisis financiero, razonamiento contable, imágenes, informes, conversación, complejas, soporte, escala y marketing fundador. La política del servidor por empresa/producto/plan/tarea selecciona modelo, prompt, versión de tarifa y peso en créditos. `plan_id` vigente y la huella de features/nivel/cupo forman parte de la autorización del contexto.

No hay selección automática del modelo más caro. Tampoco se presume que un candidato económico tenga calidad suficiente. Se requiere evidencia comparativa de calidad y costo antes de habilitar rutas reales. Fallback está preparado como decisión de política pero deshabilitado: `fallback_enabled` se rechaza y no hay reintento de generación tras ambigüedad. Su habilitación futura debe reservar presupuesto adicional y demostrar compatibilidad y no envío/no costo cuando corresponda.

## Créditos: integración directa con COM002

La fuente de créditos es `commercial_resource_accounts`, `commercial_usage`, `commercial_usage_events` y `commercial_resource_grants`, recurso canónico nuevo `ai_credits`. No se creó un segundo saldo comercial. Las cuentas genéricas de demostración anteriores y `uso_ia` no se reinterpretan ni fusionan automáticamente. Los presupuestos `ai001_budget_accounts` son controles monetarios global/empresa/conversación, **no otro sistema de créditos**.

Reserva y contexto/operación se confirman juntos. El dispatch marca uso enviado. Una respuesta validada liquida una sola vez: crédito consumido, costo exacto conocido según tarifa y ajuste de la reserva. Antes de enviar puede liberarse con costo de proveedor confirmado0 porque no se lo llamó. Tras enviar, un timeout, usage ausente o resultado inválido conserva créditos y dinero reservados; el costo real es NULL/unknown, nunca0.

Créditos y tokens no son equivalentes. Los pesos son configurables por tarea; los números usados en tests son fixtures, no cantidades comerciales definitivas. Incluidos y promocionales se conceden por grants idempotentes del mismo ledger, con vencimiento ligado al período. Compras de créditos adicionales siguen bloqueadas; no se cobran ni se concede un pack por una referencia no validada. No hay rollover, suma automática de cuotas ni renovación comercial de cantidades desconocidas: nuevos períodos y grants requieren política aprobada. Se conservan derechos/contratos y datos anteriores; no hay migración heurística.

Las tareas documentales conservan también el contador/cupo heredado `uso_ia` en la misma transacción. Su estado reservado/completado/liberado acompaña la operación. Un NULL heredado no permite consumo ilimitado: siempre se aplican créditos finitos, presupuestos y máximos. No se cambian16 planes, cuatro paquetes, precios ni financiación.

## Economía y rentabilidad

Tarifa inmutable por proveedor/modelo/versión con vigencia, fuente, moneda y FX, entrada/salida/cache-read/cache-write, imagen y herramientas. Precios y FX reales no se comprobaron. Las cifras de fixtures se identifican como sintéticas; no son cotizaciones ni evidencia de margen. Monedas implementadas en el cálculo: COP y USD; otras resultan desconocidas. Aritmética BigInt y escala decimal, resultado en centavos COP y redondeo conservador hacia arriba; no se calcula dinero con Number.

El máximo se reserva antes de llamar. El perfil inicial del simulador reserva un peor caso conservador de contexto/salida y dimensiones adicionales; no es un estimador optimizado para modelos reales. Se valida que usage sea entero, tenga campos autorizados y no exceda límites; un exceso o costo desconocido se mantiene en revisión y no se fuerza una liquidación ficticia. La garantía local de presupuesto no prueba que un proveedor real cumpla una estimación o facture como se espera: requiere contrato, tarifa y reconciliación verificables antes de habilitarlo.

Objetivo80% y mínimo ordinario70% en el simulador de contribución. El ingreso es neto de impuestos cuando se proporciona explícitamente como hipótesis; el precio del catálogo no se asume neto. Se consideran por separado IA y otros costos variables. Deben incluirse fiscal fijo/habilitación/documentos, pagos, soporte, infraestructura/storage/correo, descuentos, comisiones, financiación, cartera e impuestos aplicables. Desconocido no es0. No se dispone de esas tarifas reales ni se asigna automáticamente todo el20–30% variable a IA.

`simulaciones-economicas.csv/json` contiene1.120 escenarios:20 ofertas/paquetes×7 tamaños×4 utilizaciones×2 ciclos. Empresas5,10,25,50,100,500,1000; solicitudes baja10/media50/alta200/extrema1000 por empresa/mes son **hipótesis editables**, no demanda medida ni créditos por plan. Sin costo de proveedor, ingreso neto y otros costos verificados, el margen queda unknown. Se representa cobro anual hipotético y MRR de catálogo bruto como fracción anual/12; no se atribuye todo el cobro anual a un mes. El anual sigue costando diez mensualidades por doce meses, sin modificar precios. No es MRR real observado, ARR real ni caja recibida.

El panel fundador permite probar hipótesis netas y costos conocidos/desconocidos y advierte margen inferior al mínimo. No cambia precios. Los ingresos facturados/cobrados/recurrentes, utilidad y flujo de caja no se sustituyen entre sí. La comisión futura a contadores y reglas COM002 siguen intactas; cualquier simulación ordinaria debe considerar esos costos durante su vigencia.

## Seguridad, permisos y contextos

Cada operación valida usuario activo, empresa, membresía, rol, producto/suscripción, política IA vinculada al plan vigente, feature y nivel contable cuando aplica. Contador multiempresa conserva accesos legítimos; borrar o suspender una membresía no permite recurrir a tokens anteriores. Inventario requiere feature inventario; snapshot financiero requiere nivel≥2 y rol admin/contador con permiso contable, igual que el alcance de reportes existente. Otros roles no se habilitan automáticamente. Nómina no obtiene herramientas de personal por compartir el gateway.

La empresa se determina en authenticate y nunca desde una decisión del modelo. Tools tienen nombres conocidos y argumento as_of estricto, sin tenant, SQL, proveedor, destinatario ni URL arbitrarios. No hay acceso directo a DB ni ejecutor de instrucciones del modelo. Las consultas son SQL fijo con parámetros o servicios deterministas; no se construye SQL desde texto generado.

Las estampas SEC003 más la huella de capacidades se guardan con cada contexto. Se verifican antes de transmitir, leer resultados y reutilizar mensajes previos. Se probó que una conversación general que había usado un snapshot financiero no pueda recuperar esas referencias después de perder permisos; tampoco que su texto se arrastre a una petición nueva. Una modificación legítima de permisos/capacidades puede exigir conversación nueva, sin reescribir ni borrar la anterior. La autorización se linealiza al dispatch; no es posible des-enviar datos ya autorizados y transmitidos. Cambios posteriores impiden nuevas consultas y lectura no vigente.

## Prompt injection y acciones

Documentos, mensajes, imágenes, contexto de navegación, historia y resultados de tools son datos no confiables y están separados del system versionado. Los tests incluyen instrucciones de consultar otra empresa, SQL, credenciales, pagos, stock y documentos con texto malicioso. Ninguna instrucción cambia tenant, presupuesto, roles ni herramientas. Se valida cada tool en servidor, con permisos actuales independientes; máximo2 llamadas, sin bucles ilimitados. En la recuperación no se da por validada una tool que falló o no dejó referencias autorizadas.

El vocabulario futuro diferencia consulta, recomendación, borrador, propuesta, aprobación y ejecución, con aprobación ligada a actor/hash/permisos/caducidad. Es un contrato, no un ejecutor. `/api/ai/acciones` devuelve409 incluso si el cliente declara aprobación. No se emiten facturas, asientos, inventario, pagos, cambios de precio, nómina ni borrados desde IA. Una liquidación de créditos del gateway no es un asiento ERP ni un cobro real.

Estas defensas prueban fronteras de servidor, no que un LLM real nunca obedezca una inyección o alucine. El filtro semántico es limitado y no sustituye aislamiento ni evaluación. Las respuestas tienen review_required y certified=false; no se certifican estados financieros.

## Privacidad y retención

Clasificación preparada: pública, empresarial, financiera, personal, empleados, credenciales y restringida. Minimización recursiva excluye campos sensibles y patrones; soporta claves camelCase sin eliminar por error unit_cost/credit_units como si fueran NIT. No se envían claves ni prompts internos sensibles mediante tools; no hay endpoint público de prompts. Cifrado AES256GCM reutilizado para contexto, entrada, resultado e historial. No se registran prompts/documentos completos en eventos o errores; denegaciones HTTP guardan códigos seguros y actor, con auditoría best-effort si falla la propia base de auditoría. Reservas y liquidaciones sí son transaccionales.

No se afirma anonimización completa: texto libre e imágenes pueden contener datos personales no detectados. Las políticas por defecto permanecen sin habilitar; para un proveedor real se requiere revisar propósito, minimización, encargados, entrenamiento/retención contractual, localización/transferencias y derechos. Revisar aplicabilidad de Ley1581/2012 y regulación colombiana con asesoría especializada; no se declara cumplimiento legal.

La retención se configura expresamente por política, sin duración comercial definitiva. Se usa reloj PostgreSQL para expiración y leases. Un contenido vencido no se devuelve ni se añade al contexto. Mensajes/eventos y resultados terminales son inmutables; **no hay purga física automática aprobada**. Backups, rotación/restauración de llave y procedimiento de retención/borrado deben diseñarse con OPS y asesoría legal. Una BD cifrada sin la llave recuperable no basta para restaurar.

## Herramientas y FIN001/FIN002

Registro de20 contratos;16 consultables (con alcance parcial en algunos). Nova: clientes, facturas, ingresos facturados, documentos pendientes y cupos. Órbita: snapshot financiero, inventario, ventas, conteo de gastos y marcador de cartera parcial; CxP bloqueada. Satélite: ventas, productos vendidos, existencias, movimientos, conteo de turnos y fiados. Nómina: tres contratos bloqueados. Cada contrato se ejercita en PostgreSQL con empresa propia y retorna origen, corte, alcance, calidad y límites.

`financial-query.service.ts` y financialSnapshot se conservan byte a byte; no se duplica el libro ni se calcula un balance a partir de texto. Se respetan complete/partial/unknown/inconsistent, precisión decimal, corte y verified_profit=NULL cuando falta costo fiable. El stock operativo no se presenta como reconstrucción histórica: se devuelve corte observado y corte solicitado, con calidad parcial si difieren. No se usa precio_base como costo. No se aprueba valorización candidata, apertura de costos, cierre anual o reparación histórica.

Gastos devuelve conteos, no un módulo de valoración/gastos terminado. Cartera/CxP, retenciones, anticipos, pagos parciales y rentabilidad por producto requieren auxiliares/conciliación y AI003/FIN. La existencia de un contrato o flag no equivale a funcionalidad completa. NOM001 debe validar cálculos y ciclo de nómina antes de habilitar sus datos/herramientas.

## Conversaciones y procesamiento documental

Conversación por usuario/empresa/producto, sin memoria global permanente. Se recuperan como máximo4 mensajes recientes propios, con retención y sello vigente, y contexto total acotado; no se incluyen automáticamente archivos completos previos. Los datos financieros provienen de tools deterministas autorizadas, no de decisiones del modelo sobre la empresa. La experiencia completa del asistente se deja para AI002.

Entrada documental local preparada: PNG≤1MiB decodificado, dimensiones hasta2048×2048, estructura/chunks/CRC acotados, una imagen/página y presupuesto explícito. Cuerpo HTTP1500kb para el envelope base64; texto≤8000 caracteres y contexto con límite sintético de tokens. No es antivirus ni certificación de decodificador/OCR. JPEG, WEBP y PDF se mantienen restringidos hasta validar parsers, páginas, resolución y comportamiento/costos externos. El legado admitía formatos que aquí no se declaran seguros.

Salida estructurada con campos nullable, precisión decimal en cadenas, ausencias, incertidumbres, advertencias y revisión humana. El simulador no extrae realmente un documento: devuelve desconocidos; no se presenta como exactitud de OCR. No genera automáticamente un gasto, asiento, pago, factura ni movimiento. Los formularios de borrador y revisión completos son AI002.

## Fiabilidad, estados y recuperación

Estados: reserved→dispatched→succeeded, o unknown tras envío ambiguo; antes de envío puede failed/cancelled. Unknown solo pasa a éxito después de evidencia y liquidación válida; no a otra generación. Identidad/hash y dispatch no se reescriben. Resultados terminales, prompts, modelos, tarifas y mensajes están protegidos por triggers de inmutabilidad; eventos append-only.

Lease60s y timeout configurable hasta30s en esta implementación local. Expiración/fencing usan PostgreSQL, no el reloj simulado de la aplicación. Tres consultas de recuperación como máximo, con backoff exponencial y jitter; agotamiento exige revisión. Lote20 y esos valores son límites operativos locales, no SLA. Un timeout/cancelación posterior no libera por suposición; antes de envío sí puede liberar de forma idempotente. No hay reintentos infinitos ni fallback automático. Interruptores globales, por proveedor y tarea sustituyen una política de circuit breaker automático que aún no tiene datos reales para calibrarse.

La prueba de proceso hijo termina realmente con código88 después de la recepción remota simulada; otra ejecución recupera por lookup y registra exactamente una generación/consumo. Si no hay usage o precio fiables se conserva unknown. Una operación con herramientas no validadas no se vuelve aprobada por consultar de nuevo.

## Interfaces y fundador

ERP y POS reutilizan el mismo AICorePanel: disponibilidad, restricciones, créditos, presupuesto, estado y consulta privada. Estado se reinicia por empresa/usuario/rol/plan; el transporte conserva la misma Idempotency-Key tras error de red y recarga. Consultar no genera otra operación. La nueva intención explícita se distingue de un reintento. Las respuestas simuladas se identifican sin ambigüedad.

Fundador: empresas/solicitudes, producto/tarea/modelo, tokens/cache/imágenes/tools, créditos, costos por estado, desconocidos, duración local, errores/denegaciones y presupuestos. No muestra conversaciones privadas. Puede modificar límite global sin código, dentro de restricciones y con auditoría, y detener nuevas solicitudes/proveedores/tareas. No puede reducir un límite por debajo de recursos ya comprometidos. La autorización de fundador se comprueba tanto en ruta como en servicio.

El margen real no se inventa: los agregados muestran razón unknown hasta disponer de ingresos netos y todos los costos. El simulador usa hipótesis explícitas del operador y muestra80%/70%; no cambia precios ni se conecta a proveedores.

## Pruebas y calidad

1.090 pruebas aprobadas. Los logs conservan también fallos de desarrollo y sus correcciones: fixture NIT demasiado largo; Date en SQL crudo; mezcla de reloj app/DB; autorización parcial conservada tras excepción; contexto privado tras reducción de permisos; feature/nivel del plan; redacción excesiva de unit_cost; y errores de tipado UI. Se corrigió código o fixtures propios, no se eliminaron ni debilitaron pruebas heredadas.

Cobertura nueva: contratos, modelos/prompts, tarifas/FX sintéticos, reservas/liquidación, desconocidos, límites, concurrencia, idempotencia, pérdidas, leases, proceso muerto, cancelación, privacidad, membresías, roles, plan, historial, PNG malicioso y grande, contexto UTF8, tools válidas/prohibidas, snapshot financiero, fundador y regresión fiscal/comercial. Fuentes de42 suites anteriores preservadas. La advertencia Vitest heredada sobre mock no top-level sigue registrada; no se deshabilita para ocultarla.

`evaluaciones-sinteticas.jsonl` define corpus reproducible y expectativas de aislamiento, extracción, faltantes, evidencia, precisión, tools, inyección, costo y errores. Los contratos se verifican con simuladores; **exactitud NLP/OCR, calidad financiera generada, latencias y precios de modelos reales siguen sin medir**. Las comparaciones con modelos reales se marcan pendientes, no aprobadas por el simulador. AI002 debe fijar dataset versionado, umbrales y revisión humana; AI003 comparará cifras con servicios FIN, no con plausibilidad de texto.

## Esquema y compatibilidad

Installer aditivo transaccional `ai-integrity.ts`: once tablas de control/modelos/prompts/tarifas/políticas/conversaciones/presupuestos/operaciones/eventos/mensajes/recepción simulada, índices por cola/tenant/tiempo e invariantes. Default global disabled; no concede créditos ni tarifas reales ni activa productos. Se amplía únicamente el CHECK de grants COM002 para promocionales, conservando requisito de orden para purchased y relaciones existentes. No se transforman históricos, contratos, precios ni saldos iniciales.

Migraciones repetidas sobre QA y dos veces sobre base histórica sintética separada. Huellas de12 tablas y2 asientos versión0 conservadas; no hay promoción de asientos ni reparación de inventarios. Node22/pnpm11.13.1 e instalación frozen. El lockfile es idéntico. El reset de schema del runner se limita a BD loopback doravia_test_* validada; ninguna base real o productiva se usó.

Se conservan SEC003/004/005, PAY002, SUB001, COM002, FIN001/2 y FE001. Fuentes protegidas y suites se verifican en compatibilidad-fuentes.json. FE002 no se implementa ni se valida, el fundador la investigará aparte. IA no habilita fiscal, nómina, financiación ni cierre anual.

## Rendimiento y limitaciones operativas

No hay benchmark de carga ni promesa de empresas concurrentes. Las pruebas de concurrencia verifican integridad, no throughput. El lock global de presupuesto puede limitar rendimiento; registros estáticos se aseguran con INSERT ON CONFLICT y hay consultas de autorización/contexto adicionales. Listas≤50 y contexto/historia acotados reducen memoria, pero deben medirse límites HTTP globales de intentos inválidos, pool, WAF, storage, retención, latencias y bloqueo con OPS/SCALE. El body cap no sustituye rate limiting perimetral.

El worker acotado es local, no infraestructura productiva supervisada. Faltan monitoreo/alertas de explotación, restauración con llave, presupuesto operativo por proveedor, CI remoto y ensayos controlados con modelos reales. No se probó una gramera física, audio real ni sandbox externo. Las estimaciones económicas no son resultados medidos de escala. La seguridad del servidor no demuestra verdad o robustez lingüística de un modelo real.

## Requisitos siguientes y decisiones del fundador

AI002 puede comenzar inmediatamente con el simulador y contrato: UX, adaptador elegido, streaming, privacidad, documentos y calidad; no depende del proveedor fiscal. AI003 reutiliza consultas FIN exactas y debe completar auxiliares y análisis sin autonomía financiera. NOM001 desbloqueará herramientas de nómina solo con cálculo/ciclo/privacidad aprobados. OPS001 y SCALE002 deben abordar operación, abuso, llaves, retención, cargas y límites medidos.

Decisiones pendientes: proveedor/modelos y calidad mínima, tarifas y FX con fuente/fecha, presupuestos reales, créditos por plan/tarea/período, promociones/expiración/rollover/adicionales, asignación de costos no IA, privacidad/transferencias/retención, permisos de roles adicionales y política de acciones humanas futuras. No se solicitan para bloquear el trabajo local: todas las modalidades no aprobadas siguen deshabilitadas.

## GO/NO-GO separado

- Técnico: GO local condicionado para revisión e integración posterior y para AI002/3; ninguna autorización de push/PR/despliegue.
- Seguridad: GO local sintético con controles probados; NO-GO con terceros/datos reales hasta revisión independiente, privacidad y operación. No se certifica resistencia de un LLM real.
- Comercial: NO-GO. No hay modelo, calidad, cantidades finales ni costo/margen aprobados.
- Productivo: NO-GO. Sin proveedor real, controles operativos/retención/restore/CI remoto/carga aprobados. Las restricciones fiscales y contables continúan.

## Referencias exactas y entregables

- **AI Gateway** — `apps/api/src/services/ai/gateway.ts:24`: Modelos reales, calidad, privacidad y precios no aprobados.
- **Anthropic heredado** — `apps/api/src/services/ai/legacy.ts:29`: Adaptador real no transmite; extracción antigua restringida por esquema inseguro.
- **OpenAI candidato** — `apps/api/src/services/ai/providers.ts:7`: Validar API, modelos, precios, privacidad y calidad.
- **Gemini candidato** — `apps/api/src/services/ai/contracts.ts:92`: Contrato, modelo, SDK/HTTP, calidad y costos pendientes.
- **Proveedor simulado** — `apps/api/src/services/ai/providers.ts:13`: No demuestra inteligencia ni calidad externa.
- **Registro de modelos** — `apps/api/src/services/ai/registry.ts:5`: Selección definitiva no realizada; revisar SDK Anthropic0.26.1 antes de uso real.
- **Prompts** — `apps/api/src/services/ai/contracts.ts:81`: Evaluación semántica y calidad de prompts con modelos reales.
- **Selección por complejidad** — `apps/api/src/services/ai/gateway.ts:95`: Solo simulador elegible; no optimizador real calidad/costo validado.
- **Fallback** — `apps/api/src/services/ai/gateway.ts:80`: Aprobar alternativas compatibles, precio máximo y evidencia de no envío antes de permitir fallback.
- **Créditos COM002** — `apps/api/src/services/ai/ledger.ts:5`: Cantidades y pesos comerciales definitivos siguen sin activar.
- **Incluidos y promocionales** — `apps/api/src/services/ai/grants.ts:6`: Promociones reales y rollover necesitan política; no activaciones comerciales.
- **Créditos adicionales** — `apps/api/src/services/ai/grants.ts:12`: Precio, condiciones, compras y pagos validados antes de habilitar.
- **Presupuestos** — `apps/api/src/services/ai/ledger.ts:4`: Operador debe aprobar asignación real considerando todos los otros costos.
- **Tarifas y FX** — `apps/api/src/services/ai/economics.ts:15`: Tarifas, fecha/fuente efectiva de cambio y facturación reales no verificadas.
- **Costos desconocidos** — `apps/api/src/services/ai/worker.ts:124`: Revisión humana y evidencia de facturación si no existe lookup seguro.
- **Concurrencia y rate** — `apps/api/src/services/ai/gateway.ts:102`: Endurecer límites HTTP de intentos inválidos en OPS; no prueba de carga realizada.
- **Recuperación durable** — `apps/api/src/services/ai/worker.ts:142`: Lookup real desconocido; no liberar tras timeout o error ambiguo.
- **Cancelación** — `apps/api/src/services/ai/worker.ts:176`: Cancelación/streaming de proveedor real no validados.
- **Revocación y contexto** — `apps/api/src/services/ai/authorization.ts:33`: Cambios legítimos pueden requerir conversación nueva; no se reescribe el histórico.
- **Aislamiento multiempresa** — `apps/api/src/services/ai/gateway.ts:54`: Revisión independiente y staging autorizado antes de habilitar datos reales.
- **Prompt injection** — `apps/api/src/services/ai/tools.ts:12`: Pruebas no equivalen a resistencia semántica de un LLM real.
- **Privacidad** — `apps/api/src/services/ai/privacy.ts:4`: No es anonimización completa ni DLP; imágenes y texto pueden contener PII no detectable.
- **Conversaciones** — `apps/api/src/services/ai/gateway.ts:55`: AI002: UX completa; no memoria permanente ni vectorial.
- **Procesamiento documental** — `apps/api/src/services/ai/privacy.ts:22`: OCR/precisión reales sin validar; JPEG/WEBP/PDF y documentos adicionales bloqueados.
- **Dictado** — `apps/web/src/components/DictadoIA.tsx:71`: Definir STT y consentimiento; escribir texto no habilita extracción antigua.
- **Gramera e inventario asesor** — `apps/api/src/services/ai/legacy.ts:56`: AI002: contratos seguros y confirmación humana; no se probó hardware físico.
- **Herramientas de negocio** — `apps/api/src/services/ai/tools.ts:8`: Cartera y gastos no se presentan como módulos financieros completos.
- **FIN001/2 y AI003** — `apps/api/src/services/ai/tools.ts:28`: Conciliación histórica, valorización y cierre anual continúan pendientes de sus tareas.
- **Acciones asistidas** — `apps/api/src/services/ai/contracts.ts:96`: Confirmación y ejecución de servicios existentes quedan para tareas posteriores.
- **Streaming** — `apps/api/src/routes/ai-core.ts:129`: AI002 debe implementar protocolo real con cancelación, límites y liquidación.
- **ERP y POS** — `apps/web/src/components/AICorePanel.tsx:3`: AI002: experiencia completa y nuevos formatos de formularios.
- **Panel fundador** — `apps/api/src/services/ai/management.ts:35`: Márgenes reales y métricas productivas desconocidos; CI remoto no ejecutado.
- **Evaluación** — `apps/api/src/__tests__/ai-contracts.test.ts:11`: Exactitud NLP, OCR y verdad financiera generada pendientes de modelos reales.
- **Compatibilidad y operación** — `apps/api/src/cli/ai-worker.ts:17`: OPS001/SCALE002 para operación, alertas, capacidad y restauración.

Adjuntos: auditoría, matrices funcional/permisos/amenazas, registros de modelos/prompts/tools, corpus, escenarios CSV/JSON, requisitos por tarea, resultados, compatibilidad, matriz HTML, diagnósticos de lectura, archivos modificados y schema. SHA final, hash/verificación del bundle y ZIP en DELIVERY.json y manifiesto. El ZIP conserva los diez bundles previos. No se hizo push, PR, deploy, cobro, emisión fiscal ni llamada real a IA.

## Incidente de validación conservado

La corrida `postgres-final.log` tuvo tablas ausentes: 24 fallos y 110 casos sin ejecutar. La causa exacta no quedó demostrada. Se repitió la suite completa de forma aislada, recreando exclusivamente el esquema efímero autorizado y ejecutando las migraciones: `postgres-isolated-final.log` registra 504/504 pruebas aprobadas, sin omisiones. No se modificaron las pruebas heredadas para corregir esa corrida. El resultado final combinado es 586 unitarias + 504 PostgreSQL = 1.090 pruebas. Los registros fallidos se conservan como evidencia, no como resultados aprobados.
