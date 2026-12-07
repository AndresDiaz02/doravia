from pathlib import Path
import json,csv,html,re,subprocess,hashlib,collections
root=Path('/workspace/doravia-audit');out=Path('/workspace/qa-001a-evidence')
def load(f,default=None):
 p=out/f;return json.loads(p.read_text())if p.exists()else default
catalog=load('catalogue.json');endpoints=load('backend-endpoints.json');interfaces=load('interfaces.json');journeys=load('journeys-acceptance/results.json',[]);pos=load('journeys-pos-verified/results.json',[]);checks=load('validation-release.json',load('validation-final.json',[]));ux=load('ux-acceptance/views.json',load('ux-final/views.json',[]));posux=load('pos-ux-acceptance/views.json',load('pos-ux/views.json',[]))
# These classifications are deliberately conservative. Static inventory is exhaustive, validation is not.
modules={
'auth':('Transversal','Parcial; sesiones con regresión heredada; alta canónica bloqueada','Login real ERP/POS; registro409; contexto contador200/404','SEC003, SUB001, COM002'),
'clientes':('Nova/Órbita','Implementada y validada localmente: creación y búsqueda; resto parcial','Formulario201; búsqueda229; permisos404/403; 14 nuevas regresiones compartidas','Selector de documentos limita200'),
'productos':('Nova/Órbita/Satélite','Implementada y validada localmente: creación y búsqueda; resto parcial','Formulario201; búsquedas229; error SQL controlado sin apagar servicio','Valorización candidata no aprobada'),
'cotizaciones':('Órbita','Parcial','Formulario201; cliente elegido de primeros200','Selector no encuentra clientes posteriores; texto comercial obsoleto'),
'facturas':('Nova/Órbita','Bloqueada para nueva emisión; lectura y motor simulado parciales','POST409 FE001_FISCAL_RECOVERY_REQUIRED','FE002, habilitación, políticas y efectos locales'),
'fiscal':('Nova/Órbita/Satélite/Nómina','Simulada/restringida','Suites FE001, consulta de estados local','Contrato y proveedor real no validados; no aceptación DIAN real'),
'gastos':('Órbita','Parcial; registro local validado','Formulario201; contabilidad heredada regresada','No equivale a compras, CXP o pago bancario completo'),
'cartera':('Órbita','Parcial','Vistas y consultas; suites históricas','Aging factura aceptada/no pagada; no cartera integral certificada'),
'contabilidad':('Órbita','Parcial; comprobante y exportación local validados','Asiento201, mismo ID al repetir; Excel200; partidas dobles heredadas','Cierre anual409; políticas, revisión especializada e históricos'),
'conciliacion':('Órbita','Parcial','Cuenta y borrador201; pantalla real','No se probó conciliación completa con extracto bancario ni certificación'),
'inventario':('Órbita/Satélite','Parcial','Recepción sintética repetida conservaID; vistas','Costos de apertura y política de valorización no aprobados'),
'valuation':('Órbita/Satélite','Política candidata simulada','FIN002, recepción y venta física sintéticas','No activa política comercial ni revaloriza históricos'),
'pos':('Satélite','Parcial; venta local validada','Login/caja201/venta201 navegador; devolución201/cierre200 API','Equivalente electrónico bloqueado; devolución física separada; hardware no validado'),
'payroll-integrity':('Nómina','Candidata; no comercial','Borrador por interfaz;  pruebas NOM001/002/003 heredadas','NOM004/revisión laboral, privacidad y proveedor fiscal pendientes'),
'nomina':('Nómina','Parcial/bloqueada en rutas heredadas','Consulta integridad200; borrador candidato','No nómina legal integral ni transmisión PILA/DIAN'),
'ai-core':('Todos','Simulada; infraestructura local','Solicitud202→succeeded proveedor simulado; presupuestos heredados','Tarifas/modelos/privacidad/calidad real pendientes'),
'ai-assistant':('Todos','Simulada/parcial','Conversación, propuesta local; ejecutor bloqueado','No acciones financieras autónomas'),
'ai-intelligence':('Todos según permisos','Parcial determinista','Informe200; no llamada a modelo','Costos desconocidos producen limitaciones, no utilidad certificada'),
'fundador':('Administración privada','Parcial','PIN real sintético; empresas/planes/métricas/colas200','No métricas productivas ni autorización de cambios comerciales'),
'fundador-sales':('Administración privada','Parcial/no validada de extremo a extremo','Inventario estático + regresiones heredadas','No ventas/cobros/IA externos'),
'bold':('Transversal','Simulada; contratación bloqueada','Observación offline APPROVED→READY→APPLIED; reconciliación2, una aplicación','Webhook y canal Bold real pendientes'),
'commercial-catalog':('Comercial','Catálogo preparado y bloqueado','16planes+4paquetes;40 cotizaciones autoritativas;importecliente ignorado','Costos/impuestos/Bold/fiscal, nuevas compras deshabilitadas'),
'mi-plan':('Todos','Parcial; consulta local validada','Suscripciones independientes y límites consultados','No habilita compras'),
'empresa':('Todos','Parcial; lectura validada','Configuración GET200; onboarding sintético preconfigurado','Registro real bloqueado; no se certifica onboarding completo'),
'pagos':('Legado','Restringida/legada; no comercial','Código auditado; no solicitudes externas','Wompi legado no equivale a canal activo'),
'pagos-cotizacion':('Órbita','Parcial/stub; no comercial','Código declara stub; no cobros','Contrato de canal pendiente'),
'contadores':('Transversal','Parcial; programa comercial aplazado','Cambio de contexto legítimo verificado mediante auth','No portal/referidos/pagos a aliados'),
'ia':('Legado','Bloqueada/restringida','Guard AI heredado; no proveedor real','Gateway común y habilitación económica'),
'asistente-publico':('Landing','Bloqueada/restringida','Contrato de ayuda pública; sin llamada real','No inteligencia externa validada'),
'notas-credito':('Nova/Órbita','Bloqueada fiscalmente/parcial local','Guards FE001 y pruebas heredadas','Devolución monetaria/física no sustituye nota fiscal'),
'notas-debito':('Nova/Órbita','Bloqueada fiscalmente/parcial local','Guards FE001 y pruebas heredadas','Proveedor y reglas fiscales pendientes'),
'documentos-soporte':('Órbita','Parcial/restringida fiscal','Código y regresiones heredadas','Proveedor y validación fiscal'),
'resoluciones-dian':('Fiscal','Parcial; configuración local','Numeración cubierta por suites FE001','Resoluciones reales y habilitación no verificadas'),
}
notes={'activos-fijos':'Depreciación técnica heredada FIN002; no tasación o política contable aprobada','agenda':'Agenda local; no recordatorios externos certificados','bodegas':'CRUD local y límites; no gestión multisede completa','centros-costos':'Catálogo y reportes según flag; distribución de indirectos no aprobada','ensamble':'Requiere costo y política; no forzar desbloqueo','recurrentes':'Programación no garantiza emisión fiscal ni entrega externa','remisiones':'Documento comercial local; no efecto fiscal certificado','retenciones':'No se validaron reglas tributarias colombianas en QA001A','retenciones-proveedor':'No equivale a retención tributaria integral certificada','reportes':'Agregados deterministas con límites y calidad; no certificado contable','exportar':'XLSX contable observado; otras salidas sólo inventariadas','usuarios':'Revalidación SEC003 conservada; no auditoría exhaustiva de todas las combinaciones de rol','documentos':'Adjuntos sujetos a permisos; no se certifica retención/backup externo','notificaciones':'Estado interno no prueba envío real','soporte':'Canal/IA sujetos a presupuesto; sin SLA prometido','sales-propuestas':'Propuesta comercial no es contrato o cobro','audit-log':'Lectura autorizada; no vigilancia productiva','alertas':'Reglas internas; umbrales no aprobados como SLA','tutoriales':'Guías locales; tutorial debe cerrarse antes de vender','buscar':'Búsqueda global: inventario estático, no cobertura universal de grandes listados'}
module_rows=[]
for module in sorted(set(e['module']for e in endpoints)):
 es=[e for e in endpoints if e['module']==module];product,status,evidence,block=modules.get(module,('Según plan/permisos','Parcial/no validada de extremo a extremo','Fuente estática y pruebas candidatas; no recorrido completo',notes.get(module,'Validación funcional específica pendiente')))
 ui=[i for i in interfaces if any('/api/'+module in q for q in i.get('API_requests',[]))or any(module.replace('-','').lower()in Path(p).stem.replace('-','').lower()for p in i.get('page_files',[]))]
 module_rows.append(dict(module=module,product=product,status=status,routes='; '.join(sorted(set(e['route']for e in es))),interfaces='; '.join(sorted(set(i['route']for i in ui)))or'Ver interfaces.json; enlace no deducido automáticamente',backend_sources='; '.join(e['source']for e in es),persistence_candidates='; '.join(sorted(set(t for e in es for t in e['persistence_candidates']))),permissions='; '.join(sorted(set(g for e in es for g in e['mount_guards'])))+'; middleware/auth.ts revalida sesión/empresa/suscripción; guards de handler en backend-endpoints.json',plans='Requiere producto vigente y guards de función; flags no prueban implementación; ver matriz-plan-funcionalidad.csv',evidence=evidence,tests_candidates='; '.join(sorted(set(t for e in es for t in e['existing_test_candidates']))),external_dependencies=block,commercial_blockers=block))
for name,product,reason in [('Compras y órdenes de compra','Órbita','Recepción y proveedores no constituyen ciclo completo de compras/CXP'),('Cuentas por pagar integral','Órbita','Herramienta financiera restringida; no desbloquear para vender'),('CRM avanzado','Órbita','Flags históricos no prueban pipeline implementado; aplazado'),('Multisede operativa','Órbita/Satélite','Bodega no equivale a sucursal con controles completos'),('Portal de contadores y referidos','Transversal','Aplazado; comisión futura no liquidación automática'),('Aplicación móvil nativa','Todos','Ausente/aplazada; móvil web no aplicación nativa'),('Financiación propia','Comercial','Preparada, deshabilitada; contratos y políticas pendientes'),('Paquetes adicionales fiscales/IA','Comercial','Preparados, no comprables'),('Landing y privacidad','Comercial','Catálogo consistente; privacidad todavía menciona Wompi'),('Checkout y renovación','Comercial','Precios autoritativos; nuevas compras bloqueadas')]:
 module_rows.append(dict(module=name,product=product,status='Ausente/parcial/bloqueada: '+reason,routes='No se afirma endpoint adicional',interfaces='Ver interfaces.json y catálogo',backend_sources='packages/shared/src/commercial-catalog.ts:1; apps/api/src/index.ts:168; apps/landing/privacidad.html:56',persistence_candidates='No se deduce persistencia completa',permissions='No ampliar permisos',plans='No comercializar por existir un flag',evidence='Auditoría estática; falta recorrido integral',tests_candidates='',external_dependencies=reason,commercial_blockers=reason))
def write_matrix(name,rows):
 (out/(name+'.json')).write_text(json.dumps(rows,ensure_ascii=False,indent=2));keys=list(dict.fromkeys(k for r in rows for k in r))
 with(out/(name+'.csv')).open('w',newline='')as f:
  w=csv.DictWriter(f,fieldnames=keys);w.writeheader();w.writerows({k:json.dumps(v,ensure_ascii=False)if isinstance(v,(list,dict))else v for k,v in r.items()}for r in rows)
write_matrix('inventario-funcional',module_rows)
planrows=[];flagrows=[]
for o in catalog['offers']:
 product=o['brand'];conditional='Servicios comprobados por recorridos de las cuentas sintéticas no implican todas las combinaciones de plan.'
 p=dict(sku=o['sku'],product=product,plan=o['name'],monthly_COP=o['monthly_cop'],annual_COP=o['annual_cop'],availability=o['availability'],limits=o['limits'],accounting_level=o['accounting_level'],features=o['features'],verified_local='Clientes/productos según permisos; Satélite venta/caja local; Órbita comprobante/exportación; Nómina borrador candidato; IA sólo simulada',conditioned=conditional,not_to_advertise='Facturación/IA ilimitadas, nómina integral legal, CXP/CRM/multisede no verificados, financiación, hardware no probado',fiscal_dependencies=o['fiscal'],AI_dependencies=o['ai'],unknown_costs='Fiscal/habilitación/documentos/IA/pagos/soporte/impuestos según catálogo; desconocido no es cero',blockers=o['blockers'],commercial_GO=False)
 planrows.append(p)
 for flag,value in o['features'].items():
  guards=[e['mount_source']for e in endpoints if any('requirePlanFeature("'+flag+'")'in g for g in e['mount_guards'])];flagrows.append(dict(sku=o['sku'],feature=flag,configured=value,mount_guards=sorted(set(x for x in guards if x)),implementation='Ver módulo y recorrido, no afirmar capacidad por flag',effective_authorization='Producto + suscripción + rol + guard; falta prueba individual de todas las combinaciones',commercially_enabled=False))
write_matrix('preparacion-planes',planrows);write_matrix('matriz-plan-funcionalidad',flagrows);write_matrix('paquetes',catalog['packages']);write_matrix('recorridos',journeys+pos)
issues=[
('QAF001','P1','Corregido local','Búsquedas sólo en primeros200 clientes/productos','apps/web/src/pages/Clientes.tsx:58; apps/web/src/pages/Productos.tsx:59; apps/api/src/routes/productos.ts:40','Búsqueda remota debounced y errores visibles;14PG + navegador229','0.5–1 día','Ninguna política nueva'),
('QAF002','P1','Corregido local','Login POS sin asociación de etiquetas','apps/pos/src/pages/Login.tsx:114','getByLabel identifica ambos campos; login real','0.1 día','Ninguna'),
('QAF003','P1','Corregido local','Documento cliente supera varchar20 y devuelve500','apps/api/src/routes/clientes.ts:218','400 antesDB;20 válidos; no se valida regla tributaria','0.2 día','Límite físico existente'),
('QAF004','P0','Corregido local en productos','Descripción>500 ocasionó rechazo async y apagado API','apps/api/src/routes/productos.ts:12; /workspace/qa-001a-evidence/api.log','400 para longitud; errorPG inesperado500 controlado y siguienteGET200','0.5–1 día','Express4; no se desactivan controles fatales'),
('QAF005','P1','Corregido local','Tendencia de doce meses500 por parámetro Date sin serializar','apps/api/src/routes/reportes.ts:160','Fecha ISO, consulta200 con12 períodos y regresiónPG; no cambia fórmulas','0.2 día','Serialización driver PostgreSQL'),
('QAP001','P0','Pendiente externo','Proveedor/habilitación/contrato fiscal no verificados','apps/api/src/middleware/fiscal-runtime.ts:5; docs/FE-001-FISCAL-INTEGRITY.md:1','Validación externa autorizada y recuperación por flujo; no ejecutar FE002 aquí','Dependiente proveedor','Fundador/FE002/contador'),
('QAP002','P0','Pendiente comercial','Registro y compras bloqueados; costos/impuestos/Bold pendientes','apps/api/src/routes/auth.ts:27; apps/api/src/routes/commercial-catalog.ts:6','Aprobación comercial + sandbox Bold y pruebas posteriores; no desactivar guard para vender','2–5 días tras decisiones','Costos, contratos, canal y fiscal'),
('QAP003','P0','Pendiente contable','Valorización y cierre anual requieren aprobación especializada','apps/api/src/routes/contabilidad.ts:634; docs/FIN-002-ACCOUNTING-COMPLETION.md:1','Política/apertura revisadas y reconciliadas; no habilitar cierre por pruebas verdes','Revisión externa','Contador y fundador'),
('QAP004','P1','Pendiente','Selectores de cotización/documentos limitados a200 clientes','apps/web/src/pages/Cotizaciones.tsx:1','Buscar y elegir cliente posterior200 sin perder control tenant; paginar','1–2 días','Cambio acotado con prueba navegador'),
('QAP005','P1','Pendiente','Privacidad menciona Wompi y cotización anuncia ilimitado','apps/landing/privacidad.html:56; apps/landing/privacidad.html:91; apps/web/src/pages/Cotizaciones.tsx:380','Revisión de texto legal y comercial contra catálogo; no prometer proveedor activo','0.5–1 día + revisión legal','Revisión fundador/legal'),
('QAP006','P1','Pendiente','Diálogos sin semántica/foco y controles sin nombre','apps/web/src/components/ui/dialog.tsx:14; apps/pos/src/components/TutorialOverlay.tsx:50','Tab/Escape/foco/etiquetas probados con teclado y lector; no WCAG certificada','1–3 días','Auditoría accesibilidad específica'),
('QAP007','P0','No lanzamiento nómina','Reglas/privacidad/revisión laboral y fiscal pendientes','docs/NOM-003-PAYROLL-FUNCTIONAL-CLOSURE.md:1','Checklist especialista y regresión independiente; mantener bloqueos NOM004','Dependiente revisión','No ejecutar NOM004 en QA001A'),
('QAP008','P0','No habilitar IA real','Costos/modelos/calidad/privacidad no aprobados','docs/AI-001-INTELLIGENCE-CORE.md:1; packages/shared/src/commercial-catalog.ts:1','Evaluación con modelos reales autorizada, tarifas/presupuestos/consentimiento aprobados','2–5 días + validación externa','Fundador/privacidad/modelos'),
('QAP009','P1','Pendiente','Restantes handlers async Express4 requieren auditoría de errores','apps/api/src/routes/clientes.ts:13; apps/api/src/index.ts:234','Fallo controlado por router sin rechazo no manejado; no generalizar QAF004','1–3 días','Fuera de corrección acotada'),
('QAP010','P1','Pendiente','Compras/CXP/conciliación integral y devoluciones físicas no certificadas','apps/api/src/routes/gastos.ts:14; apps/api/src/routes/conciliacion.ts:25; apps/api/src/routes/pos.ts:998','Recorridos integrales con políticas aprobadas, sin completar módulos secundarios','Dimensionar por alcance','Políticas y alcance comercial'),
('QAP011','P0','Pendiente operativo','Despliegues externos, backups y observabilidad reales no verificados','docs/operations:1; /workspace/qa-001a-evidence/server-configuration.json','Verificar Render/Cloudflare/Neon y restauración externa en staging autorizado','1–3 días + accesos','No acceso externo/productivo autorizado'),
('QAP012','P2','Pendiente','Responsive/tabla extensa/estados de carga y navegación','/workspace/qa-001a-evidence/ux-acceptance/views.json','Resolver overflow reproducible por pantalla; ensayo usuarios; no rediseño global','1–3 días','UX específico'),
('QAP014','P1','Pendiente UX','Panel fundador desborda tablet/móvil; ayuda AI ocupa parte del área de cobro móvil','apps/web/src/components/FundadorLayout.tsx:150; apps/web/src/components/AIAssistantDock.tsx:4','Encabezado accesible sin desbordar página y CTA visible; probar390/820 y teclado sin rediseño global','0.5–1 día','Corrección visual acotada posterior'),
('QAP013','P2','Aplazado','CRM, portal contadores, referidos, móvil nativo, multisede avanzada','packages/shared/src/commercial-catalog.ts:1','No anunciar ni comercializar como completos','Fuera diciembre','Roadmap'),
]
issues=[dict(zip(['id','priority','status','finding','sources','acceptance','estimated_effort','dependencies'],r))for r in issues];write_matrix('defectos-backlog',issues)
external=[dict(area=k,verification_required=v,status='No comprobada externamente; no habilitar')for k,v in [('Fiscal','Proveedor, contrato, habilitación, numeración/evidencias/contingencia por tipo; FE002 pendiente'),('Bold','Contrato firmado webhook, sandbox, importe/moneda/producto y recuperación; no endpoint inventado'),('Contable','Aperturas, política candidata promedio, cierre anual y alcance reportes'),('Laboral','Checklist NOM003, privacidad salarial, PILA y revisión especialista'),('IA','Tarifas/fuente/modelos/calidad/consentimiento y presupuestos; simulador no prueba calidad'),('Infraestructura','Dominios/TLS, auto-deploy Render/Cloudflare/Netlify, Neon, backups/restauración y alertas'),('Comercial/legal','Precios provisionales/impuestos/devoluciones/privacidad/condiciones, costos desconocidos y margen'),('Dispositivos POS','Impresora/cajón/gramera/lectores reales autorizados; no compatibilidad universal')]];write_matrix('dependencias-externas',external)
uxstats=dict(web_views=len(ux),POS_views=len(posux),overflow=[dict(path=r.get('path',r.get('view')),width=r.get('width'))for r in ux+posux if r.get('overflow')],errors=[r for r in ux+posux if r.get('error')],heuristic_unlabelled_controls=sum(r.get('unlabelled_controls',0)for r in ux),qualification='Heurísticas automáticas y navegación real local. Sin certificación WCAG, contraste instrumental, lector de pantalla humano ni estudio de comprensión con usuarios. No medir superioridad competitiva. Tiempos incluyen espera del driver y no son SLA ni duración humana.')
(out/'ux-summary.json').write_text(json.dumps(uxstats,ensure_ascii=False,indent=2))
summary='''# QA-001A — Auditoría funcional y preparación comercial local

## Dictamen ejecutivo

**NO-GO comercial y productivo. GO limitado para continuar QA local y preparar staging autorizado. QA-001 no está completa.**

Se verificó la base NOM-003 `c15de6507de42bcef3a4faacbd1f3f735ce78088`, se trabajó exclusivamente en `feat/qa-001a-commercial-readiness` y se conservaron los 19 bundles previos. SHA final y hashes: `DELIVERY.json`. No se hizo push, PR, despliegue, emisión fiscal, cobro real o llamada facturable a IA. No se ejecutaron NOM-004 ni FE-002; no se alteraron precios, planes, permisos o políticas normativas.

El producto tiene circuitos locales utilizables y controles de integridad regresados; todavía no permite una contratación comercial segura. Registro, compras y emisiones fiscales conservan bloqueos explícitos. Nómina sigue candidata y requiere lanzamiento posterior. AI funciona con proveedor simulado, no con calidad o costo real validados.

## Alcance y evidencia

El inventario AST enumera **493 definiciones de operaciones backend** y **99 definiciones de interfaz**; incluye duplicados, guards anticipados, redirecciones y estados internos POS, no 493 capacidades terminadas ni 99 recorridos certificados. `backend-endpoints.json` identifica ruta, línea, guards, persistencias/servicios candidatos y pruebas candidatas; `interfaces.json` cruza componentes y llamadas. `inventario-funcional.csv/json` clasifica cada módulo y capacidades ausentes/anunciadas. La cobertura estática no demuestra autorización exhaustiva ni persistencia correcta. Las evidencias dinámicas son las que indican validación local.

`preparacion-planes.csv/json` mantiene los **16 planes** y `paquetes.csv/json` los **4 paquetes**, precios provisionales y contratos intactos. `matriz-plan-funcionalidad.csv` cruza los 21 flags por plan y muestra guards encontrados. Un flag no equivale a implementación ni límite ilimitado; NULL sigue desconocido. No se afirma haber probado las 336 combinaciones comercialmente.

## Recorridos y productos

- **Nova: parcial/NO-GO comercial.** Clientes y productos locales; consulta de facturas/plan. Facturación directa409 `FE001_FISCAL_RECOVERY_REQUIRED`; no ciclo fiscal completo real. La cuenta independiente no recibe ERP contable por contratar Nova. `/api/facturas`: `apps/api/src/routes/facturas.ts:26`; guard `middleware/fiscal-runtime.ts:5`.
- **Órbita: parcial/GO local restringido.** Formularios crean cliente, producto servicio, cotización y gasto201. Proveedor y recepción de inventario candidata por API; lectura de configuración200. Asiento equilibrado201 y repetición con mismo ID; exportación XLSX200. Cotizaciones no encuentra todos los clientes posteriores200; compras/CXP y conciliación bancaria integral no comprobadas. Cierre anual sigue409 `ACCOUNTING_POLICY_REVIEW_REQUIRED`, `routes/contabilidad.ts:634`.
- **Satélite: parcial/GO local restringido.** Login, apertura y venta mediante navegador real; devolución monetaria201, resumen/cierre200 mediante API local. No se equipara devolución monetaria a física ni a nota fiscal. Tutorial inicial interceptó el carrito; se cerró con Saltar, sin forzar clics ni desactivar controles. Documento equivalente/proveedor/hardware pendientes. `routes/pos.ts:998`.
- **Nómina: candidata/NO-GO comercial, laboral y fiscal.** Regresión de borrador por panel real y suites NOM heredadas. Sin nuevas reglas, aprobaciones normativas, pagos, PILA o transmisión. Revisión especialista y NOM-004 quedan pendientes; ver documentación NOM-003.
- **Doravia AI: simulada/parcial/NO-GO real.** Solicitud202 llega a succeeded por worker simulado; conversación/propuesta revisable, informe determinista200; ejecutores financieros bloqueados. No calidad semántica/OCR ni tarifa confirmada. No se consumieron recursos externos.
- **Fundador: parcial/GO local de consulta.** PIN sintético real del circuito, empresas, planes, métricas, colas y estado IA. No métricas productivas. Recuperación PAY002 fue servicio offline con observación firmada sintética y reconciliación repetida: una activación, sin extender dos veces. No se inventa una acción de recuperación en UI.
- **Landing/registro/suscripciones: catálogo preparado y contratación bloqueada.** 40 cotizaciones API (20 SKU ×2 modalidades) y14 observaciones navegador landing (7páginas ×2modalidades) coinciden con fuente autoritativa e ignoran amount=1 del cliente. Nuevos registros/trials canónicos409. No se completó signup; cuentas de los recorridos fueron creadas explícitamente como fixtures existentes.

Los escenarios se separan por capacidad y permisos; la cuenta de comercio con varios productos se utilizó para el recorrido de servicios administrativo. La cuenta Nova independiente se probó aparte. No se atribuyen gastos o contabilidad a Nova.

## Correcciones acotadas

1. **QAF001:** búsqueda de clientes y productos antes limitada a primeros200. Interfaces consultan q con debounce250ms y descartan respuestas obsoletas; API productos filtra nombre/código por tenant y activo, limita200 y valida paginación. Error de carga visible; búsquedas reales por229 y regresiones PG. No se rediseñaron todos los selectores.
2. **QAF002:** etiquetas de login POS asociadas a campos; navegador identifica ambas por nombre accesible y realiza login.
3. **QAF003:** documento cliente>20 excedía el varchar existente y devolvía500. Se responde400 antesDB y se limita formulario;20 caracteres siguen válidos. Es compatibilidad de almacenamiento, no norma tributaria.
4. **QAF004:** descripción producto>500 provocó un rechazo async no manejado y apagado API. Se validan longitudes físicas y se envían errores de los handlers async de productos al middleware existente. Regresión inyecta fallo PG, exige500 controlado y siguienteGET200; no se desactivó apagado fatal ni se alteraron reglas financieras. Otros routers Express4 requieren revisión propia.

5. **QAF005:** tendencia de ventas12meses devolvía500 por objetoDate en SQL crudo. PostgreSQL confirmó TypeError de serialización; se utiliza ISO sin cambiar corte, fórmula, permisos o importes. Se añade prueba de12meses vacíos,200 y cero exacto. Evidencia `trend-diagnosis.json`, `visual-release/results.json`.

Archivos fuente cambiados: routes/clientes.ts, routes/productos.ts, routes/reportes.ts, web/pages/Clientes.tsx, web/pages/Productos.tsx y pos/pages/Login.tsx. Se añade `qa001a-catalog-search.integration.test.ts` (14 casos). Scripts locales reproducibles en `scripts/qa001a` y tres fixtures/worker offline en `apps/api/scripts/qa001a-*`. **Sin dependencias nuevas, migraciones nuevas, cambios de catálogo, lockfile, seeds o checksums históricos.**

## Pruebas y compatibilidad

Resultados finales se detallan en `validation-release.json` (la corrida anterior1664 quedó conservada; la final añade una regresión y totaliza1665:899+745+21) con comando, código de salida, duración y log. Conservadas899 unitarias +731 PostgreSQL +21 contratos Node. Se añaden14 PG: búsqueda/paginación/tenant/activo/autenticación, longitudes válidas e inválidas y manejo de error SQL con servicio vivo y tendencia de12meses con fecha serializada. Las pruebas anteriores no se editaron ni borraron; `preservation.json` compara contenido contra base.

Node22.23.5, pnpm11.13.1 y PostgreSQL16.16 efímero. Bases exclusivas distintas para regresiones, navegador e historia; no se migró la base de navegador mientras atendía el servidor. API externa bloqueada mediante preload; navegador aborta solicitudes fuera de127.0.0.1 antes de conexión. Los datos son sintéticos y no se interceptaron respuestas de API para fingir flujos exitosos.

Restaurado el dump sintético NOM003 y repetida migración dos veces:158 tablas públicas, datos/digests, columnas, constraints, índices y secuencias iguales. Incluye tablas vacías; no es evidencia de compatibilidad con todos los datos históricos reales. Ver `history-proof.json` y huellas antes/después. Backups externos y RPO/RTO productivos no se verificaron aquí.

## UX y accesibilidad

Escritorio1280, tablet820 y móvil390 con builds reales y API local; métricas/capturas en `ux-acceptance`, `pos-ux-acceptance` y carpetas de recorridos. Se observaron teclado Tab, búsquedas extensas, error de carga y descripción al límite; listados, formularios y vistas tienen alcances distintos. El panel fundador desborda el ancho de página en820 y390; POS mantiene navegación horizontal interna. El botón flotante de ayuda AI se superpone parcialmente al área inferior del carrito móvil: fricción visual candidata, no prueba de venta imposible. Se conservaron capturas. Cantidades de clics/tiempos son observaciones del driver, no mediciones de comprensión humana. La selección del primer200 sigue siendo fricción comercial. El Dialog compartido (`apps/web/src/components/ui/dialog.tsx:14`) carece de rol/aria-modal y gestión explícita de foco; tutorial POS tiene botones sólo icono (`TutorialOverlay.tsx:50`). No se declara certificación WCAG, contraste instrumental ni prueba humana con lector de pantalla.

Se verificó login POS claro y oscuro en visual-release; la revisión no cubre todos los estados de todos los componentes en ambos temas. No hay rediseño general. El asistente AI usa un dialog nativo diferente: no se le atribuye el defecto del Dialog compartido. Cambiar de presentación empresarial a contable no debe modificar permisos. Vistas contables permanecen sujetas a permisos existentes.

## Integridad y costo de las correcciones

Diagnóstico READ ONLY del tenant sintético de comercio:14 asientos integrity_version1, sin asientos vacíos/desequilibrados, consecutivos duplicados o líneas de cuentas ajenas; venta y devolución monetaria verificadas enlazan sus asientos. `integrity-readonly.json` no certifica todos los históricos ni reconciliación stock/kardex. Cambio de empresa autorizado del contador:200 y lectura200; el mismo cliente permanece404 desde contexto ajeno.

La búsqueda remota añade llamadas al cambiar texto; debounce250ms y máximo200 filas limitan la carga. Se descartan resultados obsoletos en UI, sin caché de permisos. No se midió capacidad productiva ni se declara mejora de latencia; SCALE002 conserva su alcance. No hay nuevos workers productivos, infraestructura o dependencias.

## Inconsistencias comerciales y alcance mínimo propuesto

La fuente COM002 mantiene precios y disponibilidad bloqueada. Persisten texto de privacidad Wompi (`apps/landing/privacidad.html:56,91`) y ejemplo de cotización “Raíz,3 usuarios,facturación ilimitada” (`Cotizaciones.tsx:380`), incompatibles con catálogo. Se documentan para revisión comercial/legal; no se cambió el aviso legal sin aprobación. Landing contiene avisos fiscales/IA y no promete ilimitados; mencionar un bloqueo no resuelve el requisito técnico. Los16planes están preparados, no habilitados para compras.

**Alcance mínimo después de resolver bloqueos**, no oferta comercial habilitada:

- Nova: maestros y factura/nota con proveedor validado, numeración, cupo y recuperación por flujo; sin convertirlo en ERP ni anunciar cotizaciones/contabilidad incluidas sin entitlement.
- Órbita: maestros, cotizaciones, gastos, inventario con política/apertura aprobadas, comprobantes/reportes dentro de alcance y cobertura fiscal; excluir CXP integral, CRM avanzado y cierre anual no aprobado.
- Satélite: caja/venta/inventario/fiados y devoluciones dentro del alcance verificado, fiscalización de venta sin duplicar efectos; compatibilidad de hardware y equivalentes electrónicos requieren validación.
- Nómina: lanzamiento posterior hasta cierre normativo, privacidad, políticas y fiscalidad. AI real también condicionado a costos/calidad/privacidad; interfaz simulada no prestación comercial definitiva.

Secuencia propuesta:1 resolver P0 externos/contables y avisos;2 staging autorizado Nova+Órbita con recorrido fiscal extremo a extremo;3 Satélite con caja/hardware/devolución;4 piloto controlado tras QA001 final y recuperación operativa;5 AI real según evaluación;6 Nómina tras revisión especializada. La fecha24diciembre es objetivo condicionado, no garantía.

## Backlog y criterios de aceptación

`defectos-backlog.csv/json` incluye prioridades, fuentes, dependencias, esfuerzo orientativo y criterios. Las estimaciones son trabajo técnico local, no compromisos del proveedor ni fechas regulatorias. No se declaran cerrados P0 sólo porque pasen pruebas. `dependencias-externas.csv/json` lista verificaciones fiscales, Bold, contables, laborales, IA, infraestructura, legales y hardware. No se inventan costos: el margen real y sostenibilidad siguen indeterminados donde las tarifas sean desconocidas.

## Incidentes y limitaciones conservadas

- Recuperación de dependencias: symlinks apuntaban a SHM anterior; reinstalación congelada real después de comprobar que node_modules era generado. Los originales históricos permanecieron en almacenamiento persistente.
- Caché reproducible agotó capacidad: readiness503 por umbral64MiB, no por esquema. Se eliminó únicamente caché regenerable verificada; logs y bundles preservados. No se deshabilitó readiness.
- Harness inicial usó selectores/campos incorrectos, proveedor simulado worker buscaba estado incorrecto y POS con URL vacía intentó usar fallback externo: el navegador abortó la conexión. Se corrigió configuración local a127.0.0.1:8988; no se accedió a producción. Fallos preservados, no contados como regresión del producto.
- Descripción excesiva sí reprodujo un defecto de producto y apagó API; se corrigió y probó.
- Capturas tempranas tomadas durante carga y una ejecución durante reconstrucción de dist no demuestran estabilidad visual; se conservan y se repiten con builds terminados. La evidencia final identificada separa estos intentos.
- No se recuperó el ZIP original de COM002. Se conserva su contenido recuperado con su identificación histórica; no se declara recuperado el original.
- No se hicieron pruebas externas, penetración integral, hardware real, lector de pantalla humano ni todas las combinaciones de rol/plan. La matriz marca como parcial lo no probado.

## Dictámenes separados

| Área | Dictamen | Límite |
|---|---|---|
| Técnico local | GO condicionado para continuar QA | Checks finales y correcciones acotadas; no certificación integral |
| Funcionalidades | GO por tramos locales documentados; NO-GO integral | Matriz de módulos y recorridos distingue lo no probado |
| Nova | NO-GO comercial | Fiscal/contratación pendientes |
| Órbita | GO local restringido; NO-GO comercial | Fiscal, políticas y alcances incompletos |
| Satélite | GO local restringido; NO-GO comercial | Fiscal, hardware y devoluciones completas pendientes |
| Nómina | NO-GO laboral/comercial/fiscal | Candidata, revisión especializada pendiente |
| AI | GO simulado local; NO-GO real/comercial | Calidad/costos/privacidad/modelos pendientes |
| Seguridad | GO limitado a regresiones locales; NO-GO aprobación final | SEC conservado y denegaciones comprobadas; no pentest completo |
| UX | GO exploratorio; NO-GO validación final | Fricciones/semántica móvil/estudio con usuarios pendientes |
| Comercialización | NO-GO | Nuevas compras conservan bloqueo |
| Producción | NO-GO | Sin autorización ni validación externa; QA001 final pendiente |

## Reproducción y entrega

Ver `scripts/qa001a/README.md`; no ejecutar fixtures ni migraciones contra hosts externos. Entrega incluye informe/matriz HTML móvil, JSON/CSV de módulos/planes/flags/recorridos/backlog/dependencias, logs exitosos/fallidos, capturas sintéticas, DELIVERY, bundle completo y ZIP con19bundles anteriores. El SHA y la verificación independiente de clon/fsck se registran al terminar; no se deben inventar dentro de este informe antes de la entrega.
'''
summary+='\n### Resumen mecánico de validaciones finales\n\n'+ '\n'.join(f"- {x['check']}: exit{x['exit']}; {x['seconds']}s; `{x['check']}.log`."for x in checks)+'\n\n### Observaciones UX contabilizadas\n\n```json\n'+json.dumps(uxstats,ensure_ascii=False,indent=2)+'\n```\n'
(out/'INFORME-QA-001A.md').write_text(summary);(root/'docs/QA-001A-COMMERCIAL-READINESS.md').write_text(summary)
# A mobile-first expandable matrix with local filters; escape every value, no remote scripts.
css='body{font:16px system-ui;background:#f3f5fb;color:#17213b;margin:0;padding:16px;max-width:1200px;margin:auto}h1{font-size:1.7rem}article,details,section{background:white;border:1px solid #d5dceb;border-radius:12px;padding:14px;margin:12px 0}summary{cursor:pointer;font-weight:650}pre{white-space:pre-wrap;overflow-wrap:anywhere}dt{font-weight:bold;margin-top:10px}dd{margin:4px 0;overflow-wrap:anywhere}input{padding:12px;width:95%;max-width:500px}a{color:#4434ae}img{max-width:100%}table{display:block;overflow:auto}code{overflow-wrap:anywhere}'
def cards(rows,title):
 return '<h2>'+html.escape(title)+'</h2>'+''.join('<details class="filter"><summary>'+html.escape(str(r.get('id',r.get('sku',r.get('module',r.get('step',r.get('area','')))))))+' · '+html.escape(str(r.get('status',r.get('availability',r.get('plan','')))))+'</summary><dl>'+''.join('<dt>'+html.escape(k)+'</dt><dd>'+html.escape(json.dumps(v,ensure_ascii=False)if isinstance(v,(dict,list))else str(v))+'</dd>'for k,v in r.items())+'</dl></details>'for r in rows)
body='<h1>QA-001A · Preparación local</h1><p><strong>NO-GO comercial y productivo. QA-001 final pendiente.</strong> Evidencia sintética; sin proveedores reales.</p><p><a href="INFORME-QA-001A.md">Informe Markdown</a> · <a href="DELIVERY.json">SHA y entrega</a></p><label>Filtrar matrices <input id="q" type="search" placeholder="producto, plan, bloqueo o ruta"></label>'+cards(module_rows,'Inventario funcional')+cards(planrows,'Planes y preparación')+cards(catalog['packages'],'Paquetes bloqueados')+cards(journeys+pos,'Recorridos y resultados')+cards(issues,'Defectos y backlog')+cards(external,'Dependencias externas')+'<h2>Capturas finales</h2>'
for directory in ['visual-release','ux-acceptance','pos-ux-acceptance','journeys-pos-verified','journeys-acceptance']:
 for p in sorted((out/directory).glob('*.png'))[:7]:body+='<details><summary>'+html.escape(directory+'/'+p.name)+'</summary><img loading="lazy" src="'+directory+'/'+p.name+'" alt="Escenario local con datos sintéticos '+html.escape(p.stem)+'"></details>'
body+='<section><h2>Informe ejecutivo completo</h2><pre>'+html.escape(summary)+'</pre></section><script>document.querySelector("#q").addEventListener("input",e=>{const v=e.target.value.toLowerCase();document.querySelectorAll(".filter").forEach(x=>x.hidden=!x.textContent.toLowerCase().includes(v));});</script>'
page='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QA-001A Doravia</title><style>'+css+'</style><body>'+body+'</body></html>'
(out/'QA-001A-informe.html').write_text(page);(out/'QA-001A-matriz.html').write_text(page)
print(len(module_rows),'module/capability rows;',len(planrows),'plans;',len(flagrows),'plan/flag rows')
