# SCALE-002: reproducción exclusivamente sintética

Node 22, pnpm 11.13.1, PostgreSQL 16 nativo. Base exclusiva `doravia_test_scale002_*` en IP literal loopback. Nunca usar credenciales reales. Los scripts no configuran proveedores externos. Guardar resultados en un directorio persistente nuevo; no sobrescribir ejecuciones anteriores.

1. Instalación congelada y migración autorizada de la base vacía.
2. Exportar `DATABASE_URL`, secretos **sintéticos**, `SCALE002_OUTPUT=/workspace/...`.
3. `pnpm --filter @workspace/api exec tsx ../../scripts/scale002/fixture.mts` con argumento posicional `50`, `100`, `500`, `1000`, `5000` o `10000`.
4. `node scripts/scale002/load.mjs` con `SCALE002_LABEL` único, `SCALE002_VUS`, `SCALE002_SECONDS`, `SCALE002_THINK_MS`. Máximo 250 VU, 300 segundos; detener por presupuesto de recursos.
5. `node scripts/scale002/matrix.mjs` genera progresivamente seis cardinalidades y tres actividades. Máximo ejecutado 100 VU, independiente del objetivo teórico.
6. `node scripts/scale002/resilience.mjs`: un proceso API, carga sostenida, pico, saturación controlada y recuperación.
7. `pnpm --filter @workspace/api exec tsx ../../scripts/scale002/inventory-density.mts`: experimento separado, cantidades históricas sintéticas con costo desconocido. No repetir sobre la misma base ni confundir con valorización aprobada.
8. `pnpm --filter @workspace/api exec tsx ../../scripts/scale002/financial-concurrency.mts`: concurrencia real del ejecutor financiero, sin proveedor.

`query-probe.mts` prueba índices dentro de una transacción revertida. `upgrade-proof.mts` compara todas las tablas y requiere una base anterior a los dos índices; no repetir como si fuera una nueva comparación antes/después.

Limitaciones: modelo cerrado (sesgo de omisión coordinada), generador y API comparten CPU, disco PostgreSQL tmpfs, sin TLS/CDN ni proveedor real. Cuotas y límites existentes permanecen activos. Tokens sintéticos temporales en `/dev/shm/scale002-actors.json`: excluirlos de las entregas. Las pruebas no acreditan capacidad productiva ni SLA.
