from pathlib import Path
import json,csv,html,subprocess
root=Path('/workspace/doravia-audit');out=Path('/workspace/qa-001b-evidence');old=Path('/workspace/qa-001a-evidence')
def load(f,default=None):
 p=out/f;return json.loads(p.read_text())if p.exists()else default
def matrix(name,rows):
 (out/(name+'.json')).write_text(json.dumps(rows,ensure_ascii=False,indent=2));keys=list(dict.fromkeys(k for r in rows for k in r))
 with(out/(name+'.csv')).open('w',newline='')as f:
  w=csv.DictWriter(f,fieldnames=keys);w.writeheader();w.writerows({k:json.dumps(v,ensure_ascii=False)if isinstance(v,(list,dict))else v for k,v in r.items()}for r in rows)
def source(file,text):
 p=root/file
 for i,l in enumerate(p.read_text().splitlines(),1):
  if text in l:return str(file)+':'+str(i)
 raise ValueError((file,text))
issues=[
('QB001','P0','Corregido local','Rechazos async Express4 escapaban del request','53 routers funcionales y router health; safeApplication cubre middleware app. Captura de throws, promesas, errores falsy y middleware de error sin doble next. No captura ni hace atómicas tareas detached.','apps/api/src/lib/safe-router.ts','safeHandler','28 pruebas unitarias nuevas;18PG nuevas; errorUUID400 + otraempresa200 + ready200 en API real'),
('QB002','P1','Corregido acotado','Errores de DB, JSON y tamaño sin clasificación segura','SQLSTATE input400/conflicto409 en errores que llegan al handler; JSON inválido400, tamaño413, headersSent delega. Catches legados conservan status propios. DTO de clientes/productos/proveedores/cuentas valida esquema en escrituras seleccionadas. No se afirma DTO universal.','apps/api/src/lib/record-input.ts','recordInput','Longitud/tipo inválidos400; rollback confirmado; otrasempresas atendidas'),
('QB003','P1','Corregido acotado','Mensajes SQL internos desde catch de controladores','publicErrorMessage devuelve fallback ante errores Drizzle/Postgres/cause/credenciales; mensajes de negocio seguros conservados. No es una auditoría de anonimización universal.','apps/api/src/lib/safe-router.ts','publicErrorMessage','Pruebas no devuelven SELECT, parámetros, tabla sintética ni credenciales'),
('QB004','P1','Corregido','Selectores limitados a primeros200 registros','RemoteRecordSelect en cotización/factura/inventario/gasto/asiento; búsqueda servidor antes de límite, páginas50, códigos, teclado, errores visibles y descarte de respuesta obsoleta. Proveedor/cuentas mantienen respuesta array y consulta sin parámetros compatible.','apps/web/src/components/RemoteRecordSelect.tsx','RemoteRecordSelect','Cliente/producto/proveedor/cuenta229 seleccionados por teclado con API real; búsqueda atrasada no reemplaza229'),
('QB005','P1','Corregido local','Dialog sin semántica, Escape ni foco contenido','Conserva contrato/estilo del componente. Usa dialog nativo modal, nombre accesible, fondo inert, retorno al disparador y trap Tab/ShiftTab adicional tras fallo observado.','apps/web/src/components/ui/dialog.tsx','export function Dialog','6 casos1280/820/390×claro/oscuro;18Tab por caso;Escape/cierre/retorno de foco'),
('QB006','P1','Corregido local','Panel fundador desborda móvil/tablet','Encabezado flexible y navegación envuelta; ancho del main acotado, sin ocultar acciones ni cambiar permisos.','apps/web/src/components/FundadorLayout.tsx','aria-label="Secciones del fundador"','6 tamaños/temas; scrollWidth<=viewport+2'),
('QB007','P1','Corregido local','Ayuda AI superpone carrito POS','Misma ayuda contextual en barra de navegación, sin cambiar el gateway ni consumo. Primera colocación en pie recortó cobro y se descartó. Navegación horizontal existente conservada.','apps/pos/src/App.tsx','placement="inline"','42observaciones:7vistas×3anchos×2temas;6 medidas de intersección con Cobrar=0px²'),
('QB008','P1','Corregido acotado','Controles verificados sin nombre y dobles clics','Etiquetas en tema, tutorial y líneas de cotización; latches síncronos en cotización/gasto/factura/asiento complementan disabled e idempotencia financiera ya existente.','apps/web/src/pages/Cotizaciones.tsx','savingIntent','Doble click síncrono de crear cotización produce una petición201. No garantiza idempotencia durable de todos los documentos no financieros.'),
('QB009','P1','Corregido operativo; legal pendiente','Ejemplo comercial de Raíz/ilimitado y privacidad Wompi','Ejemplo de cotización usa Órbita Plus y alcance contratado. Identificadores técnicos/históricos conservados. Avisos legales y privacidad byte a byte sin cambios; propuesta separada.','apps/web/src/pages/Cotizaciones.tsx','Ej: Doravia','Catálogo16planes/4paquetes idéntico;40quotes API;14observaciones landing heredadas de recorrido repetido'),
('QB010','P0','Cerrada ruta alternativa local; contrato externo pendiente','Consultas/sincronización Plemsi fuera de frontera fiscal común','Prueba de conexión y folios exigen frontera FE002 antes de HTTP; sincronización de resolución sólo fixture legado local explícito. Configuración local no habilita proveedor.','apps/api/src/routes/resoluciones-dian.ts','allowLegacyFiscalFixture','2PG con credencial únicamente sintética cifrada:409 y proveedor simulado nunca llamado'),
('PEND-FISCAL','P0','Bloqueado externo','Proveedor/habilitación/contrato fiscal','No ejecutar FE002. Mantener emisión, notas, equivalentes y nómina reales bloqueadas.','docs/FE-001-FISCAL-INTEGRITY.md','#','Validación externa autorizada futura'),
('PEND-COMERCIAL','P0','Bloqueado externo','Bold/costos/impuestos/contratos/altas','No habilitar compras. Costos desconocidos no son cero.','packages/shared/src/commercial-catalog.ts','live_payments_enabled','Aprobación fundador y validación de canal'),
('PEND-NOMINA','P0','Bloqueado externo','Revisión laboral, privacidad y fiscalidad','No ejecutar NOM004 ni declarar nómina integral legal.','docs/NOM-003-PAYROLL-FUNCTIONAL-CLOSURE.md','#','Checklist especialista posterior'),
('PEND-CONTABLE','P0','Bloqueado externo','Políticas de valorización/apertura/cierre','No aprobar políticas ni recalcular históricos.','docs/FIN-002-ACCOUNTING-COMPLETION.md','#','Aprobación especializada posterior'),
('PEND-OPS','P0','Pendiente autorizado','Staging/infraestructura externa y QA001 final','Sin push, despliegue o producción. Ver checklist-staging.md.','docs/development/ROADMAP.md','#','Verificación externa, restauración autorizada y revisión final'),
('PEND-IA','P0','Bloqueado externo','Modelos/tarifas/calidad/privacidad','No llamadas facturables ni créditos definitivos.','docs/AI-001-INTELLIGENCE-CORE.md','#','Evaluación real autorizada posterior'),
('PEND-UX','P2','Pendiente QA final','Accesibilidad completa, usuarios y listas extensas','Pruebas básicas no certifican WCAG; otros formularios y combinaciones de rol/plan requieren ampliación.','apps/web/src/components/RemoteRecordSelect.tsx','RemoteRecordSelect','Prueba con lector de pantalla, contraste instrumental, usuarios y totalidad de recorridos'),
('PEND-NONFIN-IDEM','P2','Alcance explícito','Documentos no financieros tras respuesta perdida/recarga','Latches resuelven concurrencia inmediata; no introducir nuevo ledger ni afirmar idempotencia durable de todas las cotizaciones.','apps/web/src/pages/Cotizaciones.tsx','savingIntent','Diseño posterior de identidad por intención para documentos no financieros'),
('PEND-SCOPE','P1','Fuera de política aprobada','Compras/CXP/conciliación integral y devoluciones fiscales','Las correcciones UI no completan módulos ni inventan reglas.','docs/QA-001A-COMMERCIAL-READINESS.md','#','Especificación y autorización de políticas; no desbloquear por QA'),
]
rows=[]
for ident,priority,status,defect,solution,file,needle,proof in issues:
 rows.append({'id':ident,'priority':priority,'status':status,'defect':defect,'solution_or_pending':solution,'source':source(file,needle),'evidence_acceptance':proof,'commercial_release':False})
matrix('defectos-backlog',rows);matrix('async-handlers',load('async-handlers.json',[]));matrix('async-routers',load('async-routers.json',[]));matrix('recorridos',load('journeys-acceptance/results.json',[])+load('journeys-receipt-reviewed/results.json',[])+load('journeys-AI-sealed/results.json',[])+load('journeys-payroll-sealed/results.json',[]));matrix('browser-cases',load('browser-acceptance/results.json',[]));matrix('POS-UX',load('pos-ux-acceptance/views.json',[]))
oldUX=json.loads((old/'ux-acceptance/views.json').read_text());newBrowser=load('browser-acceptance/results.json',[]);comparison=[]
for width in [1280,820,390]:
 before=next(r for r in oldUX if r['path']=='/fundador'and r['width']==width)
 for theme in ['light','dark']:
  after=next((r for r in newBrowser if r['name']==f'founder-width-{width}-{theme}'),{})
  comparison.append({'feature':'Panel fundador','width':width,'before_document_width':before.get('document_width'),'before_overflow':before.get('overflow'),'after_document_width':after.get('scroll'),'after_passed':after.get('passed'),'theme':theme,'after_capture':f'browser-acceptance/founder-{width}-{theme}.png','before_capture_available':width in[1280,390],'qualification':'Before legacy capture not guaranteed same theme; source of old metrics explicitly retained.'})
for r in load('pos-ux-acceptance/views.json',[]):
 if r.get('view')=='Venta':comparison.append({'feature':'POS AI/cobro','width':r['width'],'theme':r['theme'],'after_overlap_px2':r.get('AI_checkout_overlap_px2'),'after_capture':'pos-ux-acceptance/'+r['screenshot']if r.get('screenshot')else'No screenshot at820; measured DOM','before_capture':'before/390-Venta.png'if r['width']==390 else'before/1280-Venta.png'if r['width']==1280 else'No historical820 capture','qualification':'Old image shows floating overlay; before overlap was not instrumentally measured; do not invent numeric delta.'})
matrix('comparacion-UX',comparison)
legal='''# Propuestas comerciales y legales — no aplicadas

## Cambios operativos aplicados

El ejemplo en Cotizaciones usa Doravia Órbita Plus y remite al alcance y límites contratados. El tooltip de conversión requiere la prestación, no un nombre histórico contradictorio. Se conservan SKU origen/raiz y flags técnicos; cambiar identificadores rompería contratos y no es autorización comercial. `commercial-copy-audit.json` inventaría referencias con líneas.

## Propuesta para el fundador: privacidad

Fuente sin modificar: apps/landing/privacidad.html:56 y91 aún menciona Wompi. No sustituir automáticamente por Bold como proveedor operativo confirmado.

Texto candidato, sujeto a revisión legal y contractual: «Cuando se habilite la contratación, Doravia informará los proveedores de procesamiento de pagos, las finalidades, los datos necesarios y los canales para ejercer los derechos aplicables. En esta versión las nuevas contrataciones y los cobros permanecen deshabilitados.»

Antes de aprobar: confirmar responsable/encargados, contratos, transferencias, finalidades, retención, seguridad, derechos y canal efectivo. La propuesta no acredita cumplimiento de protección de datos colombiano.

## Términos y contratos

No se modificó terminos.html ni contratos históricos. Revisar después de aprobación del fundador: canal Bold verificado, impuestos, devoluciones, fechas de servicio, suspensión/renovación, límites y disponibilidad. Financiación y paquetes adicionales siguen deshabilitados. No inventar tarifas, cláusulas, tasas o plazos. No anunciar IA/fiscal ilimitadas, nómina integral legal o proveedor activo sin validación.

## Registro de aprobación

Estado: pendiente. Aprobador/fecha/versión: NULL. Esta tarea entrega propuestas, no aprobación ni publicación.
'''
(out/'propuestas-comerciales-legales.md').write_text(legal);(root/'docs/QA-001B-LEGAL-PROPOSALS.md').write_text(legal)
staging='''# Checklist de preparación para staging — sin autorización de despliegue

- [x] Base/SHA,20bundles, fuentes heredadas, catálogo y migraciones verificados localmente.
- [x] Frontera de errores, rollback, aislamiento y recuperación simulada comprobados.
- [x] Pruebas/typechecks/builds y restauración sintética: ver validation-summary.json; no equivale a producción.
- [ ] Autorizar explícitamente ambiente staging, acceso y proceso de publicación. Esta tarea no autoriza push/PR/deploy.
- [ ] Verificar auto-deploys de Render/Cloudflare/Netlify/GitHub Actions y separación de secretos/proyectos antes de publicar ramas.
- [ ] Confirmar PostgreSQL16, roles DDL/runtime/journal, pool/pooler, locks de migración y recursos adecuados con proveedor real.
- [ ] Restaurar copia autorizada y desidentificada en staging; revisar drift histórico y constraints/índices/secuencias.158tablas sintéticas no prueban todos los históricos.
- [ ] Verificar TLS/dominos/CORS, backups externos/PITR/custodia de claves, adjuntos persistentes, alertas y apagado/reinicio del host.
- [ ] Validar trabajadores/outbox/leases con varias instancias y contratos de recuperación aprobados, sin emisores reales automáticos.
- [ ] Resolver proveedor fiscal/FE002 por fundador y completar flujos autorizados por tipo documental. No emitir aquí.
- [ ] Validar canal Bold, contratos/impuestos/costos/renovación/reembolsos; no habilitar compras por retirar un mensaje UI.
- [ ] Revisar políticas contables y laborales con especialistas; NOM004 no ejecutada. Mantener cierre anual y cálculos no aprobados bloqueados.
- [ ] Validar IA con modelos/tarifas/calidad/privacidad/presupuestos autorizados antes de llamadas facturables.
- [ ] Aprobar propuestas legales; no publicar Wompi/Bold como procesador activo sin evidencia.
- [ ] QA001 final: roles/planes/suspensión/revocación, dispositivos POS, impresoras, accesibilidad con usuarios/lector y contraste, errores de red/recarga y recorridos completos.
- [ ] Emitir decisiones GO separadas y autorización específica de producción. Estado actual: NO-GO comercial/productivo.
'''
(out/'checklist-staging.md').write_text(staging);(root/'docs/QA-001B-STAGING-CHECKLIST.md').write_text(staging)
assert '927 passed (927)'in(out/'unit-final-return.log').read_text();assert '763 passed (763)'in(out/'postgres-final-return.log').read_text();assert '# pass 21'in(out/'contracts-complete.log').read_text()
validation={'unit':927,'postgresql':763,'Node_contracts':21,'total':1711,'inherited_total':1665,'new_unit':28,'new_PostgreSQL':18,'unit_log':'unit-final-return.log','postgres_log':'postgres-final-return.log','Node_log':'contracts-complete.log','first_combined_run':load('validation-final.json',[]),'sealed_checks':load('sealed-checks.json',[]),'ERP_latest_typecheck':'typecheck-dock-erp.log','POS_latest_typecheck':'typecheck-dock-pos.log','ERP_latest_build':'build-erp-dock.log','POS_latest_build':'build-pos-dock.log','API_latest_typecheck':'typecheck-api-final-return.log','migrations_typecheck':'typecheck-migrations-final.log','landing':'landing-validation.json','history_restore':'history-proof.json','browser_cases':len(newBrowser),'browser_passed':sum(r.get('passed',False)for r in newBrowser),'POS_view_observations':len(load('pos-ux-acceptance/views.json',[])),'prior_failures_retained':True,'qualification':'Browser observations are additional evidence, not added to the1711 suite-test count. Latest API refinements rerun units/PG, UI refinements rerun their typechecks/builds and browser; no source tests weakened.'};(out/'validation-summary.json').write_text(json.dumps(validation,ensure_ascii=False,indent=2))
summary='''# QA-001B — Estabilización funcional y experiencia de usuario

## Dictamen ejecutivo

**GO técnico local condicionado para revisión y preparación de staging. NO-GO para comercialización y producción. QA-001 final no está completada.**

Base exacta QA001A: `4e3632fdfe0345ee93a2fd763aa15f7e983559a4`. Rama local: `fix/qa-001b-functional-stabilization`. SHA final y hashes en DELIVERY.json. Verificados los20bundles anteriores, árbol limpio inicial y git fsck. No hubo push, PR, despliegue, producción, credenciales/datos reales, cobros, emisiones o IA facturable. No se ejecutaron NOM004 ni FE002; ningún precio, plan o política contable/laboral/fiscal fue modificado.

Se estabilizaron las fronteras de error Express, selectores de formularios, foco de diálogos y los defectos de ancho/superposición de QA001A. Se conservan pendientes externos y capacidades parciales de QA001A: esta tarea no convierte pantallas o endpoints en productos completos.

## Estabilidad de la API

`apps/api/src/lib/safe-router.ts` protege registros públicos de Express4 mediante safeHandler, Router y safeApplication. Se migraron53routers funcionales y el router operacional health: **54routers**; inventario funcional de502registros get/post/patch/use/etc en async-handlers.json, más health documentado por separado. Se mantiene orden, arrays, anidamiento, aridad4 de middleware de error, route-builder y get de configuración. Un WeakSet evita envolver dos veces al registrar mediante route-builder.

Rechazos incluso undefined/null/false se convierten en error de petición; no se confunden con next() exitoso ni dejan la conexión esperando. Next no se llama dos veces. Fallos después de headersSent se delegan al error handler de Express sin intentar otro JSON. Esto no vuelve atómicas promesas detached:29expresiones void fueron inventariadas. Audit tiene catch interno best-effort; correos y tareas IIFE tienen catch explícito. No se declara un outbox de correo nuevo ni entrega garantizada.

Los errores de PostgreSQL que llegan a la frontera se clasifican sin SQL o parámetros: formato/longitud/valor400; conflicto de integridad409. JSON inválido400, límites de carga413, otros errores inesperados500 genérico. Los catches existentes pueden conservar respuestas500/422 propias; no se afirma clasificación universal de todos los errores de todos los campos.

Los envoltorios propios de IA y nómina también devuelven la cadena de promesas: un error dentro de su catch ya puede llegar a la frontera. Si hay headers enviados, no intentan un segundo JSON.

`record-input.ts` usa columnas Drizzle para validaciones de esquema en escrituras seleccionadas de clientes, productos, proveedores y creación de cuentas. No se aplica antes del parser multipart ni bloquea importaciones. No cambia precisión, cálculos o reglas tributarias. publicErrorMessage evita enviar errores Drizzle/Postgres anidados y mensajes de credenciales; conserva explicaciones de negocio sin esos datos.

**OPS001 permanece activo:** hooks de unhandledRejection/uncaughtException y apagado seguro no cambiaron. En ops/http.ts sólo cambió la importación de fábrica; readiness, límites y observabilidad permanecen. Errores fuera de una petición siguen pudiendo ser fatales: no se desactivó el apagado para aprobar pruebas.

## Transacciones, integridad y rutas alternativas

No se reescribió el motor FIN001/002, PAY002, SUB001, FE001 o nómina. preservation.json compara64fuentes heredadas y66archivos protegidos, catálogo, migraciones, lockfile, cifrado, servicios de sesión/suscripciones/pagos y archivos legales. Las pruebas nuevas provocan un fallo PostgreSQL después de una escritura sintética y exigen rollback completo; otra empresa sigue obteniendo200 y sus registros propios. La API real devuelve400 para UUID inválido, otraempresa200 y readiness200 sin exponer SQL.

La auditoría de rutas financieras conserva financialProtocol/financialOperation, tenant references, períodos e idempotencia de los servicios existentes. Ver async-handlers.json y matriz-rutas-criticas.csv. Un wrapper de errores no añade una transacción a una operación heredada; no se declaran reparados todos los históricos o módulos administrativos por esta frontera.

Se cerró una ruta alternativa de consultas/sincronización externa Plemsi: prueba de conexión y folios requieren frontera de contrato FE002; sincronización automática de resolución sólo puede pasar por fixture local legado explícito. Dos regresiones con credencial sintética cifrada exigen409 y cero llamadas al proveedor simulado. No se habilitó proveedor, no se cambió resolución fiscal real y no se efectuaron consultas externas. La configuración local por sí sola no concede habilitación.

## Búsquedas y formularios

RemoteRecordSelect reutiliza API, autenticación y recursos existentes. Búsqueda se aplica antes de paginar, con máximo50por petición de UI y tope200de API; Ver más carga páginas. Debounce250ms, indicador de carga, error visible y secuencia de respuesta evitan reemplazar una consulta reciente con una antigua. El contexto de usuario/rol/empresa reinicia resultados; no existe caché de permisos ni tenant elegido por el cliente.

Se integró en cotizaciones (cliente/producto), factura (cliente/producto), inventario (producto), gasto (proveedor) y ajuste manual (cuenta). Proveedores y plan de cuentas admiten q/page/limit y conservan el contrato array de consumidores existentes; consultas sin parámetros conservan compatibilidad. Las cuentas del sistema tenantNULL siguen legítimamente disponibles y las ajenas quedan excluidas. Nivel mínimo del selector conserva el filtro>=3 existente, sin nueva regla contable.

Búsquedas por229, más allá de los primeros200, y selección ArrowDown/Enter se verificaron para clientes/productos/proveedores/cuentas. Una respuesta228 retrasada no sustituye229; fallo de red explícito muestra mensaje. El texto no se transforma automáticamente en UUID seleccionado. Los servicios vuelven a validar pertenencia al persistir. Los defaults comerciales y fórmulas previas de precio no cambiaron.

Latches síncronos complementan disabled en cotización/gasto/factura/asiento. Doble clic síncrono en cotización produce una petición201. No se afirma idempotencia durable de todo documento no financiero tras recarga/respuesta perdida: esa limitación permanece documentada. Las claves financieras persistentes existentes no se sustituyen ni regeneran arbitrariamente.

## Experiencia y accesibilidad básica

El Dialog compartido conserva props y estilo. El dialog nativo provee semántica modal/inert y se añadieron nombre, botón de cierre accesible, Escape, retorno al disparador y recorrido circular Tab/ShiftTab. La primera prueba detectó que el foco abandonaba el ciclo; se conservó el fallo y se corrigió sin relajar la aserción. Se verificaron6combinaciones1280/820/390×claro/oscuro,18Tab por combinación, Escape y retorno de foco.

El panel fundador usa encabezado flexible, navegación envuelta y main acotado:6observaciones sin desbordamiento de documento. La ayuda AI del POS permanece disponible en navegación en lugar de flotar sobre el carrito. Una primera variante en el pie aún recortaba la zona de cobro y fue descartada; se conservan42observaciones de ese intento y42finales. Las6medidas finales de intersección ayuda/cobro son0px². La navegación horizontal POS preexistente se conserva.

Etiquetas verificadas: tema móvil/escritorio, cierre/paso de tutorial y campos/retirada de ítems de cotización. Los casos usan builds reales, API local, PG sintético y temas configurados como preferencias de usuarios sintéticos. Las capturas no acreditan una paleta oscura completa en todos los componentes del fundador. No se realizaron estudios con usuarios, contraste instrumental ni lector de pantalla humano; no se declara conformidad WCAG completa.

Comparación en comparacion-UX.csv/json, before-provenance.json y HTML. Donde no existía captura820 previa, se conserva la métrica y se indica ausencia; no se inventa imagen ni solapamiento numérico anterior.

## Consistencia comercial y legal

Se corrigió el ejemplo inequívoco de “ERP Raíz,3usuarios,facturación ilimitada” y el tooltip de prestación en Cotizaciones. Slugs origen/raiz y flags como facturacion_ilimitada son identificadores históricos que deben conservarse. Su presencia técnica no habilita ilimitados.

Privacidad y términos permanecen byte a byte sin modificar. Wompi aún aparece en privacidad; propuestas-comerciales-legales.md contiene una propuesta separada y requisitos de aprobación. No se sustituyó automáticamente por Bold operativo ni se aprobaron cláusulas legales. Catálogo16planes/4paquetes, precios, límites, snapshots y bloqueos siguen intactos.40cotizaciones API y14observaciones landing mensuales/anuales verifican consistencia; botones de compra permanecen deshabilitados.

## Validaciones y recuperación

**927unitarias +763PostgreSQL +21contratos Node =1711pruebas aprobadas.** Se conservan1665heredadas y se añaden28unitarias/18PG. Los17casos de navegador y42observaciones POS son evidencia adicional, no se suman a1711. Logs de todos los intentos, fallos y corridas finales se preservan. `validation-summary.json` identifica el último log por verificación; validation-final.json conserva una corrida intermedia anterior a los refinamientos, no se presenta como única evidencia final.

Typechecks API/ERP/POS/migraciones, builds ERP/POS, instalación congelada, contratos Node, landing y migraciones repetidas aprobados. Node22.23.5, pnpm11.13.1, PG16.16. Bases distintas y exclusivas para regresiones, navegador e historia; no hubo reset/migración mientras un servidor usaba esa misma base. Providers y datos exclusivamente simulados/sintéticos; llamadas HTTP no locales denegadas antes de conexión.

Restaurado dump sintético NOM003 original y repetida migración dos veces:158tablas públicas, datos/digests, columnas, constraints, índices y secuencias iguales. Es el mismo fixture histórico disponible utilizado por QA001A; no un dump de producción ni una cobertura poblada de cada tabla. Migrador y checksums no cambiaron.

Los recorridos relevantes de QA001A se repitieron: maestros, cotización seleccionando cliente nuevo por teclado, gasto, recepción candidata, venta/caja local, devolución monetaria/cierre, comprobante idempotente, conciliación parcial, exportación, denegaciones, fundador, AI simulada, borrador nómina y Nova independiente. La recuperación PAY002 offline vuelve de READY a APPLIED y repetir reconciliación no extiende vigencia. No se certifica devolución física/fiscal, CXP integral, conciliación bancaria real, nómina legal o IA semántica real.

## Incidentes y límites

- Runtime SHM anterior perdido: se recuperaron dependencias y PG; ningún bundle/evidencia original se movió a almacenamiento volátil. Node/pnpm son herramientas reproducibles, distintas de entregables históricos.
- pnpm11 ignoró variables npm_config en la instalación fría y agotó temporalmente el disco con caché parcial. Se retiraron únicamente dependencias/caché regenerables, se fijó configuración explícita y se repitió instalación frozen. No se eliminaron históricos. Ver install-capacity-incident.json y pnpm-partial-cache-recovery.json.
- PG necesitó librerías ICU/LDAP y cliente16 en runtime temporal; se conservan fallos y recuperación. No se cambió el sistema productivo.
- Primera navegación usó un nombre de pestaña incorrecto (“Ajustes” frente a “Ajuste manual”): corregido sólo el selector del harness. No se cambió el producto para aprobarlo.
- La repetición de recepción con fecha7diciembre después de una venta del8 fue correctamente rechazada BACKDATED_VALUATION_REVIEW_REQUIRED. Se conservó el rechazo y se verificó una nueva recepción explícita del8; no se cambió la política ni se reparó el pasado. El indicador de repetición exige ahora ID real y201, para no confundir dos ID ausentes con éxito.
- Se conservan el foco que escapaba y la primera colocación del dock que falló. Una reconstrucción ERP coincidió con un recorrido anterior, contrario a la coordinación deseada; se repitieron los recorridos de aceptación después de terminar los builds. No se usa ese intento como prueba final del diseño.
- ZIP original COM002 sigue no recuperado; su contenido recuperado se conserva identificado. No se declara recuperado el original.
- Wrapper y validación no certifican cada catch/payload, todo DTO, todos los roles/planes o todas las operaciones históricas. La aprobación final requiere QA001 y staging autorizado.

## Backlog y staging

Matriz defectos-backlog.csv/json distingue correcciones locales de bloqueos P0externos: proveedor fiscal, Bold/costos/impuestos/contratos, políticas contables y laborales, privacidad/IA, infraestructura y QA001final. Se mantienen pendientes módulos parciales de QA001A que exigirían políticas nuevas. checklist-staging.md prepara revisión y separación de ambientes; no constituye autorización de despliegue.

Orden propuesto:1 revisión de este bundle y CI autorizado;2 preparación de staging separado y verificación de automatizaciones/secretos/backups;3 resolver dependencias externas y políticas;4 QA001final con recorridos y especialistas;5 decisión comercial/productiva explícita. No retirar guards sólo para completar un recorrido.

## GO/NO-GO separados

| Dimensión | Dictamen | Alcance |
|---|---|---|
| Técnico local | GO condicionado a revisión | Tests/typechecks/builds y bundle verificable; no habilita staging automáticamente |
| Funcional | GO para tramos estabilizados; NO-GO integral | Matriz de recorridos y bloqueos previos conservados |
| Seguridad | GO limitado a regresiones locales; NO-GO final | Aislamiento/errors verificados; no pentest integral ni aprobación externa |
| UX | GO básico local; NO-GO certificación final | Foco/ancho/búsquedas/dock medidos; usuarios/lector/contraste pendientes |
| Comercialización | NO-GO | Compras/altas y capacidades no validadas siguen bloqueadas |
| Producción | NO-GO | Sin autorización ni validación externa; QA001final pendiente |

Nómina mantiene lanzamiento posterior; AI real, fiscalidad y políticas de cierre/valorización no reciben aprobación por esta tarea.

## Archivos y entrega

changed-files.txt enumera todos los archivos; changes-complete.patch permite revisión. Sin migraciones ni dependencias nuevas. Scripts reproducibles en scripts/qa001b; scripts QA001A intactos. Protocolos permanentes/ROADMAP actualizados. Entrega: informe MD/HTML móvil, matricesCSV/JSON, inventario de handlers, comparación/capturas, propuestas legales, backlog, checklist staging, logs, DELIVERY.json, SHA, bundle completo, clon independiente/fsck y ZIP con20bundles anteriores más nuevo y SHA256 externo.
'''
(out/'INFORME-QA-001B.md').write_text(summary);(root/'docs/QA-001B-FUNCTIONAL-STABILIZATION.md').write_text(summary)
critical=[{'flow':k,'guarantee':v,'source':f,'state':state}for k,v,f,state in[
 ('Facturas/notas/POS fiscal','legacyFiscalBoundary + motorFE001; no aceptación HTTP como aceptación fiscal','apps/api/src/middleware/fiscal-runtime.ts:5','Bloqueado proveedor real'),
 ('Resoluciones/prueba/folios','allowLegacyFiscalFixture antes de HTTP; configuración local no habilita','apps/api/src/routes/resoluciones-dian.ts:1; apps/api/src/routes/empresa.ts:1','409 fuera de fixture legado'),
 ('Gastos/pagos/recibos/asientos','financialProtocol/financialOperation y serviciosFIN; no nuevas reglas','apps/api/src/routes/gastos.ts:1; apps/api/src/routes/contabilidad.ts:1','Tramos locales regresados; módulos integrales no certificados'),
 ('POS ventas/fiados/abonos/devoluciones/anulación','PR6/FIN001/002 conservados, idempotencia y tenant','apps/api/src/routes/pos.ts:1','Local; fiscal/políticas independientes'),
 ('Inventario/valoración','FIN002 candidato; no inferir costo del precio ni aprobar apertura','apps/api/src/routes/inventario.ts:1; apps/api/src/routes/valuation.ts:1','Candidato sintético'),
 ('Pagos/suscripciones','PAY002/SUB001 precios servidor e idempotencia; Wompi legado retirado','apps/api/src/routes/bold.ts:1; apps/api/src/routes/pagos.ts:1','Contrataciones/cobros reales bloqueados'),
 ('Nómina','Fronteras NOM003/FE001/privacidad y aprobación humana','apps/api/src/routes/payroll-integrity.ts:1; apps/api/src/routes/nomina.ts:1','Candidata; NOM004 no ejecutada'),
 ('AI','Gateway/ledger/presupuestos existentes; ejecuciones financieras bloqueadas','apps/api/src/routes/ai-core.ts:1; apps/api/src/routes/ai-assistant.ts:1','Simulada; no APIs facturables'),
 ('Crons','OPS conserva bloqueos/leases/coordinación','apps/api/src/ops/jobs.ts:1','No se habilitaron tareas externas')]]
matrix('matriz-rutas-criticas',critical)
css='body{font:16px system-ui;margin:0;padding:16px;max-width:1100px;margin:auto;background:#f4f6fb;color:#172038}h1{font-size:1.7rem}details,section,article{padding:14px;border:1px solid #d5ddec;border-radius:12px;background:white;margin:12px 0}summary{cursor:pointer;font-weight:bold}pre{white-space:pre-wrap;overflow-wrap:anywhere}dt{font-weight:bold;margin-top:10px}dd{margin:4px 0;overflow-wrap:anywhere}input{width:90%;padding:12px}img{max-width:100%;height:auto}a{color:#4034aa}'
def cards(title,data):return '<h2>'+html.escape(title)+'</h2>'+''.join('<details class="filter"><summary>'+html.escape(str(r.get('id',r.get('name',r.get('flow',r.get('step',''))))))+' · '+html.escape(str(r.get('status',r.get('passed',''))))+'</summary><dl>'+''.join('<dt>'+html.escape(k)+'</dt><dd>'+html.escape(json.dumps(v,ensure_ascii=False)if isinstance(v,(dict,list))else str(v))+'</dd>'for k,v in r.items())+'</dl></details>'for r in data)
body='<h1>QA-001B · Estabilización local</h1><p><strong>NO-GO comercial y producción. QA001final pendiente.</strong></p><p><a href="DELIVERY.json">SHA y entrega</a> · <a href="INFORME-QA-001B.md">Informe Markdown</a></p><label>Filtrar matrices <input id="q" type="search"></label>'+cards('Defectos y backlog',rows)+cards('Rutas críticas',critical)+cards('Recorridos',load('journeys-acceptance/results.json',[])+load('journeys-receipt-reviewed/results.json',[])+load('journeys-AI-sealed/results.json',[])+load('journeys-payroll-sealed/results.json',[]))+cards('Casos de navegador',newBrowser)+'<h2>Comparación visual</h2>'
for before,after,label in [('before/390-fundador.png','browser-acceptance/founder-390-light.png','Panel fundador móvil'),('before/390-Venta.png','pos-ux-acceptance/390-light-Venta.png','POS móvil: ayuda y cobro'),('before/390-client-dialog.png','browser-acceptance/dialog-390-light.png','Diálogo móvil')]:
 body+='<details><summary>'+html.escape(label)+'</summary><p>Antes: QA001A. Imagen histórica, tema no necesariamente equivalente.</p><img loading="lazy" src="'+before+'" alt="Antes, datos sintéticos"><p>Después: API local real, datos sintéticos.</p><img loading="lazy" src="'+after+'" alt="Después, datos sintéticos"></details>'
body+='<section><h2>Informe completo</h2><pre>'+html.escape(summary)+'</pre></section><section><h2>Propuestas legales no aplicadas</h2><pre>'+html.escape(legal)+'</pre></section><section><h2>Staging pendiente</h2><pre>'+html.escape(staging)+'</pre></section><script>document.querySelector("#q").addEventListener("input",e=>{document.querySelectorAll(".filter").forEach(x=>x.hidden=!x.textContent.toLowerCase().includes(e.target.value.toLowerCase()));});</script>'
page='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QA-001B Doravia</title><style>'+css+'</style><body>'+body+'</body></html>'
(out/'QA-001B-informe.html').write_text(page);(out/'QA-001B-matriz.html').write_text(page);print('report/matrices generated;1711 suite tests')
