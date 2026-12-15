# Centro de ayuda

Guía para una demostración con datos ficticios. Las pantallas disponibles dependen de la empresa, el producto y los permisos. Las altas y los cobros nuevos permanecen cerrados. Ningún ejemplo envía información a la DIAN, mueve dinero ni emite nómina electrónica.

## Cómo empezar en la empresa correcta

1. Si ya tienes acceso a un entorno autorizado, abre **Iniciar sesión**. Si no lo tienes, sigue la demostración guiada sin crear una cuenta.
2. Comprueba el nombre de la empresa, el rol y, si trabajas en caja, la sede. Si aparece otra empresa, sal sin consultar ni cambiar datos.
3. En la configuración inicial revisa la ciudad y pulsa **Guardar y continuar**. En la demostración elige **Configurar después** para la parte fiscal.
4. Crea un producto de ejemplo con nombre, código único y precio. Pulsa **Crear y continuar** y luego **Ir al dashboard**.

**Comprueba el resultado.** Busca el código en **Productos**. Si hay un corte de conexión, revisa la lista antes de crear otra ficha. El precio de venta no establece el costo del inventario.

## Recuperar acceso y revisar permisos

En la pantalla de ingreso abre **¿Olvidaste tu contraseña?** e introduce el correo asociado. Si el servicio de recuperación está disponible, sigue el enlace recibido. Revisa correo no deseado y comprueba que usas el correo correcto. La demostración sin conexión no entrega mensajes.

Si falta una opción, comunica a quien administra la empresa qué acción intentaste, con qué rol y en qué producto. Un permiso de consulta no permite registrar pagos. No utilices otra cuenta para saltar un bloqueo. Nunca envíes tu contraseña, enlace de recuperación o código de ingreso.

## Crear un cliente y preparar una cotización

1. En **Clientes**, busca primero el documento de prueba. Si no existe, pulsa **Nuevo cliente**, completa documento y nombre y guarda.
2. En **Cotizaciones**, elige **Nueva cotización** o **Crear primera cotización**. Selecciona el cliente y agrega el producto.
3. Revisa cantidad, precio e impuestos antes de pulsar **Crear cotización**.

**Ejemplo.** En el ejercicio, dos unidades a 500 COP sin impuestos adicionales suman 1.000 COP. El valor de la cotización no implica recaudo, salida física ni factura fiscal. Si difiere, compara cada renglón y el impuesto configurado. No cambies el tratamiento fiscal real para igualar el ejemplo.

## Abrir inventario y recibir mercancía

Solo para una empresa de práctica con la política de valoración configurada y un administrador autorizado.

1. Crea el tercero en **Proveedores** y comprueba la bodega en **Bodegas**.
2. En **Inventario**, despliega **Recepción valorizada y apertura**. Marca **Registrar apertura inicial** solo al abrir el producto en esa bodega. En un ejemplo sin existencias usa cantidad y valor cero, registra evidencia y guarda.
3. Si ya hay stock, detente. Una apertura positiva necesita conteo, valoración, asiento autorizado y revisión contable. No uses cero para forzar la apertura.
4. Desmarca la apertura. Selecciona producto, bodega y proveedor. Completa número de documento, fecha, cantidad y costo unitario. Pulsa **Recibir mercancía** una vez.

**Comprueba el resultado.** Busca la entrada en el kardex y el documento en **Gastos → Cuentas por pagar**. La recepción ya reconoce la deuda. No vuelvas a registrar esa factura como gasto.

## Pagar una compra, hacer un abono o corregirlo

En **Gastos → Cuentas por pagar → Obligaciones por mercancía**, identifica proveedor, documento y saldo. Selecciona **Abonar por banco**, introduce fecha e importe y pulsa **Registrar abono**. Un documento de 2.400 COP con un abono de 1.000,01 COP debe quedar en 1.399,99 COP.

Para corregir un abono equivocado, abre **Revertir abono**, escribe un motivo verificable y confirma. Comprueba el saldo y ambos asientos antes de registrar el importe correcto. Si ya está conciliado, detente y pide revisión contable. Registrar aquí un movimiento no ejecuta una transferencia bancaria.

## Diferenciar un servicio de una compra de inventario

Para un servicio, abre **Gastos → Nuevo gasto**, selecciona proveedor y registra descripción e importe. Guarda y solicita la aprobación del responsable. Una vez aprobado, el pendiente se consulta en **Cuentas por pagar**. En el ejercicio de servicio se usa **Registrar pago por banco** por el total.

Para mercancía utiliza la recepción de inventario y sus abonos. Si el proveedor muestra dos saldos, compara por separado gastos y mercancía antes de pagar.

## Vender en caja y cerrar turno

1. Comprueba empresa y caja, indica el fondo inicial y pulsa **Abrir turno**.
2. Busca el producto por código, revisa cantidad y precio y pulsa **Cobrar**. Confirma el medio y el importe antes de **Confirmar venta**.
3. Si desaparece la conexión, consulta el historial antes de repetir la operación.
4. Al terminar, pulsa **Cerrar turno**. Cuenta el efectivo físico por denominación. No sumes transferencias ni ventas pendientes como billetes o monedas.

**Ejemplo.** Con fondo cero, una venta de 500 COP en efectivo y otra de 500 COP a crédito cobrada luego por transferencia, el efectivo declarado es 500 COP. Si hay diferencia, anótala y escala el caso sin inventar un movimiento de ajuste.

## Registrar una venta a crédito y cobrar cartera

En POS, al cobrar selecciona **Registrar como cartera (sin cobro)**. Identifica al cliente de prueba y confirma. Abre **Cartera**, elige la deuda y pulsa **Registrar abono**. Comprueba el soporte antes de elegir el medio de pago y el monto.

Una venta a crédito de 500 COP con recaudo de 500 COP debe quedar pagada. El recaudo no crea una segunda venta. Si el pago ya figura, no lo repitas. Cartera es lo que el cliente te debe. Cuentas por pagar es lo que tú debes al proveedor.

## Conciliar el banco y comprobar el balance

En **Conciliación bancaria**, selecciona la cuenta vinculada al mayor y el período. Revisa saldos de inicio y cierre contra el extracto. En la práctica, agrega los movimientos ficticios y abre **Sugerencias de match**. Compara signo, fecha, valor y referencia de cada coincidencia. No aceptes una sugerencia solo porque el importe coincide.

Si hay diferencias, conserva abierta la conciliación y revisa duplicados y movimientos faltantes. Solo el responsable puede cerrar una conciliación revisada. En **Contabilidad → Balance de Prueba**, genera el mismo período. Verifica débitos, créditos, costos y gastos. Un balance cuadrado no certifica por sí solo las políticas contables.

## Consultar facturación electrónica sin reenviar

En **Fiscal** revisa el estado del documento y su referencia. Una cotización o un comprobante local no acredita aceptación de la DIAN. Si aparece simulación, pendiente o resultado desconocido, no emitas otro documento ni pulses reenviar. Guarda la referencia en el sistema autorizado y solicita revisión.

En este material no se configuran certificados, credenciales ni resoluciones reales. Las integraciones fiscales siguen pendientes de habilitación.

## Revisar nómina y empleados

En una empresa de prueba habilitada abre **Nómina → Empleados** y luego **Períodos**. Comprueba que el empleado ficticio corresponda al período y que los datos pertenezcan a la empresa seleccionada. Revisa el borrador con el responsable antes de cualquier acción posterior.

Si aparece que la empresa no tiene nómina electrónica activa, pide revisar la suscripción. No cargues salarios ni documentos de identidad reales. La demostración no valida una liquidación laboral ni paga o transmite una nómina.

## Consultar el plan y los créditos de IA

En **Mi plan**, revisa el producto y el estado mostrado. La condición prevista para altas futuras es una prueba gratuita de siete días. No hay altas nuevas de Nova Gratis ni se recibe dinero en esta demostración.

Doravia AI se contempla con créditos limitados. Las cantidades definitivas están pendientes. Si el panel indica que no está disponible, no introduzcas datos confidenciales ni repitas solicitudes. Revisa el plan y los permisos con la administración. Ninguna respuesta de IA sustituye revisión contable, fiscal o laboral.

## Pedir ayuda sin compartir información sensible

Antes de repetir una acción que afecte dinero o inventario, comprueba el historial y el saldo. Comunica el caso al responsable de la demostración o al administrador autorizado.

**Plantilla para copiar**

- Producto, pantalla y rol utilizado
- Fecha, hora y zona horaria
- Acción realizada y resultado esperado
- Mensaje de error sin datos personales
- ¿Hay un documento, abono o venta ya registrados?
- ¿Se detuvo la operación para evitar duplicados?

No adjuntes credenciales, extractos, nóminas, datos de clientes, archivos fiscales ni capturas completas. Si aparecen datos de otra empresa, deja de navegar y comunica el incidente de inmediato.
