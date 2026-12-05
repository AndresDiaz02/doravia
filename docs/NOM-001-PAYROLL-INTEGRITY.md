# NOM-001 — Nómina: integridad local y preparación fiscal

## Dictamen ejecutivo

Se implementó un ciclo funcional **local y sintético**, con cálculos exactos, snapshots privados, revisión, aprobación, causación/provisiones y fiscalización simuladas mediante FIN/FE existentes. **No se declara nómina integral legal ni lista para comercialización**. La ausencia de reglas verificadas impide completar incapacidades, licencias, vacaciones, terminación, PILA, regímenes especiales, retención integral y pagos reales. Se bloquean explícitamente en lugar de inventar fórmulas. El estado de completitud del objetivo integral es parcial.

Base exacta3f5e81d75a46ce850a695fdac3b73983a81a6bdc; rama feat/nom-001-payroll-integrity. Bundle/hash base y13 bundles anteriores verificados contra DELIVERY. Rama main intacta. Sin push/PR/despliegue/producción/cobros/emisión/IA facturable/FE002, cambios de precios, planes o políticas aprobadas. SHA final y hashes verificables en DELIVERY.json.

## Evidencia inicial y protección del entorno

preflight.json y prior-bundles.json identifican almacenamiento y13 originales conservados. Espacio inicial247MiB; presupuesto persistente estimado110MiB. El entorno se reinició y perdió únicamente runtime PostgreSQL y clones de /dev/shm. Se conserva incidente ECONNREFUSED: las suites no ejecutadas no se cuentan como aprobadas. Intentar crear un nuevo contenedor con driverVFS agotó disco; no se reintentó crear capas ni se borraron volúmenes históricos. Se podó el almacén de caché pnpm reproducible mediante su comando oficial, recuperando274MiB. Se copió instalación PostgreSQL16.16 del contenedor sintético histórico **sin iniciar ni modificar su base** a runtime efímero; se recreó base exclusiva doravia_test_nom001 en loopback55435. La instalación requirió resolver un symlink de configuración; fallos conservados. La instalación congelada posterior verifica dependencias intactas.

Logs y entregables en /workspace/nom-001-evidence, persistentes. No originales en SHM. AI001: tablas ausentes, causa no acreditada. AI002: pérdida volátil; el ZIP original COM002 NO está recuperado, solo su contenido recuperado identificado en entregaAI003. Los ZIP/bundles/evidencias anteriores permanecen donde estaban. Los fallos propios de sintaxis/typecheck, fixtures, cuotas y aserciones se retienen; no se eliminan pruebas. Las fuentes anteriores se contrastan byte a byte con la base.

## Arquitectura

```mermaid
flowchart LR
 E[Empleados y contratos existentes] --> P[Período propio + política versionada]
 N[Novedades con referencia e intención] --> P
 P --> C[BigInt decimal determinista]
 C --> S[Snapshot cifrado + hash inmutable]
 S --> R[Revisión humana de última versión]
 R --> A[Aprobación sintética]
 A --> F[FIN: causación y provisiones transaccionales]
 F --> O[FE001: documento por empleado / outbox]
 O --> Q[Confirmación simulada y efectos locales recuperables]
 S --> U[ERP: fórmulas, desprendible JSON/CSV]
 S --> I[Contratos AI existentes restringidos]
```

No segundo gateway, ledger comercial, cola, Redis ni proveedor. Cada operación revalida usuario/empresa/membresía/rol y producto SUB. Mutaciones requieren admin e intención estable, se serializan por empresa y reutilizan financialOperation FIN con recibos soloIDs, sin salarios. Leer/exportar exige admin o contador con permiso contable. FE aplica permiso adicional a nómina y conserva sus controles. Una empresa independiente conserva su acceso legítimo. El modelo no calcula ni ejecuta acciones.

## Auditoría con referencias exactas

- **Empleados y contratos — Parcial mejorado**: `apps/api/src/routes/nomina.ts:191`. Alta y contrato inicial, cambio de contrato y retiro en transacción; permisos salariales admin/contador contable. Pendiente: Regímenes especiales, aplicación futura de contratos y expediente laboral completo pendientes; no todos los endpoints heredados tienen nuevas intenciones persistentes.
- **Períodos — Mensual sintético**: `apps/api/src/services/payroll/service.ts:24`. Creación serializada por empresa, rechaza solapamiento mensual/quincenal y duplicados. Pendiente: Quincenas, altas/retiros parciales y períodos que cruzan vigencias bloqueados; no paga salario mensual dos veces.
- **Reglas versionadas — Implementado local**: `apps/api/src/services/payroll/calculation.ts:13`. Versiones inmutables por empresa/vigencia; fuentes oficiales y revisión; solo stage synthetic. Pendiente: No hay política laboral real aprobada ni capacidad de activar una por variable de entorno contra DB remota.
- **Salario y devengados — Simulación determinista**: `apps/api/src/services/payroll/calculation.ts:14`. BigInt escalado y redondeo racional; salario/días, comisiones y conceptos clasificados. Pendiente: Servicio solo procesa mensual completo con contrato coherente; fixture no es mínimo legal2026.
- **Horas extra y recargos — Parcial sintético**: `apps/api/src/services/payroll/calculation.ts:19`. Tipos explícitos diurno/nocturno/descanso; vigencias; límites ordinarios2h/día y12h/semana. Pendiente: Sin clasificación automática de turnos, festivos, acumulaciones o excepciones; divisor empresarial revisable sin aprobación normativa definitiva.
- **Novedades — Registro durable**: `apps/api/src/services/payroll/service.ts:26`. Referencia única empresa/empleado; clave idempotente, FK propia y fecha del período. Pendiente: Incapacidad/licencias/vacaciones/terminación se registran pero bloquean cálculo: nunca se ignoran.
- **Incapacidades y licencias — Bloqueado**: `apps/api/src/services/payroll/calculation.ts:24`. Rechazo explícito de cualquier cálculo no respaldado. Pendiente: Origen, días, EPS/ARL, topes, maternidad/paternidad y tratamiento PILA requieren reglas verificadas.
- **Vacaciones y terminación — Bloqueado para cálculo real**: `apps/api/src/services/payroll/calculation.ts:24`. Contratos de novedad y bloqueo; no indemnización inventada. Pendiente: Saldos causados/disfrutados, promedios, base, motivos y liquidación final pendientes de especificación.
- **Deducciones — Parcial sintético**: `apps/api/src/services/payroll/calculation.ts:28`. Salud/pensión ordinarias4% como fixture acotado; retención monetaria explícita; otras autorizadas. Pendiente: No depuración integral art383, solidaridad, embargos, libranzas, pensionados o topes PILA. Salarios>=4mínimos del fixture bloqueados.
- **Aportes empleador y provisiones — Preparación sintética**: `apps/api/src/services/payroll/calculation.ts:29`. Desgloses decimales desde parámetros explícitos; causación balanceada y revisable. Pendiente: Porcentajes no acreditan base legal de prestaciones ni interés sobre cesantías; exoneraciones, ARL y metodología legal pendientes.
- **Revisión y liquidación — Implementado local**: `apps/api/src/services/payroll/service.ts:38`. Snapshot cifrado/hash; versión más reciente, relectura de contratos/novedades; aprobación obsoleta rechazada. Pendiente: Aprobación sintética no equivale a firma laboral/contable; no hay alteración automática de históricos.
- **Causación y provisiones — Validación local FIN**: `apps/api/src/services/payroll/service.ts:43`. Partida doble/consecutivo FIN, cuentas propias por naturaleza, período abierto, rollback integral. Pendiente: Mapeo solo fixture revisado, sin cuentas hardcodeadas; no aprobar política contable comercial.
- **Pagos — Simulación restringida**: `apps/api/src/services/payroll/service.ts:48`. Registro sintético sin duplicados, suma no supera neto. Pendiente: No ejecuta banco/caja ni asiento de pago. Conciliación y pago contable definitivo pendientes; no presentar registro como pago real.
- **Ajustes/reversión — Parcial**: `apps/api/src/services/payroll/service.ts:47`. Nuevo asiento inverso conserva original; bloquea reversión si hay pago simulado. Pendiente: Reversión contable no cancela documento fiscal; notas fiscales pendientes de política específica.
- **Nómina electrónica — Integración simulada FE001**: `apps/api/src/services/payroll/fiscal.ts:5`. Identidad por detalle de empleado, secuencia y cupo comercial, outbox y recuperación FE001. Pendiente: Proveedor real FE002 bloqueado. Resolución utilizada como fixture técnico, sin afirmar exigencia DIAN de esa resolución para nómina.
- **Notas de ajuste — Preparación heredada restringida**: `apps/api/src/services/fiscal/prepare.ts:40`. Tipo ajuste_nomina, CUNE, vínculo a original y outbox comunes FE001 conservados. Pendiente: Sin nueva política de sustitución/eliminación ni efectos contables: permanece manual_review; no se declara completado.
- **Privacidad fiscal — Refuerzo**: `apps/api/src/routes/fiscal.ts:24`. Detalle/evidencia salarial requiere permisos de nómina, incluidos UUID mayúsculos/codificados; listado general excluye nómina. Pendiente: Métricas agregadas FE existentes no equivalen a autorización salarial; falta evaluación independiente en staging.
- **Interfaz — Implementada local**: `apps/web/src/components/PayrollIntegrityPanel.tsx:4`. Flujo empleado→novedades→borrador→revisión→aprobación; fórmulas, errores, recuperación e historial. Pendiente: Mapeo contable y preparación fiscal se configuran por API local revisada; no UI completa de administración normativa.
- **Desprendibles e informes — JSON/CSV sintéticos**: `apps/api/src/routes/payroll-integrity.ts:20`. Exportaciones autorizadas precisas, aviso simulado y CSV protegido. Pendiente: No nuevo certificado laboral, PILA ni XML firmado. PDF heredado no es representación de aceptación DIAN.
- **Doravia AI — Contratos conservados restringidos**: `apps/api/src/services/ai/tools.ts:8`. Reutiliza permisos/contratos existentes; UI explica determinísticamente cálculos y fuentes. Pendiente: Herramientas salariales IA siguen bloqueadas: privacidad/reglas no validadas. No modelo liquida ni ejecuta operaciones.
- **Límites y comercial — Conservado**: `apps/api/src/services/payroll/service.ts:30`. SUB/COM para empleados y producto; documentos por ledger FE/COM, no pool paralelo. Pendiente: NULL no garantiza ilimitado.16 planes/4paquetes/precios intactos. Cupo fiscal real y habilitación pendientes.
- **Esquema — Aditivo**: `packages/db/src/payroll-integrity.ts:3`. 6 tablas, índices compuestos, FKs multiempresa, snapshots/eventos inmutables y detalles aprobados protegidos. Pendiente: No recalcula ni promueve registros heredados; lectura histórica conservada.

## Hallazgos heredados y correcciones

El calculador legado usa Number, jornada42h desde1julio2026 y divisor semanal×52/12; se mantiene para lectura/pruebas históricas, **no se presenta corregido ni se habilita comercialmente**. Los servicios calcular/aprobar/emitir heredados quedan restringidos a los fixtures explícitos FE anteriores; no habilitables contra DB remota. El nuevo motor usa calendario15julio y política sintética explícita. El flujo antiguo podía dejar detalles parciales, asignar salario mensual en quincena y marcar emitida con fallo contable: el circuito nuevo no lo ejecuta. No se borra código histórico para aparentar cumplimiento.

Alta empleado+contrato, cierre/creación de contrato y retiro se agrupan atómicamente. El período nuevo se crea bajo exclusión empresarial y rechaza todo mes ya ocupado, incluso quincenas. El ciclo anterior de emisión HTTP/best-effort y su incremento de número no se usa; numeración nueva exclusivamente FE bajo bloqueo de scope, sin count()+1. No se asignan consecutivos nuevos para envíos ambiguos.

## Normativa, vigencias y limitaciones

Ver matriz-normativa.json/CSV. Se consultaron fuentes oficiales y se detectó derogatoria de Circular101/2025 en anotación MINTIC por Resolución2708/2026. No se adopta su fórmula como fundamento vigente autónomo. La apertura de la Resolución2708 devolvió502; se distingue resultado indexado de lectura directa y se conserva el bloqueo. Función Pública y Cancillería tuvieron aperturas fallidas; fuentes oficiales alternativas permitieron comprobar calendario y tasas generales. La consulta no acredita revisión laboral especializada ni cumplimiento2026 completo.

- [Ley2101/2021 art3](https://cancilleria.gov.co/sites/default/files/Normograma/docs/ley_2101_2021.htm): Reducción gradual:47 desde2023-07-15;46 desde2024-07-15;44 desde2025-07-15;42 desde2026-07-15. Tratamiento: Calendario determinista probado; no aplica automáticamente a todos los regímenes.
- [Ley2466/2025 arts10,13,14](https://normograma.sena.edu.co/compilacion/docs/ley_2466_2025.htm): Nocturno19h desde seis meses de sanción2025-06-25; descanso80% desde2025-07-01,90% desde2026-07-01,100% desde2027-07-01 en gradualidad. Tratamiento: Tipos clasificados y fixtures; no calendario festivo ni combinaciones automáticas.
- [CST168 y167A](https://apps.procuraduria.gov.co/Normograma/compilacion/docs/codigo_sustantivo_trabajo.htm): Texto consolidado consultado2026-11-30; extraordinario ordinario máximo2h/día y12h/semana, excepciones requieren revisión. Tratamiento: Multiplicadores1.25/1.75, recargo0.35; exclusividad no significa sumar recargos sin validar horario.
- [Circular101/2025, anotación de derogatoria por Resolución2708/2026](https://normograma.mintic.gov.co/mintic/compilacion/docs/circular_mintra_0101_2025.htm): No tratarla como fundamento vigente autónomo al corte. Tratamiento: Divisor explícito del fixture210, no activación comercial; evidencia pública anotada exige revisión especializada.
- [Resolución2708/2026](https://sisjur.bogotajuridica.gov.co/sisjur/normas/Norma1.jsp?i=193993): Resultado oficial indexado; apertura directa502. Anotación oficial MINTIC sí consultable. Tratamiento: Limitación documentada: no declaración de revisión integral del texto ni fecha efectiva de publicación inferida.
- [Orientación oficial Minsalud](https://www2.minsalud.gov.co/Lists/FAQ/DispForm.aspx?ID=15): Referencia general, no validación de todos los supuestos2026. Tratamiento: 4% trabajador como caso estándar sintético; exoneraciones/IBC/ARL/topes pendientes.
- [Orientación oficial pensiones; requiere contraste de vigencia y situación individual](https://www.minsalud.gov.co/salud/Documents/Contenidos/sistema-general-pensiones.aspx): No se presume resuelta aplicación de reformas/solidaridad por leer una tarifa histórica. Tratamiento: Bloquea4mínimos en fixture, integral/alto riesgo/especiales; no PILA real.
- [DIAN nómina electrónica; Resolución13/2021 compilada](https://www.dian.gov.co/impuestos/Paginas/Sistema-de-Factura-Electronica/documento-soporte-de-pago-de-nomina-electronica.aspx): Página oficial consultada; contratos técnicos requieren proveedor y anexo aplicable. Tratamiento: Un documento por detalle; CUNE simulado rotuladoSIM; HTTP no aceptación.
- [Resolución227/2025, sección1.5.3.5.1](https://normograma.dian.gov.co/dian/compilacion/docs/resolucion_dian_0227_2025.htm): Texto consolidado consultado2026-11-30; revisar modificaciones/anexo para habilitación. Tratamiento: Generación, transmisión y validación independientes. FE002 no ejecutada.
- [Valores y bases específicos no verificados integralmente en esta tarea](https://www.dian.gov.co/): Desconocida para activación definitiva. Tratamiento: Valores del test no son tarifas legales. Bloqueo comercial/laboral; requiere matriz especializada por régimen y año.

## Fórmulas y ámbito de cálculo

Importes exactos en centavos BigInt; tasas escaladas4decimales y división racional con redondeo medio alejándose de cero heredado FIN. JSON usa cadenas decimales, no float. Fuente de salario: empleado y contrato coincidentes y vigentes durante todo mes; una alta/retiro parcial o contrato superpuesto bloquea. Hasta100 empleados; max_empleados debe ser explícito y suficiente. El motor puro admite días autorizados, pero el servicio persistente solo mensual completo30d del fixture; no está implementada liquidación quincenal real.

- Salario sintético: salario mensual×días autorizados/30.
- Extra diurna/nocturna: salario/divisor revisado×horas clasificadas×1.25/1.75. Recargo nocturno×0.35; descanso usa gradualidad documentada. No clasifica horarios o festivos a partir de texto.
- Salud/pensión ordinarias del fixture:4% de devengado salarial. No se adopta este supuesto para regímenes o IBC especiales. Desde4mínimos configurados se exige revisión de solidaridad. Integral/alto riesgo/servicios/aprendiz/público bloqueados.
- Transporte: importe y elegibilidad explícitos del fixture, no inferidos solo de salario. Retención monetaria requerida; ausencia nunca equivale a0. No depuración automática art383/PILA.
- Neto = devengado+auxilio−salud−pensión−retención−otras deducciones autorizadas; negativo rechazado.
- Aportes empleador y provisiones: bases/tasas explícitas del fixture. La preparación aritmética y su asiento balanceado NO acreditan metodología legal de cesantías/intereses/prima/vacaciones o exoneraciones. No se aprueban estas políticas.

Fixture independiente: salario2000000, auxilio100000, descuentos80000+80000=>neto1940000; comisión0.30=>neto1940000.28. Esos valores **no son mínimo ni auxilio legal2026**. No hay tarifas legales anuales sembradas por NOM001. Matriz de casos y resultados reales en tests/logs.

## Integridad, revisión y contabilidad

Máquina local draft→reviewed→approved→posted→reversed; snapshot nunca se sobrescribe. Cada recalculo crea nueva versión bajo bloqueo, con hash de empleados/contratos/novedades/política. Cambios posteriores invalidan revisión y aprobación anterior; solo última versión. Aprobación copia detalle a tablas existentes y lo vuelve inmutable para períodos gestionados, sin promover históricos.

La causación usa postFinancialEntry FIN, período abierto, cuentas propias activas con tipo/naturaleza esperados y mapping explícito revisado sintético; no PUC hardcodeado. Cabecera/líneas, vínculo del período, estado y recibo idempotente se confirman juntos. Fallo tardío revierte todo. Gastos de salario, aportes y provisiones se equilibran contra pasivos, retención y otras deducciones. No se oculta error contable ni se marca emitida. Reversión crea asiento inverso y conserva original; no equivale a cancelar nómina fiscal. Registro de pago **solo simulado**, acotado al neto y deduplicado; no movimiento bancario/caja ni asiento de pago. Ese alcance permanece pendiente.

## Integridad fiscal y cupos

Nómina posteada produce detalle inmutable por empleado. preparePayrollFiscal llama al motor FE para identidad por tenant/tipo/detalle, contenido inmutable, numeración concurrente, cupo comercial por tipo documental, outbox, lease y recuperación. No transacción abierta durante HTTP; simulador representa aceptación externa separada. Local_policy nom001_existing verifica asiento FIN1 ya existente y registra efectos sin volver a contabilizar. No escribe estadoDian=emitida ni cude ficticio en la tabla legada. IdentificadorSIM-CUNE solo evidencia sintética. HTTP200 sin prueba queda pendiente. Respuesta perdida se consulta/reconcilia; no reenvío ni segunda numeración/consumo.

Las resoluciones/fiscal scopes existentes se usan como **fixture técnico**; no se afirma que DIAN exija esa resolución para numeración de nómina. Contratos, XML, firmas, anexos, habilitación, plazos y proveedor se validarán posteriormente sin ejecutar FE002. Notas ajuste conservan circuito FE y vínculo a original, pero efectos/políticas pendientes permanecen manual_review. No se declara terminado el flujo de ajuste.

## UX, privacidad e IA

Panel ERP integrado en períodos: empleado/contrato→novedades→cálculo→fuentes/fórmulas→revisión→aprobación sintética. JSON/CSV y detalle revisable; errores comprensibles y consulta de recuperación. Intención usa protocolo compartido FIN; localStorage solo clave/digest/estado, nunca salarios o texto de novedad. Reintentar mismo contenido conserva clave; contenido diferente bajo clave pendiente se rechaza. No se rota silenciosamente clave por recarga o desconexión.

Snapshots/resultados salariales cifrados con AES existente; auditoría sin montos, cédulas o bancos. Memoria/IA no recibe salarios reales; contratos nomina.aggregate/periods/pending permanecen bloqueados. La explicación en UI procede del cálculo determinista; no se inventa un asistente salarial listo. Nómina integral, consultas agregadas AI y privacidad específica requieren validación NOM posterior/AI autorizado. Ejecutar IA financiero sigue deshabilitado.

## Esquema y compatibilidad

Migración aditiva: nom001_policies,novelties,runs,calculations,events,payments; índices de pertenencia y consulta; FKs compuestas; triggers de inmutabilidad y estado. No eliminación/backfill/recalculo de históricos, no cambio de contratos comerciales,16 planes/4paquetes, ledger COM o FE ni políticas FIN pendientes. DDL repetible; histórico comparado en base separada. Nuevos triggers solo congelan detalles pertenecientes a un run nuevo aprobado. Los registros previos siguen legibles.

## Resultados, incidentes y validación

Se publican únicamente conteos ejecutados, en test-results.json y DELIVERY.json; logs completos persistentes de instalación, typechecks, suites, builds, migraciones, navegador y fallos. Pruebas locales con proveedores simulados no demuestran calidad OCR/IA ni aceptación fiscal real. Ningún caso heredado se elimina/omite para pasar; las ejecuciones fallidas con suites no iniciadas o saltadas por error de setup se identifican como fallidas, no como validación.

## Requisitos OPS001/QA001 y decisión de salida

OPS001: espacio reservado y alarmas, volúmenes persistentes, claves/rotación de cifrado, backup/restauración y separación de logs; worker fiscal y leases, límites/pool, cron seguro, restauración reproducible de PG tras reinicio. No poner originales en SHM ni reiniciar el entorno para aliviar espacio sin preservar evidencia.

QA001: contador/especialista laboral valida matrices por régimen y año, contratos, incapacidad/licencias/vacaciones/liquidación final, PILA/retención, mínimos/auxilios/topes, exoneraciones, provisiones/IBC y calendarios. Fixtures independientes oficiales, revisión privacidad salario y nómina individual, recuperación fiscal por empleado y ajuste, revisión de exportaciones/PDF, accesibilidad integral y carga. Validar en staging autorizado; nunca producción desde esta tarea.

GO técnico **condicionado al alcance local sintético probado**, no al objetivo de nómina integral. GO seguridad únicamente regresión local, pendiente revisión independiente. NO-GO laboral, contable certificado, fiscal, comercial y productivo. Bloqueos P0 no se cierran por pasar tests. Antes de comercializar se requieren reglas y políticas especializadas, datos históricos conciliados, proveedor/habilitación fiscal, privacidad y QA operacional. No se habilitan contrataciones ni cobros.


## Cierre de recuperación — 5 diciembre2026

El workspace original estaba disponible en la misma rama, HEAD baseAI003 y cambios pendientes conservados; se capturaron parche binario y archivos nuevos antes de continuar (recovery-validation/recovered-tracked.patch y recovered-untracked.tar.gz). Los13 hashes previos se verificaron otra vez; no se reconstruyó automáticamente código perdido. El estado confirmado al reanudar fue770 unitarias y657PG+1fallida, no658 aprobadas.

Se corrigió exclusivamente la invocación del simulador en el nuevo test: segundo argumento del worker es límite y tercer argumento opciones. La prueba ahora exige envío simulado comprobado y estado ambiguo antes de reconciliar; HTTP-only exige send_calls=1. No se debilitó el contrato del worker ni la aceptación fiscal. Se añadió bloqueo de reversión contable cuando existe documento fiscal y no hay política de ajuste aprobada. El PDF heredado queda bloqueado en períodos gestionados NOM001 para evitar presentar liquidaciones sintéticas como comprobantes de pago; JSON/CSV conservan precisión y avisos.

### Resultados verificables

- **770 unitarias +659 PostgreSQL =1.429 pruebas aprobadas**, sobre1.326 heredadas. Se añaden56 unitarias y47 PostgreSQL. Ninguna fuente heredada modificada. Logs finales recovery-validation/final-checks/unit-final.log, postgres-7-final.log y postgres-8-final.log.
- Node22.23.5, pnpm11.13.1, instalación congelada y lockfile intacto. Typechecks API/ERP/POS/migraciones, builds ERP/POS aprobados. Typecheck adicional de nuevos tests incluye declaraciones globales de nómina, sin ocultar errores. Evidencia completa en recovery-validation/final-checks y typecheck-*-final.log.
- Migraciones repetidas bajo lock coordinador por base. Compatibilidad histórica sobre fuente exactaAI003:18 tablas, columnas originales y fingerprints de filas conservados en dos migraciones. El fixture incluye nómina histórica y suscripción explícita; no contiene asientosv0 nuevos. La entregaAI003 conserva su validación previa de asientosv0; no se atribuye ese resultado a este fixture nuevo.
- La primera preparación histórica falló porque el fixture omitía features requerido; otra detectó backfill SUB001 de una suscripción que el fixture no había creado. Se conservaron ambos fallos. La validación definitiva partió de otra base exclusiva con datos coherentes y sin modificar la migración heredada ni borrar la base fallida.
-18 comprobaciones de navegador/sintaxis para landing y catálogo comercial aprobadas, sin habilitar compras.
-7 escenarios de navegador principal y2 suplementarios de novedad aprobados: APIs de nómina/PG reales locales, buildERP real, shell interceptado, sin proveedores o IA. Capturas escritorio/móvil/tablet oscuro, fórmulas, estado, exportación, recarga e aislamiento. Comisión0.30 y neto1940000.28 desde UI, con referencia no guardada en localStorage. No se afirma prueba de UX humana ni accesibilidad integral.
- Fuentes oficiales SENA, MINTIC y DIAN reconsultadas5diciembre; respuesta conservada en official-source-recheck.json. La anotación de derogatoria de Circular101 permanece; no se transforma en aprobación laboral de políticas.

### Relojes y reproducibilidad: limitación pendiente QA001

La ejecución con fecha real5diciembre falló en dos casos heredados SEC004/AI003 que esperan noviembre2026. No se ocultaron ni se alteraron. Controlar solo el reloj PG produjo desfases con JavaScript; congelar ambos impidió comprobar correctamente dos caducidades AI001. Se conservaron esas ejecuciones fallidas.

La configuración final aplica **el mismo desplazamiento constante al reloj de PG y al Date de Vitest, ambos avanzando a velocidad real**, anclado en29noviembre2026. TLS y relojes monotónicos no cambian; no hay esperas o controles omitidos, ni pruebas saltadas en las ejecuciones aprobadas. Se repitió la suite completa. Esto acredita el alcance con fixtures temporales controlados, **no portabilidad del CI normal con cualquier fecha real**. QA001 debe hacer explícitas las fechas de esos fixtures antes de dar GO a CI portable. RUN-VALIDATION.md y clock-offset.json permiten reproducir y distinguir simulación temporal de capacidad productiva.

Durante la preparación histórica, pnpm intentó recrear node_modules por enlaces entre checkouts. Se detuvo la instalación afectada y se restauraron exactamente las dependencias mediante frozen-lockfile con almacenes temporales separados. No cambió código/lockfile/versión ni evidencia original. Para historia se usaron binarios directos desde el checkout base. No se desactivó TLS: los errores de certificado al ejecutar el gestor con reloj falso quedaron registrados, y el bootstrap final no altera el reloj nativo TLS.

### Bloqueos y siguiente trabajo

1. Laboral: matriz de reglas por año/régimen, mínimo/auxilio/UVT y retención integral, PILA/IBC/solidaridad/exoneraciones, incapacidades, licencias, vacaciones, terminación y métodos legales de prestaciones/provisiones. Los números del fixture siguen sin valor normativo.
2. Contable: validar mapping y bases, pagos definitivos/conciliación, ajustes y reversiones fiscales. La partida doble sintética no certifica política contable ni pago.
3. Fiscal: FE002, contrato/anexo, habilitación, firma/XML, evidencia real y política de notas. No se contrató proveedor ni se emitió documento.
4. Seguridad: revisión independiente de privilegios salariales, datos/retención, exportaciones y logs heredados. Sin autorización de IA salarial ni ejecución autónoma.
5. QA001/OPS001: fixtures temporales portables, staging autorizado, restauración, observabilidad, carga, backups, disponibilidad y persistencia. No declarar cerradosP0 únicamente por pasar pruebas.

### GO/NO-GO por área

| Área | Decisión | Límite |
|---|---|---|
| Técnico local | GO condicionado | Alcance sintético implementado y probado. No nómina integral; CI portable con fecha real pendienteQA001. |
| Laboral | NO-GO | Reglas/especiales y parámetros reales no aprobados. |
| Contable | NO-GO certificado/productivo | Causación y reversión sintéticas validadas; políticas/pagos reales pendientes. |
| Fiscal | NO-GO | Solo simulaciónFE001, sin proveedor/habilitación/ajuste completo. |
| Seguridad | GO condicionado local | Regresiones sintéticas, pendiente revisión independiente/staging; no autorización global productiva. |
| Comercial | NO-GO | No habilitar nómina como completa ni cambiar catálogo/precios. |
| Productivo | NO-GO | Sin despliegue; infraestructura, reglas, seguridad, fiscal yQA pendientes. |


## Archivos modificados

- `apps/api/src/__tests__/helpers/payroll-fixture.ts:1`
- `apps/api/src/__tests__/payroll-integrity.integration.test.ts:1`
- `apps/api/src/__tests__/payroll-integrity.test.ts:1`
- `apps/api/src/routes/fiscal.ts:1`
- `apps/api/src/routes/nomina.ts:1`
- `apps/api/src/routes/payroll-integrity.ts:1`
- `apps/api/src/services/fiscal/authority.ts:1`
- `apps/api/src/services/fiscal/effects.ts:1`
- `apps/api/src/services/fiscal/prepare.ts:1`
- `apps/api/src/services/fiscal/queries.ts:1`
- `apps/api/src/services/fiscal/worker.ts:1`
- `apps/api/src/services/nomina.service.ts:1`
- `apps/api/src/services/payroll/calculation.ts:1`
- `apps/api/src/services/payroll/fiscal.ts:1`
- `apps/api/src/services/payroll/service.ts:1`
- `apps/web/src/components/PayrollIntegrityPanel.tsx:1`
- `apps/web/src/pages/NominaPeriodos.tsx:1`
- `docs/NOM-001-PAYROLL-INTEGRITY.md:1`
- `docs/development/DELIVERY_PROTOCOL.md:1`
- `docs/development/DEVELOPMENT_PROTOCOL.md:1`
- `docs/development/QA_PROTOCOL.md:1`
- `docs/development/ROADMAP.md:1`
- `docs/development/SECURITY_PROTOCOL.md:1`
- `packages/db/src/migrate.ts:1`
- `packages/db/src/payroll-integrity.ts:1`
- `packages/shared/src/financial-intent.ts:1`
