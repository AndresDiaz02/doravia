# COM-004 — Consolidación comercial y preparación de lanzamiento

> Actualización del fundador. Consultar la [decisión condicionada v2](COM-004-DECISION.md) para los precios y las reglas de lanzamiento. Este informe conserva la revisión histórica v1.

Fecha: 12 de diciembre de 2026. Repositorio AndresDiaz02/doravia. Base verificada `f734d604272668d6af017a8a4cbcb64cc7cb4e48`; rama local `feat/com-004-commercial-launch`. SHA final y hashes en DELIVERY.json externo para evitar autorreferencia. Sin push, despliegues, migraciones remotas, cobros, emisiones ni IA facturable.

## Resumen ejecutivo

Se añadió la revisión candidata `com004-2026-12-12-v1` a la fuente comercial existente: 16 planes y cuatro paquetes, nuevos precios objetivo, complementos condicionados, cotizaciones inmutables del servidor, motor económico decimal y bolsa fiscal compartida entre productos de una empresa. Los contratos existentes siguen usando su versión, precios y snapshots; no hay activación comercial nueva.

El fundador puede comparar escenarios y preparar cotizaciones desde las interfaces existentes. Se conserva PAY002/SUB001/FIN001-002/FE001-003/AI001-003/NOM001-004. Plemsi continúa bloqueado por documentación oficial inaccesible y falta de sandbox autorizado. No se hizo nueva integración externa.

**GO técnico local. GO de consistencia de los precios candidatos y sus interfaces, condicionado a políticas pendientes. NO-GO rentabilidad verificada, contratación real, fiscal y producción.** Aprobar pruebas locales no verifica tarifas, mandato ni habilitación DIAN.

## Arquitectura y reutilización

`Catálogo COM002 inmutable → revisión COM004 derivada/versionada → selectores por versión → API/cotización snapshot → Landing/ERP/POS/fundador`.

`FE001 documento + identidad → quotaAccount → cuenta existente COM002 ancla por tenant/periodo → usage/eventos por tipo original → outbox/confirmación/reconciliación existentes`.

`SUB001/PAY002 → contratos históricos sin cambio`; el candidato no es adquirible ni con liberación global histórica habilitada. Una cotización COM004 no constituye intención Bold ni cambia derechos. Las acciones y fechas son propuestas revisables; el ejecutor de cambios económicos condicionados permanece bloqueado.

El bootstrap OPS002 incluye el catálogo COM002 en su checksum. Se conservó exactamente su archivo; la extensión nueva evita reescribir checksums históricos. El endpoint sin versión sigue resolviendo COM002 por compatibilidad. Las interfaces actuales pasan la nueva versión expresamente. El asset histórico queda archivado/cargado por compatibilidad y el render selecciona la revisión nueva; no se mantiene una lista independiente de precios editables.

Estados estructurales preparados: borrador, candidato, aprobado, activo y retirado mediante eventos inmutables; aprobación/activación no se expone como endpoint operativo. La revisión actual es candidata, effective_from2026-12-12, approved_atNULL, activefalse. Guardas requieren evidencia para estados superiores; esto no sustituye un proceso de aprobación humana futuro.

## Auditoría de capacidades

| capacidad | referencia_heredada | existia | accion | referencia_actual |
|---|---|---|---|---|
| Catálogo y precios | packages/shared/src/commercial-catalog.ts:1 | COM002 inmutable, 16 planes y 4 paquetes | Extensión COM004 derivada y selectores versionados; no se alteran planes DB | packages/shared/src/commercial-launch-catalog.ts:1 |
| Contratos y snapshots | apps/api/src/services/commercial-catalog.service.ts:1 | Precio y snapshot del servidor; liberación comercial restringida | Versión candidata bloqueada aunque se habilitara la liberación heredada | apps/api/src/services/commercial-catalog.service.ts:1 |
| Cotizaciones | apps/api/src/routes/commercial-catalog.ts:1 | Cotización pública histórica sin compra | Snapshot inmutable, actor, intención persistente, hash; rechazo de importes del cliente | apps/api/src/services/commercial-launch.service.ts:1 |
| Paquetes | packages/shared/src/commercial-catalog.ts:1 | Activación transaccional e independiente PAY002/SUB001, histórico congelado | Precios objetivo y distribución candidata proporcional exacta; sin activación real | packages/shared/src/commercial-launch.ts:1 |
| Prueba, gracia, renovación | apps/api/src/services/product-subscription.service.ts:1 | SUB001: 7 días y 3 días, renovación sin pérdida, idempotencia | Se conserva; candidato COM004 no altera vigencias | packages/shared/src/commercial-launch-catalog.ts:1 |
| Cambios y cancelación | apps/api/src/services/commercial-monetization.service.ts:1 | COM003 registra solicitudes sin cobro ni modificación automática | Cotización de acción/fecha candidata, sin prorrateo inventado | apps/web/src/components/LaunchQuotePanel.tsx:1 |
| Complementos | packages/shared/src/commercial-catalog.ts:1 | Adiciones sin autorización comercial bloqueadas | 10 candidatos, precios objetivo aprobados condicionalmente, tipos y validación de compatibilidad | packages/shared/src/commercial-launch-catalog.ts:1 |
| Cupones y descuentos | packages/shared/src/commercial-monetization.ts:1 | No hay un programa de cupones productivo autorizado | Descuentos y devoluciones solo escenarios deterministas; no se crea código de cupón o campaña | packages/shared/src/commercial-launch.ts:1 |
| Bolsa fiscal | apps/api/src/services/fiscal/quota.ts:1 | Ledger COM002 por tipo/periodo y outbox FE001 | Enrutamiento al mismo saldo por tenant, identidad NIT y productos; siete recursos conservados | apps/api/src/services/fiscal/shared-pool.ts:1 |
| Cupos y costos fiscales | apps/api/src/services/fiscal/quota.ts:1 | Reservas concurrentes, ambiguos retenidos | 12 referencias Plemsi2026, techos parciales70/80; cupos nuevos no aprobados | packages/shared/src/commercial-launch.ts:1 |
| Nómina | apps/api/src/services/payroll/electronic.ts:1 | NOM004 y FE002 preservados, aceptación externa bloqueada | Financiar originales empleados×12, ajustes no gratuitos; no cambiar cálculo salarial | packages/shared/src/commercial-launch.ts:1 |
| IA | apps/api/src/services/ai/gateway.ts:1 | Gateway, presupuestos y ledger heredados | Candidatos de proveedores y créditos NULL; no integración o llamada externa nueva | packages/shared/src/commercial-launch-catalog.ts:1 |
| Usuarios, bodegas, cajas | apps/api/src/guards/plan-limits.ts:1 | Límites SUB001 efectivos según recurso, NULL histórico no garantía comercial | Una licencia contador exenta por empresa; las restantes consumen cupo normal; doble guarda SQL/API | packages/db/src/migrations/commercial-launch.ts:1 |
| Pagos Bold | apps/api/src/services/bold-payment-integrity.service.ts:1 | PAY002 verifica confirmación, importe y aplica efectos una sola vez | Se conserva y sigue bloqueado staging; no se inventa contrato webhook | apps/api/src/services/commercial-catalog.service.ts:1 |
| Comisiones | apps/api/src/services/commercial-monetization.service.ts:1 | COM003 revisión sintética neta e idempotente; ruta PAY002 histórica bruta existe | 15% seis meses solo escenario no definitivo; no migrar comisiones históricas ni activar beneficio | packages/shared/src/commercial-launch.ts:1 |
| Rentabilidad | packages/shared/src/commercial-monetization.ts:1 | COM003 escenarios parciales y datos faltantes | Motor decimal neto, IVA, costos NULL, originales, cuota, comisión, escenarios y contratación laboral no automática | packages/shared/src/commercial-launch.ts:1 |
| Panel fundador | apps/web/src/pages/FundadorAdmin.tsx:1 | Métricas COM003 observadas, procedencia mixta; no ingresos certificados | Nuevo simulador COM004; anterior etiquetado histórico; diferencias caja/MRR/resultado explícitas | apps/web/src/components/CommercialLaunchPanel.tsx:1 |
| Landing/ERP/POS | apps/landing/assets/commercial-view.js:1 | Catálogo histórico y vistas existentes | Nueva versión compartida en interfaces; ahorro anual y bloqueos; asset histórico retenido para compatibilidad | apps/landing/assets/commercial-launch.js:1 |
| Retención y acceso vencido | apps/api/src/services/product-subscription.service.ts:1 | Suspensión, recuperación y conservación heredadas | 30 días lectura/exportación preparados deshabilitados; falta ancla contractual y alcance autorizado | packages/shared/src/commercial-launch-catalog.ts:1 |
| Migraciones | packages/db/src/migrations/runner.ts:1 | OPS002 identidad/checksum/bloqueo concurrente | Migración aditiva0010, nuevas tablas inmutables y guardas; checksum histórico intacto | packages/db/src/migrations/commercial-launch.ts:1 |

## Precios y derechos

COP; anualidad diez mensualidades por doce meses (ahorro16,6667% respecto a doce mensualidades, sin financiación). Ver PRECIOS-HISTORICOS-CANDIDATOS.csv/JSON y FUNCIONALIDADES-LIMITES.csv/JSON con cada flag y límite. Se conservan SKU y niveles contables1–4. NULL no es oferta ilimitada. Paquetes conservan composición SUB001 y distribución candidata proporcional por mayores residuos, suma exacta a centavos, sin reconocimiento contable nuevo.

| sku | producto | plan | mensual | anual |
|---|---|---|---|---|
| origen | Doravia Nova | Gratis | 0 | 0 |
| origen_24 | Doravia Nova | Inicial | 12900 | 129000 |
| origen_60 | Doravia Nova | Esencial | 19900 | 199000 |
| origen_120 | Doravia Nova | Plus | 34900 | 349000 |
| origen_300 | Doravia Nova | Pro | 54900 | 549000 |
| semilla | Doravia Órbita | Esencial | 69900 | 699000 |
| raiz | Doravia Órbita | Plus | 99900 | 999000 |
| brote | Doravia Órbita | Pro | 139900 | 1399000 |
| cosecha | Doravia Órbita | Empresarial | 179900 | 1799000 |
| punto | Doravia Satélite | Esencial | 29900 | 299000 |
| punto_plus | Doravia Satélite | Plus | 59900 | 599000 |
| nomina_semilla | Doravia Nómina | Inicial | 14900 | 149000 |
| nomina_raiz | Doravia Nómina | Esencial | 24900 | 249000 |
| nomina_brote | Doravia Nómina | Plus | 44900 | 449000 |
| nomina_plus | Doravia Nómina | Pro | 79900 | 799000 |
| nomina_pro | Doravia Nómina | Empresarial | 129900 | 1299000 |
| comercio | Paquete | Comercio | 84900 | 849000 |
| business | Paquete | Business | 139900 | 1399000 |
| business_nomina | Paquete | Business Nómina | 159900 | 1599000 |
| doravia_360 | Paquete | Doravia 360 | 229900 | 2299000 |

## Economía y fórmulas

Todos los cálculos son hipótesis, incluso cuando el usuario completa todos los campos. El retorno `commercial_approval` es siempre false. Precisión decimal en centavos BigInt, redondeo de mitades hacia arriba en divisiones monetarias y pisos conservadores en presupuestos/cupos. No se usa Number para acumular dinero.

Ingreso neto = cobro ajustado /1,19 si IVA incluido; con IVA adicional el precio objetivo es neto y el cobro incluye impuesto; escenario sin impuesto no es aprobación de exención. Impuesto desconocido devuelve ingreso/margen NULL. Descuentos y devoluciones disminuyen base neta; la comisión de pasarela se conserva sobre el cobro original después del descuento (no se presume devolución de comisión).

Pasarela hipotética = (2,99%×cobro original +900)×1,19, salvo precio cero sin transacción. Variables parciales = pasarela +2000×meses + costos adicionales explícitos + documentos×246. IA, soporte y almacenamiento sin valor permanecen desconocidos. Los2000 son una hipótesis agregada inicial; evitar doble conteo al completar el desglose. Otros costos por tipo documental, impuestos, reservas y términos reales requieren aprobación.

Margen contribución = (ingreso neto − variables atribuibles)/ingreso neto. Se distingue techo parcial, estimación completa hipotética, comisión temporal y criterio ordinario. Margen bruto contable y beneficio operativo real permanecen NULL. La reserva candidata10% se aplica al excedente de cupos después de financiar originales de nómina; no es política aprobada.

Presupuesto fiscal70 = neto×30% − pasarela − otros variables − IA/soporte/almacenamiento suministrados − comisión de escenario. Máximo matemático parcial = piso(presupuesto/unitario), nunca menos de cero. Se expone también techo80% con20% de presupuesto. Los costos obligatorios desconocidos impiden convertir ese techo en cupo sostenible/recomendado/aprobado. Nómina original = empleados×meses; un escenario no puede presupuestar menos originales que la capacidad contractual. Ajustes cuestan adicional sujeto al proveedor, no gratis.

Ejemplo independiente: Órbita Esencial69900 sin impuesto en escenario, costos adicionales explícitos0, Bold3558,11 y variables2000; presupuesto70=15411,89; máximo62 documentos a246; techo80=34. Reserva10% permite candidato55 al70, nunca cupo aprobado. Con IVA incluido cambia el ingreso neto y el resultado. Las pruebas comparan aritmética y no validan rentabilidad real.

La columna «margen bajo consumo máximo» permanece NULL donde faltan costos y cupo aprobado; no se inventa un margen verificado seleccionando el máximo algebraico. La matriz incluye 40 filas mensuales/anuales, costos pendientes, originales, máximo70/80 y ajuste.

### Únicos incumplimientos demostrados bajo la hipótesis inicial

IVA incluido19%, sin comisión, documentos mínimos originales de nómina y cero documentos no salariales, IA/soporte/almacenamiento todavía desconocidos. Son techos parciales: si ya son inferiores70%, añadir costos no los mejora. Revisión de costo, cupo, subsidio o precio requerida; ningún aumento automático.

- origen / mensual: None% (NULL en gratuito).
- origen / anual: None% (NULL en gratuito).
- origen_24 / mensual: 67.43% (NULL en gratuito).
- nomina_semilla / mensual: 65.34% (NULL en gratuito).
- nomina_semilla / anual: 68.66% (NULL en gratuito).
- nomina_raiz / mensual: 69.33% (NULL en gratuito).
- nomina_raiz / anual: 69.67% (NULL en gratuito).
- nomina_brote / anual: 69.56% (NULL en gratuito).
- nomina_pro / anual: 66.42% (NULL en gratuito).

En los demás planes no se demuestra incumplimiento con estos datos; tampoco se aprueba su rentabilidad. El gratuito tiene costo positivo con ingreso0: exige subsidio y límite global aprobado, no puede autofinanciar documentos. La comisión candidata puede deteriorar otros planes temporalmente; evaluar por separado sin cambiar el criterio ordinario.

### Plemsi, compras y flujo

CUPOS-POR-TARIFA.json reevalúa 12 tarifas históricas2026 por los15 planes de pago (anuales), sin afirmar precio2027 ni costo uniforme para los tipos. La compra mínima histórica1000×246=246000COP inmoviliza caja; vencimientos, impuestos, sobrantes y costos por tipo desconocidos. Ninguna compra realizada. No equiparar costo consumido con desembolso de bolsa completa.

PROYECCIONES.json contempla IVA incluido/adicional/sin/desconocido, mensual/anual y comisión sí/no; cada escenario10/25/50/75/100/200 empresas. El API admite costo laboral2900000, reserva8700000, infraestructura300000 y publicidadeditable. MRR anual normalizado = neto anual/12; ARR=MRR×12 según servicio recurrente, no cobro anual de un solo mes. Caja bruta inicial se separa del impuesto reservado; la caja parcial después de obligaciones aparta variables del contrato, gastos fijos por todos sus meses y reserva laboral. No equivale a saldo bancario ni pronóstico certificado. Ingreso reconocido requiere política/evidencia y permanece NULL.

Punto de equilibrio sólo se entrega si existen costos completos y contribución positiva. Los escenarios pueden combinarse externamente sumando MRR/contribución de cohortes mensuales/anuales; no se asigna automáticamente una mezcla de clientes. 50 clientes no garantiza MRR>5000000 ni sostenibilidad laboral; las proyecciones exigen >, no ≥, y no aprueban contratación por ese umbral.

## Bolsa compartida e integridad

Una ancla del ledger comercial existente por tenant/periodo soporta siete tipos históricos. Los seis registros tipados auxiliares tienen límite0 y se resuelven al mismo saldo; no son siete bolsas. El binding fija hash del NIT, productos autorizados y términos. No se comparte por propietario/contador ni entre tenants con el mismo NIT. Reservas bloquean la cuenta con transacción; identidad/usage/eventos conservan tipo y producto. Confirmación repetida no consume de nuevo. Rechazo mantiene consumo según política heredada; resultado ambiguo no libera. Caducidad impide nuevas reservas pero no bloquea reconciliación de antiguas.

Instalador compartido sólo sintético, periodo prefijoCOM004-SYNTHETIC, evidencia explícita y cuentas nuevas; no endpoint de concesión, migración automática de saldos o recarga. Cambios de plan/paquete no duplican cuentas. Renovación significa periodo nuevo explícito, sin arrastre/transferencia automática. Recargas, costos por rechazo, vencimiento contractual y reasignación de reservas exigen política aprobada. `/api/catalog/launch/pool` devuelve saldo unificado y trazas bajo permiso admin/contador autorizado. Las vistas fiscales históricas por tipo no se convierten en autorización comercial de la nueva bolsa.

## Contadores y límites

Una plaza contador exenta por empresa: contador adicional consume licencia ordinaria; miembros externos y usuarios de la empresa se deduplican. La función SQL aplica la regla en inserción/rol/reactivación, con lock compartido con SUB001. Decrementos no eliminan personas. Un contador sin producto vigente no obtiene funciones por disponer de plaza. La gestión de membresía conserva compatibilidad usando plan de empresa para contar licencias aun si expiró el producto; autorización funcional sigue revalidando suscripción y permisos.

No se da acceso automático a otra empresa ni se implementa portal multiempresa. Soporte especializado es objetivo comercial sujeto a capacidad/costo. La revisión de comisión COM003 continúa sintética. La antigua escritura PAY002 bruta histórica sigue existiendo: no se modifica retroactivamente y no debe habilitarse para comercializar la nueva política. La contratación candidata está bloqueada; la corrección/habilitación definitiva de comisiones requiere decisión y regresión específica antes de producción.

## Políticas y pendientes

| tema | decision | estado |
|---|---|---|
| Precios | Objetivos COM004; anual diez mensualidades por doce meses | Candidatos condicionados, ninguna contratación activa |
| Margen | 80% objetivo/70% mínimo | Aprobado como criterio, costos pendientes |
| Cupo fiscal | Compartir entre productos mismo tenant/NIT; sin ilimitado | Implementado para periodos nuevos explícitos sintéticos, aprobación comercial pendiente |
| Contador | Un usuario exento por empresa; no acceso a otras empresas | Implementado SQL/API |
| Comisión | 15% seis meses; sin reinicio; base neta y anual proporcional | Confirmación definitiva pendiente; sin nuevo devengo real |
| Prueba/gracia | 7 días sin tarjeta; 3 días | Infraestructura conservada |
| Anualidad | Diez pagos-equivalentes mensuales por doce meses, sin financiación propia | Candidato conservado, no cobro |
| Cancelación/prorrateo | Sin permanencia objetivo; fecha, prorrateo, devoluciones y créditos contractuales por aprobar | Solicitud/cotización revisable, no efecto automático |
| Lectura tras vencimiento | 30 días; inicio exacto, exportaciones y permisos por aprobar | Configuración preparada deshabilitada; no borrar datos |
| Nova gratis | Hasta diez documentos anuales; límite global desconocido | Altas nuevas bloqueadas; requiere presupuesto/subsidio |
| Complementos | Recurrentes/consumibles/servicios diferenciados | Candidatos no comprables; costos pendientes |
| Nómina | Mantener empleados; empleados×12 originales anuales | Financiación documental evaluada; ajustes/política de empleado elegible pendientes |
| IA | Incluida con límites; proveedores candidatos para AI004 | Costos/créditos definitivos desconocidos; no consumo externo |
| Mandato Plemsi | Principal seleccionado; mandato preferente sujeto a contrato | No incluir certificado individual inexistente; FE003 externo bloqueado |
| Costos e impuestos | No convertir desconocido a cero; impuesto incluido/adicional/sin/desconocido | Escenarios editables, no dictamen tributario |
| Históricos | Versiones, precios, límites y snapshots existentes intactos | Restauración sintética comprobada |

## Seguridad, migración y compatibilidad

Nueva migración `com004/0010-commercial-launch`, aditiva registrada OPS002. Crea com004_catalog_events, com004_quotes y com004_pool_bindings, secuencia de eventos, triggers inmutables, función de conteo de plazas y guardas de licencias. Inserta únicamente revisión candidata y evento candidato en tablas comerciales; no actualiza precios DB históricos, suscripciones, saldos financieros o documentos antiguos. Los checksums anteriores quedan intactos. La nueva migración debe quedar congelada tras entrega.

Cotización exige admin actual, tenant desde sesión, versión exacta, campos permitidos, clave persistente y hash. Reintento con mismo contenido devuelve misma operación; otro contenido se rechaza. Autorización se revalida antes de devolver resultado idempotente. Cotizaciones no aceptan importes externos. Complementos incompatibles se rechazan y ninguno concede derechos. No se habilita financiación, IA, pagos, documentos reales ni alta gratuita.

Restauraciones y navegador usan exclusivamente PostgreSQL16.16 loopback, bases distintas y datos sintéticos. Binding/claves del fixture permanecen fuera de Git/evidencias/ZIP. SHM contiene sólo runtime y material regenerable sintético; informes/logs/bundles originales persisten en workspace. No se afirma aislamiento remoto verificado ni CI remoto. Preservados27bundles SHA256; no se incluye físicamente su contenido en el ZIP nuevo. El ZIP original COM002 no se declara recuperado.

## Validación real

- Node22.23.5, pnpm11.13.1, PostgreSQL16.16; instalación congelada offline, lockfile sin cambios.
- Unitarias1185 + PostgreSQL855 + contratosNode21 = **2061 pruebas**, frente a2010 heredadas; 51nuevas (36unitarias,15PostgreSQL). Reejecución enfocada15 no se suma de nuevo.
- Typechecks API/ERP/POS/migrador, buildAPI (typecheck oficial), builds ERP/POS reales y landing8páginas.
- Migraciones desde base sintética vacía, repetidas dos veces y restauraciones:158tablas históricas comparadas proyectando sólo adiciones esperadas;167tablas actuales con datos/esquema iguales tras dump/restore/migración. Fixture histórico no representa todos los casos posibles de datos reales.
- Navegador Chromium real, API local sin interceptar,45comprobaciones, anchos1280/820/390, ERP/POS, cotización sin compra, fundador y landing; screenshots adjuntas. No equivale a auditoría WCAG completa o validación semántica de IA.
- Nuevas pruebas: precios, anualidad, costos desconocidos, impuestos, nómina, techos de cupo, escenarios, reparto de paquetes, inmovilidad histórica, manipulación/replay/revocación, bolsa concurrente, rechazo/ambigüedad y plazas contador. Heredadas cubren PAY/SUB/FIN/FE/AI/NOM; no se atribuyen a COM004.

Los fallos iniciales quedan en logs: edición inicial del catálogo congelado detectada porchecksum (se restauró y se usó extensión), error sintáctico CASE de migración corregido, fixture que asumía sólo dos revisiones corregido sin tocar pruebas antiguas, guarda de contador confundía vigencia de producto con gestión de plaza (se separó), comparación histórica omitía nueva secuencia (se clasificó explícitamente), invocación enfocada con configuración unitaria no encontró integración (se repitió con configcorrecta). No se ocultan ni cuentan como aprobación. Ver TEST-RESULTS.json y logs finales.

## Entrega y recuperación

DELIVERY.json registra SHA final, hashes, verificación de bundles, clon independiente y fsck. ZIP incremental contiene sólo bundle completo actual, evidencias nuevas, informes y manifiesto histórico; excluye claves, dumps y bundles antiguos. PAYLOAD-SHA256.json verifica cada componente; SHA256 externo verifica el ZIP; CRC y lectura de manifiesto verificados. Restauración: verificar SHA256ZIP, CRC, manifiesto; extraer en directorio nuevo, `git clone -b feat/com-004-commercial-launch com-004.bundle doravia`, comparar HEADDELIVERY, `git fsck --full`; ejecutar Node22/pnpm11.13.1 congelado en entorno sintético. No ejecutar migraciones en bases remotas sin autorización. Referencias históricas conservadas con hashes y archivo privado Drive previo; no se declara respaldada externamente esta entrega nueva.

## Acciones concretas del fundador y dictamen

1. Confirmar tarifas Plemsi2027 por tipo, mandato, vencimiento de bolsas, rechazos/ajustes y condiciones de sandbox; mantener FE003externo bloqueado.
2. Verificar tarifaBold efectiva y webhook, IVA/precios/impuestos con especialista y costos reales IA en AI004, soporte/almacenamiento/infraestructura atribuible.
3. Completar escenarios; revisar exclusivamente planes cuyo techo demuestra incumplimiento; aprobar cupo recomendado y política de reservas, sin elevar precios automáticamente.
4. Aprobar comisión, prorrateo, cancelación/devoluciones, lectura30días/ancla, límites gratuitos y medición comercial de empleados/ajustes.
5. Validar staging integral y contratos antes de activación. No se reabre INT002 ni se publica nada aquí.

| Dictamen | Resultado | Límite |
|---|---|---|
| Técnico local | GO | Implementación y validación sintética local |
| Consistencia comercial | GO condicionado | Catálogo candidato coherente; condiciones no activadas |
| Rentabilidad verificada | NO-GO | Tarifas/costos/impuestos desconocidos; techos parciales no certifican |
| Contratación real | NO-GO | Candidatos bloqueados, Bold y políticas por validar |
| Fiscal | NO-GO | Plemsi externo/sandbox/mandato/habilitación pendientes |
| Producción | NO-GO | Staging integral y autorizaciones pendientes |

## Archivos modificados

- `INFORME-COM-004.md`
- `apps/api/src/__tests__/com004-launch.integration.test.ts`
- `apps/api/src/__tests__/com004-launch.test.ts`
- `apps/api/src/services/commercial-launch.service.ts`
- `apps/api/src/services/fiscal/shared-pool.ts`
- `apps/landing/assets/commercial-launch.js`
- `apps/web/src/components/CommercialLaunchPanel.tsx`
- `apps/web/src/components/LaunchQuotePanel.tsx`
- `docs/COM-004-COMMERCIAL-LAUNCH.md`
- `packages/db/src/migrations/commercial-launch.ts`
- `packages/shared/src/commercial-launch-catalog.ts`
- `packages/shared/src/commercial-launch.ts`
- `scripts/com004/browser.mjs`
- `scripts/com004/build-staging.mjs`
- `scripts/com004/current-restore.mjs`
- `scripts/com004/generate.ts`
- `scripts/com004/history-proof.mjs`
- `scripts/com004/provision-browser.mts`
- `scripts/com004/validate-landing.py`
- `apps/api/src/guards/plan-limits.ts`
- `apps/api/src/routes/commercial-catalog.ts`
- `apps/api/src/routes/usuarios.ts`
- `apps/api/src/services/commercial-catalog.service.ts`
- `apps/api/src/services/fiscal/prepare.ts`
- `apps/api/src/services/fiscal/quota.ts`
- `apps/landing/assets/commercial-view.js`
- `apps/landing/contadores.html`
- `apps/landing/erp.html`
- `apps/landing/index.html`
- `apps/landing/nomina.html`
- `apps/landing/origen.html`
- `apps/landing/punto.html`
- `apps/pos/src/pages/Register.tsx`
- `apps/web/src/components/CommercialCatalog.tsx`
- `apps/web/src/components/CommercialSimulator.tsx`
- `apps/web/src/pages/FundadorAdmin.tsx`
- `apps/web/src/pages/MiPlan.tsx`
- `docs/development/DELIVERY_PROTOCOL.md`
- `docs/development/DEVELOPMENT_PROTOCOL.md`
- `docs/development/QA_PROTOCOL.md`
- `docs/development/ROADMAP.md`
- `docs/development/SECURITY_PROTOCOL.md`
- `packages/db/src/migrations/runner.ts`
- `packages/shared/src/financial-intent.ts`
- `packages/shared/src/index.ts`
