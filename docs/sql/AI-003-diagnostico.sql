-- AI003: consultas de diagnóstico, solo lectura. Ejemplos para datos sintéticos.
-- Staging posterior requiere autorización y ejecución con rol de lectura.
-- Establecer contexto empresa con parámetro del servidor; no ejecutar en producción.
BEGIN READ ONLY;
SELECT a.tenant_id,a.id,a.integrity_version,count(l.id) lineas,
       coalesce(sum(l.debito),0) debitos,coalesce(sum(l.credito),0) creditos
FROM asientos_contables a LEFT JOIN lineas_asiento l ON l.asiento_id=a.id
GROUP BY a.tenant_id,a.id HAVING count(l.id)=0 OR coalesce(sum(l.debito),0)<>coalesce(sum(l.credito),0);
SELECT tenant_id,integrity_version,count(*) FROM asientos_contables GROUP BY tenant_id,integrity_version;
SELECT tenant_id,id,total,descuento_total FROM ventas_pos WHERE total<0 OR descuento_total<0;
SELECT tenant_id,id,total,descuento_total FROM facturas WHERE total<0 OR descuento_total<0;
SELECT f.tenant_id,f.id,f.monto_pagado,coalesce(sum(a.monto),0) abonos
FROM fiados f LEFT JOIN abonos_fiado a ON a.fiado_id=f.id
GROUP BY f.tenant_id,f.id HAVING f.monto_pagado<>coalesce(sum(a.monto),0);
SELECT p.tenant_id,p.id,p.stock_actual,coalesce(sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END),0) kardex_candidato
FROM productos p LEFT JOIN movimientos_inventario m ON m.producto_id=p.id AND m.tenant_id=p.tenant_id
GROUP BY p.tenant_id,p.id HAVING p.stock_actual<>coalesce(sum(CASE WHEN m.tipo='salida' THEN -m.cantidad ELSE m.cantidad END),0);
-- Diferencias son candidatas: aperturas y ajustes históricos requieren revisión, nunca reparación heurística.
SELECT tenant_id,state,count(*) FROM ai003_alerts GROUP BY tenant_id,state;
SELECT product,kind,status,quality,count(*),max(duration_ms) FROM ai003_queries GROUP BY product,kind,status,quality;
COMMIT;
