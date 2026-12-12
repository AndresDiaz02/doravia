# NOM-004 — Integración electrónica de nómina local

## Dictamen

GO técnico local condicionado al alcance simulado descrito. NO-GO fiscal, comercial y productivo. Se conserva COM003, base `1c35ad7276ee1de116a01fe141ae5edfd9b85aa6`, rama `feat/nom-004-electronic-payroll`, y 25 bundles históricos verificados por SHA256. No hubo push, PR, despliegue, migración remota, pagos, emisiones reales, contratación o IA facturable. INT002 no se reabre.

## Diagnóstico y reutilización

NOM001/002/003 ya aportaban empleados/contratos, períodos, novedades, políticas decimales candidatas, revisiones, aprobación, contabilización, reversión y PDF de simulación. NOM003 bloquea correctamente fiscalizar una revisión utilizando detalles históricos antiguos: las versiones nuevas no escriben `nominas_detalle`. NOM004 conserva ese bloqueo legado y crea una ruta explícita de snapshot fiscal aprobado, sin duplicar motor salarial ni usar datos antiguos como si fueran la corrección.

FE001 conserva numeración, identidad, máquina de estados, outbox, leases, reconciliación, evidencia y efectos locales; FE002 conserva catálogo multiproveedor/configuración candidata cifrada. COM002/003, PAY002 y SUB001 conservan precios, derechos históricos y ledgers. La política comercial no se redefine por agregar un documento.

## Implementación

1. Administrador vigente, empresa propia y suscripción de nómina utilizable. Se requieren permisos salariales y fiscales. El middleware del producto conserva además su asignación histórica de nómina.
2. Liquidación mensual aprobada, contabilizada, no sustituida y hash explícitamente revisado. El período quincenal permanece bloqueado para fiscalizar hasta aprobar consolidación mensual.
3. Se comprueban identidad del empleador/empleado, cálculo no desconocido, suma de deducciones, devengado menos deducido y asiento íntegro. Esto es validación interna parcial, no validación XSD/DIAN.
4. Una transacción financiera idempotente crea un draft cifrado y vínculo inmutable `nom004_sources`, reserva número/cupo y encola FE001. Si falla cualquier paso no queda un origen huérfano ni se consume número/cupo. Misma intención recupera identidad; contenido cambiado se rechaza; otra intención no genera un segundo original por período/empleado. Una identidad fiscal legada existente requiere revisión en lugar de emitir otra.
5. Adaptador simulado: CUNE `SIM-*`, XML `validFiscalDocument=false`, aceptación/rechazo únicamente sintéticos. HTTP exitoso no basta. Ante respuesta perdida se consulta y reconcilia, sin reenviar. La evidencia externa simulada y el efecto local se conservan por separado.
6. Efectos locales de nómina solo registran finalización fiscal sobre el asiento ya existente. No duplican causación, provisión, pagos ni reversión; no cambian flags heredados a DIAN real.
7. Reemplazo/eliminación candidatos vinculados a original NOM004 aceptado/completado simulado. Primer ajuste por original, sin cadenas automáticas. Conservan el original, asignan otra identidad/numeración y consumen recurso de ajuste separado. La eliminación no conserva conceptos/importes ni identificación personal innecesaria en el DTO. No realiza devolución monetaria, reversión contable o eliminación de liquidación. Correcciones monetarias integrales y cadena de ajustes siguen restringidas.

## Arquitectura

```mermaid
flowchart LR
 UI[Órbita: nómina electrónica] --> A[Autorización vigente]
 A --> S[Snapshot aprobado NOM001-003]
 S --> T[Transacción idempotente FIN001]
 T --> D[Draft cifrado + origen NOM004]
 T --> F[FE001: numeración/cupo/outbox]
 F --> P[Adaptador FE002 simulado]
 P --> R[Resultado y evidencia durables]
 R --> L[Efecto local sin nuevo asiento/pago]
 R --> Q[Reconciliación o revisión manual]
```

## Seguridad y esquema

Migración aditiva `nom004/0009-electronic-payroll-sources`, registrada con identidad/checksum OPS002. No se altera ningún checksum histórico. Tabla de vínculos con FK compuestas por empresa, índices únicos para original y primer ajuste; triggers impiden modificar/borrar vínculos o drafts asociados. La guarda `fe001_document_guard` incorpora una referencia tipada `payroll_snapshot` únicamente para nómina simulada y política local NOM004; conserva durabilidad, inmutabilidad, transiciones, pertenencia y numeración anteriores. La reversión ordinaria no puede saltarse un documento fiscal preparado: mantiene revisión de ajuste.

Snapshots y evidencias nuevos utilizan AES-256-GCM y lector estricto sin fallback plaintext. Solo contienen datos de la operación, sin credenciales bancarias. El maestro salarial numérico heredado sigue sin cifrado de campo; no se reescribe automáticamente. Lectura/descarga revalidan pertenencia y permisos, las descargas vuelven a comprobar autorización después de recuperar contenido; accesos quedan auditados sin salarios, documentos personales o conversaciones en el evento. Los recibos idempotentes contienen identidad/estado, sin importes salariales. No se incorpora SQL arbitrario ni ejecución autónoma de IA.

Las credenciales candidatas por empresa y rotación siguen siendo FE002; ninguna configuración activa proveedor real. No se inventan endpoints. Las credenciales de nómina Plemsi heredadas no se copian ni se habilitan. La selección comercial de proveedor permanece del fundador. La capacidad de configuración actual por empresa no acredita credenciales distintas por cada tipo documental; ese contrato debe validarse con el proveedor seleccionado.

## Normativa y límites

Fuentes oficiales descargadas el 10-12-2026, URL/HTTP/SHA256 y extractos en `normativa`. La resolución consolidada DIAN227/2025, capítulo1.5.3, se contrasta con antecedente13/2021 y Estatuto Tributario. Su texto establece periodicidad mensual, datos mínimos, CUNE, numeración interna, firma, validación, ajustes y conservación. El plazo se cita literalmente como diez primeros días del mes siguiente: no se inventa calendario de días hábiles, excepciones o automatización de vencimientos.

El artículo1.5.3.3.1 pide datos/anexo, medio de pago, fecha/hora, firma y software/proveedor que este DTO sintético no acredita. No se calcula CUNE real ni se genera XML DIAN. La infraestructura de ámbitos FE001 reutiliza tablas de resoluciones únicamente como control sintético; no se afirma que la nómina requiera una resolución DIAN de facturación.

La web temática DIAN devolvió503 y la copia CST en Cancillería403; se conservan fallos. El índice oficial MinTrabajo fue accesible, pero no se usa como prueba de una fórmula laboral. Se preserva la matriz laboral NOM003 sin aprobar nuevos cálculos. La matriz adjunta diferencia requisito, implementación parcial y bloqueo. No constituye certificación jurídica, laboral, contable o fiscal; falta revisión especializada del anexo operativo, firma, parámetros, contingencia y conservación.

## Preparación comercial

Se conservan los cinco precios mensuales candidatos 14900/29900/54900/89900/139900 COP, límites 3/10/25/50/100 y anual de diez mensualidades. Business Nómina y Doravia360 siguen preparados y bloqueados comercialmente. Los máximos del plan se respetan en la creación/cálculo existentes; NOM004 no inventa cómo contar elegibles históricos, novedades o ajustes.

El ledger COM002 reserva y consume `nomina_electronica` y `ajuste_nomina` por identidad, sin duplicación en reintentos. Mantiene la política previa: un rechazo enviado también conserva consumo, no se presume gratuito. Una reserva de resultado desconocido no se libera. Se exige cuenta/cupo revisado; no se crean cupos comerciales automáticamente. Fixtures usan asignaciones explícitamente sintéticas, sin definir derechos vendidos. Costos de habilitación, original, rechazo, ajuste, archivo, soporte, impuestos y proveedor permanecen desconocidos. El motor COM003 no convierte esa ausencia en cero ni en aprobación.

## Experiencia

Panel reutilizable dentro de períodos revisables: configuración candidata FE002, límites/costos desconocidos, preparación mensual revisada, estados, consulta sin reenvío, recuperación y descarga sintética. Las pantallas existentes de empleados, contratos, novedades, cálculo, aprobación, causación y PDF se conservan; no se rediseña todo el módulo. Los identificadores técnicos de preparación continúan visibles para operación local especializada, no se declaran experiencia comercial final.

Navegador Chromium con API real local, PostgreSQL y binding INT002B firmado: escritorio1280, tablet820 y móvil390. No se intercepta API. Proveedor exclusivamente simulado, workers deshabilitados por defecto y permiso explícito firmado para el worker fiscal del ensayo. Sin evasión de binding ni afirmación de aislamiento remoto. Se detectó y corrigió una carrera de interfaz: selección de documento durante refresco ahora queda deshabilitada hasta terminar. Esto no altera controles financieros.

## Validación y recuperación

Ver TEST-RESULTS.json y logs finales para resultados exactos. Instalación frozen con Node22/pnpm11.13.1 y PostgreSQL16.16, suites heredadas completas, contratos Node, typechecks, builds, landing y migraciones repetidas. Se preservan fuentes de pruebas anteriores y 25 bundles. Las pruebas nuevas cubren snapshot V3, precisión, incertidumbre, duplicados, concurrencia, ajuste, rechazo, pérdida de respuesta, rollback, cuota, credenciales/guardas heredadas, revocación, privacidad, evidencia y pertenencia.

Restauración histórica del dump NOM003: todas las158tablas originales, datos/columnas/constraints/índices/secuencias comparados; seis tablas nuevas esperadas y ocho columnas de comisión nullable proyectadas para comparar histórico. La cobertura poblada está limitada al fixture sintético original, no equivale a validar todos los datos de clientes. Ensayo de restauración actual adicional se documenta por separado, sin exportar claves privadas ni dump con credenciales sintéticas al ZIP.

Fallos conservados: arranque PostgreSQL sin opciones explícitas; importación de componente con export incorrecto; ruta inexistente de tsconfig migraciones corregida al comando real; guarda SQL que rechazaba nueva referencia; expectativa inicial de rechazo reservando en vez de consumir según ledger existente; fixture de navegador sin asignación histórica; consulta UI durante refresco; supuesto incorrecto de que el login POS siempre cambia la URL (se comprueba la pantalla de caja autenticada); y una comparación inicial de backup sin excluir escrituras de auditoría ni aplicar la normalización de casts PostgreSQL ya contemplada por OPS. El ensayo final se ejecutó sin API activa, con comparación canónica y sin diferencias; no se atribuye una causa única al primer fallo. No se debilitaron aserciones heredadas ni controles. Se retienen logs y se repite la comprobación pertinente tras corregir causa/fixture.

## Antes de habilitar nómina real

- Seleccionar proveedor y obtener contrato/documentación oficial versionada, sandbox, capacidades por documento, firma, XSD/catálogos, CUNE y aceptación por empleado.
- Validar consulta inequívoca e idempotencia, XML/PDF/evidencias, autenticación/replay de webhooks, contingencias y retención. No habilitar un webhook porque exista una URL.
- Aprobar consolidación de quincenas, relación causación/pago/abono, casos laborales pendientes, ajustes monetarios y cadenas, reversiones y mapeos contables con especialistas.
- Aprobar conteo de empleados, documentos y ajustes, tarifas/impuestos/costos, márgenes y contratación; completar privacidad/custodia/roles mínimos y pruebas externas autorizadas.
- Resolver INT002 remoto por su procedimiento autorizado cuando corresponda. Este trabajo no lo reabre ni autoriza producción.

## Referencias de código

- `apps/api/src/services/payroll/electronic.ts:27` — `export async function prepareElectronicPayroll`.
- `apps/api/src/services/payroll/electronic.ts:18` — `export async function payrollFiscalSource`.
- `apps/api/src/services/payroll/electronic-contracts.ts:5` — `export function payrollDocumentTotals`.
- `apps/api/src/services/fiscal/prepare.ts:19` — `payroll_snapshot`.
- `apps/api/src/services/fiscal/effects.ts:37` — `nom004_existing`.
- `packages/db/src/migrations/electronic-payroll.ts:5` — `CREATE TABLE`.
- `apps/api/src/routes/payroll-integrity.ts:20` — `nom004/estado`.
- `apps/web/src/components/ElectronicPayrollPanel.tsx:5` — `export default`.
- `apps/api/src/services/nomina.service.ts:346` — `FE001_RECOVERY_REQUIRED`.

## Resultados finales y continuidad del entorno

Pruebas ejecutadas el10-12-2026: **1123 unitarias +834 PostgreSQL +21 contratos Node =1978**, con49nuevas y1929heredadas conservadas. Fuentes de81archivos heredados de prueba intactas. Regresión completa en `unit-final.log`, `postgres-final.log`, `contracts.log`. Typechecks API/ERP/POS/migraciones aprobados, builds ERP/POS aprobados, migraciones repetidas sin nuevas transformaciones. API no genera un binario: su build oficial invoca el mismo typecheck validado; el registro adicional `build-api.log` no conserva confirmación de salida tras la interrupción y no se cuenta como una ejecución adicional certificada.

Navegación final:14comprobaciones aprobadas, escritorio1280/tablet820/móvil390, descargas privadas y ausencia de desbordamiento horizontal; POS verifica su pantalla autenticada de caja, sin asumir cambio de URL. El flujo inicial de preparación y worker vinculado pasó en escritorio (`browser-second.log`), antes de detectar la carrera de refresco en tablet. La ejecución final reutiliza el documento completado y demuestra recuperación tras recarga sin nueva emisión (`browser-fifth.log`). No se afirma haber repetido la creación en la última ejecución.

Restauración actual:164tablas públicas comparadas, incluyendo origen NOM004, documento completado, evidencia y ledger; migración posterior aprobada. `current-restore-final/current-restore-proof.json`. Restauración histórica final:158tablas originales y ampliaciones esperadas, `history-final/history-proof.json`. Comparación de constraints normaliza únicamente los casts de arrays PostgreSQL ya contemplados por OPS; no se omiten filas financieras.

Al reanudar el12-12-2026 el entorno conservó repositorio,25bundles y toda evidencia persistente; `/dev/shm` se reinicializó. Se perdieron únicamente runtime, bases y claves de fixtures sintéticos temporales regenerables, no evidencias históricas ni claves de recuperación persistentes. No se presenta una nueva suite como ejecutada después de la reanudación. Los scripts reproducen fixtures desde bases vacías exclusivas. La comprobación estática adicional de landing al reanudar usa el Node24 del sistema y se identifica por separado; no sustituye el Node22 usado en las validaciones principales.

GO técnico local limitado a preparación/seguimiento fiscal simulado y a las restricciones descritas. NO-GO fiscal, comercial y productivo. La revisión visual local no acredita accesibilidad completa, aprobación laboral o certificación ante DIAN.
