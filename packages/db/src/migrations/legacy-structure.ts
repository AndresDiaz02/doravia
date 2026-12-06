// Frozen OPS001 structural statements. No top-level business DML.
export const legacyStructure = [
  {
    "id": "legacy-0001",
    "sql": "ALTER TABLE plans ADD COLUMN IF NOT EXISTS max_empleados smallint"
  },
  {
    "id": "legacy-0002",
    "sql": "ALTER TABLE facturas ADD COLUMN IF NOT EXISTS bodega_id uuid REFERENCES bodegas(id)"
  },
  {
    "id": "legacy-0003",
    "sql": "CREATE TABLE IF NOT EXISTS product_subscriptions (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,\n    product varchar(20) NOT NULL, plan_id uuid NOT NULL REFERENCES plans(id), status varchar(20) NOT NULL DEFAULT 'active',\n    starts_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz NOT NULL,\n    metadata jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0004",
    "sql": "CREATE UNIQUE INDEX IF NOT EXISTS product_subscriptions_tenant_product_unique ON product_subscriptions(tenant_id, product)"
  },
  {
    "id": "legacy-0006",
    "sql": "CREATE TABLE IF NOT EXISTS idempotency_keys (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    operacion varchar(80) NOT NULL,\n    clave varchar(200) NOT NULL,\n    request_hash varchar(64),\n    lease_token varchar(64),\n    lease_expires_at timestamptz,\n    referencia_id uuid,\n    estado varchar(20) NOT NULL DEFAULT 'procesando',\n    respuesta jsonb,\n    created_at timestamptz NOT NULL DEFAULT now(),\n    completed_at timestamptz\n  )"
  },
  {
    "id": "legacy-0007",
    "sql": "CREATE UNIQUE INDEX IF NOT EXISTS idempotency_keys_tenant_operacion_clave_unique ON idempotency_keys(tenant_id, operacion, clave)"
  },
  {
    "id": "legacy-0008",
    "sql": "ALTER TABLE idempotency_keys ADD COLUMN IF NOT EXISTS request_hash varchar(64)"
  },
  {
    "id": "legacy-0009",
    "sql": "ALTER TABLE idempotency_keys ADD COLUMN IF NOT EXISTS lease_token varchar(64)"
  },
  {
    "id": "legacy-0010",
    "sql": "ALTER TABLE idempotency_keys ADD COLUMN IF NOT EXISTS lease_expires_at timestamptz"
  },
  {
    "id": "legacy-0011",
    "sql": "ALTER TABLE idempotency_keys ADD COLUMN IF NOT EXISTS referencia_id uuid"
  },
  {
    "id": "legacy-0012",
    "sql": "CREATE INDEX IF NOT EXISTS idempotency_keys_recovery_idx ON idempotency_keys(tenant_id, operacion, estado, lease_expires_at)"
  },
  {
    "id": "legacy-0013",
    "sql": "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS en_prueba boolean NOT NULL DEFAULT true"
  },
  {
    "id": "legacy-0014",
    "sql": "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS prueba_ends_at timestamptz"
  },
  {
    "id": "legacy-0015",
    "sql": "ALTER TABLE users ADD COLUMN IF NOT EXISTS permisos_contables boolean NOT NULL DEFAULT false"
  },
  {
    "id": "legacy-0016",
    "sql": "ALTER TABLE user_accesos ADD COLUMN IF NOT EXISTS permisos_contables boolean NOT NULL DEFAULT false"
  },
  {
    "id": "legacy-0017",
    "sql": "ALTER TABLE users ADD COLUMN IF NOT EXISTS permisos_dian boolean NOT NULL DEFAULT false"
  },
  {
    "id": "legacy-0018",
    "sql": "ALTER TABLE user_accesos ADD COLUMN IF NOT EXISTS permisos_dian boolean NOT NULL DEFAULT false"
  },
  {
    "id": "legacy-0019",
    "sql": "CREATE TABLE IF NOT EXISTS pagos_venta_pos (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    venta_id uuid NOT NULL REFERENCES ventas_pos(id) ON DELETE CASCADE,\n    metodo_pago varchar(20) NOT NULL,\n    monto numeric(14,2) NOT NULL,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0020",
    "sql": "ALTER TABLE users ADD COLUMN IF NOT EXISTS dark_mode boolean NOT NULL DEFAULT false"
  },
  {
    "id": "legacy-0021",
    "sql": "ALTER TABLE contador_registrations ADD COLUMN IF NOT EXISTS password_hash varchar(200) NOT NULL DEFAULT ''"
  },
  {
    "id": "legacy-0022",
    "sql": "CREATE TABLE IF NOT EXISTS contador_registrations (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    nombre varchar(200) NOT NULL,\n    email varchar(200) UNIQUE NOT NULL,\n    celular varchar(20),\n    firma_contable varchar(200),\n    password_hash varchar(200) NOT NULL DEFAULT '',\n    token_confirmacion varchar(100) UNIQUE NOT NULL,\n    confirmado boolean NOT NULL DEFAULT false,\n    user_id uuid REFERENCES users(id),\n    created_at timestamptz NOT NULL DEFAULT now(),\n    confirmado_at timestamptz\n  )"
  },
  {
    "id": "legacy-0023",
    "sql": "CREATE TABLE IF NOT EXISTS comisiones_contador (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    contador_user_id uuid NOT NULL REFERENCES users(id),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    tipo varchar(20) NOT NULL,\n    ano_renovacion smallint NOT NULL DEFAULT 1,\n    porcentaje numeric(5,2) NOT NULL,\n    base_cop integer NOT NULL,\n    valor_cop integer NOT NULL,\n    pagada boolean NOT NULL DEFAULT false,\n    fecha_pago timestamptz,\n    notas text,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0024",
    "sql": "ALTER TABLE resoluciones_dian ADD COLUMN IF NOT EXISTS clave_tecnica text"
  },
  {
    "id": "legacy-0025",
    "sql": "CREATE TABLE IF NOT EXISTS password_reset_tokens (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    user_id uuid NOT NULL REFERENCES users(id),\n    token_hash varchar(64) NOT NULL UNIQUE,\n    expires_at timestamptz NOT NULL,\n    used boolean NOT NULL DEFAULT false,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0026",
    "sql": "CREATE INDEX IF NOT EXISTS clientes_tenant_idx ON clientes(tenant_id)"
  },
  {
    "id": "legacy-0027",
    "sql": "CREATE INDEX IF NOT EXISTS productos_tenant_idx ON productos(tenant_id)"
  },
  {
    "id": "legacy-0028",
    "sql": "CREATE INDEX IF NOT EXISTS gastos_tenant_fecha_idx ON gastos(tenant_id, fecha)"
  },
  {
    "id": "legacy-0029",
    "sql": "CREATE INDEX IF NOT EXISTS asientos_tenant_fecha_idx ON asientos_contables(tenant_id, fecha)"
  },
  {
    "id": "legacy-0030",
    "sql": "CREATE TABLE IF NOT EXISTS consecutivos_asientos (\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    anio integer NOT NULL CHECK (anio BETWEEN 2000 AND 9999),\n    ultimo_numero bigint NOT NULL DEFAULT 0 CHECK (ultimo_numero >= 0),\n    updated_at timestamptz NOT NULL DEFAULT now(),\n    PRIMARY KEY (tenant_id, anio)\n  )"
  },
  {
    "id": "legacy-0032",
    "sql": "DO $$ BEGIN\n    IF EXISTS (\n      SELECT 1 FROM asientos_contables\n      GROUP BY tenant_id, numero HAVING COUNT(*) > 1\n    ) THEN\n      RAISE EXCEPTION 'P0-INT-001: existen asientos duplicados por tenant/numero; revisar antes de crear índice único.';\n    END IF;\n    IF EXISTS (\n      SELECT 1 FROM asientos_contables\n      WHERE referencia_id IS NOT NULL\n      GROUP BY tenant_id, origen, referencia_id HAVING COUNT(*) > 1\n    ) THEN\n      RAISE EXCEPTION 'P0-INT-001: existen asientos automáticos duplicados; revisar antes de crear índice único.';\n    END IF;\n  END $$"
  },
  {
    "id": "legacy-0033",
    "sql": "CREATE UNIQUE INDEX IF NOT EXISTS asientos_contables_tenant_numero_unique ON asientos_contables(tenant_id, numero)"
  },
  {
    "id": "legacy-0034",
    "sql": "CREATE UNIQUE INDEX IF NOT EXISTS asientos_contables_tenant_origen_referencia_unique ON asientos_contables(tenant_id, origen, referencia_id) WHERE referencia_id IS NOT NULL"
  },
  {
    "id": "legacy-0035",
    "sql": "CREATE INDEX IF NOT EXISTS lineas_asiento_asiento_idx ON lineas_asiento(asiento_id)"
  },
  {
    "id": "legacy-0036",
    "sql": "CREATE INDEX IF NOT EXISTS cotizaciones_tenant_idx ON cotizaciones(tenant_id)"
  },
  {
    "id": "legacy-0037",
    "sql": "CREATE INDEX IF NOT EXISTS notas_credito_tenant_idx ON notas_credito(tenant_id)"
  },
  {
    "id": "legacy-0038",
    "sql": "ALTER TABLE cajas_pos ADD COLUMN IF NOT EXISTS config jsonb"
  },
  {
    "id": "legacy-0039",
    "sql": "ALTER TABLE turnos_pos ADD COLUMN IF NOT EXISTS arqueo_efectivo jsonb"
  },
  {
    "id": "legacy-0040",
    "sql": "ALTER TABLE productos ADD COLUMN IF NOT EXISTS categoria varchar(100)"
  },
  {
    "id": "legacy-0041",
    "sql": "ALTER TABLE productos ADD COLUMN IF NOT EXISTS imagen_url varchar(500)"
  },
  {
    "id": "legacy-0042",
    "sql": "CREATE TABLE IF NOT EXISTS gastos_caja_pos (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    turno_id uuid NOT NULL REFERENCES turnos_pos(id),\n    caja_id uuid NOT NULL REFERENCES cajas_pos(id),\n    usuario_id uuid NOT NULL,\n    monto numeric(14,2) NOT NULL,\n    concepto varchar(30) NOT NULL DEFAULT 'otros',\n    descripcion varchar(200),\n    asiento_id uuid,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0043",
    "sql": "CREATE TABLE IF NOT EXISTS devoluciones_pos (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    venta_id uuid NOT NULL REFERENCES ventas_pos(id),\n    turno_id uuid NOT NULL REFERENCES turnos_pos(id),\n    usuario_id uuid NOT NULL,\n    monto_devuelto numeric(14,2) NOT NULL,\n    metodo_devolucion varchar(20) NOT NULL DEFAULT 'efectivo',\n    motivo varchar(200),\n    asiento_id uuid,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0044",
    "sql": "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS facturacion_electronica boolean NOT NULL DEFAULT false"
  },
  {
    "id": "legacy-0045",
    "sql": "ALTER TABLE users ADD COLUMN IF NOT EXISTS usuario_pos varchar(50)"
  },
  {
    "id": "legacy-0046",
    "sql": "CREATE TABLE IF NOT EXISTS remisiones (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    numero varchar(30) NOT NULL,\n    consecutivo integer NOT NULL,\n    cliente_id uuid REFERENCES clientes(id),\n    nombre_cliente varchar(200),\n    direccion_entrega varchar(300),\n    fecha varchar(10) NOT NULL,\n    fecha_entrega varchar(10),\n    total numeric(14,2) NOT NULL DEFAULT 0,\n    estado varchar(20) NOT NULL DEFAULT 'borrador',\n    observaciones text,\n    creado_por uuid,\n    created_at timestamptz NOT NULL DEFAULT now(),\n    updated_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0047",
    "sql": "CREATE TABLE IF NOT EXISTS items_remision (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    remision_id uuid NOT NULL REFERENCES remisiones(id) ON DELETE CASCADE,\n    producto_id uuid REFERENCES productos(id),\n    descripcion varchar(300) NOT NULL,\n    cantidad numeric(10,4) NOT NULL,\n    precio_unitario numeric(14,4) NOT NULL DEFAULT 0,\n    total numeric(14,2) NOT NULL\n  )"
  },
  {
    "id": "legacy-0049",
    "sql": "CREATE UNIQUE INDEX IF NOT EXISTS users_usuario_pos_tenant_unique ON users(tenant_id, usuario_pos) WHERE usuario_pos IS NOT NULL"
  },
  {
    "id": "legacy-0050",
    "sql": "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'cuentas_padre_fk') THEN ALTER TABLE cuentas_contables ADD CONSTRAINT cuentas_padre_fk FOREIGN KEY (padre_id) REFERENCES cuentas_contables(id); END IF; END $$"
  },
  {
    "id": "legacy-0051",
    "sql": "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'gastos_caja_asiento_fk') THEN ALTER TABLE gastos_caja_pos ADD CONSTRAINT gastos_caja_asiento_fk FOREIGN KEY (asiento_id) REFERENCES asientos_contables(id); END IF; END $$"
  },
  {
    "id": "legacy-0052",
    "sql": "ALTER TABLE remisiones ALTER COLUMN fecha TYPE date USING fecha::date"
  },
  {
    "id": "legacy-0053",
    "sql": "ALTER TABLE remisiones ALTER COLUMN fecha_entrega TYPE date USING fecha_entrega::date"
  },
  {
    "id": "legacy-0054",
    "sql": "ALTER TABLE turnos_pos ADD COLUMN IF NOT EXISTS bodega_id uuid REFERENCES bodegas(id)"
  },
  {
    "id": "legacy-0055",
    "sql": "CREATE TABLE IF NOT EXISTS bold_payments (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    reference_id varchar(100) NOT NULL UNIQUE,\n    transaction_id varchar(100),\n    plan_id varchar(50),\n    monto numeric(14,2) NOT NULL,\n    moneda varchar(10) NOT NULL DEFAULT 'COP',\n    metodo_pago varchar(30),\n    estado varchar(30) NOT NULL DEFAULT 'PENDING',\n    descripcion varchar(200),\n    callback_url varchar(500),\n    bold_response jsonb,\n    created_at timestamptz NOT NULL DEFAULT now(),\n    updated_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0056",
    "sql": "DO $$ BEGIN\n    IF EXISTS (\n      SELECT 1 FROM ventas_pos\n      GROUP BY tenant_id, consecutivo HAVING COUNT(*) > 1\n    ) THEN\n      RAISE EXCEPTION 'P0-INT-001: existen ventas POS duplicadas por tenant/consecutivo; revisar antes de crear índice único.';\n    END IF;\n  END $$"
  },
  {
    "id": "legacy-0057",
    "sql": "CREATE UNIQUE INDEX IF NOT EXISTS ventas_pos_tenant_consecutivo_unique ON ventas_pos(tenant_id, consecutivo)"
  },
  {
    "id": "legacy-0058",
    "sql": "CREATE UNIQUE INDEX IF NOT EXISTS remisiones_tenant_consecutivo_unique ON remisiones(tenant_id, consecutivo)"
  },
  {
    "id": "legacy-0059",
    "sql": "CREATE UNIQUE INDEX IF NOT EXISTS cotizaciones_tenant_consecutivo_unique ON cotizaciones(tenant_id, consecutivo)"
  },
  {
    "id": "legacy-0060",
    "sql": "ALTER TABLE facturas ADD COLUMN IF NOT EXISTS condicion_pago varchar(30)"
  },
  {
    "id": "legacy-0061",
    "sql": "ALTER TABLE facturas ADD COLUMN IF NOT EXISTS forma_pago varchar(30)"
  },
  {
    "id": "legacy-0062",
    "sql": "ALTER TABLE bold_payments ALTER COLUMN tenant_id DROP NOT NULL"
  },
  {
    "id": "legacy-0063",
    "sql": "ALTER TABLE bold_payments ADD COLUMN IF NOT EXISTS ciclo_pago varchar(20) NOT NULL DEFAULT 'anual'"
  },
  {
    "id": "legacy-0064",
    "sql": "ALTER TABLE bold_payments ADD COLUMN IF NOT EXISTS registro_email varchar(200)"
  },
  {
    "id": "legacy-0065",
    "sql": "ALTER TABLE bold_payments ADD COLUMN IF NOT EXISTS registro_secret_hash varchar(64)"
  },
  {
    "id": "legacy-0066",
    "sql": "ALTER TABLE bold_payments ADD COLUMN IF NOT EXISTS registro_secret_expires_at timestamptz"
  },
  {
    "id": "legacy-0067",
    "sql": "ALTER TABLE bold_payments ADD COLUMN IF NOT EXISTS registro_secret_used_at timestamptz"
  },
  {
    "id": "legacy-0068",
    "sql": "ALTER TABLE items_factura ADD COLUMN IF NOT EXISTS unidad_medida varchar(10) NOT NULL DEFAULT 'UN'"
  },
  {
    "id": "legacy-0069",
    "sql": "ALTER TABLE facturas ADD COLUMN IF NOT EXISTS plemsi_id varchar(100)"
  },
  {
    "id": "legacy-0070",
    "sql": "ALTER TABLE facturas ADD COLUMN IF NOT EXISTS estado_dian varchar(30) NOT NULL DEFAULT 'no_aplica'"
  },
  {
    "id": "legacy-0071",
    "sql": "ALTER TABLE facturas ADD COLUMN IF NOT EXISTS error_dian text"
  },
  {
    "id": "legacy-0072",
    "sql": "ALTER TABLE notas_credito ADD COLUMN IF NOT EXISTS cude varchar(256)"
  },
  {
    "id": "legacy-0073",
    "sql": "ALTER TABLE notas_credito ADD COLUMN IF NOT EXISTS plemsi_id varchar(100)"
  },
  {
    "id": "legacy-0074",
    "sql": "ALTER TABLE notas_credito ADD COLUMN IF NOT EXISTS estado_dian varchar(30) NOT NULL DEFAULT 'no_aplica'"
  },
  {
    "id": "legacy-0075",
    "sql": "ALTER TABLE notas_credito ADD COLUMN IF NOT EXISTS error_dian text"
  },
  {
    "id": "legacy-0076",
    "sql": "ALTER TABLE resoluciones_dian ADD COLUMN IF NOT EXISTS plemsi_id varchar(100)"
  },
  {
    "id": "legacy-0077",
    "sql": "CREATE TABLE IF NOT EXISTS notas_debito (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    factura_id uuid NOT NULL REFERENCES facturas(id),\n    cliente_id uuid NOT NULL REFERENCES clientes(id),\n    numero varchar(30) NOT NULL,\n    consecutivo integer NOT NULL,\n    tipo varchar(20) NOT NULL,\n    motivo text NOT NULL,\n    estado varchar(20) NOT NULL DEFAULT 'aceptada',\n    subtotal numeric(14,2) NOT NULL,\n    iva_total numeric(14,2) NOT NULL,\n    total numeric(14,2) NOT NULL,\n    cude varchar(256),\n    plemsi_id varchar(100),\n    estado_dian varchar(30) DEFAULT 'no_aplica',\n    error_dian text,\n    asiento_id uuid,\n    fecha_emision timestamptz NOT NULL,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0078",
    "sql": "CREATE TABLE IF NOT EXISTS items_nota_debito (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    nota_debito_id uuid NOT NULL REFERENCES notas_debito(id),\n    descripcion varchar(500) NOT NULL,\n    cantidad numeric(10,4) NOT NULL,\n    precio_unitario numeric(14,4) NOT NULL,\n    iva_pct numeric(5,2) NOT NULL DEFAULT 19,\n    subtotal numeric(14,2) NOT NULL,\n    iva_valor numeric(14,2) NOT NULL,\n    total numeric(14,2) NOT NULL\n  )"
  },
  {
    "id": "legacy-0079",
    "sql": "ALTER TABLE proveedores ADD COLUMN IF NOT EXISTS tipo_documento varchar(20) NOT NULL DEFAULT 'NIT'"
  },
  {
    "id": "legacy-0080",
    "sql": "ALTER TABLE proveedores ADD COLUMN IF NOT EXISTS direccion varchar(300)"
  },
  {
    "id": "legacy-0081",
    "sql": "ALTER TABLE proveedores ADD COLUMN IF NOT EXISTS ciudad varchar(100)"
  },
  {
    "id": "legacy-0082",
    "sql": "ALTER TABLE proveedores ADD COLUMN IF NOT EXISTS persona_contacto varchar(200)"
  },
  {
    "id": "legacy-0083",
    "sql": "ALTER TABLE proveedores ADD COLUMN IF NOT EXISTS terminos_pago integer NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0084",
    "sql": "ALTER TABLE proveedores ADD COLUMN IF NOT EXISTS observaciones text"
  },
  {
    "id": "legacy-0085",
    "sql": "CREATE TABLE IF NOT EXISTS proveedores (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    nombre varchar(200) NOT NULL,\n    tipo_documento varchar(20) NOT NULL DEFAULT 'NIT',\n    nit varchar(30),\n    correo varchar(200),\n    telefono varchar(30),\n    direccion varchar(300),\n    ciudad varchar(100),\n    persona_contacto varchar(200),\n    terminos_pago integer NOT NULL DEFAULT 0,\n    observaciones text,\n    activo boolean NOT NULL DEFAULT true,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0086",
    "sql": "CREATE INDEX IF NOT EXISTS facturas_tenant_fecha_idx ON facturas(tenant_id, fecha_emision)"
  },
  {
    "id": "legacy-0087",
    "sql": "CREATE INDEX IF NOT EXISTS facturas_tenant_estado_idx ON facturas(tenant_id, estado)"
  },
  {
    "id": "legacy-0088",
    "sql": "CREATE INDEX IF NOT EXISTS facturas_tenant_pagada_idx ON facturas(tenant_id, pagada_at) WHERE pagada_at IS NULL"
  },
  {
    "id": "legacy-0089",
    "sql": "CREATE INDEX IF NOT EXISTS items_factura_factura_idx ON items_factura(factura_id)"
  },
  {
    "id": "legacy-0090",
    "sql": "CREATE INDEX IF NOT EXISTS refresh_tokens_user_idx ON refresh_tokens(user_id)"
  },
  {
    "id": "legacy-0091",
    "sql": "CREATE INDEX IF NOT EXISTS notas_debito_tenant_idx ON notas_debito(tenant_id)"
  },
  {
    "id": "legacy-0092",
    "sql": "CREATE INDEX IF NOT EXISTS notas_debito_factura_idx ON notas_debito(factura_id)"
  },
  {
    "id": "legacy-0093",
    "sql": "CREATE UNIQUE INDEX IF NOT EXISTS notas_debito_tenant_consecutivo_unique ON notas_debito(tenant_id, consecutivo)"
  },
  {
    "id": "legacy-0094",
    "sql": "CREATE UNIQUE INDEX IF NOT EXISTS notas_credito_tenant_consecutivo_unique ON notas_credito(tenant_id, consecutivo)"
  },
  {
    "id": "legacy-0095",
    "sql": "CREATE INDEX IF NOT EXISTS movimientos_inventario_producto_idx ON movimientos_inventario(producto_id)"
  },
  {
    "id": "legacy-0096",
    "sql": "CREATE INDEX IF NOT EXISTS movimientos_inventario_tenant_idx ON movimientos_inventario(tenant_id)"
  },
  {
    "id": "legacy-0097",
    "sql": "ALTER TABLE productos ADD COLUMN IF NOT EXISTS codigo_barras varchar(50)"
  },
  {
    "id": "legacy-0098",
    "sql": "ALTER TABLE productos ADD COLUMN IF NOT EXISTS impoconsumo_pct numeric(5,2) NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0099",
    "sql": "ALTER TABLE items_factura ADD COLUMN IF NOT EXISTS impoconsumo_pct numeric(5,2) NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0100",
    "sql": "ALTER TABLE items_factura ADD COLUMN IF NOT EXISTS impoconsumo_valor numeric(14,2) NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0101",
    "sql": "ALTER TABLE items_venta_pos ADD COLUMN IF NOT EXISTS impoconsumo_pct numeric(5,2) NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0102",
    "sql": "ALTER TABLE items_venta_pos ADD COLUMN IF NOT EXISTS impoconsumo_valor numeric(14,2) NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0103",
    "sql": "CREATE TABLE IF NOT EXISTS retenciones_proveedor (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    proveedor_id uuid REFERENCES proveedores(id),\n    nombre_proveedor varchar(200) NOT NULL,\n    nit_proveedor varchar(30),\n    tipo varchar(20) NOT NULL,\n    nombre_concepto varchar(100) NOT NULL,\n    porcentaje numeric(6,4) NOT NULL,\n    base numeric(14,2) NOT NULL,\n    valor numeric(14,2) NOT NULL,\n    fecha date NOT NULL,\n    ano integer NOT NULL,\n    mes integer NOT NULL,\n    referencia_tipo varchar(30),\n    referencia_id uuid,\n    referencia_numero varchar(50),\n    observaciones text,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0104",
    "sql": "CREATE INDEX IF NOT EXISTS ret_prov_tenant_ano_idx ON retenciones_proveedor(tenant_id, ano)"
  },
  {
    "id": "legacy-0105",
    "sql": "CREATE INDEX IF NOT EXISTS ret_prov_proveedor_idx ON retenciones_proveedor(tenant_id, proveedor_id, ano)"
  },
  {
    "id": "legacy-0106",
    "sql": "CREATE TABLE IF NOT EXISTS activos_fijos (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    codigo varchar(30),\n    descripcion varchar(300) NOT NULL,\n    categoria varchar(100),\n    valor_adquisicion numeric(14,2) NOT NULL,\n    valor_residual numeric(14,2) NOT NULL DEFAULT 0,\n    depreciacion_acumulada numeric(14,2) NOT NULL DEFAULT 0,\n    valor_neto numeric(14,2) NOT NULL,\n    vida_util_meses integer NOT NULL,\n    metodo varchar(20) NOT NULL DEFAULT 'lineal',\n    fecha_adquisicion date NOT NULL,\n    fecha_inicio_depreciacion date NOT NULL,\n    cuenta_activo varchar(20),\n    cuenta_depreciacion varchar(20),\n    cuenta_gasto varchar(20),\n    estado varchar(20) NOT NULL DEFAULT 'activo',\n    observaciones text,\n    activo boolean NOT NULL DEFAULT true,\n    created_at timestamptz NOT NULL DEFAULT now(),\n    updated_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0107",
    "sql": "CREATE TABLE IF NOT EXISTS depreciaciones_activo (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    activo_id uuid NOT NULL REFERENCES activos_fijos(id),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    ano integer NOT NULL,\n    mes integer NOT NULL,\n    valor numeric(14,2) NOT NULL,\n    valor_neto_al_final numeric(14,2) NOT NULL,\n    asiento_id uuid,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0108",
    "sql": "CREATE UNIQUE INDEX IF NOT EXISTS depreciacion_activo_mes_unique ON depreciaciones_activo(activo_id, ano, mes)"
  },
  {
    "id": "legacy-0109",
    "sql": "CREATE INDEX IF NOT EXISTS activos_fijos_tenant_idx ON activos_fijos(tenant_id)"
  },
  {
    "id": "legacy-0110",
    "sql": "CREATE TABLE IF NOT EXISTS documentos_soporte (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    numero varchar(30) NOT NULL,\n    consecutivo integer NOT NULL,\n    nombre_vendedor varchar(200) NOT NULL,\n    tipo_documento_vendedor varchar(20) NOT NULL DEFAULT 'CC',\n    nit_vendedor varchar(30) NOT NULL,\n    descripcion varchar(500) NOT NULL,\n    subtotal numeric(14,2) NOT NULL,\n    iva_asumido numeric(14,2) NOT NULL DEFAULT 0,\n    retencion_fuente numeric(14,2) NOT NULL DEFAULT 0,\n    total numeric(14,2) NOT NULL,\n    fecha date NOT NULL,\n    asiento_id uuid,\n    observaciones text,\n    anulado boolean NOT NULL DEFAULT false,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0111",
    "sql": "CREATE TABLE IF NOT EXISTS items_documento_soporte (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    documento_id uuid NOT NULL REFERENCES documentos_soporte(id) ON DELETE CASCADE,\n    descripcion varchar(300) NOT NULL,\n    cantidad numeric(10,4) NOT NULL,\n    valor_unitario numeric(14,4) NOT NULL,\n    total numeric(14,2) NOT NULL\n  )"
  },
  {
    "id": "legacy-0112",
    "sql": "CREATE UNIQUE INDEX IF NOT EXISTS documentos_soporte_tenant_consecutivo_unique ON documentos_soporte(tenant_id, consecutivo)"
  },
  {
    "id": "legacy-0113",
    "sql": "CREATE INDEX IF NOT EXISTS documentos_soporte_tenant_fecha_idx ON documentos_soporte(tenant_id, fecha)"
  },
  {
    "id": "legacy-0118",
    "sql": "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz"
  },
  {
    "id": "legacy-0119",
    "sql": "ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS tipo_documento varchar(30) NOT NULL DEFAULT 'tiquete_pos'"
  },
  {
    "id": "legacy-0120",
    "sql": "ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS estado_dian varchar(30) NOT NULL DEFAULT 'pendiente_envio'"
  },
  {
    "id": "legacy-0121",
    "sql": "ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS fecha_limite_envio timestamptz"
  },
  {
    "id": "legacy-0122",
    "sql": "ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS enviado_en timestamptz"
  },
  {
    "id": "legacy-0123",
    "sql": "ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS cufe varchar(150)"
  },
  {
    "id": "legacy-0124",
    "sql": "ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS error_dian text"
  },
  {
    "id": "legacy-0125",
    "sql": "ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS anulado_por uuid"
  },
  {
    "id": "legacy-0126",
    "sql": "ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS anulado_en timestamptz"
  },
  {
    "id": "legacy-0127",
    "sql": "ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS anulado_motivo text"
  },
  {
    "id": "legacy-0128",
    "sql": "ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS asiento_id uuid REFERENCES asientos_contables(id)"
  },
  {
    "id": "legacy-0130",
    "sql": "CREATE TABLE IF NOT EXISTS cuentas_bancarias (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    nombre varchar(200) NOT NULL,\n    banco varchar(100) NOT NULL,\n    numero_cuenta varchar(50),\n    cuenta_contable_id uuid REFERENCES cuentas_contables(id),\n    activa boolean NOT NULL DEFAULT true,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0131",
    "sql": "CREATE INDEX IF NOT EXISTS cuentas_bancarias_tenant_idx ON cuentas_bancarias(tenant_id)"
  },
  {
    "id": "legacy-0132",
    "sql": "CREATE TABLE IF NOT EXISTS conciliaciones (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    cuenta_bancaria_id uuid NOT NULL REFERENCES cuentas_bancarias(id),\n    fecha_desde date NOT NULL,\n    fecha_hasta date NOT NULL,\n    saldo_inicial_banco numeric(14,2) NOT NULL DEFAULT 0,\n    saldo_final_banco numeric(14,2) NOT NULL DEFAULT 0,\n    estado varchar(20) NOT NULL DEFAULT 'en_proceso',\n    cerrada_at timestamptz,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0133",
    "sql": "CREATE INDEX IF NOT EXISTS conciliaciones_tenant_idx ON conciliaciones(tenant_id)"
  },
  {
    "id": "legacy-0134",
    "sql": "CREATE INDEX IF NOT EXISTS conciliaciones_cuenta_idx ON conciliaciones(cuenta_bancaria_id)"
  },
  {
    "id": "legacy-0135",
    "sql": "CREATE TABLE IF NOT EXISTS movimientos_banco (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    conciliacion_id uuid NOT NULL REFERENCES conciliaciones(id) ON DELETE CASCADE,\n    fecha date NOT NULL,\n    descripcion text NOT NULL,\n    monto numeric(14,2) NOT NULL,\n    referencia varchar(100),\n    estado varchar(20) NOT NULL DEFAULT 'pendiente',\n    linea_asiento_id uuid REFERENCES lineas_asiento(id),\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0136",
    "sql": "CREATE INDEX IF NOT EXISTS mov_banco_conciliacion_idx ON movimientos_banco(conciliacion_id)"
  },
  {
    "id": "legacy-0137",
    "sql": "CREATE INDEX IF NOT EXISTS mov_banco_estado_idx ON movimientos_banco(conciliacion_id, estado)"
  },
  {
    "id": "legacy-0138",
    "sql": "ALTER TABLE lineas_asiento ADD COLUMN IF NOT EXISTS movimiento_banco_id uuid REFERENCES movimientos_banco(id)"
  },
  {
    "id": "legacy-0139",
    "sql": "CREATE INDEX IF NOT EXISTS lineas_asiento_mov_banco_idx ON lineas_asiento(movimiento_banco_id) WHERE movimiento_banco_id IS NOT NULL"
  },
  {
    "id": "legacy-0140",
    "sql": "CREATE TABLE IF NOT EXISTS sujetos_servicio (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    cliente_id uuid REFERENCES clientes(id),\n    nombre varchar(200) NOT NULL,\n    tipo_notas text,\n    activo boolean NOT NULL DEFAULT true,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0141",
    "sql": "CREATE INDEX IF NOT EXISTS sujetos_servicio_tenant_idx ON sujetos_servicio(tenant_id)"
  },
  {
    "id": "legacy-0142",
    "sql": "CREATE INDEX IF NOT EXISTS sujetos_servicio_cliente_idx ON sujetos_servicio(cliente_id) WHERE cliente_id IS NOT NULL"
  },
  {
    "id": "legacy-0146",
    "sql": "ALTER TABLE citas_pos ADD COLUMN IF NOT EXISTS cliente_id uuid REFERENCES clientes(id)"
  },
  {
    "id": "legacy-0147",
    "sql": "ALTER TABLE citas_pos ADD COLUMN IF NOT EXISTS sujeto_id uuid REFERENCES sujetos_servicio(id)"
  },
  {
    "id": "legacy-0148",
    "sql": "ALTER TABLE citas_pos ADD COLUMN IF NOT EXISTS llegada_at timestamptz"
  },
  {
    "id": "legacy-0149",
    "sql": "ALTER TABLE citas_pos ADD COLUMN IF NOT EXISTS listo_at timestamptz"
  },
  {
    "id": "legacy-0150",
    "sql": "ALTER TABLE citas_pos ADD COLUMN IF NOT EXISTS recordatorio_enviado_at timestamptz"
  },
  {
    "id": "legacy-0151",
    "sql": "ALTER TABLE citas_pos ADD COLUMN IF NOT EXISTS venta_pos_id uuid REFERENCES ventas_pos(id)"
  },
  {
    "id": "legacy-0152",
    "sql": "CREATE INDEX IF NOT EXISTS citas_pos_tenant_fecha_idx ON citas_pos(tenant_id, fecha_hora)"
  },
  {
    "id": "legacy-0153",
    "sql": "CREATE INDEX IF NOT EXISTS citas_pos_cliente_idx ON citas_pos(cliente_id) WHERE cliente_id IS NOT NULL"
  },
  {
    "id": "legacy-0154",
    "sql": "CREATE INDEX IF NOT EXISTS citas_pos_sujeto_idx ON citas_pos(sujeto_id) WHERE sujeto_id IS NOT NULL"
  },
  {
    "id": "legacy-0155",
    "sql": "ALTER TABLE cotizaciones ADD COLUMN IF NOT EXISTS descripcion_plan text"
  },
  {
    "id": "legacy-0156",
    "sql": "ALTER TABLE cotizaciones ADD COLUMN IF NOT EXISTS condiciones_pago varchar(150)"
  },
  {
    "id": "legacy-0157",
    "sql": "ALTER TABLE cotizaciones ADD COLUMN IF NOT EXISTS metodo_pago varchar(30)"
  },
  {
    "id": "legacy-0159",
    "sql": "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS plemsi_empresa_id varchar(100)"
  },
  {
    "id": "legacy-0160",
    "sql": "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS plemsi_api_key_encrypted text"
  },
  {
    "id": "legacy-0161",
    "sql": "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS plemsi_ambiente varchar(20) NOT NULL DEFAULT 'pruebas'"
  },
  {
    "id": "legacy-0162",
    "sql": "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS plemsi_habilitado boolean NOT NULL DEFAULT false"
  },
  {
    "id": "legacy-0163",
    "sql": "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS dian_proveedor_anterior varchar(50)"
  },
  {
    "id": "legacy-0164",
    "sql": "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS facturas_mes_actual integer NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0165",
    "sql": "ALTER TABLE resoluciones_dian ADD COLUMN IF NOT EXISTS consecutivo_inicial integer NOT NULL DEFAULT 1"
  },
  {
    "id": "legacy-0166",
    "sql": "CREATE TABLE IF NOT EXISTS consumo_dian_mensual (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  tenant_id uuid NOT NULL REFERENCES tenants(id),\n  ano integer NOT NULL,\n  mes integer NOT NULL,\n  cantidad integer NOT NULL DEFAULT 0,\n  created_at timestamptz NOT NULL DEFAULT now()\n)"
  },
  {
    "id": "legacy-0167",
    "sql": "CREATE UNIQUE INDEX IF NOT EXISTS consumo_dian_tenant_ano_mes_unique ON consumo_dian_mensual(tenant_id, ano, mes)"
  },
  {
    "id": "legacy-0168",
    "sql": "CREATE INDEX IF NOT EXISTS consumo_dian_ano_mes_idx ON consumo_dian_mensual(ano, mes)"
  },
  {
    "id": "legacy-0170",
    "sql": "CREATE INDEX IF NOT EXISTS idx_items_venta_pos_venta_id ON items_venta_pos(venta_id)"
  },
  {
    "id": "legacy-0171",
    "sql": "CREATE INDEX IF NOT EXISTS idx_ventas_pos_turno_id ON ventas_pos(turno_id)"
  },
  {
    "id": "legacy-0172",
    "sql": "CREATE INDEX IF NOT EXISTS idx_ventas_pos_tenant_estado ON ventas_pos(tenant_id, estado)"
  },
  {
    "id": "legacy-0173",
    "sql": "CREATE INDEX IF NOT EXISTS idx_gastos_caja_pos_turno_id ON gastos_caja_pos(turno_id)"
  },
  {
    "id": "legacy-0174",
    "sql": "CREATE INDEX IF NOT EXISTS idx_devoluciones_pos_turno_id ON devoluciones_pos(turno_id)"
  },
  {
    "id": "legacy-0175",
    "sql": "CREATE INDEX IF NOT EXISTS idx_citas_pos_tenant_fecha ON citas_pos(tenant_id, fecha_hora)"
  },
  {
    "id": "legacy-0176",
    "sql": "CREATE INDEX IF NOT EXISTS idx_fiados_tenant ON fiados(tenant_id)"
  },
  {
    "id": "legacy-0177",
    "sql": "CREATE INDEX IF NOT EXISTS idx_abonos_fiado_fiado_id ON abonos_fiado(fiado_id)"
  },
  {
    "id": "legacy-0178",
    "sql": "CREATE TABLE IF NOT EXISTS profesionales_pos (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    nombre varchar(200) NOT NULL,\n    especialidad varchar(100),\n    telefono varchar(30),\n    color varchar(7) NOT NULL DEFAULT '#6366F1',\n    activo boolean NOT NULL DEFAULT true,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0179",
    "sql": "CREATE TABLE IF NOT EXISTS horarios_profesional (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    profesional_id uuid NOT NULL REFERENCES profesionales_pos(id) ON DELETE CASCADE,\n    dia_semana integer NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),\n    activo boolean NOT NULL DEFAULT true,\n    hora_inicio varchar(5) NOT NULL DEFAULT '08:00',\n    hora_fin varchar(5) NOT NULL DEFAULT '18:00',\n    UNIQUE (profesional_id, dia_semana)\n  )"
  },
  {
    "id": "legacy-0180",
    "sql": "CREATE TABLE IF NOT EXISTS bloqueos_profesional (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    profesional_id uuid NOT NULL REFERENCES profesionales_pos(id) ON DELETE CASCADE,\n    fecha varchar(10) NOT NULL,\n    hora_inicio varchar(5),\n    hora_fin varchar(5),\n    motivo varchar(200),\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0181",
    "sql": "ALTER TABLE citas_pos ADD COLUMN IF NOT EXISTS profesional_id uuid REFERENCES profesionales_pos(id)"
  },
  {
    "id": "legacy-0182",
    "sql": "CREATE INDEX IF NOT EXISTS idx_profesionales_pos_tenant ON profesionales_pos(tenant_id)"
  },
  {
    "id": "legacy-0183",
    "sql": "CREATE INDEX IF NOT EXISTS idx_horarios_profesional ON horarios_profesional(profesional_id)"
  },
  {
    "id": "legacy-0184",
    "sql": "CREATE INDEX IF NOT EXISTS idx_bloqueos_profesional_fecha ON bloqueos_profesional(profesional_id, fecha)"
  },
  {
    "id": "legacy-0185",
    "sql": "ALTER TABLE plans ADD COLUMN IF NOT EXISTS product varchar(20) NOT NULL DEFAULT 'erp'"
  },
  {
    "id": "legacy-0186",
    "sql": "CREATE TABLE IF NOT EXISTS plan_features (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,\n    feature_key varchar(50) NOT NULL,\n    enabled boolean NOT NULL DEFAULT false,\n    limit_value integer,\n    updated_at timestamptz NOT NULL DEFAULT now(),\n    UNIQUE (plan_id, feature_key)\n  )"
  },
  {
    "id": "legacy-0187",
    "sql": "CREATE INDEX IF NOT EXISTS idx_plan_features_plan_id ON plan_features(plan_id)"
  },
  {
    "id": "legacy-0189",
    "sql": "CREATE TABLE IF NOT EXISTS plan_feature_changes (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,\n    feature_key varchar(50) NOT NULL,\n    old_value boolean,\n    new_value boolean NOT NULL,\n    changed_by varchar(200) NOT NULL,\n    changed_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0190",
    "sql": "CREATE INDEX IF NOT EXISTS idx_plan_feature_changes_plan_id ON plan_feature_changes(plan_id)"
  },
  {
    "id": "legacy-0191",
    "sql": "CREATE INDEX IF NOT EXISTS idx_plan_feature_changes_at ON plan_feature_changes(changed_at DESC)"
  },
  {
    "id": "legacy-0192",
    "sql": "ALTER TABLE plans ADD COLUMN IF NOT EXISTS precio_mensual_cop integer"
  },
  {
    "id": "legacy-0193",
    "sql": "ALTER TABLE plans ADD COLUMN IF NOT EXISTS precio_3cuotas_total_cop integer"
  },
  {
    "id": "legacy-0194",
    "sql": "CREATE TABLE IF NOT EXISTS tax_parameters (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    parametro varchar(80) NOT NULL,\n    descripcion varchar(300) NOT NULL,\n    valor numeric(18,4) NOT NULL,\n    unidad varchar(20) NOT NULL DEFAULT 'cop',\n    valido_desde date NOT NULL,\n    valido_hasta date NOT NULL,\n    fuente_normativa varchar(300),\n    creado_por varchar(200),\n    created_at timestamptz NOT NULL DEFAULT now(),\n    CONSTRAINT chk_tax_fechas CHECK (valido_hasta >= valido_desde),\n    CONSTRAINT uq_tax_param_inicio UNIQUE (parametro, valido_desde)\n  )"
  },
  {
    "id": "legacy-0195",
    "sql": "CREATE INDEX IF NOT EXISTS idx_tax_parameters_parametro ON tax_parameters(parametro)"
  },
  {
    "id": "legacy-0196",
    "sql": "CREATE INDEX IF NOT EXISTS idx_tax_parameters_vigencia ON tax_parameters(parametro, valido_desde, valido_hasta)"
  },
  {
    "id": "legacy-0198",
    "sql": "ALTER TABLE plans ADD COLUMN IF NOT EXISTS document_limit integer"
  },
  {
    "id": "legacy-0199",
    "sql": "CREATE TABLE IF NOT EXISTS notification_queue (\n    id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id    uuid        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,\n    template     varchar(50) NOT NULL,\n    ref_id       varchar(100) NOT NULL,\n    fecha_local  varchar(10)  NOT NULL,\n    channel      varchar(20)  NOT NULL,\n    status       varchar(20)  NOT NULL DEFAULT 'pending',\n    scheduled_at timestamptz  NOT NULL,\n    sent_at      timestamptz,\n    error        text,\n    retry_count  integer      NOT NULL DEFAULT 0,\n    payload      jsonb,\n    created_at   timestamptz  NOT NULL DEFAULT now(),\n    CONSTRAINT uq_notif_dedup UNIQUE (tenant_id, template, ref_id, fecha_local, channel)\n  )"
  },
  {
    "id": "legacy-0200",
    "sql": "CREATE INDEX IF NOT EXISTS idx_notif_queue_tenant    ON notification_queue(tenant_id)"
  },
  {
    "id": "legacy-0201",
    "sql": "CREATE INDEX IF NOT EXISTS idx_notif_queue_scheduled ON notification_queue(scheduled_at) WHERE status = 'pending'"
  },
  {
    "id": "legacy-0202",
    "sql": "CREATE INDEX IF NOT EXISTS idx_notif_queue_status    ON notification_queue(status, scheduled_at)"
  },
  {
    "id": "legacy-0203",
    "sql": "CREATE TABLE IF NOT EXISTS notifications (\n    id         uuid         PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id  uuid         NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,\n    user_id    uuid         REFERENCES users(id) ON DELETE CASCADE,\n    type       varchar(50)  NOT NULL,\n    title      varchar(200) NOT NULL,\n    body       text         NOT NULL,\n    link       varchar(500),\n    is_read    boolean      NOT NULL DEFAULT false,\n    created_at timestamptz  NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0204",
    "sql": "CREATE INDEX IF NOT EXISTS idx_notifications_tenant_unread ON notifications(tenant_id, is_read) WHERE is_read = false"
  },
  {
    "id": "legacy-0205",
    "sql": "CREATE INDEX IF NOT EXISTS idx_notifications_user_id       ON notifications(user_id) WHERE user_id IS NOT NULL"
  },
  {
    "id": "legacy-0206",
    "sql": "ALTER TABLE items_cotizacion ADD COLUMN IF NOT EXISTS impoconsumo_pct   numeric(5,2)  NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0207",
    "sql": "ALTER TABLE items_cotizacion ADD COLUMN IF NOT EXISTS impoconsumo_valor numeric(14,2) NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0208",
    "sql": "CREATE TABLE IF NOT EXISTS configuracion_pagos_tenant (\n    tenant_id              uuid        PRIMARY KEY REFERENCES tenants(id),\n    proveedor              varchar(30) NOT NULL,\n    credenciales_encriptadas text      NOT NULL,\n    habilitado             boolean     NOT NULL DEFAULT true,\n    actualizado_por        uuid        REFERENCES users(id),\n    actualizado_en         timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0209",
    "sql": "CREATE TABLE IF NOT EXISTS pagos_cotizacion (\n    id                  uuid         PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id           uuid         NOT NULL REFERENCES tenants(id),\n    cotizacion_id       uuid         NOT NULL REFERENCES cotizaciones(id),\n    proveedor           varchar(30)  NOT NULL,\n    referencia_externa  varchar(200) NOT NULL UNIQUE,\n    monto               numeric(14,2) NOT NULL,\n    moneda              varchar(10)  NOT NULL DEFAULT 'COP',\n    estado              varchar(30)  NOT NULL DEFAULT 'pendiente',\n    url_link_pago       text         NOT NULL,\n    pagado_en           timestamptz,\n    expira_en           timestamptz,\n    metadata            jsonb,\n    created_at          timestamptz  NOT NULL DEFAULT now(),\n    updated_at          timestamptz  NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0210",
    "sql": "CREATE INDEX IF NOT EXISTS idx_pagos_cotizacion_tenant    ON pagos_cotizacion(tenant_id)"
  },
  {
    "id": "legacy-0211",
    "sql": "CREATE INDEX IF NOT EXISTS idx_pagos_cotizacion_cotizacion ON pagos_cotizacion(cotizacion_id)"
  },
  {
    "id": "legacy-0212",
    "sql": "ALTER TABLE plans ADD COLUMN IF NOT EXISTS num_cuotas                smallint"
  },
  {
    "id": "legacy-0213",
    "sql": "ALTER TABLE plans ADD COLUMN IF NOT EXISTS precio_regular_anual_cop  integer"
  },
  {
    "id": "legacy-0214",
    "sql": "ALTER TABLE plans ADD COLUMN IF NOT EXISTS precio_regular_mensual_cop integer"
  },
  {
    "id": "legacy-0215",
    "sql": "CREATE TABLE IF NOT EXISTS empleados (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    cedula varchar(30) NOT NULL,\n    nombres varchar(150) NOT NULL,\n    apellidos varchar(150) NOT NULL,\n    cargo varchar(100),\n    fecha_ingreso date NOT NULL,\n    salario_base numeric(14,2) NOT NULL,\n    tipo_contrato varchar(30) NOT NULL,\n    estado varchar(20) NOT NULL DEFAULT 'activo',\n    fecha_retiro date,\n    centro_costos_id uuid REFERENCES centros_costos(id),\n    datos_bancarios_encrypted text,\n    created_at timestamptz NOT NULL DEFAULT now(),\n    updated_at timestamptz NOT NULL DEFAULT now(),\n    CONSTRAINT uq_empleado_tenant_cedula UNIQUE (tenant_id, cedula)\n  )"
  },
  {
    "id": "legacy-0216",
    "sql": "CREATE TABLE IF NOT EXISTS contratos_empleado (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    empleado_id uuid NOT NULL REFERENCES empleados(id) ON DELETE CASCADE,\n    fecha_inicio date NOT NULL,\n    fecha_fin date,\n    tipo varchar(30) NOT NULL,\n    salario numeric(14,2) NOT NULL,\n    observaciones text,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0217",
    "sql": "CREATE TABLE IF NOT EXISTS nominas_periodo (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    ano integer NOT NULL,\n    mes integer NOT NULL,\n    quincena integer,\n    estado varchar(20) NOT NULL DEFAULT 'borrador',\n    totales_calculados jsonb,\n    created_at timestamptz NOT NULL DEFAULT now(),\n    updated_at timestamptz NOT NULL DEFAULT now(),\n    CONSTRAINT uq_periodo_tenant_ciclo UNIQUE (tenant_id, ano, mes, quincena)\n  )"
  },
  {
    "id": "legacy-0218",
    "sql": "CREATE TABLE IF NOT EXISTS nominas_detalle (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    nomina_periodo_id uuid NOT NULL REFERENCES nominas_periodo(id) ON DELETE CASCADE,\n    empleado_id uuid NOT NULL REFERENCES empleados(id),\n    salario_base numeric(14,2) NOT NULL,\n    horas_extras_valor numeric(14,2) NOT NULL DEFAULT 0,\n    recargos_valor numeric(14,2) NOT NULL DEFAULT 0,\n    comisiones_valor numeric(14,2) NOT NULL DEFAULT 0,\n    deducciones_totales numeric(14,2) NOT NULL DEFAULT 0,\n    aportes_parafiscales numeric(14,2) NOT NULL DEFAULT 0,\n    neto_pagar numeric(14,2) NOT NULL DEFAULT 0,\n    documento_soporte_id uuid,\n    created_at timestamptz NOT NULL DEFAULT now(),\n    CONSTRAINT uq_detalle_periodo_empleado UNIQUE (nomina_periodo_id, empleado_id)\n  )"
  },
  {
    "id": "legacy-0219",
    "sql": "CREATE TABLE IF NOT EXISTS documentos_soporte_nomina (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    tenant_id uuid NOT NULL REFERENCES tenants(id),\n    nomina_detalle_id uuid NOT NULL REFERENCES nominas_detalle(id) ON DELETE CASCADE,\n    cude varchar(256),\n    estado_dian varchar(20) NOT NULL DEFAULT 'pendiente',\n    fecha_emision timestamptz,\n    plemsi_response jsonb,\n    error_dian text,\n    created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0220",
    "sql": "CREATE TABLE IF NOT EXISTS pool_documentos_nomina_tenant (\n    tenant_id uuid PRIMARY KEY REFERENCES tenants(id),\n    plan_slug varchar(20) NOT NULL,\n    documentos_incluidos integer NOT NULL,\n    documentos_consumidos_ciclo integer NOT NULL DEFAULT 0,\n    documentos_acumulados_previos integer NOT NULL DEFAULT 0,\n    documentos_adicionales_comprados integer NOT NULL DEFAULT 0,\n    fecha_renovacion date NOT NULL,\n    limite_acumulacion integer NOT NULL,\n    updated_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0221",
    "sql": "ALTER TABLE nominas_detalle ADD COLUMN IF NOT EXISTS salud_empleado numeric(14,2) NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0222",
    "sql": "ALTER TABLE nominas_detalle ADD COLUMN IF NOT EXISTS pension_empleado numeric(14,2) NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0223",
    "sql": "ALTER TABLE nominas_detalle ADD COLUMN IF NOT EXISTS retencion_fuente numeric(14,2) NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0224",
    "sql": "ALTER TABLE nominas_detalle ADD COLUMN IF NOT EXISTS otras_deducciones numeric(14,2) NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0225",
    "sql": "ALTER TABLE nominas_detalle ADD COLUMN IF NOT EXISTS auxilio_transporte numeric(14,2) NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0226",
    "sql": "ALTER TABLE nominas_periodo ADD COLUMN IF NOT EXISTS asiento_id uuid"
  },
  {
    "id": "legacy-0228",
    "sql": "CREATE TABLE IF NOT EXISTS parametros_nomina_anuales (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n    ano integer NOT NULL,\n    salario_minimo_cop integer NOT NULL,\n    auxilio_transporte_cop integer NOT NULL,\n    tope_auxilio_transporte_smlv numeric(4,2) NOT NULL,\n    salud_empleado_pct numeric(5,2) NOT NULL,\n    salud_empleador_pct numeric(5,2) NOT NULL,\n    pension_empleado_pct numeric(5,2) NOT NULL,\n    pension_empleador_pct numeric(5,2) NOT NULL,\n    arl_pct_default numeric(5,4) NOT NULL,\n    sena_pct numeric(5,2) NOT NULL,\n    icbf_pct numeric(5,2) NOT NULL,\n    caja_compensacion_pct numeric(5,2) NOT NULL,\n    cesantias_pct numeric(5,2) NOT NULL,\n    intereses_cesantias_pct numeric(5,2) NOT NULL,\n    prima_pct numeric(5,2) NOT NULL,\n    vacaciones_pct numeric(5,2) NOT NULL,\n    retencion_base_uvt numeric(8,2) NOT NULL,\n    retencion_pct_simplificada numeric(5,2) NOT NULL,\n    fuente_normativa varchar(300),\n    creado_por varchar(200),\n    created_at timestamptz NOT NULL DEFAULT now(),\n    CONSTRAINT uq_parametros_nomina_ano UNIQUE (ano)\n  )"
  },
  {
    "id": "legacy-0231",
    "sql": "CREATE TABLE IF NOT EXISTS nomina_config_global (\n    id varchar(20) PRIMARY KEY DEFAULT 'global',\n    banner_activo boolean NOT NULL DEFAULT true,\n    banner_mensaje text NOT NULL DEFAULT 'MÓDULO EN CONFIGURACIÓN — No emitir nómina real hasta que se validen parámetros tributarios',\n    actualizado_por varchar(200),\n    updated_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0233",
    "sql": "CREATE TABLE IF NOT EXISTS sales_accounts (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid REFERENCES tenants(id), tipo varchar(30) NOT NULL DEFAULT 'prospect',\n    nombre_comercial varchar(200) NOT NULL, razon_social varchar(200), nit varchar(20), dv varchar(2), ciudad varchar(100), departamento varchar(100), direccion varchar(300), sitio_web varchar(200), industria varchar(100), numero_empleados integer, numero_sedes integer, tamano varchar(30), fuente_lead varchar(50), owner_id uuid REFERENCES users(id),\n    current_acv numeric(14,2) NOT NULL DEFAULT 0, potential_acv numeric(14,2) NOT NULL DEFAULT 0, expansion_acv numeric(14,2) NOT NULL DEFAULT 0, notas text, tags jsonb NOT NULL DEFAULT '[]'::jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0234",
    "sql": "CREATE TABLE IF NOT EXISTS sales_contacts (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), account_id uuid NOT NULL REFERENCES sales_accounts(id) ON DELETE CASCADE, nombres varchar(150) NOT NULL, apellidos varchar(150), cargo varchar(100), telefono varchar(30), whatsapp varchar(30), email varchar(200), es_principal boolean NOT NULL DEFAULT false, es_decisor boolean NOT NULL DEFAULT false, es_influenciador boolean NOT NULL DEFAULT false, canal_preferido varchar(30), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0235",
    "sql": "CREATE TABLE IF NOT EXISTS sales_opportunities (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), account_id uuid NOT NULL REFERENCES sales_accounts(id), contact_id uuid REFERENCES sales_contacts(id), owner_id uuid REFERENCES users(id), nombre varchar(200) NOT NULL, etapa varchar(30) NOT NULL DEFAULT 'new_lead', fuente varchar(50), expected_acv numeric(14,2) NOT NULL DEFAULT 0, potential_acv numeric(14,2) NOT NULL DEFAULT 0, probability integer NOT NULL DEFAULT 10, forecast_category varchar(20) NOT NULL DEFAULT 'pipeline', expected_close_date date, competitor varchar(200), loss_reason varchar(100), notes text, discovery jsonb NOT NULL DEFAULT '{}'::jsonb, next_activity_at timestamptz, won_at timestamptz, lost_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0236",
    "sql": "CREATE TABLE IF NOT EXISTS sales_activities (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), opportunity_id uuid REFERENCES sales_opportunities(id) ON DELETE CASCADE, account_id uuid REFERENCES sales_accounts(id) ON DELETE CASCADE, contact_id uuid REFERENCES sales_contacts(id), owner_id uuid REFERENCES users(id), tipo varchar(30) NOT NULL, estado varchar(20) NOT NULL DEFAULT 'pending', scheduled_at timestamptz NOT NULL, completed_at timestamptz, notas text, resultado text, created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0237",
    "sql": "CREATE TABLE IF NOT EXISTS sales_timeline_events (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), account_id uuid NOT NULL REFERENCES sales_accounts(id) ON DELETE CASCADE, opportunity_id uuid REFERENCES sales_opportunities(id) ON DELETE CASCADE, actor_id uuid REFERENCES users(id), tipo varchar(80) NOT NULL, payload jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0238",
    "sql": "CREATE INDEX IF NOT EXISTS idx_sales_accounts_owner ON sales_accounts(owner_id)"
  },
  {
    "id": "legacy-0239",
    "sql": "CREATE INDEX IF NOT EXISTS idx_sales_opportunities_stage ON sales_opportunities(etapa, expected_close_date)"
  },
  {
    "id": "legacy-0240",
    "sql": "CREATE TABLE IF NOT EXISTS sales_quotes (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), quote_number varchar(40) NOT NULL UNIQUE,\n    account_id uuid NOT NULL REFERENCES sales_accounts(id), contact_id uuid REFERENCES sales_contacts(id), opportunity_id uuid REFERENCES sales_opportunities(id), seller_id uuid REFERENCES users(id),\n    currency varchar(3) NOT NULL DEFAULT 'COP', subtotal numeric(14,2) NOT NULL DEFAULT 0, discount_total numeric(14,2) NOT NULL DEFAULT 0, tax_total numeric(14,2) NOT NULL DEFAULT 0, total numeric(14,2) NOT NULL DEFAULT 0, acv numeric(14,2) NOT NULL DEFAULT 0,\n    valid_until date, status varchar(30) NOT NULL DEFAULT 'draft', terms text, notes text, public_token varchar(96) NOT NULL UNIQUE, version integer NOT NULL DEFAULT 1,\n    sent_at timestamptz, viewed_at timestamptz, view_count integer NOT NULL DEFAULT 0, accepted_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0241",
    "sql": "CREATE TABLE IF NOT EXISTS sales_quote_line_items (\n    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), quote_id uuid NOT NULL REFERENCES sales_quotes(id) ON DELETE CASCADE, plan_id uuid,\n    kind varchar(30) NOT NULL DEFAULT 'plan', description varchar(300) NOT NULL, quantity integer NOT NULL DEFAULT 1, unit_price numeric(14,2) NOT NULL, discount_pct numeric(5,2) NOT NULL DEFAULT 0, line_total numeric(14,2) NOT NULL, billing_period varchar(30) NOT NULL DEFAULT 'annual', created_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0242",
    "sql": "CREATE INDEX IF NOT EXISTS idx_sales_quotes_account ON sales_quotes(account_id, created_at DESC)"
  },
  {
    "id": "legacy-0243",
    "sql": "CREATE INDEX IF NOT EXISTS idx_sales_quotes_opportunity ON sales_quotes(opportunity_id, created_at DESC)"
  },
  {
    "id": "legacy-0244",
    "sql": "ALTER TABLE sales_quotes ADD COLUMN IF NOT EXISTS payment_option varchar(20) NOT NULL DEFAULT 'full'"
  },
  {
    "id": "legacy-0245",
    "sql": "ALTER TABLE sales_quotes ADD COLUMN IF NOT EXISTS installments integer NOT NULL DEFAULT 1"
  },
  {
    "id": "legacy-0246",
    "sql": "CREATE INDEX IF NOT EXISTS idx_sales_activities_owner_due ON sales_activities(owner_id, estado, scheduled_at)"
  },
  {
    "id": "legacy-0247",
    "sql": "CREATE INDEX IF NOT EXISTS idx_sales_timeline_account ON sales_timeline_events(account_id, created_at DESC)"
  },
  {
    "id": "legacy-0248",
    "sql": "ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS fuente_adquisicion varchar(50)"
  },
  {
    "id": "legacy-0249",
    "sql": "ALTER TABLE empleados ADD COLUMN IF NOT EXISTS municipio_dian_id integer"
  },
  {
    "id": "legacy-0250",
    "sql": "ALTER TABLE empleados ADD COLUMN IF NOT EXISTS direccion varchar(300)"
  },
  {
    "id": "legacy-0251",
    "sql": "ALTER TABLE empleados ADD COLUMN IF NOT EXISTS tipo_trabajador_plemsi_id integer"
  },
  {
    "id": "legacy-0252",
    "sql": "ALTER TABLE empleados ADD COLUMN IF NOT EXISTS subtipo_trabajador_plemsi_id integer"
  },
  {
    "id": "legacy-0253",
    "sql": "ALTER TABLE empleados ADD COLUMN IF NOT EXISTS tipo_contrato_plemsi_id integer"
  },
  {
    "id": "legacy-0254",
    "sql": "ALTER TABLE empleados ADD COLUMN IF NOT EXISTS salario_integral boolean NOT NULL DEFAULT false"
  },
  {
    "id": "legacy-0255",
    "sql": "ALTER TABLE empleados ADD COLUMN IF NOT EXISTS pension_alto_riesgo boolean NOT NULL DEFAULT false"
  },
  {
    "id": "legacy-0256",
    "sql": "CREATE TABLE IF NOT EXISTS nomina_plemsi_config (\n    tenant_id uuid PRIMARY KEY REFERENCES tenants(id),\n    api_key_encrypted text,\n    ambiente varchar(20) NOT NULL DEFAULT 'pruebas',\n    habilitado boolean NOT NULL DEFAULT false,\n    resolucion_individual varchar(100),\n    prefijo_individual varchar(30),\n    siguiente_numero_individual integer NOT NULL DEFAULT 1,\n    resolucion_ajuste varchar(100),\n    prefijo_ajuste varchar(30),\n    siguiente_numero_ajuste integer NOT NULL DEFAULT 1,\n    updated_at timestamptz NOT NULL DEFAULT now()\n  )"
  },
  {
    "id": "legacy-0257",
    "sql": "CREATE UNIQUE INDEX IF NOT EXISTS uq_documento_nomina_detalle ON documentos_soporte_nomina(nomina_detalle_id)"
  },
  {
    "id": "legacy-0258",
    "sql": "ALTER TABLE clientes ADD COLUMN IF NOT EXISTS puntos_fidelidad integer NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0259",
    "sql": "ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS puntos_fidelidad_otorgados integer NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0260",
    "sql": "ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_version integer NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0261",
    "sql": "ALTER TABLE user_accesos ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true"
  },
  {
    "id": "legacy-0262",
    "sql": "ALTER TABLE user_accesos ADD COLUMN IF NOT EXISTS auth_version integer NOT NULL DEFAULT 0"
  },
  {
    "id": "legacy-0263",
    "sql": "ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS auth_user_version integer NOT NULL DEFAULT -1"
  },
  {
    "id": "legacy-0264",
    "sql": "ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS auth_membership_id uuid"
  },
  {
    "id": "legacy-0265",
    "sql": "ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS auth_membership_version integer NOT NULL DEFAULT -1"
  },
  {
    "id": "legacy-0266",
    "sql": "CREATE OR REPLACE FUNCTION sec003_user_auth_version() RETURNS trigger LANGUAGE plpgsql AS $$\n   BEGIN\n     NEW.auth_version := OLD.auth_version;\n     IF (NEW.password_hash, NEW.activo, NEW.tenant_id, NEW.role, NEW.permisos_contables, NEW.permisos_dian)\n        IS DISTINCT FROM (OLD.password_hash, OLD.activo, OLD.tenant_id, OLD.role, OLD.permisos_contables, OLD.permisos_dian)\n     THEN NEW.auth_version := OLD.auth_version + 1; END IF;\n     RETURN NEW;\n   END $$"
  },
  {
    "id": "legacy-0267",
    "sql": "CREATE OR REPLACE FUNCTION sec003_membership_auth_version() RETURNS trigger LANGUAGE plpgsql AS $$\n   BEGIN\n     NEW.auth_version := OLD.auth_version;\n     IF (NEW.activo, NEW.user_id, NEW.tenant_id, NEW.role, NEW.permisos_contables, NEW.permisos_dian)\n        IS DISTINCT FROM (OLD.activo, OLD.user_id, OLD.tenant_id, OLD.role, OLD.permisos_contables, OLD.permisos_dian)\n     THEN NEW.auth_version := OLD.auth_version + 1; END IF;\n     RETURN NEW;\n   END $$"
  },
  {
    "id": "legacy-0268",
    "sql": "DO $$ BEGIN\n    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='sec003_user_auth_version' AND tgrelid='users'::regclass) THEN\n      CREATE TRIGGER sec003_user_auth_version BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION sec003_user_auth_version();\n    END IF;\n    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='sec003_membership_auth_version' AND tgrelid='user_accesos'::regclass) THEN\n      CREATE TRIGGER sec003_membership_auth_version BEFORE UPDATE ON user_accesos FOR EACH ROW EXECUTE FUNCTION sec003_membership_auth_version();\n    END IF;\n  END $$"
  }
] as const;
