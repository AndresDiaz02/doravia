import {siguienteNumeroAsiento,verificarPeriodoAbierto} from "./contabilidad.service.js";
import { db, bodegas, movimientos_inventario, componentes_producto, productos, asientos_contables, lineas_asiento, cuentas_contables } from "@workspace/db";
import { eq, and, sql, inArray, or, isNull } from "drizzle-orm";
import type { Factura, ItemFactura } from "@workspace/db";
import { assertOwnedIds, TenantReferenceError } from "./tenant-references.service.js";

/** Inventory effects are scoped to the persisted document, not caller-supplied IDs.
 * Batch products and assembly costs; serialize repeated effects for one invoice.
 */
export async function registrarSalidaFactura(tenantId: string, factura: Factura, items: ItemFactura[], bodegaIdFactura?: string | null): Promise<void> {
  if (factura.tenant_id !== tenantId || items.some((item) => item.factura_id !== factura.id)) throw new TenantReferenceError("La factura o sus ítems no pertenecen al documento de la empresa.");
  const withProduct = items.filter((item) => item.producto_id != null);
  if (!withProduct.length) return;
  await db.transaction(async (tx) => {
    await assertOwnedIds(tenantId, "facturas", [factura.id], tx, { active: false });
    await verificarPeriodoAbierto(tenantId,new Date(factura.fecha_emision).toISOString().slice(0,10),tx);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`invoice_inventory:${tenantId}:${factura.id}`}))`);
    const [existing] = await tx.select({ id: movimientos_inventario.id }).from(movimientos_inventario).where(and(
      eq(movimientos_inventario.tenant_id, tenantId), eq(movimientos_inventario.referencia_tipo, "factura"), eq(movimientos_inventario.referencia_id, factura.id), eq(movimientos_inventario.tipo, "salida"),
    )).limit(1);
    if (existing) return;
    if (bodegaIdFactura) await assertOwnedIds(tenantId, "bodegas", [bodegaIdFactura], tx);
    const [warehouse] = await tx.select({ id: bodegas.id }).from(bodegas).where(and(eq(bodegas.tenant_id, tenantId), eq(bodegas.activo, true), ...(bodegaIdFactura ? [eq(bodegas.id, bodegaIdFactura)] : []))).orderBy(bodegas.created_at).limit(1);
    if (!warehouse) return; // Existing contract for companies without warehouses.
    const ids = [...new Set(withProduct.map((item) => item.producto_id!))];
    const components = await tx.select().from(componentes_producto).where(and(eq(componentes_producto.tenant_id, tenantId), inArray(componentes_producto.producto_id, ids)));
    const byProduct = new Map<string, typeof components>();
    for (const component of components) {
      const group = byProduct.get(component.producto_id) ?? [];
      group.push(component);
      byProduct.set(component.producto_id, group);
    }
    const allIds = [...new Set([...ids, ...components.map((c) => c.componente_id)])];
    const rows = await tx.select({ id: productos.id, cost: productos.precio_base }).from(productos).where(and(eq(productos.tenant_id, tenantId), inArray(productos.id, allIds)));
    if (rows.length !== allIds.length) throw new TenantReferenceError("Un producto o componente no pertenece a la empresa.");
    const costs = new Map(rows.map((p) => [p.id, Number(p.cost)]));
    const movements: (typeof movimientos_inventario.$inferInsert)[] = [];
    let totalCost = 0;
    for (const item of withProduct) {
      const assembly = byProduct.get(item.producto_id!) ?? [];
      const parts = assembly.length ? assembly.map((c) => ({ id: c.componente_id, quantity: Number(c.cantidad) * Number(item.cantidad) })) : [{ id: item.producto_id!, quantity: Number(item.cantidad) }];
      for (const part of parts) {
        const cost = costs.get(part.id)!;
        totalCost += cost * part.quantity;
        movements.push({ tenant_id: tenantId, bodega_id: warehouse.id, producto_id: part.id, tipo: "salida", cantidad: String(part.quantity), costo_unitario: String(cost), referencia_tipo: "factura", referencia_id: factura.id, observaciones: `Factura ${factura.numero}${assembly.length ? " (ensamble)" : ""}` });
      }
    }
    if (!movements.length) return;
    await tx.insert(movimientos_inventario).values(movements);
    for (const movement of movements) {
      await tx.update(productos).set({ stock_actual: sql`COALESCE(${productos.stock_actual},0)-${Number(movement.cantidad)}` }).where(and(eq(productos.id, movement.producto_id), eq(productos.tenant_id, tenantId)));
    }
    if (totalCost > 0) {
      const fecha=new Date(factura.fecha_emision).toISOString().slice(0,10);
      await verificarPeriodoAbierto(tenantId,fecha,tx);
      const account = async (code: string) => (await tx.select({ id: cuentas_contables.id }).from(cuentas_contables).where(and(eq(cuentas_contables.codigo, code), or(eq(cuentas_contables.tenant_id, tenantId), isNull(cuentas_contables.tenant_id)))).orderBy(cuentas_contables.tenant_id).limit(1))[0];
      const [expense, stock] = await Promise.all([account("6135"), account("1435")]);
      if (!expense||!stock)throw Error("Faltan cuentas de costo/inventario; operación revertida.");
      if (expense && stock) {
        const [entry] = await tx.insert(asientos_contables).values({ tenant_id: tenantId, numero: await siguienteNumeroAsiento(tenantId,Number(fecha.slice(0,4)),tx), fecha, integrity_version:1,source_type:"costo_factura",referencia_id:factura.id, descripcion: `Costo de ventas — Factura ${factura.numero}`, origen: "ajuste" }).returning();
        const amount = totalCost.toFixed(2);
        await tx.insert(lineas_asiento).values([
          { asiento_id: entry.id, cuenta_id: expense.id, debito: amount, credito: "0", descripcion: `CV ${factura.numero}` },
          { asiento_id: entry.id, cuenta_id: stock.id, debito: "0", credito: amount, descripcion: `CV ${factura.numero}` },
        ]);
      }
    }
  });
}
