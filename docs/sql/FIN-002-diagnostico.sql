-- FIN-002: revisión no destructiva. Solo QA sintético en esta entrega.
-- Staging posterior: autorización, rol SELECT y revisión contable previas.
-- psql -v ON_ERROR_STOP=1 -v tenant_id=<UUID autorizado> -f este_archivo
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
-- Encabezados vacíos, desequilibrio y escritores históricos, sin promover versiones.
SELECT a.id,a.numero,a.fecha,a.integrity_version,a.source_type,count(l.id) lineas,
 coalesce(sum(l.debito),0) debito,coalesce(sum(l.credito),0) credito
FROM asientos_contables a LEFT JOIN lineas_asiento l ON l.asiento_id=a.id
WHERE a.tenant_id=:'tenant_id'::uuid GROUP BY a.id
HAVING count(l.id)<2 OR coalesce(sum(l.debito),0)<>coalesce(sum(l.credito),0) OR a.integrity_version=0;
SELECT source_type,referencia_id,count(*) FROM asientos_contables WHERE tenant_id=:'tenant_id'::uuid AND referencia_id IS NOT NULL GROUP BY source_type,referencia_id HAVING count(*)>1;
-- Stock global/kardex; los históricos negativos se señalan, no se corrigen.
SELECT p.id,p.codigo,p.stock_actual,coalesce(sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END),0) kardex
FROM productos p LEFT JOIN movimientos_inventario m ON m.producto_id=p.id AND m.tenant_id=p.tenant_id
WHERE p.tenant_id=:'tenant_id'::uuid AND p.tipo='producto' GROUP BY p.id
HAVING p.stock_actual<0 OR p.stock_actual<>coalesce(sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END),0);
-- Aperturas, auxiliares, eventos y valor contable: diferencias deben revisarse.
SELECT s.product_id,s.warehouse_id,s.quantity,s.value_minor,
 s.opening_quantity+coalesce(sum(e.quantity_delta),0) expected_quantity,
 s.opening_value_minor+coalesce(sum(e.value_delta_minor),0) expected_value_minor
FROM fin002_stock s LEFT JOIN fin002_stock_events e ON e.tenant_id=s.tenant_id AND e.product_id=s.product_id AND e.warehouse_id=s.warehouse_id
WHERE s.tenant_id=:'tenant_id'::uuid GROUP BY s.tenant_id,s.product_id,s.warehouse_id
HAVING s.quantity<>s.opening_quantity+coalesce(sum(e.quantity_delta),0) OR s.value_minor<>s.opening_value_minor+coalesce(sum(e.value_delta_minor),0);
SELECT s.product_id,s.warehouse_id,s.quantity,coalesce(sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END),0) kardex
FROM fin002_stock s LEFT JOIN movimientos_inventario m ON m.tenant_id=s.tenant_id AND m.producto_id=s.product_id AND m.bodega_id=s.warehouse_id
WHERE s.tenant_id=:'tenant_id'::uuid GROUP BY s.tenant_id,s.product_id,s.warehouse_id
HAVING s.quantity<>coalesce(sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END),0);
SELECT p.id,p.codigo,p.stock_actual,p.costo_adquisicion FROM productos p
WHERE p.tenant_id=:'tenant_id'::uuid AND p.tipo='producto' AND NOT EXISTS(SELECT 1 FROM fin002_stock s WHERE s.tenant_id=p.tenant_id AND s.product_id=p.id);
SELECT m.id,m.producto_id,m.bodega_id,m.costo_unitario FROM movimientos_inventario m
WHERE m.tenant_id=:'tenant_id'::uuid AND NOT EXISTS(SELECT 1 FROM fin002_stock_events e WHERE e.movement_id=m.id);
-- Libro vs auxiliar: solamente operaciones valorizadas que requieren asiento.
SELECT o.id,o.kind,o.asiento_id,sum(e.value_delta_minor)/100.0 event_value,
 (SELECT sum(l.debito-l.credito) FROM lineas_asiento l WHERE l.asiento_id=o.asiento_id AND l.cuenta_id=p.stock_account_id) book_stock_delta
FROM fin002_stock_operations o JOIN fin002_policies p ON p.tenant_id=o.tenant_id
LEFT JOIN fin002_stock_events e ON e.operation_id=o.id
WHERE o.tenant_id=:'tenant_id'::uuid AND o.kind NOT IN ('transfer','assembly') GROUP BY o.id,p.stock_account_id
HAVING o.asiento_id IS NULL OR sum(e.value_delta_minor)/100.0 IS DISTINCT FROM (SELECT sum(l.debito-l.credito) FROM lineas_asiento l WHERE l.asiento_id=o.asiento_id AND l.cuenta_id=p.stock_account_id);
-- Devoluciones acumuladas, costo original y referencias potencialmente ambiguas.
SELECT original.id,original.quantity_delta,sum(r.quantity_delta) returned FROM fin002_stock_events original JOIN fin002_stock_events r ON r.original_event_id=original.id
WHERE original.tenant_id=:'tenant_id'::uuid GROUP BY original.id HAVING sum(r.quantity_delta)>-original.quantity_delta OR sum(r.value_delta_minor)>-original.value_delta_minor;
SELECT id,numero,origen,referencia_id FROM asientos_contables WHERE tenant_id=:'tenant_id'::uuid AND referencia_id IS NOT NULL AND source_type IS NULL;
SELECT activo_id,ano,mes,count(*) FROM depreciaciones_activo WHERE tenant_id=:'tenant_id'::uuid GROUP BY activo_id,ano,mes HAVING count(*)>1;
SELECT id,descripcion,valor_adquisicion,valor_neto,depreciacion_acumulada FROM activos_fijos WHERE tenant_id=:'tenant_id'::uuid AND valor_adquisicion<>valor_neto+depreciacion_acumulada;
-- No se interpreta una simulación como cierre ejecutado.
SELECT id,year,cutoff,digest,snapshot->'checks' checks FROM fin002_close_previews WHERE tenant_id=:'tenant_id'::uuid ORDER BY year;
SELECT a.id,a.numero,a.fecha FROM asientos_contables a WHERE a.tenant_id=:'tenant_id'::uuid AND a.origen='cierre';
-- Bodegas con existencias sin apertura: una apertura parcial no prueba costo completo.
SELECT m.producto_id,m.bodega_id,sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END) quantity
FROM movimientos_inventario m WHERE m.tenant_id=:'tenant_id'::uuid AND NOT EXISTS(SELECT 1 FROM fin002_stock s WHERE s.tenant_id=m.tenant_id AND s.product_id=m.producto_id AND s.warehouse_id=m.bodega_id)
GROUP BY m.producto_id,m.bodega_id HAVING sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END)<>0;
SELECT a.id,a.depreciacion_acumulada,coalesce(sum(d.valor),0) history_sum FROM activos_fijos a LEFT JOIN depreciaciones_activo d ON d.activo_id=a.id AND d.tenant_id=a.tenant_id WHERE a.tenant_id=:'tenant_id'::uuid GROUP BY a.id HAVING a.depreciacion_acumulada<>coalesce(sum(d.valor),0);
SELECT f.id,f.monto_pagado,coalesce(sum(a.monto),0) abonos FROM fiados f LEFT JOIN abonos_fiado a ON a.fiado_id=f.id WHERE f.tenant_id=:'tenant_id'::uuid GROUP BY f.id HAVING f.monto_pagado<>coalesce(sum(a.monto),0);
SELECT v.id,v.total,coalesce(sum(d.monto_devuelto),0) refunded FROM ventas_pos v LEFT JOIN devoluciones_pos d ON d.venta_id=v.id AND d.tenant_id=v.tenant_id WHERE v.tenant_id=:'tenant_id'::uuid GROUP BY v.id HAVING coalesce(sum(d.monto_devuelto),0)>v.total OR coalesce(sum(d.monto_devuelto),0)<0;
ROLLBACK;
