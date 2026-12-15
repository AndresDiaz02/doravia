# QA-002 · Compras, proveedores y valoración

Continuación local de `16d7ad5be77f693f76ef4314f8787712a915b4b4`. El [dictamen anterior](QA-002-DICTAMEN.md) conserva la línea base. **NO-GO de lanzamiento. INT-002 sigue abierto y aplazado. Producción no autorizada.** Gasto externo de 0 COP.

## Dictamen de los cuatro recorridos

| Área | Resultado local | Límite |
|---|---|---|
| Registro comercial | GO para consultar el plan, cambiar modalidad y activar la prueba sintética en pantalla. NO-GO para contratar el SKU. | El ensayo usa un plan aislado independiente. La selección no activa Semilla ni inicia un cobro. |
| Compras e inventario | GO para apertura cero, dos documentos del mismo proveedor, promedio móvil y salida POS. | La apertura con saldo positivo se probó por integración con asiento y kardex. Falta revisión profesional del corte real. |
| Cuentas por pagar de mercancía | GO para recepción, abonos, reversión, liquidación y conciliación. | Sin asignación automática de deudas históricas. Extracto ficticio. |
| Contabilidad y valoración | GO técnico para la política candidata en el caso probado. NO-GO definitivo. | Validación profesional, revisión del fundador y pruebas externas pendientes. |

## Integridad y límites

- Cada recepción identifica la empresa de la sesión, el proveedor activo y el documento. El auxiliar reutiliza el único asiento de recepción. Las rutas anteriores de entrada sin documento rechazan el movimiento con política de valoración. Una lectura automática de factura no sustituye la identificación del proveedor.
- El saldo es el importe original menos los movimientos firmados. El abono bloquea la obligación y controla el saldo disponible. La reversión conserva original, motivo, fecha, usuario y contraasiento. Se rechazan doble reversión, pago conciliado que se pretende revertir, exceso de saldo y referencias ajenas. Los reintentos con la misma intención conservan el resultado.
- El promedio se calcula por empresa, producto y bodega. Cantidades con cuatro decimales, costo unitario con seis y registros monetarios en centavos. El balance de prueba suma centavos y muestra costo y gasto, antes omitidos al agrupar las cuentas.
- Para una apertura positiva se exige evidencia, confirmación, coincidencia con el kardex y un asiento manual íntegro de la empresa, vigente y por el valor correspondiente. El asiento vinculado queda protegido de la reversión genérica. La conformidad del usuario en pantalla no equivale a autorización profesional.
- Pendientes profesionales para casos reales incluyen cuentas y contrapartidas, corte y diferencias históricas, IVA, retenciones, fletes, descuentos, anticipos, devoluciones, redondeos y cierre anual. No se imputaron saldos históricos a terceros sin soporte.

## COM-004 · Inconsistencias y aprobaciones pendientes

Fuente [COM-004](COM-004-COMMERCIAL-LAUNCH.md), revisión `com004-2026-12-12-v1`.

- La consulta de un precio candidato lo mostraba como autorizado. Se corrigió la etiqueta y se descartaron respuestas tardías de otra selección. El endpoint sin versión mantiene el contrato histórico y no debe tomarse como oferta de lanzamiento.
- La ruta histórica de comisión bruta y la propuesta neta no son equivalentes. Falta ratificar la liquidación definitiva, proporcionalidad anual y tratamiento de devoluciones antes de devengar.
- Validar costos e impuestos, margen resultante, planes, paquetes, complementos y canales habilitables. Confirmar el fondo fiscal compartido por empresa y NIT, el techo global y subsidio de Nova, los créditos y costos de IA, ajustes y elegibilidad en nómina y las condiciones contractuales del mandato Plemsi.
- Aprobar la fecha efectiva de cambios y cancelaciones, prorrateos, devoluciones y créditos, y el inicio, permisos y exportaciones del periodo de lectura tras vencimiento. No se modificaron precios, contratos ni condiciones históricas.

## Cómo repetir la validación aislada

1. Preparar PostgreSQL 16.16 desechable en loopback, sin rutas IPv4/IPv6 externas ni credenciales reales. Aplicar las migraciones del repositorio solo a una base vacía `doravia_test_*`. Arrancar la API en 127.0.0.1 puerto 8997, con `NODE_ENV=test`, `FIN002_ALLOW_SYNTHETIC_POLICY=true`, cron desactivado y orígenes locales 8987 y 8988.
2. Compilar web y POS con `pnpm --filter @workspace/web build --mode qa002 --outDir dist-qa002` y el equivalente para `@workspace/pos`. Usar `VITE_API_URL=http://127.0.0.1:8997`, `VITE_ERP_URL=http://127.0.0.1:8987` y `VITE_POS_URL=http://127.0.0.1:8988`. El formulario de activación simulado solo se muestra en el build de QA sobre los orígenes locales previstos.
3. Con la API lista, en el mismo aislamiento y con la misma base de prueba, ejecutar `NODE_ENV=test node scripts/qa002/company.mjs`. El script requiere Chromium y únicamente la interfaz de red de loopback. Descartar la base después de cada ejecución.
4. La preparación de `fixture.mjs` configura planes ficticios y, al crear la empresa, habilita las cuentas de prueba, política candidata, suscripción POS y caja. No equivale a aprovisionamiento comercial. Chromium simula conectividad POS con `navigator.onLine`. Las operaciones empresariales se realizan en pantalla. El guion lee respuestas y consulta la base para las comprobaciones, sin emitir peticiones directas para crear transacciones.
5. Ejecutar por separado las pruebas de integración PostgreSQL, unitarias, contratos y el navegador de INT-002 en su perfil sintético local. La prueba responsive utiliza otras empresas y provoca fallos locales de red controlados en onboarding y nómina para verificar recuperación.

## Evidencia de una empresa en Chromium

| Paso | Resultado local |
|---|---|
| Registro y onboarding | Consulta del catálogo, selección de modalidad, activación trial sintética, inicio de sesión, configuración, producto y bodega. |
| Proveedor y gasto | Servicio por 25.000 COP aprobado y pagado por banco. Una sola fila de gasto al terminar las dos compras. |
| Inventario | Apertura sin existencias. FC-01 por 6 unidades a 400 COP y FC-02 por 4 a 150 COP. Total 3.000 COP por 10 unidades. Costo medio de 300 COP. |
| Auxiliar | Abono de 900,01 COP y reversión motivada. FC-01 saldada con 1.000,01 y 1.399,99 COP. FC-02 saldada con 600 COP. El detalle del proveedor mostró los 3.000 COP pendientes antes del pago. |
| Ventas y cartera | Cliente y cotización en ERP, venta en efectivo por 500 COP, segunda venta a crédito por 500 COP y recaudo por transferencia. Cierre de turno con 500 COP declarados. Se corrigió la reapertura de una ficha cerrada al terminar la actualización del abono. |
| Banco y mayor | Siete coincidencias de extracto y cierre. Movimiento neto bancario de −27.500 COP. Saldos cero en 1305 y 2205. Caja 500 COP, inventario 2.400 COP por 8 unidades, ingresos 1.000 COP, costo 600 COP y gasto 25.000 COP. Subtotales y cuadratura comprobados en pantalla. |
| Facturación electrónica y Doravia AI | Se abrieron ambos paneles. No hubo emisión fiscal ni generación externa. La consulta al conocimiento de IA devolvió 409 en la empresa sin política habilitada. El tratamiento de documentos y solicitudes simulados se cubre por integración. |
| Nómina | La empresa carece de suscripción de nómina. Se retiraron acciones de cálculo de la vista sin acceso. El acceso habilitado y la recuperación ante interrupción se ensayan con otra empresa sintética. |

Las validaciones de DIAN, Plemsi, banca, recaudación comercial, nómina electrónica y proveedores de IA requieren las habilitaciones y el entorno externo correspondientes. Ninguna es GO externo.

## Regresión final · 15 de diciembre de 2026

Pasaron 2.145 pruebas locales en total. Se cuentan 1.253 unitarias, 871 de integración PostgreSQL y 21 contratos. Aparte pasaron 96 verificaciones de navegador en 1280, 820 y 390 píxeles, el recorrido de una empresa y la verificación de tipos de API, web y POS. El navegador de pruebas amplió la espera de arranque local tras agotarse el tiempo en frío. Se conservaron las validaciones de disponibilidad y las restricciones de red.

No hubo push, despliegue, migración remota, consumo de API paga ni modificación de producción.
