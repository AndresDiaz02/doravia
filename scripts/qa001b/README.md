# QA-001B: estabilización local y evidencia

Base QA001A4e3632fdfe0345ee93a2fd763aa15f7e983559a4. Todos los comandos sólo en bases loopback `doravia_test_qa001b_*`, PG16, Node22/pnpm11.13.1, sin producción ni proveedores reales.

- Leer docs/development, verificar20bundles/DELIVERY/ascendencia/limpieza/espacio. No ejecutar instaladores, builds o migraciones mientras se usan sus artefactos/esquemas.
- Dependencias reproducibles pueden estar en SHM. pnpm11 requiere configuración explícita de virtual-store/store también para comandos hijos; no confiar en npm_config_* en una instalación fría. Congelar lockfile y conservar fallos ENOSPC. No eliminar históricos para recuperar capacidad.
- `audit.mjs`: inventario de53routers de negocio/502registros y health separado; `detached-calls.json` no declara outbox. `preservation.py`:64fuentes heredadas, motores protegidos, legales y20bundles inalterados; OPShttp sólo cambia importación y hooks fatales se conservan.
- `validate.py`: usa base exclusiva de regresiones, lock y reset QA existente. Ejecuciones finales posteriores se identifican en validation-summary.json. No ejecutar un segundo reset/suite al mismo tiempo ni contra base de navegador.
- Preparar una base de navegador vacía mediante comandos QA push/migrate permitidos exclusivamente en sintético. `apps/api/scripts/qa001b-seed.ts` genera fixtures existentes, no signup. `qa001b-selector-fixtures.ts` añade230proveedores/cuentas: una ejecución, no reparador histórico. La sesión privada se guarda en `/dev/shm/qa001b-session.json`0600, nunca en Git/ZIP. Datos salariales/precios de contratos de prueba son sintéticos, no aprobación comercial.
- Construir ERP con VITE_API_URL vacío/local; POS con VITE_API_URL=http://127.0.0.1:8988 explícito. `server.mjs` arranca API8997/ERP8987/POS8988/landing8989 y worker AI simulado. `deny-external.cjs` deniega HTTP no local antes de conexión. No se interceptan respuestas de éxito para fingir API real.
- `browser.mjs`: QA001B_BROWSER_LABEL etiqueta intento;17casos de foco/ancho/búsquedas/dobleclick/error. `pos-ux.mjs`: QA001B_POS_UX_LABEL,42vistas y6intersecciones de cobro en3anchos×2temas. Tema usa preferencias sintéticas; no declara cobertura WCAG.
- `journeys.mjs`: QA001B_JOURNEY_LABEL conserva cada repetición; QA001B_ONLY_JOURNEY filtra un recorrido. Fecha de recepción explícita8diciembre2026, no retroactividad después de una venta del8. POSTrespuestas bloqueadas no prueban idempotencia por ausencia de ID. No debilitar FIN002 para repetir fixtures.
- `history-proof.mjs`: restaura el dump sintético NOM003 conservado a una nueva base exclusiva y compara158tablas públicas incluidas vacías antes/después de dos migraciones. No es producción ni un nuevo backup de todos los negocios reales.
- `context-check.mjs`, `landing-browser.mjs`, `qa001b-payment-recovery.ts`: auth/catalogue/landing/reconciliación offline; no webhooks/cobros reales. La observación firmada es fixture simulado y poll:false.
- `report.py`: matrices/MD/HTML y propuestas legales sin modificar avisos vigentes. Commit exclusivamente local, bundle completo, clon independiente/fsck, ZIP con20anteriores y nuevo, hashes y manifest. No sobrescribir logs previos ni ejecutar generadores de entregas históricas.

GO local no completa QA001 ni autoriza staging, comercialización o producción. NOM004/FE002 siguen fuera de alcance.
