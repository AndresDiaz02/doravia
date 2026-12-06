import pathlib,json,subprocess,re,html,csv
root=pathlib.Path(__file__).resolve().parents[2];out=pathlib.Path('/workspace/nom-003-evidence')
def ref(path,name=None):
 lines=(root/path).read_text().splitlines();i=next((i+1 for i,l in enumerate(lines)if name and re.search(r'function\s+'+re.escape(name)+r'\b',l)),1)
 return f'{path}:{i}'
functional=json.loads((root/'docs/payroll/NOM-003-FUNCTIONAL-MATRIX.json').read_text());norm=json.loads((out/'matriz-normativa.json').read_text())
for r in functional:
 parts=r['source'].split(':');r['source']=ref(parts[0],parts[1]if len(parts)>1 else None)
(out/'matriz-funcional.json').write_text(json.dumps(functional,ensure_ascii=False,indent=2))
with(out/'matriz-funcional.csv').open('w')as f:
 w=csv.DictWriter(f,fieldnames=list(functional[0]));w.writeheader();w.writerows(functional)
validation=json.loads((out/'validation-verified.json').read_text());restore=json.loads((out/'restore-final/full-restoration-proof.json').read_text());preserve=json.loads((out/'preservation-final.json').read_text())
changes=subprocess.check_output(['git','diff','--name-only'],cwd=root,text=True).splitlines()+subprocess.check_output(['git','ls-files','--others','--exclude-standard'],cwd=root,text=True).splitlines()
references={
 'rules':ref('apps/api/src/services/payroll/nom003/rules.ts','commonIncapacity'),'engine':ref('apps/api/src/services/payroll/nom003/calculation.ts','calculateCandidate'),'revision':ref('apps/api/src/services/payroll/nom003/versions.ts','createRevision'),'vacation':ref('apps/api/src/services/payroll/nom003/versions.ts','knownVacationUsage'),'payment':ref('apps/api/src/services/payroll/nom003/recovery.ts','reverseSimulatedPayment'),'month':ref('apps/api/src/services/payroll/nom003/recovery.ts','reconciliationMonth'),'privacy':ref('apps/api/src/services/payroll/nom003/privacy.ts','salaryProtectionCandidate'),'draft':ref('apps/api/src/services/payroll/nom003/privacy.ts','payrollInterchangeDraft'),'settlement':ref('apps/api/src/services/payroll/nom003/settlement.ts','reviewedSettlementPreview'),'access':ref('apps/api/src/services/payroll/service.ts','payrollAccess'),'approve':ref('apps/api/src/services/payroll/service.ts','reviewPayroll'),'post':ref('apps/api/src/services/payroll/service.ts','postPayroll'),'migration':'packages/db/src/migrations/payroll-closure.ts:1','fiscal':'apps/api/src/services/payroll/fiscal.ts:1','routes':'apps/api/src/routes/payroll-integrity.ts:1','UI':'apps/web/src/components/PayrollRecoveryPanel.tsx:1'}
report=f'''# NOM003 — Cierre funcional candidato de nómina colombiana

Fecha: 6 de diciembre de 2026. Repositorio AndresDiaz02/doravia. Rama local feat/nom-003-payroll-functional-closure. Base exacta NOM002: 05d83f275ee93cb870ee7da15ced166cfe465f02. SHA final y hashes: DELIVERY.json externo, emitido después del commit para evitar autorreferencias.

## Resultado ejecutivo

Implementación local ampliada y validada con datos sintéticos. 899 pruebas unitarias +731 PostgreSQL +21 contratos Node =1651 aprobadas. Se conservan las1578 heredadas y se añaden73 (50 unitarias,23 PostgreSQL). Los61 archivos fuente de pruebas heredadas permanecen byte a byte, junto con helpers, lockfile, migraciones congeladas y catálogo protegido. No se atribuyen a NOM003 correcciones FIN/SEC/FE/AI anteriores.

Hay recuperación versionada de configuraciones, novedades, bases y acumulados; resultados desconocidos bloquean aprobación; reversión de pagos exclusivamente simulados y de nómina; políticas candidatas de incapacidades, licencias, vacaciones, recargos y tabla383; conciliación de registros y vista previa parcial de liquidación definitiva. El resultado NO cierra una nómina integral legal. Persisten decisiones normativas, contables, PILA, protección de maestros y contratos fiscales.

No hubo push, PR, merge hacia main, despliegue, conexión productiva, datos/credenciales reales, cobro, emisión fiscal, consumo IA facturable, FE002 ni cambios de precios/planes. Main sigue en {preserve['main']}. Los18 bundles originales se preservaron y verificaron SHA256; el nuevo bundle y ZIP se verifican en la entrega. El ZIP original COM002 no se declara recuperado.

## Auditoría y alcance real

Matriz funcional:28 componentes, origen heredado/NOM003, estado, fuente y límites en matriz-funcional.json/CSV/HTML. La normativa contiene43 temas:28 heredados sin declarar revalidación universal y15 ampliaciones. Cada fila distingue incertidumbre normativa, alcance técnico y aprobación especializada pendiente. Encontrar una fuente no aprueba una política.

La investigación consultó fuentes oficiales de Cancillería, Función Pública, Presidencia, Corte Constitucional, DIAN, Ministerio de Salud, INS y compilaciones públicas. Los fragmentos/respuestas de herramientas se conservan en normative-*.json. Algunas aperturas no fueron accesibles; no se inventó su contenido ni se presenta una consolidación jurídica completa. Fuentes principales y decisiones:

- CST227, Decreto2943/2013/DUR780 art3.2.1.10, C543/2007: incapacidad común candidata,2/3 hasta90d,1/2 hasta180d, piso mínimo proporcional y primeros2d de empleador; base y continuidad certificadas. Extensiones y reconocimiento EPS requieren revisión. {references['rules']}.
- Ley776/2002 art3:100% de base revisada por incapacidad laboral, excluyendo día del accidente; no califica origen/IBL ni prórroga especial.
- CST51/53/57,236,186/189/192 y Ley1429/2010 art20: reemplazos de licencias ordinarias, vacaciones y compensación limitada con evidencia. No se deriva IBC o derecho desde una etiqueta; calendario y apertura revisados.
- CST168/179 y Ley2466/2025: clasificación exclusiva extra diurna/nocturna o nocturna ordinaria más descanso revisado, con base ordinaria ya pagada y divisor explícito. Comparten2h/día y12h/semana con otras extras. No se suman categorías incompatibles.
- ET383: tabla determinista sobre base mensual previamente depurada y UVT explícita. No implementa depuración integral, procedimiento2, excepciones ni cierre tributario.
- C264/2026 y Auto1353/2026: el texto primario distingue vigencia y entrada en funcionamiento prevista del sistema; permanece revisión individual/temporal. El motor no selecciona régimen automáticamente; perfil desconocido y fecha desde2027-04-01 mantienen bloqueo. No se declara resuelta la reforma pensional.
- DUR780 arts3.2.5.1/2 y Resol2388/2016 con modificaciones: hay reglas distintas por subsistema/novedad. Se exigen bases independientes revisadas. El borrador interno NO es layout PILA válido; códigos/operador/redondeo desconocidos permanecen NULL.

## Arquitectura y recuperación

No se crea otro motor financiero, gateway IA ni ledger comercial. Se reutilizan el decimal BigInt/centavos, financialOperation, postFinancialEntry, authorization SEC003/004, entitlements, FE001 y los guardas sintéticos existentes.

Flujo: configuración revisada → revisión cifrada/CAS → cálculo nuevo → revisión humana → aprobación si todos los componentes son conocidos → contabilización ordinaria sintética si existe política/mapeo → pago simulado. Corrección de contabilizado: reversar pago simulado → reversar asiento de nómina → nueva revisión → cálculo y aprobación nuevos. Ningún paso elimina originales o recalcula automáticamente períodos aprobados.

{references['revision']} compara revisión, último run y hash revisados, verifica pertenencia, ventana, empleados, fiscal y ausencia de posted no revertido. Conserva políticas originales; un override candidato de política queda versionado dentro de la definición cifrada y del snapshot nuevo, con vínculo al policy_id original. No cambia la fila original ni otras empresas/períodos. Las novedades se corrigen por proyección de reemplazo/anulación, no UPDATE. Nuevos acumulados y bases son entradas revisadas explícitas, no reconstrucción heurística.

El run anterior permanece inmutable y se marca sustituido mediante un registro nuevo. El encabezado del período es una proyección mutable: pasa a borrador y limpia su puntero actual a asiento, sin borrar el journal histórico. La nueva contabilización usa referencia tipada nomina_revision/run; conserva nomina/período para históricos. La API bloquea aprobar componentes NULL y publicar versiones obsoletas: {references['approve']}; {references['post']}.

La contabilidad especial de incapacidad, maternidad/paternidad y vacaciones NO utiliza el mapeo ordinario de gasto salarial: requiere definición de recobros EPS/ARL, provisiones y cuentas antes de contabilizar. Un cálculo candidato conocido puede revisarse/aprobarse sintéticamente, pero su contabilización especial sigue bloqueada. No se ocultaron errores mediante costo cero o mapeos improvisados.

{references['payment']} revierte el pago simulado con hash de contenido, fecha, motivo cifrado y una sola reversión. Si existía asiento, crea reversión FIN con importes originales y período abierto; si era registro sin asiento no inventa banco. Conciliación excluye registros revertidos y conserva todos los originales. No acredita saldo bancario real.

La conciliación mensual {references['month']} suma exactamente versiones vigentes, rechaza solapamientos y marca parcial si faltan quincenas, aprobaciones o componentes. No ajusta redondeos, topes, retenciones ni acumulados silenciosamente. monthly_adjustment y confirmación bancaria siguen NULL; PILA_ready=false.

## Cálculos y limitaciones explícitas

{references['engine']} utiliza valores monetarios decimales, redondeo racional por componente y límites de entrada. Separa salario trabajado, reemplazos de ausencia, aportes, retención, otros descuentos, prestaciones y neto. Bases desconocidas propagan NULL; neto negativo no se transforma en cero. Base certificada cero se rechaza. Las convenciones incompatibles entre calendario y días30 se bloquean en lugar de inferirse (por ejemplo ausencia integral de febrero con días28 frente a perfil30).

Vacaciones usan apertura revisada, fecha base y fechas hábiles explícitas. Consumos de V3 posted se suman por fecha y empresa; un snapshot antiguo nunca se promueve. Apertura debe incluir efectos legados conocidos. No hay cálculo automático de festivos, calendarios, apertura o compensación de retiro. {references['vacation']}.

IBC independiente para salud, pensión, ARL, CCF, SENA e ICBF. Perfil legado solo con selección/revisión explícita; exoneración no se infiere de salario. Solidaridad1%4..<16mínimos es candidata; bandas adicionales>=16 y regímenes especiales siguen bloqueados. La selección revisada no certifica el régimen. La derivación completa de IBC por novedad no está implementada.

La vista previa de liquidación definitiva {references['settlement']} reutiliza los componentes NOM002, pagos previos explícitos y helper candidato de indemnización indefinida ordinaria posterior2002. Verifica plausibilidad temporal, pero no determina causal, fuero o protección. Otros contratos/antigüedad/transiciones no se infieren. No genera obligación, retiro o pago. Subtotal conocido no equivale a neto; deducciones y net_payable siguen NULL.

## Fiscal y PILA

FE001 y NOM002 se conservan. No hay transmisión ni proveedor nuevo. Una nómina con documento fiscal no cancelado bloquea corrección/reversión hasta política de ajuste. V3 NO fiscaliza los detalles congelados V2; guarda NOM003_VERSIONED_FISCAL_SOURCE_REVIEW_REQUIRED. El borrador de intercambio conserva IBC/aportes calculados y códigos/operador/redondeoNULL; transmission_enabled=false. {references['fiscal']}; {references['draft']}. Requisitos: contrato de fuente V3, reemplazo/eliminación y confirmación durable FE001, layout/operador PILA consolidado, revisión contable y FE002 por fundador. No hay aceptación DIAN real ni habilitación comercial.

## Seguridad y protección salarial

{references['access']} conserva revalidación de usuario, membresía, rol, permiso, empresa, suscripción y producto. Admin muta; contador con permiso contable consulta. Contexto de empresa se resuelve en servidor. Intenciones incluyen actor y payloadhash; replay revalida autorización. Consultas, previews, PDF/CSV/JSON, estados, revisiones y borradores heredan estas garantías. No se habilitan herramientas IA salariales, ni cálculo normativo/modelo ni pagos autónomos.

Nuevas revisiones, snapshots y motivos utilizan AES256-GCM con nonce12bytes, tag autenticado y clave32bytes existente. Lecturas nuevas estructuradas usan decryptEncrypted estricto; no doble cifrado ni transición automática. {references['privacy']} genera un candidato sombra cifrado y HMAC del origen numérico; repetir no modifica salario ni inserta otro candidato igual. No habilita migración, retención ni rotación.

Riesgo residual: empleados.salario_base, contratos_empleado.salario, detalles legados y posibles respuestas fiscales heredadas permanecen sin protección de campo integral. No se declara cifrado total. Hace falta inventario/retención, IAM DB/backup, claves versionadas/custodia/rotación y transición aprobada sin reescrituras automáticas. Las evidencias/dumps aquí contienen únicamente datos sintéticos; el dump de prueba no está cifrado y NO es procedimiento productivo aprobado.

Rutas antiguas de detalle/PDF quedan bloqueadas para períodos corregidos para no confundir importes congelados con vigentes. Logs de rutas y servicio legado eliminan Error/SQL/params/identificación personal y texto de proveedor; Sentry recibe error fijo, sin payload salarial. La salida autorizada de un desprendible contiene importes por diseño, no debe confundirse con un log.

## Esquema y compatibilidad

Migración nueva nom003/0005-versioned-corrections ({references['migration']}). Cinco tablas aditivas: period_revisions, run_context, supersessions, payment_reversals y salary_protection_candidates, todas prefijadas nom003_. Relaciones compuestas por tenant, índices de versión, guards de contexto/período, reversión y triggers inmutables. Se extienden los guards existentes solo para referencia tipada nomina_revision y prueba de publicación de run V3. No se elimina ninguna rama de seguridad ni se modifican checksums aplicados.

No se transforma salario, contrato, plan, precio, permiso, suscripción, consecutivo financiero, detalle aprobado o snapshot histórico. La adopción de registros legados requiere revisión explícita y nuevo cálculo, nunca promoción automática. Prueba histórica compara las153 tablas previas, columnas, constraints, índices y secuencias; agrega cinco tablas. Repetición y dos migradores concurrentes no alteran filas. El fixture histórico contiene V1 sobre esquema NOM002; no pretende representar toda historia de clientes.

Restauración final: {restore['public_tables']} tablas públicas, {restore['populated_tables']} pobladas en fixture de suites; filas, columnas, constraints, índices, secuencias, funciones y triggers iguales. Se repitió migración después de restaurar; se descifraron autenticadamente {restore['encrypted_revisions_recovered']} revisiones y {restore['encrypted_v3_calculations_recovered']} cálculosV3. Evidencia restore-final/full-restoration-proof.json. No certifica custodia externa, PITR, RPO/RTO o compatibilidad universal de cualquier base histórica.

Diagnóstico sintético de solo lectura:0 journals V3 sin vínculo propio,0 asientos de nómina desbalanceados,0 reversiones de pago sin asiento inverso propio;106 registros maestros numéricos no reescritos y1 candidato cifrado. Son resultados del fixture, no de clientes. docs/sql/NOM-003-diagnostico.sql requiere base sintética y loopback; no se ejecutó en producción.

## Validación comprobada

Node22.23.5, pnpm11.13.1, PostgreSQL16.16 nativo loopback. Cgroup2CPU/8GiB; no estimación de capacidad comercial. Instalación congelada aprobada al inicio y lockfile final byte a byte. Sin dependencias nuevas.

Orquestación final exclusiva: validation-verified.json y scripts/nom003/validate.py. Todos los once checks tienen exit0: API/ERP/POS/migraciones typecheck,899 unitarias,731 PostgreSQL,21 contratosNode, buildsERP/POS y dos migraciones repetidas. No hay pérdida de1578 tests heredados;73 nuevos. Los tests de navegador se reportan por separado, no se inflan los totales con capturas.

Corpus independiente: docs/payroll/NOM-003-INDEPENDENT-CORPUS.json, resultados escritos mediante aritmética racional y tabla normativa candidata, no generados por el motor. Cubre piso/episodios90/180, pagadores,100% laboral, tabla383, recargos por fecha e indemnización; pruebas adicionales cubren NULL, cero inválido, vacaciones/apertura, solapamientos, límites y nueva vigencia pensional. No es corpus aprobado por especialista ni comparación con modelo externo.

PostgreSQL nuevo: corrección de aprobado sin alterar detalle, recuperación de bloqueado, concurrencia de intenciones/CAS, payload distinto, pertenencia, cifrado/inmutabilidad, vínculo contable tipado, reversión de pago y nómina/recontabilización, período cerrado, rollback inyectado, protección sombra, revocación, draftPILA, quincenas y bloqueo fiscal/contable especial.

Navegación real Chromium sobre builds y API local, sin API interceptada; toda red externa bloqueada.390px y1280px: datos desconocidos muestran bloqueo y botón de aprobación deshabilitado; formulario de corrección genera nueva revisión, añade licencia remunerada, calcula, revisa, aprueba y descarga PDF rotulado SIMULACION/NO CERTIFICADA. Vista previa de terminación mantiene netoNULL. Sin erroresJS ni overflow horizontal del documento. POS login y landing: smoke estático/build, no venta ni cálculo de nómina en POS. Además,14 comprobaciones de sintaxis JS/JSON y assets locales de landing aprobaron (landing-validation.json); el HTML móvil verificó71 entradas, filtro y ausencia de overflow (html-smoke.json). Capturas y results.json en browser-retry1/. Se probó foco por teclado; no se declara auditoría completa WCAG, lector de pantalla ni contraste certificados. La ayuda IA flotante heredada puede ocupar parte de la vista móvil; requiere UX posterior.

Fallos iniciales y solapamiento de ejecución se conservan en INCIDENTES.md y logs originales. La evidencia final de suites es exclusivamente *-verified; no se usan los ensayos solapados para acreditar aislamiento. Warning vi.mock heredado se mantiene visible.

## Rendimiento y operación

No hay llamadas externas dentro de transacciones. Se reutiliza lock por empresa para serializar mutaciones y revalidar fuentes; CAS evita perder correcciones. Se añade lectura de revisión/contexto y consulta bulk de consumos de vacaciones, acotada5000 filas/100 empleados. El cálculo y post mantienen límites existentes. No se elimina autorización ni se añade caché, Redis o infraestructura nueva. No hay medición productiva ni promesa de concurrencia; SCALE posterior debe medir contención, historia acumulada, costo de descifrado y consultas de100 empleados. Las duraciones de tests/build son verificables, no latencias de servicio.

Al inicio solo había69MB libres: se recuperó caché reproducible obsoleta, no originales. Logs persistentes; PG/runtime y clon descartables en SHM, bundles/evidencias originales en /workspace. Se conservaron antecedentes AI001/002 y NOM002. No se declara resuelto universalmente el incidente anterior de tablas ausentes.

## Entregables, decisiones y GO

Incluye informeMarkdown/HTML móvil, matrices43normativa/28funcional en JSON/CSV/HTML, corpus independiente, manual, checklist especializado, protocolos actualizados, diagnóstico, logs de fallos y finales, capturas/PDF simulado, restauración, scripts reproducibles, DELIVERY, bundle, fsck/clon y ZIP con18 bundles anteriores más el nuevo. SHA/hashes finales fuera de este documento versionado para evitar autorreferencia.

GO técnico: limitado a implementación local candidata con pruebas y bloqueos descritos; no implica cierre integral. Funcional: NO-GO para nómina integral, recorridos/configuración avanzada y casos esenciales parciales. Laboral: NO-GO hasta revisión consolidada/individual y corpus firmado. Contable: GO solo flujo ordinario sintético; NO-GO integral por políticas de recobros/vacaciones/retención/ajustes. Fiscal: NO-GO, proveedor y fuenteV3/ajustes/PILA pendientes. Seguridad: GO defensivo local limitado; NO-GO productivo por custodia, maestros numéricos, IAM/retención/validación externa. Comercial: NO-GO. Producción: NO-GO.

Antes de continuar: revisión de contador y especialista con NOM-003-REVIEW-CHECKLIST.md; definir bases/IBC/licencias/calendario/solidaridad/transición/retención; aprobar mapeos especiales y neto de liquidación; diseñar transición salarial y claves; validar contrato fiscal por fundador/FE002 y PILA; QA001 de recorridos/accesibilidad con usuarios; OPS/staging autorizado de seguridad/backup. No activar ninguna de estas capacidades únicamente por la cantidad de tests.

## Referencias y archivos

Referencias verificables: matriz-funcional.json con líneas exactas; normative-*.json con resultados de fuentes; preservation-final.json para tests/bundles/checksums; history-proof.json y restore-final/ para compatibilidad; validation-verified.json para comandos/resultados. Los archivos modificados/nuevos se enumeran a continuación. No incluye artefactos compilados ni evidencias externas como fuente.

'''
report+='\n'.join('- '+p for p in sorted(set(changes)))+'\n'
(root/'docs/NOM-003-PAYROLL-FUNCTIONAL-CLOSURE.md').write_text(report)
(out/'INFORME-NOM-003.md').write_text(report)
(out/'source-references.json').write_text(json.dumps(references,indent=2))
(out/'changed-files.json').write_text(json.dumps(sorted(set(changes)),indent=2))
styles='''body{overflow-wrap:anywhere;font:16px/1.6 system-ui,sans-serif;max-width:1100px;margin:auto;padding:18px;color:#182236;background:#f7f7fc}h1,h2,h3{line-height:1.25;color:#5925ab}section,article{background:white;border:1px solid #ddd6ee;border-radius:12px;margin:12px 0;padding:16px;overflow-wrap:anywhere}input{box-sizing:border-box;width:100%;padding:12px;font:inherit;border:1px solid #8060b0;border-radius:8px}code,pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.88rem}dt{font-weight:700;margin-top:8px}dd{margin-left:0}a{color:#5727b2}summary{cursor:pointer;font-weight:700} .tag{display:inline-block;background:#eee8fa;border-radius:5px;padding:2px 8px} @media(prefers-color-scheme:dark){body{background:#161321;color:#eee}section,article{background:#211b30;border-color:#4b3a65}h1,h2,h3,a{color:#c8adff}.tag{background:#40304e}input{background:#211b30;color:#eee}}'''
def doc(title,body):return '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+html.escape(title)+'</title><style>'+styles+'</style><body>'+body+'</body></html>'
def render(md):
 parts=[]
 for line in md.splitlines():
  if line.startswith('#'):
   level=min(len(line)-len(line.lstrip('#')),4);parts.append(f'<h{level}>'+html.escape(line.lstrip('# '))+f'</h{level}>')
  elif line:parts.append('<p>'+html.escape(line)+'</p>')
 return ''.join(parts)
body='<h1>NOM003 · Matrices revisables</h1><p>SIMULACIÓN LOCAL. Sin aprobación laboral, contable, fiscal o comercial.43 temas normativos y28 componentes funcionales. Las28 filas heredadas no equivalen a nueva consolidación universal. Costos/salarios de fixtures no son parámetros oficiales.</p><label>Buscar tema, norma o función<input id="search" type="search" placeholder="Incapacidad, PILA, vacaciones…"></label>'
for title,rows in [('Normativa',norm),('Funciones',functional)]:
 body+='<h2>'+title+'</h2>'
 for r in rows:
  body+='<article class="entry"><h3>'+html.escape(str(r.get('topic',r.get('feature'))))+'</h3><details><summary>Fuentes, vigencias y límites</summary><dl>'
  for k,v in r.items():
   if k in('topic','feature'):continue
   value=html.escape(str(v));value='<a target="_blank" rel="noopener noreferrer" href="'+value+'">'+value+'</a>'if str(v).startswith('https://')else value
   body+='<dt>'+html.escape(k)+'</dt><dd>'+value+'</dd>'
  body+='</dl></details></article>'
body+="<script>document.getElementById('search').addEventListener('input',e=>{const q=e.target.value.toLocaleLowerCase();for(const a of document.querySelectorAll('.entry'))a.hidden=!a.textContent.toLocaleLowerCase().includes(q)})</script>"
(out/'NOM-003-matriz.html').write_text(doc('NOM003 matrices',body))
(out/'NOM-003-informe.html').write_text(doc('NOM003 informe','<a href="NOM-003-matriz.html">Consultar matrices móviles</a>'+render(report)))
print('Report, references and HTML generated')
