# Recuperación y continuidad del servicio

Procedimiento propuesto. El fundador coordina y designa suplente y custodio técnico antes de abrir. Si nadie autorizado está disponible, mantener el bloqueo. Acordar por servicio pérdida máxima de datos (RPO), tiempo de recuperación (RTO), frecuencia y retención de copias. No ofrecer tiempos al cliente sin medición y aprobación.

## Durante una interrupción

1. Abrir caso con hora, zona, empresa seudonimizada, módulo, versión, última operación confirmada y responsable. Usar los [mensajes de soporte](OPERACION.md). Si falla el canal, usar el registro interno protegido y el canal alterno previamente verificado.
2. Si hay exposición entre empresas, pérdida o descuadre, detener escrituras y envíos del ámbito afectado mediante el responsable autorizado. Preservar registros con acceso restringido. Escalar a seguridad, fundador y jurídica para evaluar notificaciones y plazos desde la detección.
3. Si falla un proveedor, separar operaciones confirmadas, rechazadas y desconocidas. Registrar referencia y hora en una cola de seguimiento protegida. Consultar la fuente autorizada antes de reintentar. Mantener en espera lo incierto. Para contingencia fiscal seguir únicamente el procedimiento aprobado por el especialista.
4. Acordar siguiente actualización y suplencia. El relevo confirma por escrito casos abiertos, restricciones y próxima acción. No recibir pagos manuales ni archivos de nómina por mensajería.

## Restaurar y decidir

1. Custodio identifica copia anterior al incidente, versión compatible, suma de verificación, cifrado y acceso a claves separado. Conservar evidencia original. Si falla integridad probar la anterior y recalcular pérdida. Nunca reemplazar el origen durante el ensayo.
2. En entorno aislado autorizado y sin salidas, restaurar base y adjuntos compatibles. Deshabilitar trabajos, correos, pagos y transmisiones. Medir desde interrupción hasta recuperación comprobada y desde último dato recuperado hasta interrupción.
3. Comparar conteos y totales por empresa, permisos, adjuntos, inventario valorizado, cartera, obligaciones y débitos frente a créditos. Conciliar movimientos posteriores por identificador con fuentes independientes. Ante discrepancia mantener bloqueo y escalar a contabilidad.
4. Si se requiere volver de versión, verificar compatibilidad del esquema y probar en copia. Si no es compatible, detenerse. Exigir autorización independiente para intervenir el servicio. Tras aprobación, verificar lectura, escrituras controladas y colas antes de reanudar integraciones una por una. Si reaparece el síntoma, aislar de nuevo.
5. Cerrar con evidencia, pérdida medida, duración, conciliación, conformidad de responsables y acción preventiva con fecha. Programar nuevo ensayo tras cambios significativos.

## Ejercicio de mesa con datos ficticios

A las 10:00 se interrumpe el servicio tras un abono de 900,01 COP de resultado incierto. La copia alcanza las 09:45 y la verificación simulada termina a las 10:40. Hay 15 minutos de exposición y 40 de interrupción. Si el proveedor confirma el abono pero falta el asiento, conservar la referencia y escalar la conciliación sin cobrar otra vez. Resultado esperado de bloqueo hasta cuadrar. Estos tiempos ilustran el cálculo y no acreditan una restauración real.

Registro de ensayo — fecha, incidente, custodio, suplente, alcance, copia y hash, versiones, objetivos, medidas, diferencias, autorizaciones, decisión y siguiente revisión. El bundle de código excluye bases de datos, secretos externos y archivos de clientes.
