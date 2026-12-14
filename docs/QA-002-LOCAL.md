# QA-002 en curso · 14 de diciembre de 2026

**INT-002 sigue abierto. Producción no autorizada. Presupuesto de 0 COP.**
Quedan aplazados Hetzner y el despliegue permanente. Se conservan los perfiles, el cargador, los controles de red y los workflows de [INT-002](INT-002-STAGING-INTEGRATION.md). No se han contratado servicios, usado APIs pagas, publicado cambios ni aplicado migraciones remotas.

## Segunda ejecución · Recorridos de negocio

**523 integraciones PostgreSQL distintas aprobadas en 17 archivos**. Se reutilizaron 522 pruebas y se añadió un recorrido en `subscription-lifecycle.integration.test.ts`. Se cuentan las últimas ejecuciones por archivo, sin sumar reintentos ni las 2.142 pruebas históricas. Pasaron además 91 comprobaciones de API y navegador, las compilaciones ERP y POS y la validación TypeScript de API y ERP. Sin ejecución remota nueva.

### Empresa creada durante la prueba

La prueba usa los routers locales, autenticación, base efímera y un plan de ensayo ajeno al catálogo. Se simuló el correo. El registro comercial Semilla mantuvo el bloqueo 409. Este recorrido no acredita que un cliente pueda contratar.

| Etapa | Resultado observado |
| --- | --- |
| Registro y onboarding | Se creó una empresa con el asistente pendiente, se guardó Bogotá y se verificó la finalización en PostgreSQL. |
| Compras e inventario | Se dieron de alta cliente, producto y bodega. La primera recepción sin apertura devolvía 500. Ahora devuelve 409 con la acción requerida. Tras preparar cuentas, política candidata y apertura cero en la prueba, se recibieron 10 unidades a 300 COP. Repetir la petición no duplicó el lote. |
| Cotización y aislamiento | La API comprueba la pertenencia de los productos. Rechazó el producto de otra empresa y la lectura cruzada. Un fallo inducido al insertar una línea revirtió cabecera y consecutivo. La primera cotización válida quedó con número 1. |
| POS y restricciones | El ERP sin suscripción POS recibió 403. Con suscripción POS sintética independiente se abrió turno. La venta de dos unidades a 500 COP más IVA coincidió con la cotización de 1.190 COP. |
| Cartera y pagos | Un fiado de 500 COP se liquidó con abonos de 200 y 300 COP. Se reintentó el primero sin duplicarlo. Saldo de clientes cero. |
| Cierre y contabilidad | Caja declarada y contable de 1.690 COP. Stock físico registrado y valorizado de 7 unidades por 2.100 COP. Costo de ventas de 900 COP y contrapartida de proveedores por 3.000 COP. No se simuló el pago de esa cuenta específica. |

### Recorridos complementarios con datos separados

- **Facturación electrónica**. Numeración concurrente, preparación, aceptación simulada, reintentos y recuperación de efectos locales. No se transmitió una factura de la empresa recién creada.
- **Nómina**. Cálculo, revisión, contabilización, reversión de pago, corrección y aceptación o rechazo electrónico simulados. Se comprobó la denegación de acceso sin producto.
- **Suscripciones y pagos**. Prueba, gracia, suspensión, reactivación, cuotas y eventos sintéticos de pago. Se mantuvieron los bloqueos comerciales.
- **Doravia AI**. Conversaciones privadas, aislamiento, borradores, recuperación de respuestas y contratos simulados de proveedores. Sin inferencia externa ni consumo facturable.
- **Experiencia de usuario**. ERP y POS a 1280, 820 y 390 px. En una sesión sintética ya existente se recorrió el asistente a 390 px omitiendo los pasos opcionales. Una interrupción controlada al finalizar mostró el aviso, conservó el paso y permitió reintentar hasta el dashboard. Se deshabilitó el avance durante el guardado, se evitó la recarga circular ante SETUP_REQUIRED y se corrigió el resumen de datos pendientes. Para repetir la interrupción en el ejecutor aislado de usuario se usa `QA002_SETUP_FAULT=true`.

**Límites de lanzamiento**. No se completó una contratación comercial ni un ciclo entero por interfaz con una única empresa. Queda validar la configuración de apertura y la política contable aprobada, el pago al proveedor del mismo lote, el cierre fiscal externo y los bloqueos de infraestructura indicados al final. No se concedieron permisos nuevos ni se activaron los servicios bloqueados.

## Primera ejecución · Evidencia reutilizada

[Actions 49330332573](https://github.com/AndresDiaz02/doravia/actions/runs/49330332573) en el repositorio público, commit `66cb3c8de7519ae3ccce4c7231625937ed211738`. Los registros de esa ejecución anterior acreditan 1.253 unitarias, 868 integraciones PostgreSQL y 21 contratos Node, en total **2.142 aprobadas**. Las 46 comprobaciones adicionales de navegador se cuentan aparte. Esta evidencia corresponde a la base anterior al cambio de interfaz. No se disparó un workflow nuevo.

| Área | Qué respalda la suite existente | Qué queda por cerrar |
| --- | --- | --- |
| ERP, POS, inventario y contabilidad | Reversión de ventas si falla el asiento, concurrencia, idempotencia, integridad financiera y valoración | Recorrer por interfaz compra, recepción, venta, devolución y cierre. Conciliar existencias, caja y mayor |
| Nómina y facturación | Cálculo, recuperación, contabilización y contratos fiscales simulados | Completar desde interfaz el ciclo de períodos y facturas y contrastar sus comprobantes. La emisión oficial requiere habilitación externa |
| Permisos y empresas | Revocación, aislamiento de datos y selección multiempresa | Repetir los recorridos completos con permisos restringidos y cambios de empresa en sesiones concurrentes |
| Onboarding y suscripciones | Prueba, gracia, suspensión y restricciones del catálogo | Las empresas sintéticas ya tienen onboarding completado. Falta recorrer el alta inicial hasta el primer uso. El registro público y el cobro quedan bloqueados |

## Primera ejecución · Validación local sintética

PostgreSQL 16.16 efímero, API local con rol restringido, siete empresas ficticias, Chromium y compilaciones ERP y POS de staging. Se usó un ejecutor temporal para las etapas seleccionadas de `scripts/int002/validate.py`, con los namespaces y la prueba de red del proyecto. Solo loopback, sin rutas externas. La primera ejecución sin sockets dio errores de conexión. Con loopback aislado pasaron las 1.253 unitarias y los 21 contratos. No se suman a la base. No se repitieron las 868 integraciones. TypeScript de API y ERP aprobado.

Se reforzó la prueba de acceso. ERP cambia de URL y POS muestra la selección de caja o la vista de turno sin cambiar de URL. Desaparecer el formulario por sí solo ya no acredita acceso. Se comprueba el ancho del documento a 1280, 820 y 390 px. Esto no certifica todos los controles táctiles ni los dispositivos físicos.

Se corrigió la vista de períodos de nómina. Un error de conexión podía mostrar una lista vacía con acciones de creación. Ahora bloquea esas acciones, muestra un aviso y ofrece reintento. Se mantiene la respuesta de acceso restringido para HTTP 403.

La empresa sintética de nómina recibía HTTP 403 pese a su suscripción activa. El cargador omitía el cupo que comprueba el middleware. Ahora toma el límite documental del plan para esa empresa al inicializar una base sintética vacía. No modifica bases preexistentes ni concede acceso a Semilla ERP. No se cambiaron permisos, tarifas, disponibilidad comercial ni reglas fiscales.

**Resultado local tras la corrección**. Pasaron las 15 pruebas de integración PostgreSQL de `int002b-staging.integration.test.ts` y las 90 comprobaciones del recorrido sintético ampliado, incluidas las de API y navegador. Se confirmó 200 para períodos con el producto de nómina y 403 para ERP sin ese producto en los tres anchos. Se interrumpió deliberadamente una petición móvil, se verificó el bloqueo de creación y se recuperó la vista al reintentar. Se repitió el cargador sin errores y se detuvo PostgreSQL. Los 15 casos pertenecen a la base de 868. Las 90 comprobaciones incluyen las anteriores del recorrido y no se suman a las 2.142 pruebas.

Para repetir el recorrido se conserva el procedimiento aislado de INT-002. En el modo de usuario, exportar opcionalmente `QA002_PAYROLL_FAULT=true` antes de ejecutar `scripts/int002/isolated-run.sh` con sus parámetros habituales. Esa variante interrumpe una solicitud de períodos a 390 px y marca la evidencia con `API_intercepted=true`. El recorrido predeterminado mantiene las respuestas locales sin interceptar.

## Bloqueos de staging real

- Falta infraestructura permanente autorizada y aislamiento de salida acreditado. La decisión presupuestaria mantiene aplazada la contratación.
- Quedan pendientes conexión PostgreSQL directa con TLS desde el entorno definitivo, rol de ejecución restringido, secretos independientes y vinculación firmada a la base de staging. El acceso del propietario no sirve como credencial del API.
- Falta desplegar API, ERP, POS y landing en sus dominios, verificar certificados, CORS, sesiones, reinicios, persistencia, restauración y reversión en ese entorno. El estado remoto descrito en INT-002 es histórico.
- Los proveedores fiscales y de pago requieren validaciones separadas autorizadas. Ninguna simulación acredita envío fiscal, cobro ni conciliación externos.

Mientras siga el límite de 0 COP, mantener pruebas locales aisladas y usar solo Actions gratuito. No habilitar despliegues, pagos, migraciones remotas ni producción.
