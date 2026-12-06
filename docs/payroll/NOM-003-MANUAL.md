# NOM003 · Manual de simulación revisable

Solo entorno local sintético. No habilita nómina legal, pagos bancarios, PILA ni DIAN. Usuario admin para mutar; contador con permiso contable para consultar. Membresía, empresa, producto, plan y límites se revalidan en servidor. Las herramientas salariales del modelo permanecen bloqueadas.

1. Revisar empleados y contratos propios. Mantener concordancia de salario y contrato; ningún costo o salario se infiere desde precios comerciales.
2. Crear período candidato mensual o quincenal desde NOM002 con bases, días y acumulados explícitos. Nunca escribir cero para un dato desconocido.
3. En «Correcciones, incapacidades, licencias y vacaciones», consultar versión corregible. La pantalla carga su revisión y hash actuales. Si otro administrador cambia la versión, recargar y revisar: no forzar la actualización.
4. Registrar ausencia certificada con días, fechas, continuidad del episodio y base revisada. El día del accidente queda excluido en incapacidad laboral. Vacaciones requieren fechas hábiles revisadas, apertura y base. El sistema no inventa festivos ni calendarios.
5. La configuración avanzada del contador permite completar IBC por subsistema, elegibilidad de transporte, retención, prestaciones, apertura de vacaciones, recargos combinados y correcciones de novedades. Esta interfaz avanzada es candidata: aún requiere simplificación y validación especializada con usuarios.
6. Guardar la nueva versión con motivo y confirmación. No recalcula automáticamente ni elimina liquidaciones anteriores. El cálculo posterior crea otro snapshot cifrado. Datos desconocidos se muestran como «Pendiente de datos», exportan NULL/UNKNOWN y bloquean aprobación.
7. Revisar fórmulas, referencias, importes y bloqueos. Marcar revisión y aprobar son acciones humanas distintas. Una revisión sintética no es aprobación laboral o fiscal. Versiones sustituidas son históricas y no deben utilizarse como la vigente.
8. Incapacidades, maternidad/paternidad, vacaciones disfrutadas o compensadas conservan bloqueo contable: el mapeo ordinario no acredita recobros EPS/ARL ni aplicación de provisiones. Contabilizar únicamente con las nueve cuentas propias explícitamente revisadas, período abierto y todos los componentes conocidos. La API conserva partida doble, precisión decimal e idempotencia. Las pantallas generales de contabilización/mapeo completo siguen siendo un recorrido parcial; consultar contratos API y QA.
9. Si ya existe pago simulado, revertirlo primero con fecha y motivo. Una reversión de pago contable crea un asiento inverso; una simulación sin asiento solo añade el evento de reversión. Nunca afirma reversar dinero bancario. Revertir después el asiento de nómina; crear nueva revisión y recalcular manualmente. No se permiten correcciones de una nómina con documento fiscal no cancelado: requiere política fiscal posterior.
10. Consultar conciliación `/nom003/conciliacion/:year/:month`. Dos quincenas registradas no acreditan cierre PILA; no se redondea ni ajusta silenciosamente. Faltantes conservan calidad parcial. El borrador `/nom003/liquidaciones/:id/intercambio-previo` no es archivo válido de un operador.
11. La vista previa de liquidación definitiva muestra componentes conocidos y subtotal. El neto final, deducciones y decisiones de terminación continúan pendientes. El helper de indemnización ordinaria es candidato, no decisión de causal, fuero o protección especial. No ejecuta retiro, obligación o pago.
12. Descargar desprendible por versión: PDF «SIMULACION - NO ES NOMINA CERTIFICADA», JSON/CSV autorizados. La vista antigua del período se bloquea cuando hay corrección para impedir mostrar detalles congelados como actuales.

## Errores y recuperación

Conservar la misma intención y contenido ante respuesta perdida. Consultar historial antes de repetir. Cambiar el contenido de una intención se rechaza. Una nueva corrección legítima necesita otra intención, revisión/hash actualizados y motivo. El navegador conserva claves/hashes, nunca los salarios del formulario en localStorage. La recarga puede perder campos aún no guardados: reconstruirlos revisando fuentes; no hay autosave salarial.

No editar/eliminar filas históricas, snapshots, pagos o journals. Si falta una regla, base, calendario, configuración contable o validación de proveedor, resolverla mediante revisión autorizada o mantener el bloqueo. No desactivar triggers ni pruebas.

## Datos y privacidad

Los snapshots y revisiones nuevas usan AES-256-GCM autenticado. Los maestros `empleados.salario_base`, `contratos_empleado.salario` y los detalles legados siguen siendo numéricos. El candidato cifrado de protección no migra esas columnas. Requiere custodia/rotación de claves, revisión IAM/roles, retención y plan de transición aprobados. No declarar cifrado integral ni cumplimiento de protección de datos por este cambio.
