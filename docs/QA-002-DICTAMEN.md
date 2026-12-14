# QA-002 · Dictamen de operación local

14 de diciembre de 2026 · Base `fdde1b144f91e9c029e652ac95a756a93ac13a14`

**NO-GO de lanzamiento. INT-002 aplazado y abierto. Producción no autorizada.** El gasto externo fue de 0 COP. Se mantuvieron los bloqueos de contratación, pagos reales, proveedores externos y emisión. El [informe anterior](QA-002-LOCAL.md) conserva la evidencia histórica.

## Alcance del dictamen

GO local significa que pasó el recorrido sintético indicado. NO-GO local indica un recorrido incompleto, aunque sus controles de bloqueo hayan funcionado. Todos los módulos siguen en **NO-GO externo**. No se usaron staging permanente, credenciales de proveedores, bancos ni servicios de pago.

| Módulo | Local | Evidencia y límite | Pendiente externo |
| --- | --- | --- | --- |
| Catálogo y registro | NO-GO | La ruta de registro recibió el plan Semilla por URL. Se cambió a mensual y se consultó el precio. La contratación permanece deshabilitada y el intento de prueba comercial devolvió 409. | Aprobar el catálogo y completar alta y cobro autorizados |
| Suscripciones | GO | Registro trial por API local con plan de prueba independiente del SKU bloqueado. Se verificó el estado trial. El acceso POS se preparó por separado. | Activación comercial de extremo a extremo y confirmación del proveedor |
| ERP, onboarding y ventas | GO | Inicio de sesión, contacto, primer producto, cliente y cotización desde Chromium. La resolución DIAN se dejó pendiente. | Sesiones, dominios, correo y dispositivos reales |
| Compras e inventario | NO-GO | Apertura y recepción valorizada por API local, consulta en ERP y descuento de existencias por POS. Falta vincular el lote al auxiliar del proveedor. | Política avalada, conteo, documentos, saldos de apertura y conciliación histórica |
| POS | GO | Apertura, venta, nueva venta y cierre con arqueo. El precio y el inventario coincidieron con ERP. | Validación en dispositivos reales y circuito fiscal |
| Cartera de clientes | GO | Regresión de fiados, abonos, concurrencia y saldos. Casos separados de la empresa de navegador. | Recaudo y conciliación reales |
| Gastos y pago al proveedor | GO | Alta de proveedor, gasto, aprobación, cuenta por pagar, pago por banco y desaparición del pendiente por interfaz. Solo pago íntegro de un gasto causado. | Confirmar el circuito bancario y los comprobantes |
| Cuentas por pagar de mercancía | NO-GO | La contrapartida del lote no produce una obligación por proveedor que se pueda liquidar en la interfaz. No se registró un gasto duplicado. | Aprobar el enlace de recepción, documento y obligación |
| Conciliación bancaria | GO | Extracto sintético por API, sugerencia, confirmación y cierre en pantalla. Se verificó el enlace al asiento del pago. | Extracto real y revisión independiente |
| Contabilidad y valoración | NO-GO | Asientos equilibrados en la prueba y saldos conciliados por operación. Siguen pendientes la aprobación de políticas y la cobertura del auxiliar de proveedores. | Aprobación de fundador y contador, apertura y cierre |
| Facturación electrónica | GO | Solo regresión de preparación, simulación y recuperación fiscal. | Habilitación y aceptación fiscal |
| Nómina | GO | Solo escenarios sintéticos de cálculo, corrección, pago y documentos electrónicos. | Validación laboral, bancaria y fiscal |
| Doravia AI | GO | Solo contratos, privacidad, límites y recuperación simulados. | Proveedores y presupuesto autorizados |
| Permisos y aislamiento | GO | Regresión de acceso, revocación, separación empresarial y operaciones financieras. La interfaz de gastos respeta el permiso contable. | Verificación de roles y aislamiento en staging |

La empresa del navegador no contrató un SKU real. La selección del catálogo no se convirtió en una activación de Semilla. Los casos de cartera, facturación, nómina y AI provienen de las suites independientes. No se acredita un ciclo íntegro exclusivamente por interfaz.

## Conciliación de la empresa de prueba

| Operación sintética | Verificación |
| --- | --- |
| Servicio por 25.000 COP, IVA cero | Débito 5195 y crédito 2205. El pago debitó 2205 y acreditó 1110. El saldo del proveedor por el servicio fue cero. La línea de bancos coincidió con el movimiento sintético de −25.000 COP. |
| Mercancía | Diez unidades a 300 COP. El débito inicial de inventario fue 3.000 COP. La contrapartida de 3.000 COP en 2205 quedó abierta. |
| Venta | Una unidad cotizada y vendida por 500 COP, IVA cero como dato sintético. Caja 1105 por 500 COP y crédito en ventas 4135 por 500 COP. |
| Cierre | Costo 6135 de 300 COP y saldo 1435 de 2.700 COP. Nueve unidades en el catálogo y en valoración. Suma de débitos menos créditos igual a cero. |

El saldo de bancos representa el movimiento de prueba sobre una apertura sintética de cero. No prueba disponibilidad de fondos. El saldo cero de la obligación de servicio no implica que la cuenta general 2205 esté a cero.

## Correcciones verificadas

- El saldo pendiente del proveedor se calcula en PostgreSQL sobre todos los gastos aprobados con proveedor, asiento y sin pago. La lista conserva su límite de 50 registros recientes. El total registrado incluye borradores y la interfaz lo indica.
- Se rechazó el cambio directo de borrador a pagado. El pago conserva su operación específica, con asiento y reintentos idempotentes. La prueba añade 51 borradores posteriores para comprobar que el pendiente anterior sigue visible.
- El alta de gastos explica que se guarda un borrador. Se retiraron estados que el servidor ignoraba. La pantalla identifica el registro por banco y oculta las acciones financieras sin permisos o sin una obligación apta para pago. No se ordena ninguna transferencia.
- El alta de prueba sin catálogo contable no pudo aprobar el gasto. La prueba prepara cuentas sintéticas de FIN-002. No se añadió una configuración contable automática ni se creó una política real.

## Decisiones que requieren aprobación

| Decisión | Qué debe quedar documentado antes de habilitar |
| --- | --- |
| Fundador y contador · valoración | Aceptar o modificar la propuesta de promedio ponderado móvil por empresa, producto y bodega, sin existencias negativas. Revisar cantidades a cuatro decimales, costo de adquisición a seis, valor en centavos, asignación proporcional y residuo al agotar. |
| Fundador y contador · apertura y cuentas | Aprobar cuentas y contrapartidas por empresa, fecha de corte, evidencia de conteo, conciliación de kardex y mayor, y tratamiento de diferencias históricas. Una apertura desconocida no equivale a cero. |
| Fundador y contador · compras | Definir cuándo nace la obligación por proveedor, cómo se enlazan pedido, lote y factura, y cómo se evita duplicar inventario o gasto. Resolver IVA, fletes, descuentos, retenciones, anticipos y pagos parciales. |
| Fundador y contador · devoluciones y cierre | Acordar la relación entre devolución física, devolución de dinero y nota fiscal. Aprobar ajustes, reapertura y cierre anual antes de habilitar operaciones definitivas. |
| Fundador · catálogo | Confirmar SKU habilitados, precios, impuestos, canales y condiciones de prueba y activación antes de levantar el bloqueo de registro. |

No se registraron aprobaciones. Referencias técnicas en [FIN-001](FIN-001-ACCOUNTING-INTEGRITY.md) y [FIN-002](FIN-002-ACCOUNTING-COMPLETION.md).

## Regresión y reproducción

Pasaron 1.253 unitarias, 870 integraciones PostgreSQL y 21 contratos Node, en total **2.144**. Los 93 controles de navegador y API se contabilizan aparte e incluyen cortes deliberados al finalizar el onboarding y consultar períodos de nómina. Pasaron los chequeos TypeScript de API, ERP y POS. Las pruebas usaron PostgreSQL 16.16 efímero y namespaces sin rutas externas.

El recorrido adicional está en `scripts/qa002/company.mjs`. Requiere una base migrada vacía `doravia_test_*` en 127.0.0.1, sin credenciales externas, una API local de prueba en 8997, y compilaciones de ERP y POS con las URLs loopback de `scripts/int002/build-staging.mjs`. En el namespace aislado, configurar `NODE_ENV=test`, `OPS_CRONS_ENABLED=false`, `FIN002_ALLOW_SYNTHETIC_POLICY=true` y orígenes locales 8987 y 8988. Ejecutar desde la raíz con `node scripts/qa002/company.mjs` y descartar el clúster al terminar. El indicador de conectividad de Chromium se simula únicamente para POS porque el sistema solo ofrece loopback. Las peticiones llegan al servidor local. La prueba no simula respuestas de venta o pago.
