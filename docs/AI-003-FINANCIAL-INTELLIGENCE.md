# AI-003 — Inteligencia financiera, contable y empresarial

## Dictamen y alcance

Implementación local de consultas deterministas, comparaciones, diagnósticos, alertas internas, clasificación literal, recomendaciones e informes; integrada en el asistente y gateway existentes. No se presenta como un sistema financiero completo ni como análisis semántico validado con modelos reales. GO técnico condicionado al alcance local probado; NO-GO contable certificado, comercial y productivo. FE-002 permanece pendiente.

Base exacta: `daaf6a37210e3cd26eba4a7f490444faaa08d07a`, rama `feat/ai-003-financial-intelligence`. SHA final, hashes y resultados consolidados: DELIVERY.json. Rama main no modificada; sin push, PR, despliegue, credenciales reales, llamadas facturables, emisiones, cobros o cambios comerciales.

## Entorno, conservación e incidentes

Ver base-verification.json, storage-preflight.json y prior-bundles.json. Se comprobaron los12 bundles y ascendencia; originales conservados. El disco empezó sin espacio. Se podaron exclusivamente cachés temporales reproducibles y el almacén pnpm mediante su comando oficial; instalación congelada posterior aprobada. Se liberaron aproximadamente322MiB; no se eliminaron entregables históricos. Logs progresivos y artefactos en /workspace/ai-003-evidence. PostgreSQL16 efímero en55435, base exclusiva doravia_test_ai003, coordinador advisory por base; ninguna migración paralela con suites o servidor QA. El runtime efímero no contiene originales.

AI001 tuvo una ejecución con tablas ausentes cuya causa no se da por resuelta. AI002 perdió evidencias volátiles; se conserva su relato y logs disponibles. El ZIP original COM002 NO está recuperado. Se conservaron92 archivos recuperados desde el ZIP AI002 y se verificó su manifiesto: historial/recuperacion-COM-002 y COM002-recovery-verification.json. No se identifica ese contenido como el ZIP original. AI003 conserva todos sus logs fallidos: fixture de caja, campo obligatorio de cliente, clasificación SQL con array y borde horario; se corrigieron los defectos demostrados sin debilitar controles ni pruebas. Un comando test:postgres inexistente falló y se sustituyó por el script real test:integration; registro retenido. La orquestación temprana de una migración y servidor QA se detuvo; las validaciones finales usan el coordinador compartido y secuencia explícita. No se atribuye una causa no comprobada a incidentes anteriores.

## Arquitectura y fuentes

```mermaid
flowchart LR
 U[ERP/POS: panel compartido] --> A[Autenticación vigente + AI001 authorization]
 A --> D[Análisis determinista repeatable read]
 D --> F[financialAnalysisWithin: primitivas FIN]
 D --> P[Agregados PostgreSQL tenant/producto]
 D --> R[Informe con calidad, fuentes, corte y límites]
 R --> E[CSV/JSON autorizado]
 R --> T[Plantillas y propuestas revisables AI002]
 R --> G[Explicación explícita por gateway AI001]
 G --> C[Créditos, presupuesto, privacidad existentes]
 D --> Q[Reglas candidatas + alertas cifradas]
 Q --> M[Métricas agregadas fundador]
```

No segundo gateway, ledger, asistente, Redis o vectorstore. La consulta determinista no llama a un proveedor ni consume créditos por una llamada inexistente. La explicación es una operación explícita independiente sometida a los controles AI001. Se conservan máximo2 herramientas por operación. Los3 contratos nuevos resumen información autorizada y acotada; total23 contratos, incluyendo bloqueados heredados. No se habilitan herramientas NOM001/AP ni ejecución financiera.

## Auditoría y matriz verificable

- **Snapshot financiero heredado — Conservado**. `apps/api/src/services/financial-query.service.ts:8`. Consulta autorizada FIN existente. Límite: El wrapper IA enmascara verified_profit; la función FIN original no se reescribe.
- **Reportes deterministas del libro — Reutilizado**. `apps/api/src/services/financial-reports.service.ts:20`. Débitos/créditos y tipos de cuenta con precisión decimal. Límite: Clasificación genérica no certifica utilidad operativa o neta.
- **Asientos y períodos — Consulta parcial**. `apps/api/src/services/intelligence/service.ts:106`. Muestra de vacíos/descuadres, duplicados candidatos y períodos. Límite: No reparaciones, fraude ni reapertura; muestras limitadas.
- **Ventas POS — Implementación local validada**. `apps/api/src/services/intelligence/service.ts:18`. Totales, transacciones, ticket, descuentos, devoluciones por fecha. Límite: No suma con facturas; requiere derecho POS en el producto consultado.
- **Facturas e ingresos facturados — Parcial**. `apps/api/src/services/intelligence/service.ts:20`. Registro local aceptada y fecha de emisión. Límite: Estado local no prueba aceptación fiscal; no reconocer como cobro.
- **Gastos — Parcial**. `apps/api/src/services/intelligence/service.ts:26`. Aprobados/pagados y estado de pago separados del libro. Límite: Estado pagado no prueba saldo bancario o pago conciliado.
- **Compras — No ampliado**. `apps/api/src/services/inventario.service.ts:12`. Se conserva el servicio anterior de inventario. Límite: Sin nuevo indicador de obligaciones/compras completas.
- **Cartera y fiados — Parcial**. `apps/api/src/services/intelligence/service.ts:91`. Fiados y abonos hasta corte, antigüedad conocida. Límite: No combina cartera comercial/contable; desfases del encabezado producen NULL.
- **Cuentas por pagar — Bloqueado**. `apps/api/src/services/intelligence/service.ts:82`. Contrato sin cifras verificadas. Límite: Se requiere conciliar compras, obligaciones, vencimientos y pagos antes de habilitar.
- **Inventario y kardex — Parcial**. `apps/api/src/services/intelligence/service.ts:84`. Stock actual y kardex por producto/bodega; muestra25. Límite: No reconstrucción histórica, rotación financiera ni reposición cuantitativa.
- **Valorización y costos — Restringido**. `apps/api/src/services/valuation.service.ts:37`. Reutiliza política candidata FIN002 y valida evidencia de aprobación. Límite: No aprueba políticas ni infiere costo desde precio; no nuevo importe valorizado.
- **Rentabilidad — Bloqueo explícito**. `apps/api/src/services/intelligence/service.ts:82`. Resultado aritmético registrado separado de utilidad verificada. Límite: Bruto/operativo/neto/contribución y rentabilidad dimensional NULL sin clasificación y costos fiables.
- **Bancos y liquidez — Parcial**. `apps/api/src/services/intelligence/service.ts:120`. Agregados de filas importadas/reconciliadas. Límite: Extractos pueden solaparse; no saldo disponible ni proyección de caja.
- **Activos fijos — No ampliado**. `apps/api/src/routes/activos-fijos.ts:288`. Conserva depreciación y garantías anteriores. Límite: Sin nuevas predicciones o automatizaciones.
- **Centros de costos — No ampliado**. `apps/api/src/services/intelligence/service.ts:120`. Sin reparto artificial de gastos indirectos. Límite: Requiere política de asignación y fuente conciliada.
- **Inteligencia fiscal — Consulta local parcial**. `apps/api/src/services/intelligence/service.ts:120`. Cola FE001 por producto, resolución y estado observado ahora. Límite: Sin reenvío, aceptación DIAN real, proveedor o reconstrucción histórica; FE002 pendiente.
- **Nómina — Bloqueado NOM001**. `apps/api/src/services/intelligence/service.ts:12`. No consulta individual ni cálculo por modelo. Límite: Contratos de IA heredados continúan bloqueados.
- **Períodos y comparaciones — Validado localmente**. `apps/api/src/services/intelligence/contracts.ts:23`. Día/semana/mes/trimestre/año/personalizado, anterior y año anterior. Límite: Bogotá predeterminada explícita; hasta366d; parciales advertidos; denominador0=>NULL.
- **Alertas internas — Validado localmente**. `apps/api/src/services/intelligence/alerts.ts:44`. 9 reglas candidatas configurables, deshabilitadas por defecto. Límite: Sin notificación externa; muestras no equivalen a inspección exhaustiva.
- **Clasificación contable — Sugerencia literal**. `apps/api/src/services/intelligence/classification.ts:6`. Máximo5 cuentas propias activas con fuentes y revisión. Límite: No razonamiento externo ni tratamiento tributario; ejecutor bloqueado.
- **Recomendaciones e informes — Determinista local**. `apps/api/src/services/intelligence/recommendations.ts:18`. Hechos, hipótesis, fuente, límites y propuestas AI002. Límite: No causalidad, garantía de resultados ni certificación.
- **Exportaciones — Validado localmente**. `apps/api/src/services/intelligence/export.ts:5`. JSON y CSV regenerados bajo permisos vigentes. Límite: NULL=>UNKNOWN; fórmulas CSV neutralizadas; no envío a terceros.
- **Herramientas IA — Reutilización ampliada**. `apps/api/src/services/ai/tools.ts:8`. 23 contratos totales; 3 resúmenes nuevos por producto. Límite: Máximo2 herramientas por operación; respuestas acotadas; nómina y AP no habilitadas.
- **Privacidad y contexto — Refuerzo**. `apps/api/src/services/ai/gateway.ts:91`. Clasifica contexto financiero también en tarea conversación e historial. Límite: Sin caché de autorización ni SQL arbitrario; no calidad semántica externa demostrada.
- **Experiencia empresarial/contable — Implementada local**. `apps/web/src/components/FinancialIntelligencePanel.tsx:4`. Un componente ERP/POS, mismos cálculos y permisos. Límite: Propuesta UX; no estudio de comprensión con usuarios ni comparación de competidores.
- **Panel fundador — Agregado técnico**. `apps/api/src/routes/ai-intelligence.ts:23`. Conteos, duración local, calidad, reglas/alertas por producto. Límite: Sin importes/conversaciones privadas, sin métricas productivas inventadas.
- **Persistencia — Aditiva**. `packages/db/src/financial-intelligence.ts:6`. Reglas, alertas cifradas con caducidad, eventos/recibos inmutables, telemetría redactada. Límite: Sin backfill financiero, eliminación histórica ni cambio de contratos.

## Indicadores y precisión

Cada métrica incluye valor nullable decimal textual, unidad, moneda, período, corte, fuente, alcance, calidad, fórmula y limitaciones; certified=false. SQL numeric y BigInt escalado FIN evitan acumulación monetaria Number. Number se limita a conteos, dimensiones visuales, duración y validaciones no monetarias.

Facturas: SUM(total) de registro aceptada por fecha de emisión; no aceptación fiscal demostrada. POS: SUM(total) completada por created_at; no se suma con facturas. Ticket: total POS / transacciones, con redondeo decimal y NULL cuando no hay denominador. Devoluciones: monto registrado por fecha de devolución, separado de venta. Cobros POS: filas pagos_venta_pos, no saldo bancario. Gastos registrados: aprobados/pagados; pagos reportados: estado pagado y fecha; no equivalen a gasto contable. Libro: primitivas FIN para ingreso/costo/gasto y resultado aritmético registrado. Su clasificación no demuestra resultado bruto/operativo: ambos y sus márgenes son NULL, al igual que utilidad neta verificada, contribución y rentabilidad dimensional sin políticas aprobadas. La herramienta IA heredada financial_snapshot también enmascara verified_profit; se conserva la función FIN original.

Negativos históricos inválidos de encabezados POS/factura se marcan inconsistentes; no se normalizan ni reparan. Fiados: monto menos abonos al corte, con contraste del acumulado histórico contra encabezado; desfases o saldo negativo =>NULL/inconsistent. Antigüedad usa vencimiento válido, no inventa plazos. No suma fiados, cartera comercial y contable. AP/efectivo disponible/nómina permanecen NULL/bloqueados.

Ventas por producto/cliente/categoría usan canal explícito y máximo25 grupos; ítems no redistribuyen descuentos ni devoluciones. Concentración del primer cliente sobre el total del mismo canal; no causalidad ni rentabilidad por cliente. Sin agrupación por vendedor/centro sin política y fuente confiable.

Inventario es actual, no reconstrucción histórica; muestras ordenadas de25 productos y25 grupos por bodega. Último movimiento y diferencias kardex son señales parciales. No costo desde precio_base. Una política candidata FIN002 no se promueve a aprobada: evidencia fundador+contador, método, restricciones y configuración se validan con FIN antes de marcar acreditación en el análisis. No se introduce una cifra valorizada nueva ni rotación financiera o cobertura/reposición sin datos aprobados.

## Comparaciones temporales

Día, semana lunes-domingo, mes, trimestre y año hasta el día actual de Bogotá. Período anterior equivalente en días transcurridos, limitado por duración del calendario anterior; febrero/leap explícito. Personalizado compara rango anterior de igual duración; opción año previo soportada. Máximo366 días, no futuro ni antes2000. Se advierte día/período parcial y duraciones distintas. Diferencia absoluta decimal; porcentaje = diferencia / valor previo absoluto ×100, con advertencia para base negativa. Base0 =>NULL, nunca crecimiento inventado. America/Bogota es predeterminada documentada, no configuración empresarial multizona validada. Corte de timestamp usa date::timestamp AT TIME ZONE explícito; regresión en frontera04:59/05:00UTC.

## Autorización, amenazas y privacidad

Admin o contador autorizado, membresía/usuario/empresa/producto/suscripción/capacidad vigentes mediante AI001; ERP nivel contable mínimo2. El plan ERP sin prestación POS no obtiene sus métricas operativas por tener otra contratación independiente: se consulta desde el producto autorizado correspondiente. Nova no obtiene libro ni nómina. Las dos vistas son presentación del mismo informe autorizado, no elevación de permisos. Cada exportación vuelve a consultar. Contexto histórico financiero permanece clasificado financiero aunque la tarea sea conversación; degradación de allowed_data lo bloquea. Un modelo no elige empresa, SQL, destinatario, permisos ni acciones. Entradas estrictas; SQL parametrizado; CSV neutraliza fórmulas; React muestra texto, no HTML generado.

Alertas: evidencia cifrada con utilidades existentes; caducidad tomada de retención AI001, también revalidada al leer/cambiar; no borrado físico ni política nueva. Cambio de entitlement oculta evidencia de sello anterior. Eventos/recibos inmutables solo metadatos; consultas técnicas sin importes, conceptos, conversaciones o clientes. Fundador ve agregados operativos, no datos financieros privados. Sin caché que prolongue permisos. Ejecutor /ejecutar siempre409. Propuestas AI002 requieren revisión/aprobación y siguen sin ejecución financiera.

Riesgos residuales: revisión de roles reales y privacidad/retención en staging autorizado; autorización durante revocación se serializa mediante bloqueos heredados, no se afirma retiro retroactivo de bytes ya entregados. Errores HTTP genéricos409 deliberadamente no exponen secretos; diagnósticos detallados solo internos. Ningún simulador demuestra seguridad absoluta ni calidad semántica real.

## Alertas, clasificación e informes

Nueve tipos candidatos: low_stock, overdue_fiados, sales_drop, expense_rise, fiscal_pending, resolution_expiry, accounting_inconsistency, ai_budget_percent y quota_percent. No hay umbrales activados automáticamente. Solo admin configura con versión y clave idempotente; contador consulta. Evidencia, período, severidad candidata, fuente, estado y clave dedup persistidos. Repetir/concurrir evaluación conserva una alerta por regla/versión/período; resolución terminal, nueva versión/período constituye nueva evaluación. Solo corte actual para alertas que observan estado actual. Presupuesto monetario AI y créditos comerciales son dimensiones distintas. No emails/WhatsApp/reenvíos fiscales. Las reglas de stock operan sobre muestra25; se informa el límite, no se afirma evaluación global.

Clasificación: búsqueda literal de concepto en máximo5 cuentas propias activas compatibles con tipo documental. Fuente, alternativas, ausencia y revisión; no razonamiento contable real ni impuestos. Recomendaciones deterministas distinguen hechos, hipótesis y sugerencias, muestran falta de información y no garantizan resultados. Informe diario/semanal/mensual o personalizado se genera con los mismos servicios, compara y exporta JSON/CSV. No PDF nuevo, envío externo, certificado ni libro definitivo.

## Rendimiento y operación

Una transacción repeatable-read por informe, sin HTTP externo. statement_timeout8s por sentencia y lock_timeout2s; no equivale a máximo total del informe. Máximo366d, muestras25, cuentas25, presupuestos12, cuotas25 y alertas paginadas20/máximo50. Índices tenant/fechas/documento/stock; agregaciones y CTE para abonos, sin N+1 por fiado. LATERAL sobre25 productos, no tabla completa. Sin cachés/infrastructura adicional. Comparaciones pueden requerir dos agregaciones; revisar EXPLAIN y cardinalidades reales en SCALE002. Autorización vigente y bloqueo de membresía tienen costo incluido en mediciones locales.

Los datos son pequeños y sintéticos. Mediciones locales no prueban capacidad para empresas/usuarios ni SLA; planes pueden usar sequential scan legítimamente en fixtures. OPS001: almacenamiento persistente, monitoreo espacio, retención logs, backups, variables, worker/health y despliegues seguros. SCALE002: pruebas cardinalidad, concurrentes, recursos/pool y planes sin permitir permisos obsoletos.

## Compatibilidad, migración y políticas pendientes

DDL solo aditivo AI003 (5 tablas e índices), sin modificación de documentos financieros, contratos, precios, planes, paquetes, ledgers comerciales ni saldos. Repetición comprobada y prueba histórica en base exclusiva aparte; históricos v0 se leen sin promoción ni reparación. Las46 fuentes de pruebas heredadas permanecen idénticas (inherited-tests.json). Lockfile y servicios protegidos: protected-source.json. Continúan16 planes,4 paquetes, PAY002/SUB001/COM002, FIN001/002, FE001, financiación y créditos definitivos deshabilitados.

Pendiente aprobación especializada: clasificación operativa/comercial de cuentas, costos y aperturas, cierre anual, asignación de gastos, cartera completa, AP, caja y conciliación, retenciones/anticipos/pagos parciales. FE002: proveedor/contrato/habilitación externa; no se ejecuta. NOM001: liquidación, privacidad, agregación y ciclo fiscal; herramientas bloqueadas. IA real: selección fundador, tarifas/presupuestos, privacidad, evaluación semántica, fidelidad/costo/latencia. No homologación DIAN/NIIF ni certificación contable.

## Validación, UX y evidencias

Ver validation-checks.json, postgres-release-3.log y postgres-release-4.log, migration-results.json, historical-compatibility.json, commercial-browser-regression.json y browser-results.json. Se conservan fallos y logs intermedios; los conteos finales están en DELIVERY.json. Instalación congelada Node22/pnpm11.13.1; typechecks API/ERP/POS/migraciones, unitarias, PostgreSQL16, builds, landing y compatibilidad histórica. Datos/credenciales sintéticos; proveedores simulados, red externa bloqueada en navegador. El shell usa API interceptada; rutas de análisis/asistente/fundador reales con PostgreSQL local. No se presenta shell simulado como prueba de producción.

UX: pantalla predeterminada requiere un clic y cero campos adicionales para informe; vista contable cambia presentación sin otra consulta. Duración automatizada y recorridos reales: ux-measurements.json, capturas screenshots/. No se afirma comprensión humana, cumplimiento integral de accesibilidad o superioridad competitiva. Navegación y capturas sirven como propuesta para UX001-004. Corpus financiero sintético con esperados independientes: evaluaciones-financieras.json; distingue precisión aritmética de calidad semántica externa no medida.

## Recomendación

GO técnico exclusivamente para revisión/integración local del alcance implementado si todos los checks finales y bundle están verificados. NO-GO para declarar completados todos los análisis financieros: AP, caja completa, rentabilidad neta/dimensional, rotación/cobertura y nómina no están respaldados. GO de seguridad acotado a regresiones sintéticas, pendiente evaluación externa/staging; NO-GO productivo/comercial y contable certificado. No cerrar P0 por conteo de pruebas. Primero aprobar datos/políticas y validar modelos/costos, luego staging autorizado y carga, revisión de privacidad y validación con empresarios/contadores.


## Resultados finales de esta entrega

- 714 pruebas unitarias y612 PostgreSQL: **1.326 aprobadas**. Delta+122 sobre1.204 heredadas:61 unitarias y61 PostgreSQL (58 casos propios y3 nuevos casos de parametrización del registro heredado). Las46 fuentes anteriores se conservan byte a byte.
- Dos suites PostgreSQL completas finales:612/612, respectivamente50,79s y55,37s; base exclusiva y coordinada. Los logs intermedios fallidos se conservan.
- Node22.23.5, pnpm11.13.1, instalación congelada, cuatro typechecks, builds ERP/POS y18 comprobaciones de landing/catálogo aprobadas. Tras ajuste visual: nuevos builds y typechecks ERP/POS también aprobados.
- Migraciones dos veces sin drift; compatibilidad histórica:12 tablas preservadas,2 asientos versión0 conservados, sin promoción ni reparación.
- Navegación financiera:11 escenarios aprobados, APIs reales de análisis/AI/fundador con PostgreSQL16 sintético y proveedor simulado; shell interceptado y red externa bloqueada. Regresión de12 escenarios AI002 aprobada. Capturas locales/screenshots y formularios revisables reales.
- Rendimiento local:10 consultas HTTP secuenciales, p95=81,34ms, una venta y dos productos; autorización incluida. EXPLAIN ANALYZE BUFFERS JSON en performance.json. No prueba capacidad productiva ni latencia con proveedor real.
- UX: ocho recorridos automatizados medidos; un clic desde informe ya cargado para vistas/detalles, sin campos adicionales. La consulta inicial requiere un clic; el tiempo incluye automatización, no comprensión humana. Matriz móvil filtrable comprobada por HTTP local. El acceso file:// fue bloqueado por política del navegador y se sustituyó por HTTP local, sin alterar políticas externas.

### Diagnóstico histórico y revisión posterior

`docs/sql/AI-003-diagnostico.sql` se ejecutó con BEGIN READ ONLY en la base sintética y conserva salida. Incluye vacíos/descuadres, versiones0, negativos de encabezados, desfases fiados/abonos y stock/kardex candidatos. Complementa, no reemplaza, `docs/sql/FIN-001-diagnostico.sql`, diagnósticos FIN002 y cola FE001. Staging: autorización explícita, rol lectura, snapshot/corte, filtro tenant fijado por servidor, EXPLAIN y revisión contable; no reparaciones heurísticas ni ejecución productiva.

### Bloqueos y próximos pasos

1. Revisión contable: clasificación de ingresos/costos/gastos, costos/aperturas, cierres y conciliación; preservar bloqueos FIN002.
2. Validación independiente con modelos reales, privacidad y tarifas aprobadas; los simuladores no acreditan semántica, OCR ni razonamiento.
3. Completar contratos y datos AP/cartera/caja y políticas de asignación antes de habilitar cifras nuevas; NOM001 sigue bloqueado.
4. OPS001/SCALE002: persistencia, capacidad, aislamiento suites, monitoreo, pool/índices bajo cardinalidad real y carga autorizada.
5. Validación UX001-004 con empresarios/contadores y accesibilidad integral; FE002 queda a cargo del fundador.

### Decisiones GO/NO-GO

| Área | Decisión | Alcance |
|---|---|---|
| Técnico local | GO condicionado | Revisión/integración del alcance probado, con funcionalidades parciales expresas; no implementación total de todas las métricas solicitadas. |
| Seguridad local | GO condicionado | Pruebas sintéticas aprobadas; pendiente revisión independiente/staging y amenazas en entorno real. |
| Contable | NO-GO certificado | Políticas, calidad histórica y conciliaciones pendientes; no se certifican estados. |
| Comercial | NO-GO | Modelos/calidad/costos/privacidad y aprobación fundador pendientes; sin nuevos créditos, tarifas o contrataciones. |
| Fiscal/productivo | NO-GO | FE002/habilitación y validaciones operativas pendientes; sin despliegue. |


## Archivos modificados

- `apps/api/src/__tests__/financial-intelligence.integration.test.ts:1`
- `apps/api/src/__tests__/financial-intelligence.test.ts:1`
- `apps/api/src/routes/ai-core.ts:1`
- `apps/api/src/routes/ai-intelligence.ts:1`
- `apps/api/src/routes/fundador.ts:1`
- `apps/api/src/services/ai/gateway.ts:1`
- `apps/api/src/services/ai/tools.ts:1`
- `apps/api/src/services/financial-query.service.ts:1`
- `apps/api/src/services/intelligence/alerts.ts:1`
- `apps/api/src/services/intelligence/classification.ts:1`
- `apps/api/src/services/intelligence/contracts.ts:1`
- `apps/api/src/services/intelligence/export.ts:1`
- `apps/api/src/services/intelligence/recommendations.ts:1`
- `apps/api/src/services/intelligence/service.ts:1`
- `apps/pos/tailwind.config.ts:1`
- `apps/web/src/components/AICorePanel.tsx:1`
- `apps/web/src/components/FinancialIntelligencePanel.tsx:1`
- `apps/web/src/pages/FundadorAI.tsx:1`
- `docs/AI-003-FINANCIAL-INTELLIGENCE.md:1`
- `docs/sql/AI-003-diagnostico.sql:1`
- `packages/db/src/financial-intelligence.ts:1`
- `packages/db/src/migrate.ts:1`
