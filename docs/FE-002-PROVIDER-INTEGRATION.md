# FE-002 — Contratos multiproveedor y preparación local

Base 4757366a8bd6db6d257dfa2e8a0ada047eb7ec01. No habilita emisiones, proveedores, webhooks reales, nuevas contrataciones ni modifica precios. INT002 remoto continúa aplazado; no se modifica infraestructura.

## Arquitectura reutilizada

```mermaid
flowchart LR
 UI[ERP / Nova / POS / fundador] --> A[Autorización vigente SEC003/004 y SUB001]
 A --> C[Catálogo FE002 / candidato por empresa versionado]
 A --> F[FE001 prepare / scopes / numeración]
 F --> L[Ledger COM002: reserva por documento]
 F --> O[Outbox FE001]
 O --> W[Worker FE001 + validación de capacidad y resultado]
 W --> S[Adaptador simulado existente]
 W -. bloqueado .-> R[Plemsi / Dataico / Yabi / Matias / Aliaddo]
 S --> E[Confirmación y evidencias FE001]
 E --> FX[FIN001/002: efectos locales recuperables]
 E --> L
```

No segundo outbox, worker, secuencia, ledger, contabilidad ni sistema de permisos. El selector ya no convierte un proveedor desconocido en Plemsi: rechaza identidades no registradas. Cada adaptador real registrado conserva su identidad y falla ANTES de transporte. No hay endpoints, payloads ni firmas externas nuevas.

## Contrato y capacidades

packages/shared/src/fiscal-providers.ts declara catálogo versionado, ambientes test/production preparados, estados de capacidad verified_simulated/unverified/unsupported, costo desconocido y requisitos. El ambiente production no puede guardarse por API. Las siete claves fiscales COM002 se conservan. Se declaran ajuste_documento_soporte y ajuste_equivalente_pos de forma independiente, sin alias ni cupos prestados: no entran todavía al outbox/modelo de negocio ni autorizan consumos. Ampliarlos requiere especificación fiscal y local, referencias al original, política de ajustes y migración/ledger explícitos.

La interfaz FiscalProvider FE001 se reutiliza. El simulador soporta sus siete tipos históricos bajo sus guardas; nómina conserva políticas candidatas y permisos específicos. Catálogo no equivale a implementación de flujo. Plemsi conserva helpers históricos detrás de bloqueos existentes. Dataico/Yabi no tienen transportes reales inventados. Matias/Aliaddo siguen candidatos heredados no validados. Ninguna capacidad externa se ha certificado.

## Configuración y seguridad

Migración nueva fe002/0007-provider-config-candidates: fe002_provider_configs y fe002_config_events, con checks/versiones/FK. enabled está restringido a false por constraint. No transforma datos históricos ni credenciales heredadas; no cambia checksums anteriores. FK de actor referencia users(id), no users(id,tenant_id), porque un contador legítimo puede pertenecer mediante user_accesos a otra empresa. La pertenencia actual se valida con lockedAccess; no se confía en tenant_id del cuerpo.

Lectura de configuración: admin o contador con permisos contables y DIAN vigentes. Escritura: sólo admin, en coherencia con authenticate. Control optimista expected_version y lock transaccional por empresa; cambio de candidato/version y evento atómicos. Contadores mantienen sus consultas legítimas multiempresa; revocación o deshabilitación bloquea inmediatamente. Registro de auditoría de configuración por versión; no constituye un ledger externo certificado ni un historial de claves recuperables.

API sólo admite provider/environment/expected_version/synthetic_credential. Rechaza activación, endpoints arbitrarios, production y claves que no sean fixtures SYNTHETIC-. Esos fixtures sólo se cifran en PostgreSQL local bajo guardas FE001. En staging firmado se rechaza cualquier nueva credencial persistida, incluso sintética: no se evade el inventario de INT002B. El rol restringido puede guardar candidatos sin tocar la columna de credenciales; el INSERT/UPDATE omite dicha columna cuando no hay clave. Lecturas no devuelven ciphertext ni plaintext. AES256GCM y validación de clave se reutilizan; rotación sintética incrementa versión. Cambiar proveedor descarta su clave candidata anterior, sin alterar documentos fiscales existentes.

Los nuevos GET /api/fiscal/proveedores, /proveedores/configuracion y /cupos mantienen la autenticación y el tenant del servidor. POST /api/fiscal/proveedores/configuracion usa protocolo de intención persistente FIN002, permisos vigentes y expected_version. No hay endpoint de activación. Webhooks reales conservan409 y no se interpreta una firma ficticia como contrato.

## Ciclo fiscal y normalización

Worker valida perfil/capacidad/identidad y modo antes de send/lookup/evidence. Envío, consulta y recuperación de evidencias permanecen fuera de transacciones HTTP. Normalización estricta limita tipos/tamaños, elimina campos extras, credenciales y URLs aportadas por respuestas. No descarga recursos arbitrarios. HTTP exitoso no equivale a aceptación. CUFE/CUDE/CUDS/CUNE se conservan como identificadores del contrato histórico simulado, sin afirmar que sus reglas reales estén validadas. Rechazo comprobado exige recibo no vacío, referencia y modo coherente.

Se preservan recuperación de leases, reconciliación antes de reenvío, revisión manual cuando lookup es incierto, numeración reservada, rollback local e idempotencia. Efectos locales aceptados se recuperan sin volver a emitir. Restricciones contables FIN002/fiscales/nomina no se eliminan.

## Comercial y costos

Mismos commercial_resource_accounts, commercial_usage y eventos COM002. Cupos se muestran por resource/period_key, sin sumar anualidades, mensualidades o paquetes con reglas no aprobadas. Reservas y transiciones siguen FE001 y sus locks concurrentes. No se liberan reservas ambiguas ni se asume gratuidad del rechazo. Paquetes adicionales y candidatos mensuales permanecen deshabilitados. No cambia ningún precio, plan o contrato.

Costo comercial registrado es estimación/configuración, no factura del proveedor. El resumen separa operaciones con costo desconocido; total_cost_minor es NULL si falta algún costo. No se presenta sumatoria parcial conocida como costo total. Costos de habilitación, documentos, XML/PDF, soporte, almacenamiento, consultas, rechazos y contingencia por proveedor requieren cotización y política explícita. No se implementó conciliación de facturas de proveedor ni liquidación de costos reales.

## Experiencia y límites

ERP/Nova: selector de candidato, versión/ambiente bloqueado a pruebas, aviso de permisos, cupos separados por período, estados no comerciales, matriz por documento y descargas autenticadas de representaciones/evidencias existentes. Guardar candidato no cambia fe001_settings ni el proveedor congelado de documentos históricos. POS conserva venta local/efectos y añade consulta de candidatos/ajustes bloqueados. Fundador muestra capacidades no verificadas y costos desconocidos sin contenido privado de compradores.

Se reutilizan resolución/numeración, seguimiento, rechazo, historial, recuperación y representaciones FE001. No se declara un onboarding fiscal completo, edición de resoluciones normativamente validada, habilitación DIAN ni PDF/XML de proveedor real. Los nuevos tipos de ajuste sólo tienen contrato declarado, no un flujo contable/fiscal operativo. No se implementa NOM004.

## Evidencia que falta para proveedores reales

Exigir documentación oficial versionada y fecha: endpoints sandbox/producción y autenticación por empresa, esquema por tipo, códigos/estados de aceptación/rechazo, identificadores aplicables, numeración/resoluciones, identidad/idempotencia/reintentos y consulta inequívoca tras timeout, webhooks firmados/replay/order/key rotation, XML/PDF y recuperación/retención, habilitación DIAN y contingencia, límites/SLA y tarifas por tipo/empresa. Los documentos internos README_INTEGRACION_DIAN.md y DORAVIA_DIAN_INTEGRATION_MODE.md describen implementación/afirmaciones históricas; no son prueba independiente de contrato oficial vigente.

Sin contrato: adaptador real bloqueado. Sin lookup/idempotencia inequívoca: nunca reenvío automático de resultado desconocido. Sin aceptación válida: pendiente/desconocido, no aceptación DIAN. Sin política contable de ajuste: no efectos definitivos. Sin costos y aprobación: no comercialización. La selección/negociación queda en el fundador; no se contrató ni eligió proveedor.

## Operación

Validar Node22/pnpm11.13.1 y PostgreSQL16 local exclusivo, instalación frozen, typechecks API/ERP/POS/migraciones, todas las suites heredadas, builds, landing y navegador. Usar scripts/fe002 para evidencia local; no son comandos de deploy. Las migraciones de esta entrega no se ejecutaron remotamente. Históricos se comparan por datos/definiciones originales; sólo dos tablas nuevas vacías esperadas. Conservar fallos de fixtures, logs exitosos, fuentes heredadas y todos los bundles; ZIP incremental sólo incorpora bundle actual/evidencias nuevas. Nuevas claves del fixture regenerable no se exportan.

GO técnico se limita a los contratos y flujos locales probados. NO-GO proveedor real/habilitación/comercialización/producción hasta contratos, pruebas de sandbox autorizadas, costos, políticas y aislamiento/custodia remotos pendientes. INT002 no se cierra por esta entrega.
