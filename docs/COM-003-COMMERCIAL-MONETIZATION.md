# COM-003 — Monetización comercial local

## Resultado y alcance

GO técnico local condicionado al alcance implementado. NO-GO comercial y productivo. No se autorizan compras, complementos, financiación, cobros, desembolsos, cambios automáticos de plan ni cancelaciones definitivas. El número de pruebas no valida contratos comerciales o fiscales.

Base FE-002 `f1c3a773f7ac3541573dccde7ef3283823f4f374`. Rama `feat/com-003-commercial-monetization`. Se reutilizan COM002, PAY002, SUB001, AI001 y FE002: no se crea otro catálogo, motor de suscripciones o ledger de recursos. Los 24 bundles originales se verificaron por SHA256 y se conservan; no se incluyen físicamente en el ZIP incremental. No se afirma recuperar el ZIP original COM002.

## Cambios implementados

- Cotización resuelta en servidor desde el catálogo existente: 16 planes y cuatro paquetes, COP, mensual y anual de diez mensualidades por doce meses. El importe cliente no determina el precio. Landing y POS conservan el catálogo; ERP corrige la consulta relativa de cotización usando su API configurada.
- Motor económico determinista sobre `simulateProfitability`, con céntimos BigInt, impuesto explícito, costos conocidos/estimados/desconocidos, evidencia para costos conocidos y escenarios 10/25/50/100/250/500 empresas. Costos desconocidos producen NULL y bloquean validación económica. Toda aprobación comercial permanece falsa, incluso con entradas completas.
- Separación de margen bruto (clasificación COGS suministrada), contribución (categorías variables existentes) y resultado operativo (contribución mensual menos costo fijo). COGS clasifica costos, no se suma otra vez. El usuario debe evitar clasificaciones incoherentes; no se certifican estados de resultados. Equilibrio: techo(costo fijo mensual / contribución mensual positiva), NULL si faltan datos o no hay contribución positiva. Proyecciones no son ingresos garantizados.
- Solicitudes persistentes e idempotentes de renovación, mejora, reducción y cancelación, revisión humana y snapshot de condiciones. No alteran la suscripción ni vigencias. Se preservan trial siete días, gracia tres y renovaciones anticipadas de SUB001 sin cambios retroactivos.
- Atribución única por empresa y cohorte de primer servicio pagado, revisión de comisión en el registro existente y ajustes por reembolsos sintéticos. 15% de ingreso neto de impuesto indirecto y devoluciones, elegibilidad máxima seis meses, anualidad prorrateada por meses elegibles. No reinicia por reactivación o cambio de plan. Solo meses calendarios completos compatibles; parcialidades y períodos ambiguos requieren revisión. Interpretar interrupciones frente a meses efectivos de servicio exige aprobación comercial adicional.
- Revalidación de fundador y membresía antes de recuperar respuestas idempotentes; referencias multiempresa y locks transaccionales. Sin transacciones abiertas durante HTTP: los nuevos flujos no llaman proveedores.
- Panel fundador: sustituye la ganancia heredada no verificable por resultado desconocido y rotula LTV legado como hipótesis sin validar. MRR/ARR/ARPA exactos adicionales, cohortes, empresas, cobros registrados, solicitudes y comisiones; costos y márgenes no comprobados siguen NULL. Los registros pueden mezclar simulación y legado sin clasificación: no se presentan como recaudo certificado por proveedor. Cartera comercial completa y rentabilidad real no se declaran disponibles.

## Arquitectura y esquema

Frontend → rutas catálogo autenticadas → servicios existentes/servicio de auditoría comercial → operación financiera idempotente → PostgreSQL. Simulador reutiliza catálogo y motor económico compartido; no llama IA para aritmética.

Nueva migración `com003/0008-commercial-policy-audits`: tablas `com003_referrals`, `com003_refund_reviews`, `com003_subscription_requests` y ocho columnas nullable en `comisiones_contador`. Referencias compuestas, unicidad y restricciones impiden duplicar atribuciones, exceder devoluciones y marcar desembolsos de la política candidata. Datos y columnas originales permanecen. Checksums históricos no se modifican. Columnas exactas en centavos son autoritativas para filas nuevas; columnas antiguas enteras COP quedan por compatibilidad, redondeadas.

## Seguridad y límites

Consultas de suscripciones requieren membresía vigente y contexto servidor. Solicitudes requieren administración de la empresa; escenarios/métricas requieren fundador. Comisiones y reembolsos nuevos requieren entorno sintético explícito y se bloquean en staging. Precios, complementos, crédito IA definitivo, cupos candidatos y financiación siguen bloqueados. INT002B y FE002 permanecen sin excepciones. No hubo push, PR, despliegues, migraciones remotas, datos reales ni llamadas facturables.

## Validaciones reales

Node 22.23.5, pnpm 11.13.1, PostgreSQL 16.16 exclusivo local. Instalación frozen aprobada sin cambiar lockfile. 1.099 unitarias + 809 PostgreSQL + 21 contratos Node = **1.929 pruebas**, 45 nuevas sobre 1.884 heredadas. Fuentes de todas las pruebas heredadas conservadas byte a byte (`preservation.json`). Typechecks API/ERP/POS/migraciones, builds API/ERP/POS y landing aprobados. El build API es el typecheck oficial del proyecto.

Navegación Chromium real contra API local y PostgreSQL sintético, sin interceptar API: ERP y POS a 1280/820/390, solicitud de cancelación sin cambiar derechos, catálogo, panel fundador y escenario. Capturas y `browser-runtime.json` documentan entorno simulado. No se afirma accesibilidad completa, CI remoto ni capacidad productiva.

Restauración del dump sintético NOM003, comparación de todas sus 158 tablas y definiciones, dos migraciones repetidas. Se permiten cinco tablas nuevas y ocho columnas nullable esperadas; se proyectan columnas históricas de comisiones para comparar sin ocultar diferencias históricas. Cobertura poblada limitada al fixture original; no prueba todas las combinaciones de datos reales. `history-proof.json` y logs retienen el detalle.

Fallos iniciales conservados: fixture nuevo sin nivel contable y luego pago APPLIED sin `applied_result`, rechazados por controles existentes. Se corrigieron fixtures sintéticos, sin debilitar controles. También se conservan dos errores de invocación de herramienta: tsx no está expuesto en la raíz y web no declara script typecheck; se ejecutaron correctamente desde API y mediante tsc -p respectivamente. No fueron regresiones de producto. Advertencia Vitest heredada sobre mock hoisted de Plemsi permanece. Logs iniciales y finales disponibles.

## Bloqueos y decisiones

El escritor legado PAY002 calcula comisión bruta anual del 15%: no se reescriben sus registros ni se declara migrado. Se rechaza aplicar política nueva a filas antiguas; requiere transición autorizada antes de comercialización. El webhook real Bold sigue bloqueado por contrato no validado. Nuevas solicitudes no completan prorrateos, cancelaciones o reembolsos reales: políticas pendientes se conservan restringidas. Costos de proveedores, impuestos, soporte, infraestructura e IA no comprobados impiden GO comercial. Nómina y fiscal conservan sus requisitos previos. No se cierra INT002 ni se inicia NOM004.

## Aceptación y continuación

GO técnico local para simulación, auditoría y solicitudes revisables. GO seguridad limitado a pruebas locales y controles preservados; revisión externa continúa pendiente. NO-GO monetización real, desembolsos, habilitación fiscal y producción. Fundador debe aprobar decisiones de `DECISIONES.csv`, verificar costos y contratos, resolver escritor legado y validar cambios de suscripción antes de habilitar contratación. Ver `COSTOS.csv`, manifiesto histórico y DELIVERY.json para evidencia y recuperación.

## Referencias verificables

- `packages/shared/src/commercial-monetization.ts:8`: `analyzeCommercialScenario`.
- `apps/api/src/services/commercial-monetization.service.ts:5`: `requestCommercialChange`.
- `apps/api/src/services/commercial-monetization.service.ts:12`: `reviewSimulatedRefund`.
- `apps/api/src/services/commercial-monetization.service.ts:13`: `commercialDashboard`.
- `packages/db/src/migrations/commercial-monetization.ts:7`: `com003/`.
- `apps/api/src/routes/commercial-catalog.ts:18`: `monetization/metrics`.
- `apps/api/src/services/bold-payment-integrity.service.ts:153`: regla heredada del 15%.
