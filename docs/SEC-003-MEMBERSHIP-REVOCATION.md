# SEC-003 — Sesiones vinculadas a autorización vigente

Base: `integration/int-001-launch-readiness`, commit `c327b9f0a78817046b8526e4a21a05ad83dea03c`.
Trabajo local defensivo; no incluye publicación, despliegue ni PR #1.

## Problema reproducido

Tres pruebas HTTP con PostgreSQL real, antes del cambio, recibieron 200 cuando
debían rechazar acceso: refresh después de borrar una membresía externa, access
token previo al borrado y escritura contable después de reducir permisos.
El refresh anterior usaba el rol de la empresa principal como fallback y el
middleware confiaba en los roles históricos del JWT.

## Solución

- `session-access.service.ts` resuelve usuario activo, empresa activa y membresía
  vigente. La autoridad principal sigue en `users`; accesos externos en
  `user_accesos`. No hay fallback entre empresas.
- Cada solicitud protegida consulta la autoridad vigente y compara una versión
  de usuario y una identidad/versión de membresía. Los permisos del request
  proceden de la BD, nunca de claims de rol históricos.
- Una membresía externa tiene `activo`, editable por el administrador mediante
  el PATCH existente. La suspensión también se respeta en listas de empresas,
  selección, cambio de empresa, login y refresh.
- Triggers incrementan `auth_version` al cambiar contraseña, actividad,
  pertenencia, rol o permisos del usuario; en membresía, al cambiar actividad,
  identidad, rol o permisos. No se permite resetear la versión mediante UPDATE.
  Borrar/recrear una membresía cambia su identidad; reactivarla no revive tokens.
- Refresh y emisión de sesión usan transacciones y locks compartidos en orden
  usuario → empresa → membresía. La rotación consume condicionalmente un token
  y crea el reemplazo en la misma transacción. Dos renovaciones concurrentes
  tienen un solo ganador; fallo de inserción revierte el consumo.
- La ruta Bold que validaba JWT por separado usa ahora la misma validación de
  sesión, conservando la posibilidad de consultar pagos sin habilitar un bypass
  de membresía. No se llamó al proveedor.
- Cambiar contraseña invalida credenciales previas mediante la versión de
  usuario. Se compara la contraseña original al escribir y el enlace de reset
  se consume de forma atómica para evitar su reutilización concurrente.

Los contratos `accessToken`, `refreshToken`, `selectionToken`, login por email y
usuario POS, `/me`, selección y cambio de empresa se conservan.

## Migración y compatibilidad

La migración es aditiva: `users.auth_version`, `user_accesos.activo/auth_version`
y tres campos de snapshot en `refresh_tokens`, más dos funciones/triggers.
No borra sesiones ni datos. Los refresh anteriores reciben versiones -1 y no
pueden renovar; los JWT anteriores sin snapshot son rechazados. **Se requiere
un nuevo login una vez al adoptar SEC-003**, y tras cambios de autorización.

La repetición de la migración conserva filas, versiones ya incrementadas y
credenciales nuevas. No usar solamente `db:push`: los triggers se instalan con
`migrate`. Revisar el esquema y triggers en staging antes de cualquier release.
No mantener instancias antiguas del API atendiendo durante la transición, pues
seguirían confiando en JWT históricos. No hacer downgrade al validador vulnerable.

## Garantía concurrente y límites

Una revocación confirmada se respeta en toda validación posterior. Si el refresh
gana primero, sus tokens quedan inutilizables cuando la revocación confirma;
si la revocación gana, el refresh se rechaza. Las pruebas incluyen una eliminación
abierta que bloquea el refresh y una carrera de suspensión/renovación.

Una solicitud de negocio ya autorizada antes de confirmar la revocación puede
terminar: este cambio no cancela retroactivamente operaciones en vuelo ni mantiene
locks de autenticación durante todo el procesamiento de negocio. Una garantía
transaccional más estricta por operación requeriría revisión específica del ledger.

Logout mantiene su contrato previo de revocar el refresh presentado; no añade
una lista de revocación individual de access tokens. Deshabilitar usuario,
cambiar contraseña o revocar/modificar membresía sí invalida los access tokens
correspondientes. No se cambian las reglas comerciales de suscripción.

## Pruebas y rendimiento

`membership-revocation.integration.test.ts` añade 27 casos reales: borrado,
suspensión/reactivación, usuario inactivo, rol/permisos, JWT histórico,
reinvitación, varias empresas, cruce de tenant, selección, refresh de un uso,
concurrencia, rollback, cambio/reset de contraseña, ERP/POS y ruta Bold.
Las suites originales se conservan sin cambios: 339 unitarias y 15 PostgreSQL;
la suite PostgreSQL conjunta pasa a 42 casos. Typechecks API/ERP/POS y builds
ERP/POS se ejecutan además de la suite de integración.

La validación agrega una consulta SQL por request, con columnas mínimas y sin
caché de autorización. Reutiliza PK de usuario/empresa, índice único de
`user_accesos(user_id, tenant_id)` y hash único de refresh. Emisión/renovación usa
2/3 lecturas bajo lock más consumo/inserción; no llama a red externa en la tx.
Las muestras locales de JWT + consulta se registran en el log con
`SEC003_LOCAL_AUTH_TIMING`. No equivalen a una prueba de carga ni a capacidad
para un número de empresas. Medir latencia y espera de conexiones en staging.

## Operación pendiente

INT-002 sigue bloqueada por verificación externa de Cloudflare/Render/Netlify.
No se autoriza publicación ni despliegue por pasar estas pruebas. Persisten
los P0 de pagos, fiscalización, otras operaciones financieras y recuperación
descritos en AUD-001/SCALE-001 e INT-001.
