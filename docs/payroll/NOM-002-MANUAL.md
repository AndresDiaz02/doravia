# NOM-002 — manual candidato de nómina

Solo simulación local. No equivale a nómina integral legal, PILA, pago bancario ni aceptación DIAN. Requiere revisión laboral, contable, fiscal y de privacidad antes de comercializar. Ninguna fuente o cadena `review` acredita aprobación especializada.

## Preparación

Verificar empresa seleccionada, membresía, suscripción y límite vigente. Administrador prepara y modifica; contador con permiso contable consulta. Los derechos se revalidan en servidor. Configurar una política NOM001 sintética versionada con fechas y fuentes; no reutilizar importes ficticios como salario legal. Identificar contratos, fechas de ingreso/retiro, salario fijo y régimen. Múltiples contratos/salarios en un mismo segmento, integral, alto riesgo, solidaridad y casos no soportados permanecen restringidos.

## Empleados → período

Registrar empleados y contratos autorizados. La creación comprueba cupo e inserta empleado/contrato bajo la misma transacción y bloqueo por empresa. Se conservan límites y adicionales heredados; NULL no se vende como ilimitado. No cambiar el plan para resolver un error. Registrar retiros mediante la ruta autorizada; no borrar información histórica.

En Nómina → períodos abrir «Preparar período candidato NOM002», consultar empleados autorizados y elegir mensual, primera o segunda quincena. Documentar todos los empleados comprendidos. No se infieren días ni bases: introducir días pagados, base mensual de prima/cesantías, base de vacaciones, días acumulados del año, saldo de cesantías del año e intereses ya causados, con referencia de revisión. No completar desconocidos con cero. Se comprueban contratos y pertenencia.

La configuración cifrada es inmutable. No existe edición general de una configuración errónea: detener ese período y pedir procedimiento/versionamiento revisado. No reparar por SQL, borrar ni crear un período solapado. Esta limitación impide presentar el flujo como solución operativa definitiva. Un campo o saldo dudoso debe bloquear revisión, no aparentar un cálculo legal.

## Novedades → cálculo

Registrar comisiones, horas o deducciones autorizadas con fecha y referencia. Las novedades repetidas se rechazan. Incapacidades, licencias, vacaciones disfrutadas, terminaciones y recargos combinados no se convierten en comisiones ficticias para sortear bloqueos. La liquidación de un mes que cruza cambio de jornada requiere separación de políticas, todavía restringida.

Seleccionar período y calcular borrador. Revisar empleados, devengados, auxilio, deducciones y provisiones. La quincena es cálculo sintético de pago, no cierre/reconciliación PILA mensual ni garantía de redondeo conjunto entre anticipos. Días31/febrero, suspensiones y regímenes especiales necesitan criterio revisado, no una heurística de calendario.

## Revisión → aprobación

Consultar fórmulas, fuentes, acumulados y limitaciones. Una modificación del origen invalida aprobación antigua. Revisar hash y versión; aprobar únicamente una versión sintética comprobada. Los saldos de intereses deben cubrir lo ya contabilizado en otros períodos del año; un cambio posterior puede bloquear una versión previamente preparada. No reabrir ni recalcular históricos automáticamente.

## Contabilización y simulación de pago

La API de contabilización existente requiere cuentas empresariales activas, naturaleza correcta y mapeo explícito. Registra causación y provisiones con partida doble, consecutivo seguro, período abierto e idempotencia. Para el pago contable simulado usar `POST /api/nomina/integridad/liquidaciones/:id/pago-contable-simulado`, con `Idempotency-Key`, importe decimal, fecha, referencia, cuenta del neto por pagar, cuenta de caja/banco y evidencia de revisión. No contacta bancos ni proveedores. La cuenta del neto debe coincidir con el crédito original; cuenta ajena, exceso, repetición o período cerrado no dejan efectos parciales.

`GET .../conciliacion` distingue simulaciones registradas, pagos simulados contabilizados y saldo de obligación. La confirmación bancaria real permanece NULL. No convertir un registro simulado antiguo sin asiento en pago bancario confirmado. La reversión de nómina con pagos o fiscalización está bloqueada hasta aprobar política de ajustes; no eliminar asientos ni pagos.

## PDF y exportaciones

Descargar PDF por empleado autorizado desde «PDF · SIMULACIÓN». Está rotulado como no certificado y no prueba pago ni DIAN. JSON/CSV conservan decimales, alcance sintético y permisos. No reenviar a terceros ni guardar salarios en almacenamiento de navegador. Ante revocación se deniega acceso. El resumen determinista agrega importes sin llamar a modelos ni consumir créditos; herramientas salariales externas permanecen bloqueadas.

## Preparación fiscal

FE001 conserva identidad por empleado, numeración, cupo, evidencia y recuperación. `preparar-ajuste` solo acepta original de nómina simulado y aceptado, perteneciente al run/empresa. La nota usa tipo técnico `ajuste_nomina`, identifica original inmutable y conserva política local `restricted`; no aplica automáticamente diferencias contables. Contenido de reemplazo/eliminación, validación normativa, habilitación y proveedor corresponden a revisión especializada/FE002. No reenviar un resultado ambiguo ni emitir realmente.

## Errores y recuperación

Ante respuesta perdida, consultar historial y reintentar con la misma intención y contenido. No generar claves nuevas para forzar ejecución. Si cambia contenido, resolver primero la intención anterior. Falta de política, permiso, contrato, base, período abierto o saldo requiere corrección autorizada, no desactivar controles. Conservar logs sin salarios ni credenciales. Las configuraciones erróneas y aprobaciones bloqueadas requieren un procedimiento de revisión aún pendiente; no hay reparación automática segura.
