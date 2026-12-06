import json,pathlib,csv,html,os,subprocess
root=pathlib.Path(__file__).resolve().parents[2];out=pathlib.Path('/workspace/nom-002-evidence');bench=json.loads((out/'benchmark-final/payroll-benchmark.json').read_text());norm=json.loads((out/'matriz-normativa.json').read_text());refs=[]
for file,needle in [('apps/api/src/services/payroll/reviewed-calculation.ts','export function calculateReviewedPayroll'),('apps/api/src/services/payroll/reviewed-calculation.ts','export function settlementPreview'),('apps/api/src/services/payroll/reviewed-period.ts','export async function createReviewedPeriod'),('apps/api/src/services/payroll/service.ts','knownInterest'),('apps/api/src/services/payroll/payment.ts','export async function postSimulatedPayrollPayment'),('apps/api/src/services/payroll/payment.ts','export async function reconcilePayrollPayment'),('apps/api/src/services/payroll/presentation.ts','export async function payrollPDF'),('apps/api/src/services/payroll/fiscal.ts','export async function preparePayrollAdjustment'),('apps/api/src/routes/nomina.ts','The tenant payroll lock'),('packages/db/src/migrations/payroll.ts','export const payrollSchemaMigrations'),('packages/db/src/migrations/payroll-payment.ts','export const payrollPaymentMigrations'),('apps/web/src/components/ReviewedPayrollPeriodForm.tsx','export function ReviewedPayrollPeriodForm')]:
 s=(root/file).read_text();refs.append({'file':file,'line':s[:s.index(needle)].count('\n')+1,'symbol':needle})
(out/'source-references.json').write_text(json.dumps(refs,indent=2));reference='\n'.join(f"| `{r['file']}:{r['line']}` | {r['symbol']} |"for r in refs)
functions=[('Empleados/contratos','Parcial heredado + corrección cupo concurrente','No constituye validación jurídica del contrato'),('Mensual/quincenal','Implementado candidatoV2 con hechos explícitos','Cierre PILA/redondeo conjunto mensual pendiente'),('Ingresos/retiros parciales','Implementado candidato con días revisados y límites contractuales','Días31/febrero y múltiples contratos requieren política'),('Comisiones/extras simples','HeredadoNOM001','Clasificación/divisor y régimen revisados; no combinados automáticos'),('Recargos combinados','Bloqueado','Faltan clasificación y política suficientemente verificadas'),('Prima/cesantías/provisiones','V2 exacto con bases explícitas','Bases variables y elegibilidad no inferidas'),('Intereses','V2 acumulado menos ya causado','Saldos históricos explícitos; guardia contra duplicar lo contabilizado'),('Vacaciones','Causación/fracción/provisión candidata','Disfrute, calendario y ajustes bloqueados'),('Incapacidad/licencias','Bloqueado','Certificados, origen, IBC y reglas específicas pendientes'),('Seguridad social','Simulación heredada parametrizada','IBC integral, exoneración, solidaridad y transición pensional no certificados'),('Retención','Parámetro explícito heredado','Depuración/procedimientos y motor normativo integral pendientes'),('Liquidación definitiva','Vista previa de componentes conocidos','Neto e indemnizaciónNULL; ejecución definitiva bloqueada'),('Contabilización','Transaccional/revisada/simulada','Mapeo requiere aprobación especializada'),('Pagos','Nuevos pagos contables simulados idempotentes','No banco; disponibilidad real desconocida; reversión pagada restringida'),('Conciliación','Registros simulados frente a asientos y saldo','No conciliación bancaria real'),('Fiscal/ajustes','Preparación FE001 simulada referida al original','Efectos de ajuste restricted; FE002/emisiónreal bloqueados'),('PDF/CSV/JSON','Autorizados y rotulados simulación','No certificado, prueba de pago o aceptaciónDIAN'),('IA','Resumen determinista autorizado, sin llamada externa','Herramientas salariales del modelo siguen restringidas'),('UX','Formulario candidato, historial, revisión y PDF','Flujo técnico parcial; configuración inmutable sin edición/reparación general')]
with(out/'matriz-funcional.csv').open('w')as f:w=csv.writer(f);w.writerow(['componente','estado','limite']);w.writerows(functions)
(out/'matriz-funcional.json').write_text(json.dumps([dict(componente=a,estado=b,limite=c)for a,b,c in functions],indent=2,ensure_ascii=False))
with(out/'mediciones.csv').open('w')as f:
 w=csv.writer(f);w.writerow(['employees','repeat','elapsed_ms','process_user_cpu_ms','process_system_cpu_ms','RSS_peak_sampled','heap_after'])
 for r in bench:
  for v in r['iterations']:w.writerow([r['employees'],v['repeat'],v['elapsed_ms'],v['process_user_cpu_ms'],v['process_system_cpu_ms'],v['RSS_peak_sampled'],v['heap_after']])
measure='\n'.join(f"| {v['employees']} | {v['median_ms']:.2f} | {v['maximum_ms']:.2f} | {max(x['RSS_peak_sampled']for x in v['iterations'])/1048576:.2f} |"for v in bench)
report=f'''# NOM-002 — Nómina colombiana: entrega candidata

Fecha6diciembre2026. Base `2b2843ff1a9d9d3714e070e1df40c6f2bd75b81e` de SCALE002; rama `feat/nom-002-payroll-completion`. SHA final, hashes y verificación en DELIVERY.json. Sin push, PR, despliegue, producción, datos/credenciales reales, cobros, emisiones o IA facturable. FE002 no ejecutada; precios/planes/contratos comerciales no modificados.

## Resultado y límite de la entrega

Se amplió el circuito candidato de NOM001 con configuración V2 cifrada e inmutable, mensual/quincenal, días parciales explícitos, bases de prestaciones y acumulados revisados, pago contable simulado con referencia tipada, conciliación local, PDF autorizado y preparación de ajuste FE001. Se corrigió una carrera en la creación de empleados: el cupo se comprobaba antes de adquirir el bloqueo de nómina. Ahora cupo y alta empleado/contrato comparten transacción y autorización vigente, sin adquirir otra conexión del pool.

**No es nómina integral legal ni está lista para comercialización.** Permanecen esenciales bloqueados: incapacidad/licencias, disfrute de vacaciones, recargos combinados, IBC/exoneraciones/solidaridad y transición pensional, retención integral, indemnizaciones/neto final, PILA, reversión pagada y contenido/efectos fiscales de ajustes. No se marcan como implementados porque exista un flag, un formulario o una fuente. GO local no cierra estas brechas.

## Base y preservación

SHA y DELIVERY de SCALE002 comprobados;17bundles previos verificados por SHA256. Árbol limpio al inicio, rama independiente, git fsck. Todas las59fuentes heredadas de pruebas/contratos permanecen byte a byte. Bootstrap, versiones de migración ya existentes, seeds canónicos, catálogo y lockfile intactos; evidencia preservation-final.json. Las pruebas usan planes aislados de fixture, sin modificar el catálogo de16planes/cuatro paquetes ni habilitar altas comerciales.

## Arquitectura

Empleados/contratos propios → configuración candidata del período → novedades con evidencia → cálculo determinista → snapshot cifrado y versión → revisión/hash → aprobación → causación/provisiones → pago contable simulado/conciliación → preparación fiscal FE001. Se reutilizan payrollAccess/mutate, financialOperation/postFinancialEntry, ledger COM002, suscripciones y motor fiscal; no se crea otro gateway/ledger ni SQL para modelos.

NOM001-v1 permanece para períodos existentes. Solo un período con configuración NOM002 usa motor V2. Sus bases/días no se infieren del precio, promedio comercial o historial incompleto. Quincenas1/2 no se solapan con mensual ni con el mismo ciclo. Contratos múltiples o inconsistentes, días superiores al segmento y configuración incompleta se rechazan antes de persistir una liquidación parcial. No se recalculan históricos.

El modelo utiliza centavos BigInt y división half-up de FIN002. Esto acredita aritmética de los casos sintéticos, **no aproximaciones PILA**, ni aprobación del método contable/laboral. Se conserva registro de fuente, fórmula, versión, alcance y limitaciones.

## Investigación normativa

Matriz normativa con28temas, URLs oficiales, artículos, fechas, bases, excepciones, ejemplos y estado; CSV/JSON y HTML móvil. Consulta6dic2026. Diferenciar referencia oficial verificada de revisión completa de aplicabilidad: ninguna fuente o campo review aprueba una política.

Hallazgos relevantes: Decreto0159/2026 fija valor transitorio de1.750.905COP, posterior al antecedente1469/2025; auxilio1470/2025 publica249.095COP. No se siembran automáticamente en históricos o políticas activas. Ley2101/2021 y2466/2025 contienen gradualidad de jornada y recargos, incluido100% de descanso desdejulio2027; no se adopta salario/UVT2027 desconocido.

CST168 exige tratar exclusividad de recargos y regímenes antes de combinar; no sumar porcentajes automáticamente. Resolución13/2021 de nómina electrónica aparece compilada en227/2025: no tratar un antecedente aislado como contrato vigente completo. UVT2026 publicada52.374COP (Resolución238/2025); retención exige depuración/procedimiento individual, no únicamente multiplicar una tabla.

La investigación pensional encontró sentenciaC264/2026 y autos posteriores con alcances/fechas que requieren lectura jurídica conjunta. No se extrapola la suspensión2025 a todas las fechas ni se activa un régimen desde resúmenes de búsqueda. Solidaridad, transición y afiliación siguen pendientes. Valores de fixtures, incluida retención0, son datos sintéticos explícitos; nunca evidencia de obligación real cero.

Fuentes principales: Jurinfo/CST, FunciónPública, Presidencia/Cancillería, UGPP, MinisterioSalud, MinisterioJusticia, CorteConstitucional y DIAN. La matriz detalla qué textos consolidados, modificaciones y excepciones faltan por verificar. No se afirma exhaustividad legal.

## Fórmulas candidatas y ejemplos independientes

Base salarial del pago: salario mensual*días revisados/30; días expresos y elegibilidad deben revisarse. Prima y cesantías: base mensual autorizada*días servicio/360. Vacaciones provisionadas: base propia*días/720; fracción de días causada se conserva como servicio/24, no saldo de disfrute disponible.

Intereses: saldo cesantías del año*días del año*12/36000 menos intereses ya causados. No equivale a1% mensual del salario para una liquidación definitiva. Fuente de fórmulas: MinisterioJusticia LegalApp y normas citadas; bases variables/auxilio requieren aplicabilidad individual.

Ejemplo de base3M por180días: prima1,5M y cesantías1,5M; vacaciones750.000; intereses sobre1,5M por180días90.000. Si prima ya pagada500.000 y salario pendiente100.000, subtotal conocido3.440.000; indemnización, deducciones y neto final permanecenNULL. Los tests no sustituyen revisión de la causa de terminación.

Para el fixture mensualV2, base prestaciones2,1M, vacaciones2M y30días: prima175.000, cesantías175.000, vacaciones83.333,33 e interés1750 con saldo anual175.000/días30/apertura0. Se distinguen dato extraído, parámetro revisado y resultado. Una apertura inferior a lo ya contabilizado bloquea el cálculo/aprobación; no duplica intereses ni corrige históricos con heurísticas.

## Matriz de implementación

| Componente | Estado | Límite |
|---|---|---|
{chr(10).join('| '+a+' | '+b+' | '+c+' |'for a,b,c in functions)}

Configuración inmutable implica una limitación operativa real: no hay edición general segura ni procedimiento completo para corregir una configuración errónea o aprobación que queda bloqueada por cambios posteriores. No borrar por SQL ni eludir solapamientos; requiere una revisión/versionamiento posterior aprobado. Esto es un bloqueo para declarar ciclo integral recuperable en todos los casos.

## Integridad contable y fiscal

Causación/provisiones reutilizan NOM001/FIN001/002, partida doble, período abierto, consecutivo transaccional y snapshots. Pagos nuevos insertan registro, asiento con source_type `pago_nomina` y vínculo validado en una sola transacción. Se comprueba cuenta propia/activa/naturaleza, coincidencia con el crédito original del neto y saldo disponible de la obligación. Dos intenciones distintas no pueden excederlo. No se confirma disponibilidad bancaria ni se realiza una transferencia.

Conciliación distingue simulación solo registrada y simulación con asiento; saldo por pagar no es saldo bancario. `real_bank_settled` permaneceNULL. Los registros antiguos sin asiento no se convierten automáticamente en dinero pagado. Pago en período cerrado revierte inserción/asiento; repetición no duplica. Reversión de nómina con pagos/fiscalización permanece restringida hasta política aprobada.

Ajuste de nómina FE001: requiere original aceptado **simulado**, del run y empresa; reserva identidad/número/cupo por tipo y conserva referencia original. Se reutiliza outbox/recuperación sin proveedor real. Política local `restricted` y efectos financieros deshabilitados; no se afirma terminado reemplazo/eliminación fiscal ni recuperación de ajuste normativo. Nunca HTTP200=DIAN, ni PDF=CUNE real. NOM001 y FE001 siguen protegiendo resultados ambiguos y reintentos.

## Migraciones y compatibilidad

Nuevas versiones OPS002 `nom002/0003-reviewed-period-config` y `nom002/0004-simulated-payment-postings`. Se agregan dos tablas: configuración cifrada inmutable y vínculos de pago/asiento. La segunda versión amplía el guard financiero exclusivamente con la referencia tipada de pago de nómina; prueba unitaria comprueba que todos los segmentos previos del guard permanecen idénticos. Ningún checksum aplicado anterior se modifica.

Prueba histórica: clon real del bundle SCALE002, migrador anterior ejecutado directamente con Node/tsx,16planes canónicos insert-only, nómina NOM001-v1 y un asiento equilibrado sintéticos. Comparación de todas las151tablas originales, columnas/constraints/índices/secuencias: filas invariantes;153tablas después. Incluye tablas vacías sin presentarlas como casos poblados. Dump sintético, restauración a otra BD exclusiva, migración y repetición/concurrencia coinciden. Normalización de casts de constraints reutiliza helper OPS, no relaja controles. ResultadoV1 se lee sin recalcular y conserva su neto. Evidencias history-*.json/log y dump **solo sintético**, no backup productivo.

## Seguridad y privacidad

Se conservan SEC003/004 y permisos salariales NOM001: administrador modifica; contador autorizado consulta; vendedor o actor revocado no obtiene resultados/PDF. Contexto empresarial en servidor, referencias propias, idempotencia y locks. Cuenta ajena, empleado ajeno y contenido cambiado se rechazan. Nuevas bases/snapshots están cifrados; eventos solo referencias/tipo, no salarios o documentos personales. Maestro salarial numérico heredado en BD no se declara cifrado por esta tarea: IAM, almacenamiento, backups y retención productivos requieren verificación externa.

PDF por empleado: autorización antes de lectura y revalidación antes de respuesta; etiquetasSIMULACION yNO ES NOMINA CERTIFICADA comprobadas con pdftotext. Exportaciones existentes continúan. Resumen determinista solo agregado, sin llamada de IA ni créditos. No se habilitaron las herramientas salariales de modelos, escritura autónoma, permisos nuevos o transmisión externa.

## Experiencia y navegador

Build real ERP, API local real, fixtures sintéticos y red externa bloqueada; no API de producción ni mocks de autorización. Chromium390/1280 muestra consulta, historial, fórmulas, formulario candidato y PDF. Revisión/aprobación se ejecutó en retry1; retry2 respetó la aprobación ya existente, la verificó y completó creación/cálculo de primera quincena para3empleados. No se deshizo ni repitió aprobación para producir una captura. POS login y landing son smoke estáticos, no venta POS o auditoría UX completa.

Fallos preservados: primer fixture carecía de pool documental y recibió403 correcto; se agregó pool sintético, no se quitó middleware. Otro selector no encontraba etiquetaCiclo por nombre accesible ambiguo; se añadió aria-label y se repitió. PDF real descargado y textos extraídos. No se certifica accesibilidad completa, usabilidad con usuarios o nómina productiva. Capturas/PDF en browser-retry1/2 y resultados finales en browser-retry2/results.json.

## Medición sintética

Node22.23.5, pnpm11.13.1, PostgreSQL16.16 nativo; cgroup2CPU/8GiB, PGshared_buffers128MiB, almacenamientoPGtmpfs. Datos exclusivos `doravia_test_nom002_benchmark`, proveedores0llamadas. Cada tamaño tiene3repeticiones con nuevas intenciones de recálculo; preparación y lectura de verificación fuera del tiempo. Se comprobó cantidad y resultados de todos los empleados. CPU/RSS medidos son del proceso de cálculo y **excluyenPG**; muestreoRSS10ms puede omitir picos. No hubo suite/build concurrente durante medición final.

| Empleados | Mediana ms | Máximo ms | PicoRSS proceso MiB |
|---|---|---|---|
{measure}

No son percentiles confiables ni capacidad comercial, concurrencia empresarial o rendimiento de proveedor. Los valores anteriores preliminares se conservan; la entrega usa benchmark-final. No se pronostica producción desde tmpfs ni se ignoran los límites de SCALE002.

## Pruebas reales

Base1534:827unitarias+686PostgreSQL+21Node. Final **1578 =849unitarias+708PostgreSQL+21Node**;44nuevas(22unitarias,22PG).59fuentes heredadas idénticas. Nuevas pruebas de calendario, fórmulas/redondeos, saldos desconocidos, parcialidades, cifrado/inmutabilidad, duplicados, idempotencia, cupo HTTP concurrente, pagos concurrentes/cuentas ajenas/mapeos, rollback/período cerrado, reversión, privacidad, PDF y ajuste simulado.

TypechecksAPI/ERP/POS/migraciones, instalación congelada, buildsERP/POS, landing/navegador, migraciones repetidas y compatibilidad/restauración históricas aprobados. Logs validation-final.json más release identifican ejecuciones reales; versiones intermedias no se presentan como definición final. Warning vi.mock heredado permanece, sin deshabilitar controles.

Diagnóstico contable final: dos vínculos de pagos simulados a asientos, cero vínculos cruzados/invalidos y cero asientos de nómina/pago vacíos o desequilibrados entre los filtradosV1. Ver accounting-evidence.json. No certifica todo el historial contable ni bancos reales.

## Incidentes y almacenamiento

Se verificó espacio antes de instalaciones/pruebas. Una ejecución pnpm sobre clon con node_modules enlazado intentó reinstalar en el workspace y agotó disco; no llegó a ejecutar migración histórica. Se conservaron logs, se retiró exclusivamente caché parcial reproducible y se reinstaló frozen en tmpfs. Posteriormente se usó Node/tsx directo para el clon. También se conservan fixture sin seed canónico, error del comparador al tratar secuencias como lista y fallos de navegador; ninguno se oculta. Históricos/bundles originales permanecen persistentes. ZIP originalCOM002 sigue sin declararse recuperado.

## Referencias exactas de código

| Archivo:línea | Componente |
|---|---|
{reference}

Tests: `apps/api/src/__tests__/nom002-calculation.test.ts`, `nom002-payroll.integration.test.ts`; scripts de medición/historia en apps/api/scripts y scripts/nom002. Archivos completos cambiados en modified-files.json. Protocolos permanentes y ROADMAP actualizados.

## Decisiones, riesgos y siguientes verificaciones

P0 laboral: régimen/cronología pensional, IBC por novedades, exoneración/solidaridad, licencias/incapacidades, vacaciones disfrutadas, retención y liquidación definitiva/protecciones. Revisión especializada independiente de fixtures y pruebas con casos reales anonimizados solo mediante autorización futura; ahora no se usan datos reales.

P0 operativo: edición/versionamiento segura de configuración errónea, estados de aprobación bloqueada y saldos de apertura verificados; reconciliación quincenal/mensual y aproximacionesPILA. No arreglar por eliminación o recalcular históricos. NULL de límites heredados y adicionales no se ofrecen como capacidad ilimitada.

P0 fiscal: contrato/contenido/evidencias de ajustes, habilitación y proveedorFE002. No autoaprobar por contar con outbox. P0 contable: mapeos, bases de provisión, reversión de pagos y ajustes especializados. El pago simulado no acredita banco ni suficiencia de fondos.

OPS: roles mínimos, custodia/cifrado de backups, retención/recuperación de adjuntos y datos salariales, políticas de logs, pool/worker y almacenamiento real. QA: corpus independiente laboral/contable, selección de régimen/fechas, combinaciones y límites, pruebas de UX/accesibilidad con usuarios. IA mantiene privacidad y herramientas restringidas; no prometer asistente legal o cálculo autónomo.

## GO/NO-GO separado

- Técnico: GO local condicionado al alcance candidato probado; **NO-GO para declarar cerrado el ciclo funcional integral** mientras existan esenciales bloqueados.
- Laboral: NO-GO; fuentes y exactitud no constituyen aprobación especializada.
- Contable: GO aritmético/transaccional simulado; NO-GO de políticas/operación contable definitiva.
- Fiscal: NO-GO real; preparación y recuperación únicamente simuladas, FE002 pendiente.
- Seguridad: GO regresión local de los casos; NO-GO de acreditación productiva/IAM/privacidad externa.
- Comercial: NO-GO de nómina integral. Sin nuevas altas o cambios de precio/plan.
- Producción: NO-GO. No se realizó ni autorizó despliegue.

Manual: docs/payroll/NOM-002-MANUAL.md. Matriz normativa/funcional, logs, casos, capturas, mediciones, evidencias históricas y contables acompañan esta entrega. DELIVERY.json y bundle completo nuevo verificados por clon independiente/fsck; ZIP incluye17bundles anteriores y nuevo. SHA256 del ZIP externo evita autorreferencia.
'''
(out/'INFORME-NOM-002.md').write_text(report);(root/'docs/payroll/NOM-002-RESULTS.md').write_text(report)
(out/'NOM-002-informe.html').write_text('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NOM002 informe</title><style>body{font:16px system-ui;max-width:1000px;margin:auto;padding:16px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;line-height:1.5}</style><a href="NOM-002-matriz.html">Matriz normativa móvil</a><pre>'+html.escape(report)+'</pre></html>')
print('Spanish report, functionality matrix, measurements and references generated')
