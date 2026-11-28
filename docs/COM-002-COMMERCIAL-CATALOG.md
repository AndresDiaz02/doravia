# COM-002 — Catálogo comercial, monetización y rentabilidad

Entrega local: 28 de noviembre de 2026. Versión del catálogo: **com002-2026-11-27-v1**. Moneda: COP. Todos los precios son provisionales.

## 1. Resultado ejecutivo y decisión

**GO técnico local para revisión e integración controlada del catálogo preparado. NO-GO comercial y NO-GO de producción.** Existe una fuente comercial central versionada, los 16 SKU históricos y cuatro paquetes están representados, los precios de las vistas se derivan de ella, las condiciones nuevas quedan en snapshots y todas las pruebas originales y nuevas pasan. Esto **no habilita** contratación, cobros, financiación, emisión fiscal ni IA sin presupuesto.

Base comprobada y recuperada desde el bundle FIN-001: `3fa66f98e6d258e27b3fdee42177403a4502a7bb`, rama `fix/fin-001-accounting-integrity`. Rama de trabajo: **`feat/com-002-commercial-catalog`**. El SHA final, SHA-256 del bundle y comprobación independiente constan en `DELIVERY.json`, generado después del commit para evitar autorreferencias. `main` local permanece en `b3bcf1fa97074978afa29e4cd5261e1f76948662`.

Resultados finales: **456 unitarias + 259 PostgreSQL = 715 pruebas**, conservando las **412 + 234 = 646** heredadas. Las 35 fuentes de pruebas anteriores permanecen byte a byte iguales; no hay pruebas eliminadas, debilitadas ni omitidas (`test-preservation.json`). Los siete bundles previos siguen intactos (`prior-bundles.json`). Sin push, PR, merge, despliegue, base productiva, cobro real, webhook habilitado ni emisión fiscal.

COM-001 estaba disponible completo: informe, HTML, CSV/JSON, 16 planes, 21 flags, 61 funcionalidades y 24 inconsistencias. Se utilizaron como evidencia de partida; no se alteraron sus archivos. Los estados funcionales de sus 61 filas conservan sus límites de prueba; no se transformaron flags en funcionalidades certificadas.

## 2. Fuente de verdad y arquitectura

`packages/shared/src/commercial-catalog.ts:4` contiene productos/aliases, precios, límites conocidos y pendientes, accounting levels, 21 flags, candidatos fiscales por tipo, estados comerciales, paquetes, reglas de pago, IA, extras deshabilitados y política de margen/comisiones. Los lectores de precio usan `commercialPrice`; no aceptan monto, features o límites enviados por un cliente.

- Identidad comercial: Nova (`origen`/facturación), Órbita (`erp`), Satélite (`pos`) y Nómina (`nomina`). Identificadores técnicos y FK históricas no se renombraron.
- Alias de niveles: Esencial, Plus, Pro, Empresarial; Inicial y Gratis donde corresponde. La escalera contable ERP 1–4 se conserva.
- `commercial_catalog_versions` registra payload y SHA-256 por revisión; una colisión de contenido con igual versión **aborta la migración**. Las revisiones son inmutables.
- Los seeds general/productivo comparten `packages/db/src/seed/commercial-plans.ts:7`: insertan filas ausentes y flags ausentes desde la propia fila preservada; nunca reprecian planes existentes. Se retiraron UPDATE correctivos históricos del migrador que podían cambiar producto/cupo de un plan sin una nueva contratación.
- Nuevos contratos usan planes físicos versionados (`SKU__com002-2026-11-27-v1`), sin reutilizar el UUID del plan histórico. El SKU de oferta y el UUID físico quedan juntos en el snapshot. Estos planes y sus flags no pueden modificarse/eliminarse por SQL ordinario después de crearse.
- Las compras nuevas guardan `commercial_orders` y `commercial_components`, ligados a una sola fila Bold. Snapshot de revisión, SKU, producto, ciclo, precio, moneda, límites/features y reparto; pedido/componentes son inmutables salvo estado operativo del pedido.
- `GET /api/catalog` y `GET /api/catalog/quote` publican datos provisionales autorizados. SKU/ciclo desconocidos fallan; `monto=1` en URL no cambia un precio. Quote devuelve `purchasable:false`. Fuente: `apps/api/src/routes/commercial-catalog.ts:7`.

**No se actualizaron filas de contratos históricos para aparentar un catálogo consistente.** Una fila antigua puede conservar un precio distinto: es evidencia de condiciones previas, no el precio de una nueva oferta. Las nuevas revisiones no la sobrescriben. Los planes personalizados históricos mantienen su trial legítimo de SUB-001; los 16 SKU del catálogo no admiten nuevas altas/trials comerciales hasta habilitación. Los registros pospago históricos verificados mediante PR #4/PAY-002 conservan su flujo seguro.

## 3. Planes, precios y límites aprobados provisionalmente

Valores COP; separadores de miles de la tabla no modifican los enteros fuente. Los campos pendientes no representan capacidad ilimitada.

| SKU histórico | Alias comercial | Mensual COP | Anual COP | Usuarios | Bodegas | Empleados | Nivel contable |
|---|---|---:|---:|---|---|---|---:|
| origen | Doravia Nova Gratis | 0 | 0 | 1 | 0 | — / pendiente | 0 |
| origen_24 | Doravia Nova Inicial | 12,900 | 129,000 | 1 | 0 | — / pendiente | 0 |
| origen_60 | Doravia Nova Esencial | 19,900 | 199,000 | 1 | 0 | — / pendiente | 0 |
| origen_120 | Doravia Nova Plus | 29,900 | 299,000 | 1 | 0 | — / pendiente | 0 |
| origen_300 | Doravia Nova Pro | 44,900 | 449,000 | 1 | 0 | — / pendiente | 0 |
| semilla | Doravia Órbita Esencial | 69,900 | 699,000 | 3 | 2 | — / pendiente | 1 |
| raiz | Doravia Órbita Plus | 99,900 | 999,000 | 5 | 3 | — / pendiente | 2 |
| brote | Doravia Órbita Pro | 139,900 | 1,399,000 | 10 | 5 | — / pendiente | 3 |
| cosecha | Doravia Órbita Empresarial | 179,900 | 1,799,000 | Pendiente | Pendiente | — / pendiente | 4 |
| punto | Doravia Satélite Esencial | 34,900 | 349,000 | 2 | 1 | — / pendiente | 0 |
| punto_plus | Doravia Satélite Plus | 59,900 | 599,000 | Pendiente | 3 | — / pendiente | 1 |
| nomina_semilla | Doravia Nómina Inicial | 14,900 | 149,000 | Pendiente | Pendiente | 3 | 0 |
| nomina_raiz | Doravia Nómina Esencial | 29,900 | 299,000 | Pendiente | Pendiente | 10 | 0 |
| nomina_brote | Doravia Nómina Plus | 54,900 | 549,000 | Pendiente | Pendiente | 25 | 0 |
| nomina_plus | Doravia Nómina Pro | 89,900 | 899,000 | Pendiente | Pendiente | 50 | 0 |
| nomina_pro | Doravia Nómina Empresarial | 139,900 | 1,399,000 | Pendiente | Pendiente | 100 | 0 |

Nova: 10/24/60/120/300 facturas anuales según SKU, una empresa y un usuario. Gratis: sin soporte personalizado, soporte inteligente sujeto a presupuesto; **altas nuevas bloqueadas** hasta conocer sostenibilidad, costo fiscal y habilitación por empresa.

Satélite Esencial: dos usuarios, una caja, una bodega. Plus: tres bodegas, multicaja preparado; usuarios/cajas definitivos pendientes. El control DB de nuevas cajas lee el límite del snapshot comercial, serializa altas/reactivaciones y trata desconocido como cero, no ilimitado (`packages/db/src/commercial-catalog.ts:32`). Derechos de multicaja histórico no se reescriben.

**Representación frente a operación:** el catálogo conserva NULL como pendiente. En planes físicos nuevos, cupos desconocidos se traducen en cero/restricción, IA sin presupuesto en cero y facturación ERP/POS sin cupo aprobado en cero. No se impone como límite comercial el candidato fiscal. Los planes canónicos insertados para compatibilidad y las filas antiguas no son una vía autorizada de contratación: los endpoints de compra de esos SKU están bloqueados. Antes de habilitar operaciones se debe emitir una revisión con cupos finitos aprobados, no cambiar clandestinamente el snapshot.

La matriz `funcionalidades-por-plan.csv` contiene los 21 flags × 16 planes. `matriz-funcionalidades.csv/.json` conserva las 61 capacidades con implementación, alcance, entitlement y evidencia. La matriz HTML combina ambas dimensiones con precios/límites y resolución de hallazgos. **Que un flag sea true no certifica todo su flujo ni habilita comercialmente el producto.**

## 4. Paquetes, transacciones y PAY-002/SUB-001

| Paquete | Componentes técnicos conservados | Mensual COP | Anual COP | Disponibilidad |
|---|---|---:|---:|---|
| Comercio | semilla + punto | 89,900 | 899,000 | Bloqueado |
| Business | raiz + punto_plus | 139,900 | 1,399,000 | Bloqueado |
| Business Nómina | raiz + punto_plus + nomina_raiz | 159,900 | 1,599,000 | Bloqueado |
| Doravia 360 | cosecha + punto_plus + nomina_brote | 249,900 | 2,499,000 | Bloqueado |

`apps/api/src/services/commercial-catalog.service.ts:22` usa lock de empresa, clave idempotente y hash de intención; asigna precio exclusivamente desde el catálogo. Una transacción crea referencia Bold, pedido, snapshot y componentes. No hace HTTP a Bold ni firma/habilita un cobro real. La operación v2 se entrega como servicio interno probado; conectar un checkout real requiere habilitación posterior del canal y de sus condiciones. Reenvío con la misma clave devuelve la misma compra; contenido diferente con igual clave se rechaza.

Reparto: **proporcional al precio standalone con mayor resto**, conservando exactamente cada centavo y desempate estable. Es una política provisional configurada y trazable, **no una decisión de reconocimiento contable del ingreso**; requiere aprobación `allocation_policy` antes de operación comercial. No se suman cuotas compartidas.

Confirmación y aplicación siguen separadas mediante PAY-002. Sus pagos v1 históricos conservan su validación; el snapshot comercial v2 valida referencia/importe/moneda y se coteja con el pedido inmutable. Las aprobaciones se resuelven desde la revisión almacenada del contrato, sin sustituir sus condiciones por el catálogo vigente. La aplicación renueva todos los productos dentro de **la misma transacción** y solo después marca el pago/pedido aplicado. Fallar el segundo componente revierte el primero; la confirmación durable permite reintentar sin cobro ni extensión duplicados. Fuente: `apps/api/src/services/bold-payment-integrity.service.ts:1`.

Se vuelven a comprobar aprobaciones antes de aplicar un pedido confirmado. Revocar la preparación fiscal de nómina bloquea **todo** el paquete, conservando el pago recuperable; tras restaurar la aprobación sintética, el mismo pago se aplica una vez. **Ninguna aprobación fiscal real fue creada por esta tarea.** `commercial_readiness` parte vacío/false, exige evidencia no vacía y carece de endpoint público para habilitarse.

- Se probaron preparación y activación de los cuatro paquetes con configuración QA y proveedor simulado, nunca con disponibilidad fiscal real.
- Renovación independiente conserva otro producto y días prepagados; se preserva el algoritmo SUB-001. La gracia de nuevas contrataciones se aplica desde su snapshot.
- Cambiar a un plan físico diferente con cobertura prepagada vigente requiere transición revisada; se rechaza para no perder derechos. No se inventan prorrateos, créditos ni reembolsos.
- ERP y POS resuelven cobertura fiscal incluida incluso como productos independientes; no requieren contratar Nova aparte. Una nueva compra Nova se rechaza si ERP/POS vigente ya incluye cobertura, antes de crear una segunda referencia de pago. La cobertura no equivale a cuota aprobada, habilitación ni emisión validada.
- No se genera comisión automática nueva para contratos comerciales v2. No se desarrolló portal, referidos, liquidación ni pago de aliados. La lógica de pagos históricos no se reescribió como un programa nuevo.

## 5. Modalidades, políticas y decisiones pendientes

Preparadas: mensual sin permanencia; anual al precio de diez mensualidades por doce meses de servicio; trial de siete días y gracia de tres días. Los 16 precios anuales cumplen `anual = mensual × 10`. Nómina y paquetes con nómina siguen bloqueados por NOM-001 y fiscalidad.

Financiación propia: **configurable y deshabilitada**. `cuotas` y ciclos no aprobados se rechazan. Los importes históricos `precio_3cuotas_total_cop` no se copian a ofertas nuevas. No se confunde mensualidad con anualidad financiada ni se concede un año por una cuota ambigua.

Pendiente aprobación: número de cuotas, inicial, intereses/recargos, vencimientos, mora, períodos de gracia específicos, suspensión/reactivación, terminación anticipada, reembolsos, reconocimiento de ingresos, riesgo de cartera y condiciones legales/contractuales colombianas. La revisión de Bold es necesaria antes de habilitar cualquier canal. Los términos públicos son un **borrador provisional** que no sustituye contratos históricos, fija políticas de devolución nuevas ni certifica cumplimiento normativo.

## 6. Fiscalidad: configuración preparada, no habilitada

Se diferencian siete tipos: factura electrónica, nota crédito, nota débito, equivalente POS, documento soporte, nómina electrónica y ajuste de nómina. Cada costo es desconocido por defecto; no se supone costo igual para todos.

- Nova conserva el contador anual legado de facturas por año calendario UTC (10/24/60/120/300). No se lo renombra como contador universal de todos los documentos.
- Órbita: candidatos mensuales 100/300/1000/3000, con `limit:null` y aprobación pendiente. Período candidato: mes de suscripción, distinto del calendario anual legado.
- Satélite: propuestas de **1.000/3.000 equivalentes por mes de suscripción**, solo para evaluar utilización/costo. No son límites vendidos ni resultados de carga; deben medirse y aprobarse con proveedor y volumen POS real.
- Packs adicionales: estructuras por tipo, sin cantidades/precios ni venta habilitada. Sin pooling, rollover o suma automática de cupos.
- La identidad de reintento debe incluir empresa/producto/tipo/documento de negocio. El ledger preparado admite reserva, envío, aceptación, rechazo y anulación; generación y estados fiscales reales continúan en los documentos y flujos existentes.

**FE-001/FE-002 deben adoptar explícitamente este ledger y su política de cargo.** No se conectó un consumo nuevo al proveedor ni se reescribieron flujos fiscales. Rechazo después de enviar no libera automáticamente costo/unidades: puede existir costo del proveedor; anulación posterior tampoco devuelve consumo automáticamente. No hay facturación ilimitada nueva.

## 7. Doravia AI: inclusión condicionada y presupuestos

Incluida conceptualmente en todos los productos con asistente empresarial, pero **créditos, pesos, costos por modelo/proveedor, presupuestos y precios de packs permanecen desconocidos/deshabilitados**. No se equipara crédito a consulta, documento ni tokens.

El catálogo diferencia asistente, soporte, lectura documental, imágenes, dictado, análisis financiero, sugerencias contables, informes, análisis avanzado y futuras predicciones/automatizaciones. Modelos/tarifas/cambio de moneda quedan configurables y desconocidos.

Estructuras: `commercial_resource_accounts` (empresa/recurso/período, cupo, reserva, consumo, presupuesto, expiración y configuración), `commercial_resource_grants` (incluidos/adquiridos, unidades, procedencia de compra, vencimiento y términos), `commercial_usage` y eventos append-only. Los grants son preparación de procedencia; **no habilitan un checkout de créditos ni incrementan por sí solos el cupo operativo**. Adoptar/cargar créditos adquiridos y reconciliar el costo real del proveedor corresponde a AI-001.

`apps/api/src/services/commercial-usage.service.ts:5` bloquea la cuenta de recursos, valida vigencia/peso/costo/presupuesto y registra reserva/resultados atómicos. Diferentes operaciones admiten pesos diferentes. Falta de costo o presupuesto bloquea. Repetición de clave no duplica consumo; aceptación mueve reserva a consumo; fallo antes de envío libera holds; rechazo tras envío conserva costo/unidades de forma conservadora. No es un medidor de tokens/facturación real del proveedor.

Se mantienen cuotas documentales antiguas hasta migración explícita. El asistente público responde con información determinista del catálogo sin Anthropic; soporte/gramera de contratos nuevos están bloqueados sin presupuesto. Los huecos de consumos **heredados** no se declaran corregidos globalmente: AI-001/002/003 deben cerrar esa migración. `financialSnapshot` y el núcleo financiero FIN-001 permanecen byte a byte iguales; no se envió información financiera real a ningún modelo.

## 8. Costos, márgenes y programa de contadores

Modelo: `packages/shared/src/commercial-economics.ts:29`; simulador en panel fundador `apps/web/src/components/CommercialSimulator.tsx:4`, protegido también por API/autorización de fundador. Permite plan/paquete, mes/año, uso bajo/medio/alto, costos conocidos/estimados/desconocidos y comisión temporal. **Los tres escenarios son entradas de costos, no una tarifa o utilización medida inferida automáticamente.**

Se solicitan costos del período completo: fiscal fijo, habilitación, documentos, IA, pagos, soporte, infraestructura variable, otras comisiones, financiación, pérdidas esperadas de cartera e impuestos aplicables. Un dato ausente o desconocido impide afirmar margen total. Costos estimados producen advertencias; aun con datos ingresados el resultado mantiene `real_profitability_verified:false`.

Los impuestos indirectos deben indicarse para extraer ingreso neto del precio; si se desconocen, ingreso neto/MRR/margen quedan sin calcular. Descuentos y devoluciones se descuentan antes de esa base. No hay tarifas reales acreditadas en el repositorio consultado: **costos comprobados de proveedores: ninguno; no se inventaron precios externos**. Los ceros de pruebas son sintéticos y no evidencia de gratuidad.

- Objetivo configurado: 80%; mínimo ordinario: 70%. Se avisa margen inferior; no se cambia ningún precio automáticamente.
- Comisión futura: 15% de ingresos efectivamente recibidos, netos de impuestos indirectos y devoluciones; máximo seis meses de servicio por referido. Reactivar no reinicia. En anualidad completa solo se atribuye el valor de los primeros seis meses (7,5% del neto anual si los doce meses son homogéneos y todos elegibles). Es una simulación, no liquidación ni pago.
- Se separan margen ordinario y margen temporal tras esa comisión. Una oferta con margen ordinario objetivo puede incumplir el mínimo durante promoción/comisión; el simulador lo advierte.
- MRR anual normalizado = ingreso neto contractual / 12; ARR = MRR sin redondeo intermedio × 12. Ejemplo sintético con impuesto indirecto explícitamente 0: Órbita Esencial 699.000/año implica 58.250 COP/mes, **no** 699.000 de MRR de un mes.
- Ingresos cobrados, cartera, flujo de caja, gastos operativos y utilidad operativa **no se infieren de una oferta** y quedan separados/desconocidos sin fuente financiera. El modelo es de contribución comercial, no reconocimiento contable ni reemplazo del libro. La evaluación por empresa se realiza introduciendo sus costos específicos como escenario; no carga datos financieros reales de clientes ni infiere su flujo de caja.

Decisiones pendientes: contratos y tarifas fiscales por empresa/documento, habilitación, proveedor/modelos IA, fees Bold, impuestos aplicables, operación/SLA de soporte, infraestructura por utilización, cupos finales y precios/caducidad de extras. `modelo-costos.json` y `rentabilidad-escenarios.json` conservan estos desconocidos.

## 9. Interfaces, propuestas y derechos existentes

Landing Nova/Órbita/Satélite/Nómina, portada, contadores y términos son vistas generadas desde el mismo catálogo y un render de presentación; artefacto `assets/commercial-catalog.js` coincide exactamente con la fuente (prueba automatizada). Generador: `packages/db/scripts/generate-commercial-assets.ts`; no editar precios en HTML. Publicación requiere un paso posterior, no se realizó.

Registro, checkout, upgrade y módulos ERP comparten componente; registro POS consume el paquete compartido. Los precios de URL dejaron de mostrarse como autoridad; errores no seleccionan otro plan. Los botones permanecen deshabilitados. El endpoint del catálogo del fundador ofrece precios nuevos centrales; propuestas nuevas se bloquean hasta validación de condiciones/impuestos/disponibilidad. Las propuestas históricas, sus términos e importes no se reescriben.

Los toggles nuevos de addons no conceden módulos por un booleano administrativo sin autorización comercial. Lectura y derechos adquiridos continúan; contratos con productos prepagados de otra revisión no se sustituyen silenciosamente. El circuito Wompi de suscripciones se retira para nuevas operaciones, conservando sus registros; una recuperación histórica real requiere revisión autorizada aparte.

## 10. Las 24 inconsistencias: resolución o derivación explícita

Las referencias originales se conservan en JSON. Estas referencias corresponden al código actual; «contenido» no significa resolver el defecto técnico de otra tarea.

| ID | Estado COM-002 | Tratamiento | Pendiente | Evidencia actual |
|---|---|---|---|---|
| C01 | Resuelta comercialmente; canal pendiente | CTA y compras del catálogo bloqueados; no se alteran restricciones Bold ni webhook. | PAY/validación canal Bold | `apps/api/src/routes/bold.ts:27`; `apps/web/src/components/CommercialCatalog.tsx:16` |
| C02 | Contenido y retirado para nuevas operaciones | Router Wompi devuelve 410; nuevas activaciones no pueden usar ese circuito. Historia intacta. La conciliación de cobros Wompi antiguos requiere una tarea autorizada aparte. | Recuperación histórica de pagos | `apps/api/src/routes/pagos.ts:11` |
| C03 | Bloqueo comercial conservado; pendiente técnico | Nómina y paquetes que la incluyen requieren NOM-001 y evidencia fiscal. No se modificó ni certificó el contrato de emisión. | NOM-001 / FE-001 | `packages/shared/src/commercial-catalog.ts:1022` |
| C04 | Resuelta para nuevas ofertas | Satélite 34900/349000 y Plus 59900/599000 en fuente común, landing, ERP y registro POS. | Validación final de precios/costos | `packages/shared/src/commercial-catalog.ts:835`; `apps/pos/src/pages/Register.tsx:1` |
| C05 | Resuelta en presentación y configuración | Usuarios 3/5/10/Pendiente; bodegas 2/3/5/Pendiente. Cupos ERP 100/300/1000/3000 solo candidatos; no ilimitado. | FE-001/002 y límites Empresarial | `packages/shared/src/commercial-catalog.ts:490`; `packages/db/src/seed/plans.ts:5` |
| C06 | Resuelta en catálogo nuevo | Nova no anuncia cotizaciones; flags falsos y marketing derivado de fuente común. | Ninguna ampliación de permisos | `packages/shared/src/commercial-catalog.ts:64` |
| C07 | Preparada; pendiente integración fiscal | Siete tipos, costos desconocidos, estados y ledger idempotente preparado. Contador legado anual calendario se conserva; no se suman cupos ni se integra consumo fiscal arbitrario. | FE-001 / FE-002 | `packages/shared/src/commercial-catalog.ts:35`; `apps/api/src/services/commercial-usage.service.ts:5` |
| C08 | Resuelta comercialmente | Satélite no vende gastos ERP, CxP ni conciliación standalone: flags deshabilitados. Gastos de caja POS son una operación distinta. Derechos históricos intactos. | Validación funcional por producto | `packages/shared/src/commercial-catalog.ts:921` |
| C09 | Corregida y probada | Trigger serializa altas y reactivaciones de cajas. Esencial 1; Plus nuevo restringido hasta límite finito aprobado. Multicaja histórico conserva derechos existentes. | Definir límite Plus | `packages/db/src/commercial-catalog.ts:32` |
| C10 | Resuelta en nuevas prestaciones ofertadas | CRM, pipeline, multisede, programación de pagos y flujo proyectado no se comercializan por tener un flag histórico. Nuevos flags falsos. | Módulos aplazados | `packages/shared/src/commercial-catalog.ts:104` |
| C11 | Resuelta | Mensajes de plan mínimo derivados del catálogo; lo no ofertado se etiqueta pendiente. | Ninguna | `packages/shared/src/plan-features.ts:39` |
| C12 | Resuelta sin reescribir contratos | Ambos seeds usan la misma función transaccional insert-only; completa claves ausentes desde el JSON de la fila preservada, no actualiza precios/derechos existentes. | Revisar staging antes de ejecutar seeds | `packages/db/src/seed/commercial-plans.ts:7` |
| C13 | Resuelta para revisiones nuevas | No hay promoción 2027 ni cambio automático de precio. Revisiones y planes físicos distintos conservan snapshots y contratos previos. | Aprobar nuevas versiones explícitamente | `apps/api/src/services/commercial-catalog.service.ts:4`; `packages/db/src/commercial-catalog.ts:24` |
| C14 | Preparada y restringida | Mensual/anual explícitos; anual equivale a diez mensualidades por doce meses. Financiación rechazada; importes financiados heredados no se reutilizan. | Contrato operativo y canal Bold | `packages/shared/src/commercial-catalog.ts:10`; `apps/api/src/services/commercial-catalog.service.ts:24` |
| C15 | Resuelta | Vista solicita cotización backend por SKU/ciclo; monto de URL no participa y SKU desconocido no cae en Semilla. Backend usa su propio catálogo. | Ninguna | `apps/api/src/routes/commercial-catalog.ts:7`; `apps/web/src/components/CommercialCatalog.tsx:14` |
| C16 | Contenido y bloqueado | PATCH de addons devuelve 409. No existe activación gratuita de nuevos extras mediante un booleano comercial. Extras comprables preparados sin cantidad ni precio definitivo. | Definir complementos y autorizaciones | `apps/api/src/routes/empresa.ts:200`; `packages/shared/src/commercial-catalog.ts:1498` |
| C17 | Pendiente explícito; no vendido | Se conserva discrepancia heredada de empleados extra API/DB; no se venden ampliaciones hasta NOM-001. No se declara solucionada por catálogo. | NOM-001 | `apps/api/src/routes/nomina.ts:34` |
| C18 | Contenido en oferta nueva; legado conservado | No se vende uso razonable indefinido. NULL es pendiente; plan físico nuevo usa 0 para cupos no aprobados. El pool histórico 999999 no se reescribe. | NOM-001 / definición de cupos | `packages/db/src/seed/plans.ts:5`; `apps/api/src/services/product-subscription.service.ts:52` |
| C19 | Preparada; migración avanzada pendiente | Ledger ponderado/budget/expiry conserva cuotas antiguas. Público responde catálogo sin Anthropic; gramera/soporte de contratos nuevos bloqueados sin presupuesto. Consumos heredados no se declaran totalmente corregidos. | AI-001 / AI-002 / AI-003 | `apps/api/src/services/commercial-usage.service.ts:5`; `apps/api/src/routes/pos.ts:86` |
| C20 | Borrador alineado; revisión legal pendiente | Términos públicos ya no prometen activación Wompi, financiación activa ni devoluciones nuevas. No sustituyen contratos históricos. Propuestas nuevas bloqueadas. | Aprobación legal/comercial Colombia | `apps/landing/terminos.html:1`; `apps/api/src/routes/fundador-sales.ts:189` |
| C21 | Resuelta en promesas nuevas | Una empresa por contratación; permisos de contador multiempresa no son licencia grupal ni consolidación BI. Multisede comercial permanece aplazada. | Alcance futuro separado | `packages/shared/src/commercial-catalog.ts:88` |
| C22 | Resuelta en promesas; operación pendiente | No hay SLA ni WhatsApp automático prometido. Costos de soporte desconocidos, soporte inteligente sujeto a presupuesto y gratis sin personalizado. | Operación/costos de soporte | `packages/shared/src/commercial-catalog.ts:144` |
| C23 | Resuelta | 16 SKU + 4 paquetes, tipos de nómina incluidos y catálogo compartido en registro, checkout y módulos. SKU desconocido rechazado. | Ninguna | `packages/shared/src/commercial-catalog.ts:1418`; `packages/shared/src/plan-features.ts:94` |
| C24 | Corregida | Respuesta de trial fundador devuelve subscriptionPolicy().trialDays, no 15 fijo. Trial de 7 y gracia de 3 conservados en SUB-001. | Ninguna | `apps/api/src/routes/fundador.ts:73` |

## 11. Esquema, repetibilidad e historia

Instalador: `packages/db/src/commercial-catalog.ts:4`, llamado por el migrador existente; advisory lock, timeouts de lock/statement y transacción. Ocho tablas operativas nuevas para revisión/aprobaciones/pedidos/componentes/recursos/grants/usos/eventos, índices de identidad y FK. Los grants adquiridos deben referenciar una orden de la **misma empresa**. Las revisiones, snapshots, grants y eventos de auditoría tienen protección de inmutabilidad según su papel.

Ampliaciones no destructivas: `plans.slug` y `pool_documentos_nomina_tenant.plan_slug` pasan de varchar(20) a varchar(80) para alias físicos versionados. Se mantienen UUID, SKU históricos, filas y referencias. No hay DROP/TRUNCATE de datos de negocio ni migración que elimine información. Las tablas operativas se administran mediante el instalador aditivo, siguiendo el patrón existente; **no ejecutar `db push --force` sobre datos reales**. El reinicio de esquema empleado por QA es exclusivamente de PostgreSQL sintético loopback.

Prueba histórica: BD QA heredada de FIN-001, con asientos inconsistentes sintéticos conservados, planes, cuentas y período cerrado. Huellas de ocho tablas (`plans`, `plan_features`, `tenants`, `product_subscriptions`, `asientos_contables`, `lineas_asiento`, `cuentas_contables`, `periodos_contables`) coinciden antes, después y tras repetición (`history-*.json`). Además, seed repetido conserva un precio/nombre histórico distinto del nuevo catálogo. No se infirió un contrato original perdido ni se repararon datos históricos por heurística.

## 12. Validación final y límites

Entorno: Node 22.23.5, pnpm 11.13.1, PostgreSQL 16 efímero. Se añadió únicamente el enlace interno `@workspace/shared` a ERP y POS; **ninguna versión externa cambió**. El lockfile incorpora esos dos enlaces y la instalación congelada/offline pasó. No se resolvieron paquetes externos ni se forzaron actualizaciones.

| Comprobación | Resultado | Tiempo observado | Evidencia |
|---|---|---:|---|
| frozen-install | Aprobado (exit 0) | 0.75 s | `final-frozen-install.log` |
| typecheck-api | Aprobado (exit 0) | 9.68 s | `final-typecheck-api.log` |
| typecheck-erp | Aprobado (exit 0) | No cronometrado individualmente | `final-typecheck-erp.log` |
| typecheck-pos | Aprobado (exit 0) | 3.88 s | `final-typecheck-pos.log` |
| typecheck-migration | Aprobado (exit 0) | 1.51 s | `final-typecheck-migration.log` |
| unit | Aprobado (exit 0) | 9.84 s | `final-unit.log` |
| postgres | Aprobado (exit 0) | 28.39 s | `final-postgres.log` |
| migration-repeat-1 | Aprobado (exit 0) | 1.62 s | `final-migration-repeat-1.log` |
| migration-repeat-2 | Aprobado (exit 0) | 1.63 s | `final-migration-repeat-2.log` |
| build-erp | Aprobado (exit 0) | No cronometrado individualmente | `final-build-erp.log` |
| build-pos | Aprobado (exit 0) | 5.03 s | `final-build-pos.log` |

Totales: **456/456 unitarias** (412 conservadas + 44 nuevas) y **259/259 PostgreSQL** (234 conservadas + 25 nuevas). Se probaron 16 alias/precios y 4 paquetes, descuento anual, reparto exacto, snapshots, contratos previos, activación/reintentos/rollback, renovación independiente, readiness revocada, importes manipulados, límites, grants propios/ajenos, reserva ponderada concurrente, liberación/costos conservadores, expiración, margen desconocido/estimado, comisión seis meses y MRR. Las regresiones originales incluyen PAY-002, SUB-001, autenticación, seguridad multiempresa y FIN-001.

Navegador: **18 verificaciones** — ocho páginas landing, cuatro vistas ERP, SKU desconocido, registro POS, registro pospago histórico sin confiar en URL, matriz móvil y sintaxis de dos scripts. Chromium a 375×812 comprobó búsqueda y ausencia de desborde en la matriz; se guarda `COM-002-movil.png`. Todo tráfico externo bloqueado; API de las vistas compiladas simulada. No se probó hardware móvil/periféricos, proveedor fiscal real ni E2E productivo. La landing es estática: validación de páginas/scripts, no un build Vite inexistente.

Los fallos intermedios quedaron registrados y se corrigieron: bloqueo excesivo de trial histórico, longitud de slugs y pool de nómina, enlace interno del workspace y falta de espacio QA. Se liberaron únicamente dependencias/cachés y bases sintéticas de tareas anteriores, no bundles ni datos reales. Un intento offline de regenerar todo el lockfile no disponía de metadatos; se conservaron resoluciones externas y se añadieron los dos enlaces internos, luego se verificó con frozen-lockfile. Los logs finales y exit 0, no esos intentos intermedios, acreditan los resultados.

Los tiempos de tabla son de la batería local, **no capacidad SaaS, benchmark de throughput ni rentabilidad medida**. Locks serializan una empresa/clave o recurso/período; índices únicos evitan duplicados. Ledger, snapshots y auditoría crecen con actividad; retención, métricas, carga y presión de pool necesitan ensayo posterior. No se modificaron infraestructura ni proveedores.

## 13. Prioridades y bloqueos restantes

- **FIN-002:** valorización, costo de ventas incompleto, escritores contables heredados, cierre anual e idempotencia de interfaces. No se declara resuelto ninguno por COM-002; `financialSnapshot` y seis módulos financieros clave permanecen byte a byte iguales.
- **FE-001/FE-002:** confirmación fiscal durable/recuperación, adopción de cupos por tipo/ciclo y habilitación comprobada; prioridad imprescindible para diciembre.
- **NOM-001:** validación fiscal/nómina y discrepancias heredadas de empleados/cupos. No se activa comercialmente nómina ni sus paquetes.
- **AI-001/002/003:** presupuestos y medición real por modelo/operación, adopción de grants/ledger, migración de consumos históricos; no se ofrecen créditos ilimitados ni precios sin medición.
- **Comercial/fundador:** impuestos, costos, límites Empresarial/Plus, políticas de cupos adicionales, reparto aprobado, financiación/legal y canal Bold. Costo desconocido nunca equivale a cero.
- **Infraestructura/INT-002:** validaciones externas siguen pendientes. No hay autorización implícita de publicar, desplegar ni habilitar compras.
- Las propuestas previas y pagos Wompi históricos pueden requerir conciliación individual; no se migraron ni cerraron de forma automática.

ERP, contabilidad, FE, POS/inventario, pagos/suscripciones, seguridad e infraestructura se mantienen imprescindibles; IA prioridad altísima; nómina y panel fundador altas. Portal de contadores/referidos, móvil nativo, CRM avanzado y multisede no esenciales continúan aplazados. No se implementaron esos módulos.

## 14. Entregables, archivos y restauración

Entregables: `INFORME-COM-002.md`, `COM-002-matriz.html` móvil, `catalogo-comercial.csv/.json`, `paquetes-comerciales.csv/.json`, `funcionalidades-por-plan.csv`, `matriz-funcionalidades.csv/.json`, `inconsistencias-resolucion.csv/.json`, `modelo-costos.csv/.json`, `politicas-comerciales.json`, `decisiones-pendientes.json`, `rentabilidad-escenarios.json`, evidencia histórica/QA, `DELIVERY.json`, SHA256SUMS, bundle completo y ZIP. Informe idéntico versionado en `docs/COM-002-COMMERCIAL-CATALOG.md`.

Archivos modificados o añadidos:

- `apps/api/src/__tests__/commercial-catalog.integration.test.ts`
- `apps/api/src/__tests__/commercial-catalog.test.ts`
- `apps/api/src/index.ts`
- `apps/api/src/routes/asistente-publico.ts`
- `apps/api/src/routes/auth.ts`
- `apps/api/src/routes/bold.ts`
- `apps/api/src/routes/commercial-catalog.ts`
- `apps/api/src/routes/empresa.ts`
- `apps/api/src/routes/fundador-sales.ts`
- `apps/api/src/routes/fundador.ts`
- `apps/api/src/routes/pagos.ts`
- `apps/api/src/routes/pos.ts`
- `apps/api/src/routes/soporte.ts`
- `apps/api/src/services/bold-payment-integrity.service.ts`
- `apps/api/src/services/commercial-catalog.service.ts`
- `apps/api/src/services/commercial-usage.service.ts`
- `apps/api/src/services/subscription-lifecycle.service.ts`
- `apps/landing/assets/commercial-catalog.js`
- `apps/landing/assets/commercial-view.js`
- `apps/landing/contadores.html`
- `apps/landing/erp.html`
- `apps/landing/index.html`
- `apps/landing/nomina.html`
- `apps/landing/origen.html`
- `apps/landing/punto.html`
- `apps/landing/terminos.html`
- `apps/pos/package.json`
- `apps/pos/src/pages/Register.tsx`
- `apps/web/package.json`
- `apps/web/src/components/CommercialCatalog.tsx`
- `apps/web/src/components/CommercialSimulator.tsx`
- `apps/web/src/pages/Checkout.tsx`
- `apps/web/src/pages/FundadorAdmin.tsx`
- `apps/web/src/pages/MiPlan.tsx`
- `apps/web/src/pages/ModulosAdicionales.tsx`
- `apps/web/src/pages/Register.tsx`
- `apps/web/src/pages/RegistroPostPago.tsx`
- `apps/web/src/pages/UpgradePlan.tsx`
- `docs/COM-002-COMMERCIAL-CATALOG.md`
- `packages/db/scripts/export-commercial-catalog.ts`
- `packages/db/scripts/generate-commercial-assets.ts`
- `packages/db/src/commercial-catalog.ts`
- `packages/db/src/migrate.ts`
- `packages/db/src/schema/nomina.ts`
- `packages/db/src/schema/plans.ts`
- `packages/db/src/seed/commercial-plans.ts`
- `packages/db/src/seed/index.ts`
- `packages/db/src/seed/plans.ts`
- `packages/db/src/seed/prod.ts`
- `packages/shared/src/commercial-catalog.ts`
- `packages/shared/src/commercial-economics.ts`
- `packages/shared/src/index.ts`
- `packages/shared/src/plan-features.ts`
- `pnpm-lock.yaml`

El bundle completo se verifica con `git bundle verify`, clonación independiente y `git fsck --full`; SHA y coincidencia de archivos versionados se registran después del commit. Restauración local: `git clone com-002.bundle doravia-com002`; verificar `git -C doravia-com002 rev-parse HEAD` y `git -C doravia-com002 fsck --full`. Los siete bundles previos permanecen en sus rutas y con las mismas huellas.

**Recomendación final: GO técnico local del catálogo preparado; NO-GO comercial y de producción.** Antes del lanzamiento del 24/12/2026 deben cerrarse los bloqueos técnicos/fiscales y aprobarse costos/condiciones; este resultado no permite convertir campos pendientes en ilimitados ni quitar guards para activar ventas.
