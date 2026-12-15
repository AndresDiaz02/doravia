# Demostraciones guiadas

Material de práctica sin conexión. Las tarjetas describen acciones y resultados del caso sintético. No ejecutan operaciones ni requieren acceso al sistema. Si se usa una copia local autorizada, trabajar únicamente con una empresa de prueba vacía y datos de ejemplo. Si falta una condición, continuar con la tarjeta sin forzar permisos.

## Comercio · Del proveedor al cierre de caja

**Duración sugerida de ocho minutos.** Pregunta de entrada: ¿cómo compruebas hoy que la mercancía recibida coincide con lo que debes?

1. **Prepara el ejemplo.** Producto Café QA, bodega Central, precio de venta 500 COP, sin impuestos adicionales para este ejercicio. Apertura de cero unidades y cero COP. No se utiliza el precio de venta como costo.
2. **Recibe dos documentos.** FC-01 aporta 6 unidades a 400 COP. FC-02 aporta 4 a 150 COP. Pregunta cuánto costó cada unidad en promedio. Respuesta esperada de 300 COP, con 10 unidades y deuda de 3.000 COP.
3. **Corrige un abono.** Aplica 900,01 COP a FC-01 y reviértelo por error de digitación. Deben conservarse ambos movimientos. Liquida FC-01 con 1.000,01 y 1.399,99 COP. Liquida FC-02 con 600 COP. Saldo del proveedor en cero.
4. **Vende.** Registra una unidad por 500 COP en efectivo y otra a crédito por 500 COP. Cobra la segunda por transferencia. Pregunta qué importe está físicamente en caja. Debe haber 500 COP con fondo inicial cero.
5. **Contrasta los módulos.** Quedan 8 unidades por 2.400 COP, costo de ventas 600 COP, ingresos 1.000 COP y cartera en cero. Si falta una coincidencia, detén el ejemplo y compara los documentos. No registres un segundo gasto.

**Cierre.** Pide a la persona que señale qué dato revisaría primero si el proveedor reclamara una deuda pagada.

## Servicios · Cotización y seguimiento fiscal

**Duración sugerida de cuatro minutos.** Identifica si el negocio necesita cotizar o si su requisito inmediato es emitir un documento electrónico real.

1. **Ubica el cliente.** Busca Cliente QA en una empresa ERP de demostración. Evita duplicarlo.
2. **Construye la cotización.** Dos servicios de 500 COP, sin impuestos adicionales en el ejemplo. Comprueba el total de 1.000 COP y que siga siendo una cotización.
3. **Distingue la etapa fiscal.** Muestra por separado un estado simulado en Fiscal. Pregunta si una cotización prueba la aceptación de la DIAN. La respuesta es no.
4. **Explica el límite.** No convertir la cotización, generar numeración real ni enviar documentos. Si el requisito es emisión inmediata, dejar la necesidad pendiente y cerrar sin oferta.

**Cierre.** Pregunta qué datos mínimos necesita la empresa para reconocer una cotización y quién revisa el estado fiscal.

## Nómina · Capacidad y correcciones

**Duración sugerida de cinco minutos.** Usa una ficha ficticia sin salarios, números de identificación ni documentos reales.

1. **Cuenta empleados.** Un ejemplo con diez empleados consume diez originales en un período. Explica que empleado y documento no son la misma unidad.
2. **Simula un ajuste.** Si una corrección requiere otro documento, el ejercicio suma once. Es una hipótesis de capacidad, sin compromiso de cupo.
3. **Revisa el acceso.** Con la suscripción de prueba ausente, explica por qué el cálculo no debe aparecer. Con una muestra autorizada, localiza el período y limita la demostración a revisión de borrador.
4. **Comprueba comprensión.** Pregunta qué falta para transmitir. Se requiere habilitación fiscal y revisión laboral. No liquides, pagues ni envíes información.

**Cierre.** Anota únicamente cantidad de empleados, frecuencia de ajustes y rol responsable.

## Contabilidad · Siete movimientos sin duplicar

**Duración sugerida de seis minutos.** Continúa el ejemplo de comercio y añade un servicio aprobado y pagado por 25.000 COP. El saldo inicial bancario de cero es solo un recurso aritmético.

1. **Separa las obligaciones.** La mercancía totaliza 3.000 COP. El servicio de 25.000 COP constituye el único gasto de servicio.
2. **Ordena el extracto.** Registra en papel las salidas de 25.000, 900,01, 1.000,01, 1.399,99 y 600 COP. Registra entradas de 900,01 por reversión y 500 por cobro.
3. **Compara siete referencias.** El movimiento neto es negativo por 27.500 COP. El efectivo en caja no forma parte de la cuenta de banco.
4. **Prueba la recuperación.** Oculta la entrada de 900,01. La conciliación debe quedar abierta por la diferencia. Restituye la referencia original para explicar la corrección, sin fabricar otro asiento.

**Cierre.** Solicita que identifiquen la diferencia entre salida bancaria, gasto e inventario. No presentar este ejemplo como dictamen profesional.
