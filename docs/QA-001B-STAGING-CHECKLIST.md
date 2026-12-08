# Checklist de preparación para staging — sin autorización de despliegue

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
