# SEC-004 — Consistencia y aislamiento de datos multiempresa

Fecha: 26 de noviembre de 2026. Trabajo local, sin publicación ni acceso a producción.
Base verificada: `fix/sec-003-membership-revocation`, `a6b288fc32384c6e327b1c8940967d3f666e7bba`.
Rama de trabajo: `fix/sec-004-tenant-data-integrity`.
El SHA final y las sumas de los bundles constan en el manifiesto de entrega externo al commit.

## Resultado y alcance de la decisión

GO para revisión técnica e integración posterior controlada de este cambio. NO-GO para despliegue o declaración de aislamiento exhaustivo de toda Doravia: faltan ensayo con volumen representativo y copia anonimizada de staging, revisión de referencias polimórficas y las comprobaciones externas de INT-002. No se ha publicado ninguna rama ni abierto PR.

Las correcciones protegen relaciones explícitas de 46 tablas al escribir; las lecturas siguen dependiendo del contexto de empresa y la autorización de la API. No se implementó RLS ni un contexto SQL por conexión. Un constraint de relaciones no impide por sí solo un SELECT sin filtro de empresa. Tampoco certifica reglas fiscales, partida doble global ni todas las transiciones comerciales.

## Hallazgos y correcciones

1. **Productos de otra empresa en facturas.** `apps/api/src/services/factura.service.ts:117` valida productos y configuraciones de retención en lote antes de asignar numeración y otra vez dentro de la transacción (`:173`). Se conserva la validación de cliente, resolución y bodega. Las actualizaciones de la factura añaden también su tenant al WHERE. La reproducción inicial verificó persistencia indebida antes del arreglo (`red-reproduction.log`); la nueva prueba exige rechazo sin una factura adicional.
2. **Fiados con cliente/caja ajenos y productos ajenos tolerados con inventario negativo.** `apps/api/src/routes/pos.ts:1088` valida las tres relaciones; un UPDATE de stock sin fila afectada aborta aun cuando el plan permita cantidades negativas. Se conserva la transacción de ítems y kardex y la integridad POS de INT-001.
3. **Inventario de factura.** `apps/api/src/services/inventario.service.ts:9` verifica empresa y documento, valida la factura persistida y bodega, consulta productos/componentes con tenant y carga sus costos en lote. Los costos de componentes también se incluyen. Un advisory lock transaccional por factura serializa la comprobación de efectos existentes, los movimientos, el stock y su asiento de costo. Dos llamadas concurrentes generan un solo descuento. No se incorporó infraestructura adicional.
4. **Relaciones sin pertenencia garantizada en PostgreSQL.** `packages/db/src/tenant-integrity.ts:13` define el catálogo explícito. Se añaden FK compuestas donde ambos extremos tienen tenant_id, FK simples faltantes en hijos y triggers para propiedad heredada, excepciones globales y reglas de documento. Cambiar la empresa de un registro protegido se rechaza; la propiedad se hereda del documento en los hijos. Las notas mantienen el cliente de su factura y las ventas/gastos de caja mantienen la caja del turno, también cuando cambia el padre. Los locks de fila y la validación inversa se prueban con concurrencia.
5. **Proveedor y padre contable sin validación previa.** `routes/gastos.ts:204` y `routes/contabilidad.ts:900` rechazan referencias ajenas antes de escribir. Las cuentas globales (`tenant_id IS NULL`) siguen siendo legítimas donde el catálogo lo permite. Las respuestas de validación no exponen las filas de otra empresa.
6. **Lecturas unidas solamente por UUID.** Se añade igualdad de tenant en joins de facturas, notas, proveedores, inventario, cartera, reportes y exportaciones. Es defensa adicional frente a datos inconsistentes. Las cuentas globales y los hijos sin tenant_id no reciben un filtro que rompa sus relaciones legítimas.
7. **Contadores externos.** No se exige que la empresa principal del usuario coincida con la del documento: los actores nuevos/modificados pueden tener membresía adicional activa. No se reinterpreta como inválida la historia de un actor que luego pierde acceso. SEC-003 sigue verificando permisos vigentes en cada petición/renovación; sus archivos no se modificaron. La prueba usa `permisos_contables` reales, registra un asiento en la empresa autorizada, rechaza cuentas de ella desde la otra y conserva la prohibición de escritura POS para contadores.

## Matriz de módulos, relaciones y evidencia

«DB» significa control explícito en el catálogo, no que todas las operaciones del módulo tengan pruebas HTTP completas. El catálogo exacto está en `tenant-integrity.ts` y en `relationships.json` de la entrega.

| Módulo | Relaciones protegidas | Validación ejecutada |
|---|---|---|
| Clientes y proveedores | Empresa inmutable; factura/nota/fiado/cotización/remisión→cliente; gasto/retención→proveedor | DB; HTTP detalle cliente propio/ajeno; creación gasto propia/ajena; exportaciones clientes/proveedores/gastos |
| Productos y servicios | Ítems de factura, POS, fiado, cotización/remisión→producto opcional; componentes→producto y componente | DB; SQL UPDATE propio/ajeno de ítems; factura/fiado con producto ajeno; servicio sin producto y producto propio |
| Facturas | Cliente, resolución, bodega y asiento de la empresa; ítems y retenciones heredan factura | DB; factura legítima con transporte fiscal simulado; rechazo sin persistencia; detalle propio/ajeno; exportación |
| Notas crédito/débito | Factura/cliente/asiento de la empresa; mismo cliente que factura; ítems heredan nota | DB; UPDATE propio/ajeno; GET y exportación de ambos tipos; bloqueo de cambio inverso; carrera nota/factura |
| Bodegas/inventario | Movimiento→producto/bodega; componente→producto/componente de la empresa | DB; servicio con factura/producto/bodega ajenos; kardex/stock únicos al repetir concurrentemente; exportación |
| Ventas POS | Turno/caja/cliente/asiento propios; caja=turno.caja; ítems/pagos heredan venta | DB; matriz SQL; 15 pruebas PostgreSQL POS existentes conservadas, incluyendo rollback, concurrencia e idempotencia |
| Cajas y turnos | Caja/bodega propias; actor principal o con membresía activa | DB; matriz SQL; cambio inverso de caja rechazado; flujos POS existentes |
| Fiados y abonos | Caja/cliente/asiento propios; ítems y abonos heredan fiado; actor autorizado | HTTP fiado propio/cliente/caja/producto ajenos; SQL actor externo autorizado y ajeno rechazado |
| Cuentas contables | Padre propio o global; empresa inmutable | DB; cuenta propia/global aceptada, ajena rechazada; HTTP padre global/ajeno |
| Asientos | Líneas heredan asiento; cuenta propia/global; centro y movimiento bancario propios | DB; SQL cuenta/centro propios/ajenos; asiento balanceado por contador externo; pruebas contables existentes |
| Empleados y nómina | Centro propio; contrato hereda empleado; detalle hereda período; empleado/documento de la empresa; período→asiento | DB; matriz SQL; GET empleado/período propio/ajeno. No se ejecutó un ciclo fiscal completo de nómina |
| Bancos/conciliación | Cuenta bancaria→cuenta contable propia/global; conciliación→cuenta; movimiento hereda conciliación y enlaza línea propia | DB y joins revisados; sin nuevos casos HTTP exhaustivos de conciliación |
| Cotizaciones/remisiones | Cliente/factura propios; ítems heredan documento y producto propio | DB y joins revisados; sin nuevo ciclo HTTP completo |
| Activos/depreciaciones | Activo y asiento propios | DB; sin nueva batería funcional de depreciación |
| Reportes/exportaciones | Root tenant vigente y tenant en joins de entidades raíz | Reporte ventas-mes con datos separados; 8 exportaciones XLSX leídas y verificadas; siete detalles propios/ajenos |
| Accesos multiempresa | Tenant de sesión vigente de SEC-003; membresías adicionales y permisos contables | JWT real y cambio de empresa; lectura y asiento legítimos; acceso cruzado rechazado; POS contador 403; 27 pruebas SEC-003 conservadas |

## Cambios de esquema y compatibilidad

`packages/db/src/migrate.ts:1097` llama al instalador después de las migraciones existentes. No se alteró el cuerpo de esas migraciones. El bloque SEC-004 es una transacción; el conjunto histórico completo de migrate.ts no se convierte en una transacción global.

Se crean 46 triggers BEFORE INSERT/UPDATE, 46 FK adicionales (41 compuestas y 5 simples), 76 índices con prefijo sec004_ en el esquema efímero desde SEC-003, tres funciones y una tabla técnica de sello/hash. Los índices incluyen unicidad (tenant_id,id) en padres y prefijos de las referencias en hijos; se reutilizan índices existentes apropiados. Todas las nuevas FK quedaron validadas. No se elimina ni renombra ninguna columna, tabla o registro comercial. Los números son del catálogo PostgreSQL medido, no de una estimación del código.

La primera instalación obtiene un advisory lock y locks SHARE ROW EXCLUSIVE de las 46 tablas antes del preflight para impedir escrituras entre el escaneo y la instalación. Lock timeout: 5 segundos; statement timeout: 60 segundos **por sentencia**, no por toda la migración. Puede bloquear escrituras; exige ensayo y ventana de mantenimiento. Si hay datos inconsistentes, falla con tabla/relación y revierte el bloque SEC-004; no sanea ni borra datos. Los actores históricos pueden haber perdido acceso y no se invalidan por ello. La nueva propiedad inmutable también rechaza reasignaciones de registros entre empresas; no existe una funcionalidad de traslado autorizada en esta tarea.

El sello compara definición, catálogo de FK, índices, funciones y triggers, y permite omitir el escaneo de historia cuando todo coincide. La repetición se comprobó conservando sello, catálogo y hash de datos sintéticos. No usar `drizzle push --force` contra producción: el bootstrap usado por el runner es exclusivamente para bases QA efímeras. Estos objetos están gestionados por el instalador incremental, no declarados por completo en el schema Drizzle.

Prueba de compatibilidad: se reconstruyó el esquema del SHA SEC-003 en otra base efímera, se creó una relación de componente entre dos empresas y se aplicó el migrador actual. Resultado esperado: exit 1, fila conservada e instalación SEC-004 revertida. Después se corrigió solamente ese dato sintético y migración/repetición terminaron con exit 0. Evidencia: `migration-probe.json`, `legacy-rejected.log`, `legacy-corrected-valid.log`, `repeat-preservation.json`. No demuestra que los datos reales estén limpios: siguen sin inspeccionarse por restricción del trabajo.

## Pruebas y resultados

Entorno local: Node 24.22.3, pnpm 11.25.0 y PostgreSQL 16 efímero, direcciones loopback y bases `doravia_test_sec004_*`. CI del proyecto declara Node 22/pnpm 11.13.1: no se ejecutó CI remoto ni se certifica aquí esa combinación. Las emisiones fiscales del nuevo caso positivo son mocks, con credenciales sintéticas; no hubo llamadas a Plemsi ni a otros proveedores.

| Comprobación | Resultado |
|---|---|
| Typecheck API | PASS |
| Typecheck ERP (`apps/web`) | PASS |
| Typecheck POS | PASS |
| Typecheck explícito del instalador DB | PASS |
| Unitarias API | 339/339, 22 archivos |
| PostgreSQL combinado final | 107/107, 4 archivos: 42 existentes + 65 nuevas |
| Build ERP | PASS |
| Build POS | PASS |
| Migración inicial e instalación sobre SEC-003 | PASS |
| Migración repetida y preservación del dato/sello | PASS |
| Rechazo de fixture histórica inconsistente | PASS: fallo controlado esperado, sin borrado |
| Conservación de pruebas | Los 25 archivos de prueba anteriores son idénticos byte a byte |

La reproducción roja inicial falló antes del arreglo en los tres escenarios iniciales: factura con producto ajeno y fiados con cliente/caja ajenos. Las fallas de preparación de fixtures durante el desarrollo no se cuentan como vulnerabilidades. La versión final conserva todas las pruebas previas. Los errores de rollback/stock que aparecen en logs de pruebas negativas son esperados; el resumen de Vitest y exit 0 acreditan el resultado.

Comandos principales (con DATABASE_URL/DATABASE_URL_TEST explícitas de PostgreSQL local efímero):

```sh
pnpm --filter @workspace/api typecheck
pnpm --filter @workspace/web exec tsc --noEmit
pnpm --filter @workspace/pos exec tsc --noEmit
pnpm --filter @workspace/db exec tsc --noEmit --target es2022 --module esnext --moduleResolution bundler --esModuleInterop --skipLibCheck --types node --typeRoots node_modules/@types src/tenant-integrity.ts
pnpm --filter @workspace/api test
DORAVIA_QA_ALLOW_SCHEMA_RESET=true pnpm --filter @workspace/api test:integration
pnpm --filter @workspace/web build
pnpm --filter @workspace/pos build
pnpm --filter @workspace/db migrate
```

El runner existente valida nombre exclusivo QA, dirección cliente y dirección servidor antes de reiniciar el esquema sintético; esas barreras no se deshabilitaron. El contenedor final escucha en loopback mediante red host. El reinicio de una fixture QA no forma parte de las migraciones de negocio.

## Rendimiento y escalabilidad

La validación de aplicación agrupa IDs por recurso. Inventario agrupa componentes y costos, evita lecturas por ítem y conserva actualizaciones de stock por producto dentro de la transacción. El bloqueo advisory serializa únicamente efectos de una factura; una colisión del hash puede serializar documentos independientes, sin dar permisos. Los guards realizan lecturas por relación y locks de fila; añaden latencia, presión de pool y costo de escritura/mantenimiento de índices. No se midió su sobrecosto porcentual frente a SEC-003.

Medición local con guard activo, 100 UPDATE autocommit de un componente con dos referencias a productos, tras 10 calentamientos: p50 0,578 ms, p95 2,542 ms, máximo 3,887 ms, media 0,774 ms. Un cliente, dos empresas y sin carga concurrente. No representa latencia HTTP ni capacidad SaaS. Evidencia `performance-and-catalog.json` y script `measure-integrity.mjs`. No se extrapola a 50, 1.000 o 10.000 empresas. Medir k6 con distribución real de ítems/ensambles, escrituras concurrentes, consultas y pool antes de dimensionar infraestructura.

## Riesgos y trabajo pendiente

- **P0 previo a producción:** comprobar datos históricos sobre copia anonimizada de staging, resolver inconsistencias con autorización específica y ensayar la ventana de instalación/backup/recuperación. No intentar reparar producción desde este trabajo.
- **P0 operativo heredado:** INT-002 continúa bloqueada por verificación manual de automatizaciones productivas Cloudflare/Render. No hubo autorización ni intento de publicación.
- **Integridad polimórfica pendiente:** `movimientos_inventario.referencia_tipo='factura'` se usa también para ventas POS (`routes/pos.ts:692`), y algunos fiados ni siquiera guardan referencia_id. No se impuso una FK de referencia_id→facturas porque rompería datos legítimos. Asientos y otras referencias genéricas necesitan tipado/normalización explícita y pruebas adicionales. Sí se garantiza pertenencia de producto y bodega en esos movimientos.
- **Contabilidad/fiscalidad heredadas:** emisión fiscal externa y persistencia/asiento no constituyen una transacción distribuida; la factura puede aceptar advertencias contables y el CV omitir asiento si faltan cuentas. SEC-004 no reemplaza el backlog contable ni la habilitación DIAN.
- **Cobertura limitada:** los módulos de bancos, activos, cotizaciones/remisiones y el ciclo fiscal de nómina tienen controles declarados, pero requieren más pruebas HTTP por rol y de transiciones. No se inspeccionaron datos reales ni todos los endpoints posibles de Doravia.
- **Concurrencia:** PostgreSQL puede abortar por deadlock/timeout ante orden de locks opuesto. No se eliminan controles para evitarlo; hacen falta pruebas de carga y política de reintento adecuada. SEC-003 conserva la revocación al iniciar peticiones; no cancela retroactivamente transacciones ya iniciadas.
- **Operación del esquema:** revisar tamaño y uso de índices con datos representativos; no afirmar que 76 índices nuevos sean gratuitos. Cambios futuros en catálogo/funciones deben versionar la definición del instalador y conservar pruebas de migración.
- **Sin RLS global:** compatible con el pool actual al no persistir estado de tenant en conexiones. El rol de aplicación y el migrador aún comparten las capacidades configuradas previamente; separar privilegios y revisar todos los filtros de lectura sigue siendo endurecimiento pendiente.

## Archivos modificados y trazabilidad

Nuevos: `packages/db/src/tenant-integrity.ts`, `apps/api/src/services/tenant-references.service.ts`, `apps/api/src/__tests__/tenant-data-integrity.integration.test.ts` y este documento.

Modificados: `packages/db/src/migrate.ts`; servicios `factura.service.ts`, `inventario.service.ts`; rutas `alertas.ts`, `cartera.ts`, `conciliacion.ts`, `contabilidad.ts`, `cotizaciones.ts`, `documentos.ts`, `exportar.ts`, `facturas.ts`, `gastos.ts`, `inventario.ts`, `notas-credito.ts`, `notas-debito.ts`, `pos.ts`, `reportes.ts`.

Sin cambios en main, rama de integración, archivos de autorización de SEC-003, dependencias, lockfile, workflows o configuraciones externas. No se integró PR #1. Los bundles originales INT-001 y SEC-003 se conservaron y sus SHA256 se verificaron (`preservation.json`). El bundle SEC-004 de entrega incluye historia completa de su rama y debe validarse con `git bundle verify` y mediante clonación aislada; el manifiesto externo identifica el commit y su SHA256.
