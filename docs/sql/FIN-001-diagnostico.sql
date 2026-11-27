-- Diagnóstico sin correcciones. psql -v tenant_id=<UUID autorizado> -f este_archivo
-- Revisar resultados con un contador antes de cualquier reparación histórica.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT a.id,a.numero,a.integrity_version,count(l.id) lineas,
 coalesce(sum(l.debito),0) debito,coalesce(sum(l.credito),0) credito
FROM asientos_contables a LEFT JOIN lineas_asiento l ON l.asiento_id=a.id
WHERE a.tenant_id=:'tenant_id'::uuid GROUP BY a.id
HAVING count(l.id)<2 OR coalesce(sum(l.debito),0)<>coalesce(sum(l.credito),0)
 OR bool_or(l.debito::text='NaN' OR l.credito::text='NaN' OR l.debito<0 OR l.credito<0);
SELECT numero,count(*) FROM asientos_contables WHERE tenant_id=:'tenant_id'::uuid GROUP BY numero HAVING count(*)>1;
SELECT origen,source_type,referencia_id,count(*) FROM asientos_contables
WHERE tenant_id=:'tenant_id'::uuid AND referencia_id IS NOT NULL
GROUP BY origen,source_type,referencia_id HAVING count(*)>1;
SELECT l.id,a.numero,c.codigo,c.tenant_id cuenta_empresa FROM lineas_asiento l
JOIN asientos_contables a ON a.id=l.asiento_id JOIN cuentas_contables c ON c.id=l.cuenta_id
WHERE a.tenant_id=:'tenant_id'::uuid AND c.tenant_id IS NOT NULL AND c.tenant_id<>a.tenant_id;
SELECT p.id,p.codigo,p.precio_base,p.precio_venta,p.stock_actual,
 coalesce(sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END),0) stock_kardex
FROM productos p LEFT JOIN movimientos_inventario m ON m.producto_id=p.id AND m.tenant_id=p.tenant_id
WHERE p.tenant_id=:'tenant_id'::uuid GROUP BY p.id
HAVING coalesce(p.stock_actual,0)<>coalesce(sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END),0);
-- Referencias históricas 'factura' que también corresponden a una venta POS:
SELECT m.id,m.referencia_id, f.id factura_id,v.id venta_id FROM movimientos_inventario m
LEFT JOIN facturas f ON f.id=m.referencia_id LEFT JOIN ventas_pos v ON v.id=m.referencia_id
WHERE m.tenant_id=:'tenant_id'::uuid AND m.referencia_tipo='factura' AND (f.id IS NULL OR v.id IS NOT NULL);
SELECT a.id,a.numero,a.referencia_id FROM asientos_contables a WHERE a.tenant_id=:'tenant_id'::uuid
AND a.origen='ajuste' AND a.referencia_id IS NULL AND a.descripcion LIKE 'Costo de ventas%';
COMMIT;
