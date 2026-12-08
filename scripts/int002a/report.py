"""Generate Spanish local preparation deliverables from recorded evidence."""
import pathlib,json,csv,html,re,datetime
R=pathlib.Path(__file__).resolve().parents[2];O=pathlib.Path('/workspace/int-002a-evidence')
def put(n,t):(O/n).write_text(t.strip()+'\n')
def matrix(n,rows):
 (O/(n+'.json')).write_text(json.dumps(rows,ensure_ascii=False,indent=2))
 with(O/(n+'.csv')).open('w',newline='')as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
 return '\n'.join('| '+' | '.join(str(v).replace('|','/')for v in row.values())+' |'for row in [dict(zip(rows[0],rows[0])),dict.fromkeys(rows[0],'---'),*rows])
auto=[
 dict(id='A01',componente='Actions ERP/POS/landing',disparador='workflow_dispatch; SHA completo en main',riesgo='Deploy productivo manual; reviewers de environment desconocidos',evidencia='.github/workflows/deploy-erp.yml:3,26,57,90; deploy-pos.yml:3,26,57,91; deploy-landing.yml:3',externo='No verificado; no ejecutado'),
 dict(id='A02',componente='CI',disparador='pull_request; push main',riesgo='No despliega por sí mismo; integraciones de checks externas desconocidas',evidencia='.github/workflows/ci.yml:3',externo='CI remoto no ejecutado'),
 dict(id='A03',componente='P0 POS',disparador='pull_request y manual',riesgo='PostgreSQL efímero; revisar permisos/secretos antes del PR',evidencia='.github/workflows/p0-pos-postgres.yml:3',externo='No ejecutado remotamente'),
 dict(id='A04',componente='Keep-awake',disparador='cron cada 10 minutos y manual',riesgo='HTTP contra /live productivo; no dispararlo para probar staging',evidencia='.github/workflows/keep-render-api-awake.yml:3',externo='Operación efectiva desconocida; no se consultó destino'),
 dict(id='A05',componente='Render API',disparador='Auto-deploy y rama no especificados en YAML',riesgo='preDeploy y start ejecutan migración contra env del servicio',evidencia='render.yaml:6,10,14,20',externo='Conexión Git, rama, deploy hooks y preview env desconocidos'),
 dict(id='A06',componente='Cloudflare Workers',disparador='Wrangler y posible Git integration externa',riesgo='Nombres actuales doravia-erp y doravia-landing son compartibles con producción',evidencia='wrangler.jsonc:3; apps/landing/wrangler.jsonc:3; worker-entrypoint.js:3',externo='Git branch controls, Pages/Workers y dominios desconocidos'),
 dict(id='A07',componente='Netlify ERP/POS/landing',disparador='Build/publish; reglas de rama no versionadas',riesgo='Branch deploys, previews, build hooks e env heredadas; base/publish landing requiere revisión',evidencia='apps/web/netlify.toml:1; apps/pos/netlify.toml:1; apps/landing/netlify.toml:1',externo='No verificado'),
 dict(id='A08',componente='Neon/PostgreSQL',disparador='DATABASE_URL; migración y coordinación pueden diferir',riesgo='Un nombre staging no demuestra aislamiento físico, rol ni proyecto',evidencia='packages/db/src/migrate.ts:4,7; render.yaml:24',externo='Proyecto, branch, roles, pooling, cuotas, backups y retención desconocidos'),
 dict(id='A09',componente='Workers/crons',disparador='Arranque API y CLI workers; leases PostgreSQL',riesgo='Efectos duplicados o proveedores reales si se habilitan sin revisar',evidencia='apps/api/src/index.ts; apps/api/src/cli/fiscal-worker.ts; apps/api/src/cli/ai-worker.ts',externo='Sin workers remotos comprobados; OPS_CRONS_ENABLED=false local')]
autot=matrix('automatizaciones',auto)
variables=[
 dict(grupo='Base runtime',variables='DATABASE_URL',clasificacion='Secreto servidor',regla='Sólo base sintética exclusiva. No reutilizar URL/rol/host de producción.',fuente='packages/db/src/index.ts; scripts/staging/safety.mjs:28'),
 dict(grupo='Migraciones',variables='DATABASE_MIGRATION_URL; MIGRATION_CONNECTION_MODE',clasificacion='Secreto + modo servidor',regla='Mismo destino sintético; conexión directa exclusiva; registro OPS002 y checksums intactos.',fuente='packages/db/src/migration-lock.ts; packages/db/src/migrate.ts:7'),
 dict(grupo='Coordinación',variables='DATABASE_COORDINATION_URL; JOB_COORDINATION_CONNECTION_MODE',clasificacion='Secreto + modo servidor',regla='Mismo proyecto/base; sesiones directas para locks; no pool transaccional sin validación.',fuente='render.yaml:30; scripts/staging/safety.mjs:28'),
 dict(grupo='Identidad',variables='JWT_SECRET; ENCRYPTION_KEY; FUNDADOR_PIN; FUNDADOR_EMAILS',clasificacion='Privado servidor',regla='Valores exclusivos nuevos cuando se autorice aprovisionar; nunca VITE, logs, ZIP ni heredados de producción.',fuente='render.yaml:34,36,42,44'),
 dict(grupo='Frontend',variables='VITE_API_URL; VITE_ERP_URL; VITE_POS_URL',clasificacion='Público build',regla='Tres únicos VITE admitidos. Todos explícitos y de staging. Evitar defaults Render productivo.',fuente='apps/web/src/lib/api.ts:14; apps/pos/src/lib/api.ts:12; scripts/staging/safety.mjs:41'),
 dict(grupo='Web',variables='APP_URL; ALLOWED_ORIGINS',clasificacion='Público controlado servidor',regla='Orígenes explícitos separados; sin wildcard. CORS actual suma marketing productivo: pendiente.',fuente='apps/api/src/index.ts:105,108,116'),
 dict(grupo='Ejecución',variables='NODE_ENV; PORT; OPS_CRONS_ENABLED',clasificacion='Configuración servidor',regla='Local test/development; crons false. NODE_ENV=production requiere proveedor real: no usar development para ocultarlo en staging.',fuente='apps/api/src/services/dian/index.ts:26; scripts/staging/safety.mjs:24'),
 dict(grupo='Fiscal',variables='DIAN_PROVEEDOR; DIAN_AMBIENTE; DIAN_SOFTWARE_PIN; PLEMSI_*; MATIAS_*; ALIADDO_*',clasificacion='Proveedor y secretos prohibidos',regla='stub sólo local; sin claves ni habilitación. No FE002. Las credenciales guardadas en tenants también requieren inventario sintético.',fuente='apps/api/src/services/dian/index.ts:22,26; scripts/staging/safety.mjs:9'),
 dict(grupo='Pagos',variables='BOLD_*; WOMPI_*',clasificacion='Proveedor y secretos prohibidos',regla='Sin claves, cobros, polling ni webhooks. Sólo flags de webhook explícitamente false permitidos por guard.',fuente='scripts/staging/safety.mjs:9,19'),
 dict(grupo='IA',variables='ANTHROPIC_API_KEY; OPENAI_API_KEY; GEMINI_API_KEY; GOOGLE_API_KEY',clasificacion='Secretos prohibidos',regla='Ausentes. Proveedor simulado local, ningún consumo facturable.',fuente='scripts/staging/safety.mjs:9; apps/api/src/services/ai/registry.ts:17'),
 dict(grupo='Correo',variables='RESEND_*; SMTP_*; SENDGRID_*; MAILGUN_*; NOTIFICATION_EMAIL_DISPATCH_ENABLED',clasificacion='Proveedor prohibido + control',regla='Sin credenciales/endpoints externos. Despacho deshabilitado; no destinatarios reales.',fuente='scripts/staging/safety.mjs:9,22'),
 dict(grupo='Simulación',variables='FE001_ALLOW_SYNTHETIC; AI001_ALLOW_SYNTHETIC; NOM001_ALLOW_SYNTHETIC; NOMINA_MODO',clasificacion='Flags restringidos',regla='Sólo fixtures loopback doravia_test_. No son permiso remoto ni aceptación fiscal.',fuente='apps/api/src/services/fiscal/safety.ts:7,14; apps/api/src/services/ai/registry.ts:17,20'),
 dict(grupo='Almacenamiento',variables='OPS_STORAGE_PATH; OPS_BACKUP_DIRECTORY; OPS_BACKUP_KEY_FILE',clasificacion='Rutas privadas y material de recuperación',regla='Storage separado; sin enlaces simbólicos a evidencias. Clave backup fuera del ZIP y distinta por entorno.',fuente='scripts/staging/safety.mjs:30; scripts/ops-backup-restore.mjs'),
 dict(grupo='Seeds',variables='SEED_DEMO; ROSE_SEED_PASSWORD; OPS002_INITIAL_DATABASE',clasificacion='Operación restringida',regla='No ejecutar seeds de negocio. Guard rechaza SEED_DEMO=true. Futuro loader sintético remoto requiere revisión específica.',fuente='scripts/staging/safety.mjs:22; scripts/run-db-command.mjs'),
 dict(grupo='Deploy/telemetría',variables='CLOUDFLARE_API_TOKEN; RENDER_API_KEY; NETLIFY_AUTH_TOKEN; SENTRY_DSN; OTEL_*',clasificacion='Secretos/endpoints prohibidos en esta tarea',regla='Ausentes del proceso local. Las cuentas/IDs son metadatos a verificar por fundador, no habilitación.',fuente='scripts/staging/safety.mjs:9; .github/workflows/deploy-erp.yml:92'),
]
vart=matrix('variables-sin-secretos',variables)
risks=[
 dict(id='INTA-P0-01',nivel='P0 antes de push',hallazgo='Automatizaciones externas no verificadas',estado='BLOQUEO',accion='Fundador verifica Git apps/webhooks/build hooks, branch filters y previews en cada servicio antes de autorización',fuente='INT002 verificacion-pendiente.txt; automatizaciones.json'),
 dict(id='INTA-P0-02',nivel='P0 antes de staging',hallazgo='Arranque production exige proveedor fiscal real',estado='BLOQUEO',accion='Tarea posterior: modo staging aislado y no facturable con pruebas, sin relajar controles productivos',fuente='apps/api/src/index.ts:95; services/dian/index.ts:26,43'),
 dict(id='INTA-P0-03',nivel='P0 antes de staging',hallazgo='Motores fiscales/IA simulados admiten únicamente loopback',estado='BLOQUEO',accion='Diseñar sandbox remoto verificable en tarea autorizada; no túneles ni cambiar flags para eludir guardas',fuente='services/fiscal/safety.ts:7; services/ai/registry.ts:17'),
 dict(id='INTA-P0-04',nivel='P0 antes de staging',hallazgo='CORS permite dominios comerciales fijos',estado='PENDIENTE',accion='Política específica de entorno y pruebas sin conceder orígenes productivos a staging',fuente='apps/api/src/index.ts:108,116'),
 dict(id='INTA-P0-05',nivel='P0 antes de staging',hallazgo='No existe loader remoto sintético aprobado ni inventario de secretos almacenados',estado='BLOQUEO',accion='Base vacía exclusiva, fixtures mínimos validados, sin copiar dumps reales o credenciales cifradas de producción',fuente='scripts/run-db-command.mjs; scripts/staging/safety.mjs:34'),
 dict(id='INTA-P1-01',nivel='P1 antes de build remoto',hallazgo='Frontend tiene fallback a API productiva',estado='MITIGADO SÓLO EN BUILD LOCAL',accion='Bindings explícitos, revisar artefactos/manifest y no usar workflows productivos para staging',fuente='apps/web/src/lib/api.ts:14; apps/pos/src/lib/api.ts:12'),
 dict(id='INTA-P1-02',nivel='P1 antes de PR',hallazgo='CI no ejecutaba todos los contratos Node ni validaba landing',estado='CORREGIDO LOCAL',accion='CI ahora incorpora 21 contratos Node, landing offline y migración repetida; falta CI remoto',fuente='.github/workflows/ci.yml'),
 dict(id='INTA-P1-03',nivel='P1 operacional',hallazgo='Disco raíz inicialmente escaso',estado='CONTROLADO LOCAL',accion='Se limpiaron únicamente caches reproducibles documentadas; verificar capacidad antes de cada entrega',fuente='capacity-recovery.json'),
 dict(id='INTA-P1-04',nivel='P1 seguridad',hallazgo='Wrapper no intercepta comandos directos ni valida todas las credenciales guardadas',estado='LIMITACIÓN EXPLÍCITA',accion='No arrancar API/worker remoto; wrapper no sustituye firewall, revisión ni controles de negocio',fuente='scripts/staging/safety.mjs:34,39'),
 dict(id='INTA-P1-05',nivel='P1 externo',hallazgo='Tarifas, cuotas, backups externos y capacidad desconocidos',estado='PENDIENTE',accion='Consultar cotizaciones oficiales fechadas; prueba restore en entorno autorizado; no SLA por resultados locales',fuente='COSTOS-INFRAESTRUCTURA.md'),
]
riskt=matrix('riesgos-bloqueos',risks)
put('CHECKLIST-EXTERNO.md','''# Verificación externa previa a cualquier push

Esta lista no fue ejecutada en paneles externos. Estado de todos los ítems: PENDIENTE. Registrar fecha UTC, responsable, proyecto/servicio, rama, IDs no secretos, captura redactada y resultado. No copiar claves a este informe.

- GitHub: SHA remoto actual de main y ramas; diferencias contra b3bcf1f; apps instaladas con acceso al repositorio, webhooks, Actions autorun, repository/environment rules, reviewers de production, branch protections y permisos de tokens. No asumir que PR en borrador evita builds externos.
- Cloudflare: inventariar todos los proyectos Pages y Workers, incluido ERP, POS y landing; production branch, preview branch controls, Git builds automáticos, deploy hooks, dominios, rutas Workers, bindings, secretos separados. Desactivar o excluir la futura rama sólo mediante cambio externo autorizado. No tocar producción en esta tarea.
- Render: todos los servicios enlazados al repo, branch, auto-deploy (incluido after CI), preview environments, Blueprint sync, deploy hooks, env groups heredados, preDeploy/start/migration, discos y health checks. YAML local sin autoDeploy no establece el estado remoto.
- Netlify: sites del repo, production branch, deploy previews, branch deploys, build hooks, plugins, shared/context env, redirects y base/publish landing. No borrar ni desconectar sites productivos.
- Neon: proyecto/branch/base y roles independientes; staging vacío, versión PG16, aislamiento de credenciales, pooling y conexiones directas para migración/locks, suspensión, cuotas, restore/retención y acceso de red.
- DNS/Cloudflare: dominios staging exclusivos, sin mover dominios comerciales, TLS y acceso restringido; no reutilizar rutas Workers de producción.
- Secretos: sólo nombres y procedencia; valores nuevos exclusivos por entorno; ningún grupo heredado productivo. Revisar secretos persistidos en DB/storage sin exponerlos; no copiar datos reales para hacer esta revisión.
- Webhooks/proveedores/email: ninguna suscripción, URL de callback, job o trigger de staging apunta a canales reales. No enviar eventos reales como prueba.

Si una automatización no puede descartarse, STOP antes del push. Conservar bundle y DELIVERY. Esta revisión no autoriza la publicación: se requiere aprobación separada y explícita del fundador.
''')
put('GUIA-FUNDADOR-MOVIL.md','''# Guía del fundador: pasos futuros, no ejecutados

Usar el navegador móvil con vista escritorio cuando la plataforma lo requiera. Los nombres de menús pueden cambiar; no se visitaron estos paneles durante INT002A. Si una opción no aparece, usar un equipo de escritorio; no adivinar ni confirmar un deploy.

1. Abrir el informe y guardar el SHA/checksum de DELIVERY y el ZIP fuera de este workspace. Confirmar que se dispone de un bundle verificable. No subir ZIP con evidencias a un repositorio público.
2. Abrir GitHub → repositorio → Settings → Webhooks/Integrations/Actions/Environments. Registrar configuraciones, con claves redactadas. Consultar el SHA vigente de main. Ante cambio desde la referencia auditada, revisar antes de integrar; no resetear main.
3. Abrir Cloudflare → Workers & Pages → cada proyecto; registrar conexiones Git, ramas productivas/preview, hooks, dominios y bindings. Abrir Render → cada servicio/Blueprint del repo → Settings/Environment/Deploys; registrar rama y automatizaciones. Abrir Netlify → cada site → Build & deploy/Environment; registrar previews, branches y hooks. Completar CHECKLIST-EXTERNO. No desplegar para comprobarlo.
4. **A1: aprobación humana de seguridad de automatizaciones.** Si falta una plataforma, no continuar. La existencia de workflows manuales en el bundle no demuestra que los servicios Git externos estén apagados.
5. **A2: autorización separada de push y PR en borrador.** Sólo después de A1. Propuesta de rama remota: integration/staging-launch-readiness, creada desde el SHA aprobado de esta cadena. No usar main, force push, cerrar PR antiguos ni reintegrar PR1. Esta tarea no ejecuta esos comandos.
6. En una futura sesión autorizada, publicar sólo la rama acordada; comparar SHA remoto exacto. Crear PR draft con historial, pruebas y bloqueos. Revisar CI de Node22/pnpm11.13.1/PG16, permisos y logs. Push a rama por sí solo no dispara ci.yml actual; el PR sí, y servicios externos podrían reaccionar antes. No disparar workflows deploy-*.
7. **A3: revisión humana de CI remoto.** Un check verde externo no demuestra aislamiento. Guardar URLs y SHA de los checks reales; investigar cualquier fallo sin deshabilitar controles.
8. Antes de aprovisionar, resolver en una tarea autorizada los bloqueos de arranque production, simulación remota y CORS. El template actual es deliberadamente inejecutable. No cambiar NODE_ENV a development ni sustituir URLs por túneles para sortearlo.
9. **A4: aprobación de recursos y presupuesto.** Crear servicios/proyectos staging independientes y DB vacía, no branch copiada con datos productivos. Aprobar roles, secretos nuevos, almacenamiento, backups y controles de red. Ningún secreto fiscal/pagos/IA/email real. Obtener datos de precios actuales de cada proveedor antes de contratar.
10. Aprobar migración y fixture sintético específicos para ese destino; identidad de proyecto/base/rol comprobada fuera y dentro de DB; URL directa y journal/checksums OPS002. Primero backup si el destino tiene datos sintéticos útiles. No ejecutar seed heredado ni adopción histórica automática.
11. **A5: autorización explícita de despliegue staging.** Sólo después de resolver bloqueos y CI. Build con URLs staging explícitas; desplegar el SHA revisado en proyectos separados con auto-deploy deshabilitado, crons y workers inicialmente apagados. No aplicar render.yaml ni Wrangler de producción.
12. Smoke autorizado: /live y /ready, login sintético, aislamiento entre dos tenants, consulta ERP/POS, recursos frontend locales, no llamadas productivas, colas sólo simuladas y repetición idempotente. Revisar métricas sin datos sensibles. Workers simulados de forma controlada sólo tras validar destino y permisos.
13. **A6: aprobación de recuperación/restauración cuando implique cambio de destino o pérdida de datos sintéticos.** Restaurar siempre a una DB nueva aislada; comparar checksums, 158 tablas del fixture y todas las tablas del esquema vigente, constraints, índices, secuencias y journal; revisar colas pendientes antes de reanudar.
14. **A7: producción queda fuera.** INT002 final, QA001 final, validaciones fiscales/contables/laborales y aprobaciones comerciales/productivas son procesos independientes. Ninguno se concede por completar esta guía.
''')
put('ARQUITECTURA-STAGING.md','''# Arquitectura propuesta, no aprovisionada

```mermaid
flowchart TD
  G[GitHub rama integration/staging-launch-readiness] --> C[CI sin deploy · Node22 pnpm11.13.1 PG16]
  A[Aprobación humana y aislamiento verificado] --> F[ERP · POS · Landing en proyectos exclusivos]
  A --> B[API staging independiente]
  F --> B
  B --> D[PostgreSQL16 staging vacío · roles exclusivos]
  B --> S[Storage staging y backups cifrados exclusivos]
  D --> W[Workers y leases PostgreSQL · deshabilitados inicialmente]
  W --> M[Proveedores simulados · compatibilidad remota pendiente]
  P[Producción] -. sin DB, secretos, rutas ni proveedores compartidos .- B
```

Un API Node, una base PostgreSQL16 exclusiva y frontends estáticos son suficientes como diseño inicial; no hay evidencia de necesidad de Redis/Kubernetes. Preferir proyecto Neon separado para staging y roles de ejecución/migración/coordinación con permisos mínimos; los locks requieren sesiones compatibles. Un branch Neon que copie producción no satisface la prohibición de datos reales.

Cloudflare: tres proyectos nuevos con nombre y dominio staging, o Netlify como alternativa para estáticos; no activar ambos sin propósito. Render: servicio nuevo, rama explícita y autoDeploy false comprobado en panel, sin env groups de producción. Landing sólo si se prueba sin altas/cobros/proveedores y con bindings de API staging.

Storage: bucket/disco y prefijo exclusivos, sin paths de evidencias históricas ni claves compartidas. PostgreSQL es la cola inicial. Workers y crons apagados hasta que exista simulación remota autorizada, destino comprobado y smoke de recuperación. No heredar listeners/webhooks reales.

El archivo profiles/staging/render.staging.yaml.example es un diseño dormido: sus comandos abortan mediante remote-design. frontend-bindings.json.example usa dominios .invalid y no contiene comandos deploy. No hay plantilla operativa remota ni bypass de habilitación.

Bloqueos: production exige Plemsi real; motores sintéticos fiscales/IA sólo loopback; CORS suma dominios comerciales; loader sintético remoto no aprobado. Resolverlos con cambios posteriores revisados, sin alterar FE002, políticas o controles productivos. No es suficiente renombrar NODE_ENV o la base.
''')
put('INTEGRACION-GIT.md','''# Plan Git futuro

Fuente local: main y origin/main cacheados b3bcf1fa97074978afa29e4cd5261e1f76948662. Hay 44 commits main..QA001B antes de INT002A. No hubo fetch ni consulta de PR remoto; esto no certifica el SHA remoto actual. Revisar git-audit.json, history-main-base.txt y changed-since-main.tsv para trazabilidad completa por archivo.

Los heads cacheados PR3,4,5,6,7 son ancestros de QA001B; INT001 ya preservó sus merges en orden 7→3→4→6→5. No volver a fusionarlos ni hacer cherry-pick de los mismos cambios. PR1 no es ancestro y sigue excluido. duplicate-patches.json compara patch-id estable de commits no merge; no detectó duplicados exactos, pero no prueba ausencia de duplicación semántica.

Cuando A1 y A2 estén aprobadas, obtener los refs actuales en una sesión autorizada, comparar main con el merge-base, revisar diferencias nuevas y detener ante divergencias no auditadas. Crear sólo la rama remota acordada desde el SHA final aprobado, verificar igualdad remota y PR draft. No publicar ramas de recuperación ni todos los refs contenidos en el bundle. No force push, merge main, cerrar PR originales ni integrar PR1.

El CI local se amplió manteniendo triggers/permisos: 21 contratos Node, landing offline y migración repetida en DB efímera. No hay deploy job nuevo. CI remoto no ejecutado. El workflow de CI se dispara por PR o push main; P0POS por PR/manual. Los deploys productivos existentes son manuales en esta rama; en main cacheado existían versiones anteriores: no asumir que publicar nuestra rama reemplaza lo que main o una Git App externa ejecuta.

Revisar PR draft, permisos, todos los checks y diffs contra main vigente. Separar aprobación de código de aprobación de staging y de producción. Conservar el SHA/bundle antes de cada operación remota y la evidencia de los checks reales.
''')
put('RECUPERACION-ROLLBACK.md','''# Recuperación, rollback e incidentes

1. Congelar operaciones del staging afectado y apagar crons/workers por el mecanismo autorizado; no borrar jobs/outbox ni marcar aceptaciones a mano. Guardar correlaciones, fechas, estados y logs redactados en storage persistente.
2. Comprobar destino inequívoco: proyecto, base, rol y recursos de staging. Si hay posible conexión productiva, detener y escalar al propietario; no probar credenciales ni ejecutar consultas productivas.
3. Un rollback de aplicación requiere SHA revisado y prueba de compatibilidad con el esquema actual. Nunca revertir journal/checksums ni ejecutar down destructivo para que arranque un binario viejo. Mantener sólo lectura o indisponibilidad controlada si la compatibilidad no está comprobada.
4. Restaurar un backup sintético cifrado en una NUEVA base aislada. No sobrescribir la base original ni usar dump productivo. Recuperar claves por canal privado autorizado; ninguna clave se incluye en ZIP. Verificar integridad criptográfica antes de restore.
5. Comparar todas las tablas y datos aplicables, columnas, constraints, índices, secuencias y registro de migraciones. Aplicar migrador versionado con exclusión de OPS002, repetir y comparar invariancia. Si hay transformaciones históricas ambiguas, STOP; no marcarlas ejecutadas por suposición.
6. Revisar estados fiscales/pagos/IA y leases. Un resultado externo desconocido conserva reserva y exige reconciliación, nunca reenvío ciego. Esta tarea no contacta proveedores ni habilita recuperación real. No duplicar efectos locales ni borrar auditoría.
7. Smoke de dos empresas sintéticas y roles distintos, /live, /ready, colas y endpoints autorizados. El readiness no demuestra credenciales/provider validado ni ausencia de integración externa.
8. Cambiar destino sólo con aprobación A6, dejando snapshot anterior y trazabilidad. Reanudar workers simulados de forma acotada; crons siguen apagados hasta aprobación. Medir recuperación; no declarar RPO/RTO/SLA sin prueba externa.

Prueba local realizada: restore del dump sintético histórico NOM003 en doravia_test_int002a_history, dos migraciones y comparación de 158 tablas públicas y definiciones de constraints/índices/secuencias. Cobertura poblada limitada al fixture original. Guard drill también compara el journal y bloquea destinos no autorizados sin escrituras. La suite OPS002 heredada cubre registro, concurrencia e interrupciones. No se restauró Neon/Render/Cloudflare ni se afirma recuperación productiva.

Incidente de almacenamiento: root inicialmente con poco espacio; se retiraron exclusivamente caches reproducibles inventariadas en capacity-recovery.json. Ningún bundle/ZIP/histórico fue eliminado o movido a SHM. Un segundo validador fue rechazado por lock exclusivo, sin iniciar suites simultáneas; registro validation-lock-refusal.log. Los procesos de pruebas usan bases separadas.
''')
put('COSTOS-INFRAESTRUCTURA.md','''# Infraestructura económica: opciones y costos pendientes

No se consultaron paneles ni tarifas actuales. Todos los importes, límites de planes, impuestos y costos variables externos permanecen DESCONOCIDOS. plan:free en render.yaml es configuración versionada, no prueba de gratuidad, disponibilidad ni aptitud productiva.

| Opción | Diseño | Verificación pendiente |
| --- | --- | --- |
| A mínima | Cloudflare estáticos; Render API separada; Neon proyecto separado; workers inicialmente apagados | Precio y cuotas de 3 proyectos, API, DB, egress, build minutes, disco, snapshots, TLS y suspensión |
| B alternativa | Netlify estáticos en sites separados; API/PG como A | Previews automáticos, context env, créditos/build minutes, base/publish, redirects y facturación |
| C local | Workspace + PG16 sintético + builds locales | No sustituye staging público ni demuestra disponibilidad; conservar evidencias en disco persistente |

Costo mensual staging = API fija + DB mínima/cómputo/almacenamiento + estáticos/builds + storage/egress + backups/retención + workers autorizados + observabilidad. Separar compromiso fijo, variable por uso y recursos compartidos sólo si está justificado y aislado. Nunca usar cero para una partida desconocida. IA, fiscal, pagos, soporte y comisiones son categorías separadas; aquí no se ejecutan ni contratan.

Registrar fecha/moneda/impuestos/fuente/cuenta/región, recursos exactos, suspensión, límites y cargos por exceso. Comparar con presupuesto aprobado antes de A4. No sumar tarifas históricas ni extrapolar rendimiento local a producción. Reducir costo mediante escala mínima, auto-deploy apagado, dataset acotado y workers bajo demanda autorizado; conservar presupuesto para backups y seguridad.

Fuentes oficiales para consultar posteriormente, sin verificación de tarifas en esta tarea: https://render.com/pricing ; https://neon.tech/pricing ; https://www.cloudflare.com/plans/developer-platform/ ; https://www.netlify.com/pricing/ . La selección y contratación corresponden al fundador.
''')
# Full report incorporates auditable matrices, runbooks and real outcomes available so far.
checks=json.loads((O/'validation-verified.json').read_text())if(O/'validation-verified.json').exists()else[]
final=json.loads((O/'validation-final.json').read_text())if(O/'validation-final.json').exists()else[]
report='''# INT-002A — Preparación de integración remota y staging seguro

Fecha: 8 de diciembre de 2026. Repositorio AndresDiaz02/doravia. Base exacta QA001B `7af90b4ba76d6648d098d3304f1308c3cc8088e3`; rama local `feat/int-002a-staging-readiness`. SHA final y hashes en DELIVERY.json externo al commit para evitar autorreferencia.

## Dictamen

GO técnico para preparación local, sujeto a verificaciones finales en DELIVERY. NO-GO para push remoto, staging y producción. Esta entrega no publica ni despliega; INT002 final y QA001 final permanecen pendientes. No autoriza producción ni habilitación fiscal/comercial/laboral.

Las restricciones fueron conservadas: sin push, PR, merge main, deploy, acceso productivo, credenciales reales, datos reales, cobros, emisiones, consumo IA, FE002 o NOM004. Sin cambios de precios, planes o políticas. Las plataformas externas no se consultaron: la auditoría compara código y refs cacheados; no certifica la configuración ni el estado remoto actual.

## Qué cambió

Se añadió tooling de preparación en scripts/staging: perfiles locales y diseño remoto, validación fail-closed, probe local PG16 de sólo lectura, migración local con el migrador OPS002 y build frontend con entorno depurado. El perfil remoto devuelve bloqueo siempre; no existe un flag de aprobación para ejecutarlo. Las plantillas *.example son inertes. El guard no arranca API, workers, seeds ni contacta servicios de hosting/proveedores.

Sólo se amplió CI de validación: todos los 21 contratos Node existentes, landing offline y repetición de migración en DB de servicio efímera. No se alteraron triggers, permisos ni workflows de despliegue. Las guardas no interceptan comandos directos que el operador ejecute fuera del wrapper, no inspeccionan credenciales guardadas en tenants y no son un firewall. Usarlas no demuestra aislamiento externo.

La API, migrador, esquemas, servicios financieros/fiscales/IA/pagos/suscripciones y contratos comerciales existentes permanecen intactos. No se introdujeron dependencias ni servicios adicionales. Se añadieron regresiones independientes sin modificar fuentes heredadas.

## Bloqueos principales

El arranque API ejecuta assertDianConfiguration en apps/api/src/index.ts:95; services/dian/index.ts:26 considera NODE_ENV production como contexto que requiere proveedor real. No debe falsearse con NODE_ENV development en un despliegue remoto. Los motores sintéticos fiscales (services/fiscal/safety.ts:7,14) e IA (services/ai/registry.ts:17,20) sólo admiten loopback doravia_test_. CORS index.ts:108,116 añade dominios comerciales a la allowlist. Estos controles no se relajaron: se requiere implementación posterior autorizada para sandbox remoto y política CORS específica, sin habilitar proveedor real.

Los clientes ERP y POS conservan fallback a API Render productiva (apps/web/src/lib/api.ts:14; apps/pos/src/lib/api.ts:12); el wrapper exige VITE_API_URL explícita y separa los tres VITE públicos de los secretos runtime. Rechaza archivos dotenv no revisados mediante inventario de nombres, sin leer sus contenidos. NODE_OPTIONS heredado se rechaza; el child recibe un preloader HTTP local como defensa adicional. La plantilla Render no se puede arrancar; no se removieron bloqueos para hacerla pasar.

## Historial y conservación

DELIVERY base, fsck y 21 hashes previos fueron verificados. main local/origin main cacheado siguen b3bcf1fa97074978afa29e4cd5261e1f76948662; hay 44 commits acumulados hasta QA001B. El estado remoto actual es desconocido. PR3/4/5/6/7 ya son ancestros; PR1 no se incorpora. No se hallaron patch-id exactos duplicados entre commits no merge, sin afirmar equivalencia semántica. Ver git-audit.json, pr-cached-audit.json, history-main-base.txt y changed-since-main.tsv.

preservation.json cuenta todas las fuentes de pruebas heredadas que coinciden con el patrón documentado, incluidas suites Node; confirma bytes intactos. No se elimina información histórica. El ZIP original COM002 no se declara recuperado; su contenido recuperado y bundles permanecen conservados donde estaban. La evidencia original nunca se trasladó a volúmenes volátiles. SHM aloja sólo runtime, bases efímeras y clon independiente regenerables.

## Inventario de automatizaciones

'''+autot+'''

Las referencias exactas y líneas relevantes se conservan en configuration-citations.json y workflow-inventory.json. Los entrypoints Workers sólo sirven ASSETS, sin demostrar que los proyectos externos tengan esos bindings. El INT002 histórico ya estaba bloqueado por verificaciones manuales de hosting; un check Cloudflare/Netlify histórico no prueba destino, aislamiento ni automatización actual. No se disparó keep-awake productivo.

## Variables requeridas y protección

'''+vart+'''

El inventario completo environment-source-inventory.json enumera únicamente nombres/rutas/líneas de referencias versionadas, sin valores; incluye fixtures y ejemplos. No es un inventario de valores operativos ni garantiza capturar accesos dinámicos. JWT/ENCRYPTION/founder jamás pasan al child del build; la prueba usa sentinelas sintéticos para comprobarlo. La guard exige las tres URLs DB coincidentes e identidad servidor local PG16, pero no sustituye controles de red/roles ni valida todos los secretos persistidos. Ninguna configuración remota se declara segura a partir de nombres.

## Matriz de riesgos

'''+riskt+'''

## Validación real

Los logs se guardan progresivamente, con nombres exclusivos y lock para evitar suites incompatibles simultáneas. Una segunda ejecución fue rechazada por el lock; no se inició una segunda migración. Se conserva esa incidencia. Las primeras 45 pruebas de guardas pasaron; después se añadieron 5 casos para credenciales fiscales alternativas y flags de correo/seed. Los totales finales y resultados exactos se encuentran en VALIDACION.md y DELIVERY; los conteos iniciales no se presentan como conteos finales.

Guard drill: diez configuraciones/operaciones esperadas; probe read-only, migración inicial y repetida sobre DB exclusiva; invariancia pública y del journal tras repetición/rechazos. Guard build real ERP/POS completado sin secretos runtime y con HTTP externo bloqueado en el child. Sin llamadas facturables. Restauración histórica: 158 tablas comparadas, datos/columnas/constraints/índices/secuencias iguales después de dos migraciones; cobertura limitada al fixture, no a datos de clientes. No se añadieron migraciones ni se modificaron checksums históricos.

Node22.23.5, pnpm11.13.1, PostgreSQL16.16. Instalación frozen-lockfile comprobada. Typechecks API/ERP/POS/migraciones, suites API/PG/Node, builds, landing, migraciones repetidas e histórico quedan registrados por comando y exit real. Los tests de fallos esperados/503/rollback no son disponibilidad productiva. Las advertencias de build y de mocking heredadas se conservan, sin esconderlas ni convertirlas en errores de negocio.

## Diseño y procedimiento

Consultar ARQUITECTURA-STAGING.md, GUIA-FUNDADOR-MOVIL.md, CHECKLIST-EXTERNO.md, INTEGRACION-GIT.md, RECUPERACION-ROLLBACK.md y COSTOS-INFRAESTRUCTURA.md. Resumen: proyectos estáticos ERP/POS/landing exclusivos, API independiente, PG16 vacío con roles/secretos propios, storage/backups separados, PostgreSQL como cola, workers/crons apagados, proveedores simulados pendientes de compatibilidad remota. Ningún recurso se aprovisionó.

Aprobaciones: A1 verificación manual de automatizaciones antes de push; A2 autorización separada de push/PR draft; A3 revisión real de CI; A4 recursos/presupuesto/datos/secretos aislados y compatibilidad staging resuelta; A5 deploy staging explícito; A6 recuperación/cambio de destino; A7 proceso independiente productivo. Las guías no son permisos para ejecutar esas acciones ahora.

## Costos y límites de evidencia

No hay tarifas actuales verificadas, identidad de servicios, DNS, roles, snapshots externos, deploy hooks o credenciales revisadas. Costos desconocidos permanecen desconocidos. Se ofrecen opciones sin importes inventados y enlaces de consulta oficial. Ninguna prueba local implica capacidad, RPO/RTO ni SLA productivo. Los controles de FE002, NOM004 y políticas pendientes permanecen vigentes.

## Archivos y cierre

ARCHIVOS-MODIFICADOS.txt y el diff final enumeran los cambios exactos. No hay cambios de esquema. Se actualizaron protocolos permanentes y ROADMAP sin sustituir antecedentes. DELIVERY contiene SHA final, hashes, validaciones, preservation, estado de automatizaciones y límites. Bundle completo verificado por clon independiente y git fsck --full; ZIP con evidencias y los 21 bundles previos, manifiesto y SHA256 externo.

GO preparación local no equivale a GO push. NO-GO push hasta comprobaciones externas y autorización nueva. NO-GO staging hasta resolver los bloqueos de runtime/aislamiento, CI remoto y aprobación. NO-GO producción: fuera de alcance, sin QA/INT finales ni habilitaciones. No se declara INT002 final completada.
'''
report += '\n\n'+(O/'VALIDACION.md').read_text() if (O/'VALIDACION.md').exists() else ''
put('INFORME-INT-002A.md',report)
# Self-contained mobile HTML: all content local, no scripts/styles fetched.
sections=[('Informe',report),('Arquitectura',(O/'ARQUITECTURA-STAGING.md').read_text()),('Guía móvil',(O/'GUIA-FUNDADOR-MOVIL.md').read_text()),('Verificación externa',(O/'CHECKLIST-EXTERNO.md').read_text()),('Recuperación',(O/'RECUPERACION-ROLLBACK.md').read_text()),('Costos',(O/'COSTOS-INFRAESTRUCTURA.md').read_text())]
cards=''.join('<details class="card" '+('open'if i==0 else'')+'><summary>'+html.escape(t)+'</summary><div class="content">'+''.join('<p>'+html.escape(p)+'</p>'for p in text.split('\n\n'))+'</div></details>'for i,(t,text)in enumerate(sections))
put('INT-002A-matriz.html','''<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Doravia · INT-002A</title><style>:root{color-scheme:light dark;font-family:system-ui,sans-serif}body{max-width:1000px;margin:auto;padding:16px;line-height:1.55;background:#101727;color:#eef2ff}h1{font-size:1.55rem}.status{background:#273449;padding:16px;border-left:5px solid #f6c861}summary{cursor:pointer;padding:14px;font-weight:bold}details{border:1px solid #5a6780;border-radius:10px;margin:14px 0}.content{padding:0 14px;overflow-wrap:anywhere}p{white-space:pre-wrap}input{box-sizing:border-box;width:100%;padding:12px;font:inherit;border:1px solid #8998ae;border-radius:8px}a{color:#a9d5ff}small{display:block}svg{width:100%;height:auto}button,input,summary{min-height:44px}summary:focus,input:focus{outline:3px solid #f6c861}</style><h1>Doravia · INT-002A</h1><p class="status">GO preparación local · NO-GO push, staging y producción.<br>Configuración externa sin verificar. No hubo despliegues ni CI remoto.</p><img src="ARQUITECTURA-STAGING.svg" alt="Diseño de staging separado, sin recursos aprovisionados" style="width:100%;height:auto"><label for="q">Buscar en las secciones</label><input id="q" type="search" placeholder="CORS, Cloudflare, migración…"><small>Evidencia local y guías futuras. Ninguna acción externa se ejecuta desde esta página.</small>'''+cards+'''<script>document.querySelector('#q').addEventListener('input',e=>{let q=e.target.value.toLocaleLowerCase('es');for(const c of document.querySelectorAll('.card'))c.hidden=!c.textContent.toLocaleLowerCase('es').includes(q);});</script></html>''')
# Tracked documentation excludes delivery hash to avoid self reference.
(R/'docs/INT-002A-STAGING-READINESS.md').write_text(report)
print('Spanish reports and matrices generated')
