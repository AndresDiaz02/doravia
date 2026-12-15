// Run only in a fresh QA cluster. Configure synthetic entitlements before the browser journey.
// No orders, users, suppliers, stock, journals or payments are seeded.
export async function prepare(db) {
  const [env]=await db`SELECT current_database() AS name,host(inet_server_addr()) AS host`;
  if(process.env.NODE_ENV!=='test'||env.host!=='127.0.0.1'||!/^doravia_test_/.test(env.name)||
      (await db`SELECT id FROM tenants LIMIT 1`).length) throw Error('Fresh loopback QA database required');
  await db.begin(async tx=>{
    await tx`INSERT INTO plans(slug,nombre,product,accounting_level,precio_anual_cop,features)
      VALUES ('qa002-local','QA ERP','erp',4,1200,'{"inventario":true,"cotizaciones":true,"gastos":true,"contabilidad":true,"conciliacion_bancaria":true}'),
      ('qa002-pos','QA POS','pos',4,1200,'{"pos":true}')`;
    await tx.unsafe(`
      CREATE FUNCTION qa002_config() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.plan_id=(SELECT id FROM plans WHERE slug='qa002-local') THEN
          INSERT INTO cuentas_contables(tenant_id,codigo,nombre,tipo,naturaleza,nivel)
          SELECT NEW.id,c,c,t,n,4 FROM (VALUES
            ('1435','activo','debito'),('6135','costo','debito'),('2205','pasivo','credito'),
            ('5195','gasto','debito'),('1105','activo','debito'),('1305','activo','debito'),
            ('4135','ingreso','credito'),('2408','pasivo','credito'),('2410','pasivo','credito'),
            ('1110','activo','debito')) AS x(c,t,n);
          INSERT INTO fin002_policies(tenant_id,stock_account_id,cogs_account_id,purchase_account_id,adjustment_account_id)
          SELECT NEW.id,(SELECT id FROM cuentas_contables WHERE tenant_id=NEW.id AND codigo='1435'),
            (SELECT id FROM cuentas_contables WHERE tenant_id=NEW.id AND codigo='6135'),
            (SELECT id FROM cuentas_contables WHERE tenant_id=NEW.id AND codigo='2205'),
            (SELECT id FROM cuentas_contables WHERE tenant_id=NEW.id AND codigo='5195');
          INSERT INTO product_subscriptions(tenant_id,product,plan_id,ends_at)
          SELECT NEW.id,'pos',id,NEW.plan_ends_at FROM plans WHERE slug='qa002-pos';
          INSERT INTO cajas_pos(tenant_id,nombre) VALUES(NEW.id,'Caja sintética QA');
        END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER qa002_config AFTER INSERT ON tenants FOR EACH ROW EXECUTE FUNCTION qa002_config();
    `);
  });
}
