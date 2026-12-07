# QA-001A: ejecución local reproducible

Sólo fixtures sintéticos, PostgreSQL16 loopback y bases `doravia_test_qa001a_*`. Node22 y pnpm11.13.1. No ejecutar contra producción, no activar proveedores ni habilitar comercio. Protocolos `docs/development` prevalecen.

1. Verificar base NOM003, bundles/hashes, espacio y dependencias congeladas. El runtime necesita persistencia propia para evidencias; SHM sólo runtime/DB efímera/dependencias/clon, nunca originales.
2. `inventory.mjs`: inventario AST exhaustivo de definiciones, no declaración de funciones completas. `preservation.py`: comparar fuentes de pruebas, catálogo, migraciones y bundles con base.
3. `validate.py`: requiere DATABASE_URL y DATABASE_URL_TEST iguales a la base exclusiva de regresiones; lock propio. Ejecuta checks secuenciales, no la base del navegador. No reconstruir dist durante captura/navegación.
4. Crear esquema/fixtures mediante mecanismos QA existentes en una base de navegador separada y vacía; `apps/api/scripts/qa001a-seed.ts` crea cuentas, maestros y políticas **sintéticas candidatas**, no contratos nuevos reales. Sesión resultante `/dev/shm/qa001a-session.json` privada, excluida de entregas. Seed no es idempotente ni comando productivo: no repetir para reparar históricos.
5. `server.mjs`: API8997, ERP8987, POS8988, landing8989 loopback, API real y worker simulado de un tenant. `deny-external.cjs` bloquea HTTP no local. POS build requiere `VITE_API_URL=http://127.0.0.1:8988`; ERP puede usar vacío. No usar fallback productivo. Mantener JWT/clave/founderPIN exclusivamente sintéticos.
6. `journeys.mjs`, `ux.mjs`, `pos-ux.mjs`, `context-check.mjs`: Chromium real y actual API/PG, no interceptación exitosa de respuestas. Etiquetar cada repetición con QA001A_JOURNEY_LABEL/QA001A_UX_LABEL/QA001A_POS_UX_LABEL; nunca sobrescribir fallos. `QA001A_ONLY_POS=true` repite únicamente recorrido POS. Consentimientos/pagos/emisiones reales prohibidos.
7. `apps/api/scripts/qa001a-payment-recovery.ts`: sólo la base sintética y observación firmada offline, poll:false, no HTTP ni compra canónica. No es webhook real o autorización Bold.
8. `history-proof.mjs`: restaura dump sintético NOM003 original a base nueva y compara158tablas tras dos migraciones. No reutiliza base de servidor/suite. Incluye tablas vacías; no prueba todos los históricos reales.
9. `report.py`: genera matricesCSV/JSON y MD/HTML con evidencias existentes. No ejecuta scripts antiguos que puedan sobrescribir entregas históricas.
10. Commit exclusivamente local, bundle completo, clon independiente/fsck y ZIP con19bundles anteriores. `DELIVERY.json` fuera del commit para evitar autorreferencia. GO local no es QA001 final ni GO comercial/productivo.

Los tiempos de navegador son del driver, no estudios humanos ni SLA. Proveedor simulado no valida razonamiento, OCR, DIAN o normativa. Nunca debilitar controles para convertir un bloqueado en aprobado.
