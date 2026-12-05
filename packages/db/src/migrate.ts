import {installOperationalResilience} from './operational-resilience.js';
import {migrationURL,acquireMigrationLock,migrationWait} from './migration-lock.js';
import {installPayrollIntegrity} from './payroll-integrity.js';
import {installFinancialIntelligence} from './financial-intelligence.js';
import {installAIAssistant} from './ai-assistant.js';
import {installAIIntegrity} from './ai-integrity.ts';
import {installFiscalIntegrity} from './fiscal-integrity.ts';
import {installAccountingCompletion} from "./accounting-completion.ts";
import {installCommercialCatalog} from "./commercial-catalog.ts";
import {installFinancialIntegrity} from "./financial-integrity.ts";
import postgres from "postgres";
import {installSubscriptionLifecycle} from "./subscription-lifecycle.ts";
import { installBoldPaymentIntegrity } from "./bold-payment-integrity.ts";
import { installTenantIntegrity } from "./tenant-integrity.ts";
import { is } from "drizzle-orm";
import { PgTable, getTableConfig } from "drizzle-orm/pg-core";
import * as schema from "./schema/index.ts";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Carga .env si DATABASE_URL no está en el entorno (mismo mecanismo que client.ts)
if (!process.env.DATABASE_URL) {
  const roots = [
    resolve(process.cwd(), ".env"),
    resolve(process.cwd(), "../../.env"),
    resolve(process.cwd(), "../../../.env"),
  ];
  for (const p of roots) {
    try {
      const env = readFileSync(p, "utf-8");
      for (const line of env.split("\n")) {
        const m = line.match(/^([^#][^=\s][^=]*)=(.*)/);
        if (m) process.env[m[1].trim()] = m[2].trim();
      }
      break;
    } catch { /* intentar siguiente ruta */ }
  }
}

const url=migrationURL(process.env);
const sql = postgres(url,{max:1,prepare:false,connect_timeout:5,connection:{application_name:'doravia-migrate',statement_timeout:120000,lock_timeout:10000}});

const migrations = [
  `ALTER TABLE plans ADD COLUMN IF NOT EXISTS max_empleados smallint`,
  `ALTER TABLE facturas ADD COLUMN IF NOT EXISTS bodega_id uuid REFERENCES bodegas(id)`,
  `CREATE TABLE IF NOT EXISTS product_subscriptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    product varchar(20) NOT NULL, plan_id uuid NOT NULL REFERENCES plans(id), status varchar(20) NOT NULL DEFAULT 'active',
    starts_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz NOT NULL,
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS product_subscriptions_tenant_product_unique ON product_subscriptions(tenant_id, product)`,
  `INSERT INTO product_subscriptions (tenant_id, product, plan_id, status, starts_at, ends_at)
   SELECT t.id, CASE WHEN p.product = 'origen' THEN 'facturacion' ELSE p.product END, t.plan_id,
          CASE WHEN t.activo THEN 'active' ELSE 'inactive' END, t.plan_starts_at, t.plan_ends_at
   FROM tenants t INNER JOIN plans p ON p.id = t.plan_id ON CONFLICT (tenant_id, product) DO NOTHING`,
  // Reintentos seguros para operaciones que generan documentos o movimientos de dinero.
  `CREATE TABLE IF NOT EXISTS idempotency_keys (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    operacion varchar(80) NOT NULL,
    clave varchar(200) NOT NULL,
    request_hash varchar(64),
    lease_token varchar(64),
    lease_expires_at timestamptz,
    referencia_id uuid,
    estado varchar(20) NOT NULL DEFAULT 'procesando',
    respuesta jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idempotency_keys_tenant_operacion_clave_unique ON idempotency_keys(tenant_id, operacion, clave)`,
  // P0-INT-001: leases para recuperar reservas abandonadas sin reutilizar una
  // llave con un payload distinto ni repetir un recurso ya confirmado.
  `ALTER TABLE idempotency_keys ADD COLUMN IF NOT EXISTS request_hash varchar(64)`,
  `ALTER TABLE idempotency_keys ADD COLUMN IF NOT EXISTS lease_token varchar(64)`,
  `ALTER TABLE idempotency_keys ADD COLUMN IF NOT EXISTS lease_expires_at timestamptz`,
  `ALTER TABLE idempotency_keys ADD COLUMN IF NOT EXISTS referencia_id uuid`,
  `CREATE INDEX IF NOT EXISTS idempotency_keys_recovery_idx ON idempotency_keys(tenant_id, operacion, estado, lease_expires_at)`,
  `ALTER TABLE tenants ADD COLUMN IF NOT EXISTS en_prueba boolean NOT NULL DEFAULT true`,
  `ALTER TABLE tenants ADD COLUMN IF NOT EXISTS prueba_ends_at timestamptz`,
  // permisos_contables en users y user_accesos (se omitió en el push inicial)
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS permisos_contables boolean NOT NULL DEFAULT false`,
  `ALTER TABLE user_accesos ADD COLUMN IF NOT EXISTS permisos_contables boolean NOT NULL DEFAULT false`,
  // Autorización independiente para reintentar documentos ante DIAN.
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS permisos_dian boolean NOT NULL DEFAULT false`,
  `ALTER TABLE user_accesos ADD COLUMN IF NOT EXISTS permisos_dian boolean NOT NULL DEFAULT false`,
  `CREATE TABLE IF NOT EXISTS pagos_venta_pos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    venta_id uuid NOT NULL REFERENCES ventas_pos(id) ON DELETE CASCADE,
    metodo_pago varchar(20) NOT NULL,
    monto numeric(14,2) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  // dark_mode por usuario (preferencia guardada en servidor, no solo en localStorage)
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS dark_mode boolean NOT NULL DEFAULT false`,
  `ALTER TABLE contador_registrations ADD COLUMN IF NOT EXISTS password_hash varchar(200) NOT NULL DEFAULT ''`,
  // tabla de pre-registro de contadores (tablas nuevas se crean aquí, no via db:push)
  `CREATE TABLE IF NOT EXISTS contador_registrations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre varchar(200) NOT NULL,
    email varchar(200) UNIQUE NOT NULL,
    celular varchar(20),
    firma_contable varchar(200),
    password_hash varchar(200) NOT NULL DEFAULT '',
    token_confirmacion varchar(100) UNIQUE NOT NULL,
    confirmado boolean NOT NULL DEFAULT false,
    user_id uuid REFERENCES users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    confirmado_at timestamptz
  )`,
  // tabla de comisiones para contadores
  `CREATE TABLE IF NOT EXISTS comisiones_contador (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    contador_user_id uuid NOT NULL REFERENCES users(id),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    tipo varchar(20) NOT NULL,
    ano_renovacion smallint NOT NULL DEFAULT 1,
    porcentaje numeric(5,2) NOT NULL,
    base_cop integer NOT NULL,
    valor_cop integer NOT NULL,
    pagada boolean NOT NULL DEFAULT false,
    fecha_pago timestamptz,
    notas text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  // clave técnica DIAN en resoluciones (agregada al schema pero nunca aplicada via push)
  `ALTER TABLE resoluciones_dian ADD COLUMN IF NOT EXISTS clave_tecnica text`,
  // tabla de recuperación de contraseña
  `CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id),
    token_hash varchar(64) NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL,
    used boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  // índices de rendimiento — tablas sin index en el schema inicial
  `CREATE INDEX IF NOT EXISTS clientes_tenant_idx ON clientes(tenant_id)`,
  `CREATE INDEX IF NOT EXISTS productos_tenant_idx ON productos(tenant_id)`,
  `CREATE INDEX IF NOT EXISTS gastos_tenant_fecha_idx ON gastos(tenant_id, fecha)`,
  `CREATE INDEX IF NOT EXISTS asientos_tenant_fecha_idx ON asientos_contables(tenant_id, fecha)`,
  // P0-INT-001: contador persistente. Se inicia desde el máximo histórico
  // AC-AAAA-NNNNN, por lo que los huecos nunca se vuelven a asignar.
  `CREATE TABLE IF NOT EXISTS consecutivos_asientos (
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    anio integer NOT NULL CHECK (anio BETWEEN 2000 AND 9999),
    ultimo_numero bigint NOT NULL DEFAULT 0 CHECK (ultimo_numero >= 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, anio)
  )`,
  `INSERT INTO consecutivos_asientos (tenant_id, anio, ultimo_numero)
   SELECT
     tenant_id,
     (substring(numero FROM '^AC-([0-9]{4})-[0-9]+$'))::integer,
     MAX((substring(numero FROM '^AC-[0-9]{4}-([0-9]+)$'))::bigint)
   FROM asientos_contables
   WHERE numero ~ '^AC-[0-9]{4}-[0-9]+$'
   GROUP BY tenant_id, (substring(numero FROM '^AC-([0-9]{4})-[0-9]+$'))::integer
   ON CONFLICT (tenant_id, anio) DO UPDATE
   SET ultimo_numero = GREATEST(consecutivos_asientos.ultimo_numero, EXCLUDED.ultimo_numero),
       updated_at = now()`,
  // P0-INT-001: no se borran ni consolidan duplicados históricos sin revisión.
  // Si los hay, se detiene antes de instalar la garantía de unicidad.
  `DO $$ BEGIN
    IF EXISTS (
      SELECT 1 FROM asientos_contables
      GROUP BY tenant_id, numero HAVING COUNT(*) > 1
    ) THEN
      RAISE EXCEPTION 'P0-INT-001: existen asientos duplicados por tenant/numero; revisar antes de crear índice único.';
    END IF;
    IF EXISTS (
      SELECT 1 FROM asientos_contables
      WHERE referencia_id IS NOT NULL
      GROUP BY tenant_id, origen, referencia_id HAVING COUNT(*) > 1
    ) THEN
      RAISE EXCEPTION 'P0-INT-001: existen asientos automáticos duplicados; revisar antes de crear índice único.';
    END IF;
  END $$`,
  `CREATE UNIQUE INDEX IF NOT EXISTS asientos_contables_tenant_numero_unique ON asientos_contables(tenant_id, numero)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS asientos_contables_tenant_origen_referencia_unique ON asientos_contables(tenant_id, origen, referencia_id) WHERE referencia_id IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS lineas_asiento_asiento_idx ON lineas_asiento(asiento_id)`,
  `CREATE INDEX IF NOT EXISTS cotizaciones_tenant_idx ON cotizaciones(tenant_id)`,
  `CREATE INDEX IF NOT EXISTS notas_credito_tenant_idx ON notas_credito(tenant_id)`,
  // config por caja (grameras, impresoras, periféricos)
  `ALTER TABLE cajas_pos ADD COLUMN IF NOT EXISTS config jsonb`,
  `ALTER TABLE turnos_pos ADD COLUMN IF NOT EXISTS arqueo_efectivo jsonb`,
  `ALTER TABLE productos ADD COLUMN IF NOT EXISTS categoria varchar(100)`,
  `ALTER TABLE productos ADD COLUMN IF NOT EXISTS imagen_url varchar(500)`,
  // gastos de caja chica durante el turno POS
  `CREATE TABLE IF NOT EXISTS gastos_caja_pos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    turno_id uuid NOT NULL REFERENCES turnos_pos(id),
    caja_id uuid NOT NULL REFERENCES cajas_pos(id),
    usuario_id uuid NOT NULL,
    monto numeric(14,2) NOT NULL,
    concepto varchar(30) NOT NULL DEFAULT 'otros',
    descripcion varchar(200),
    asiento_id uuid,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  // devoluciones en el POS (reverso de venta)
  `CREATE TABLE IF NOT EXISTS devoluciones_pos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    venta_id uuid NOT NULL REFERENCES ventas_pos(id),
    turno_id uuid NOT NULL REFERENCES turnos_pos(id),
    usuario_id uuid NOT NULL,
    monto_devuelto numeric(14,2) NOT NULL,
    metodo_devolucion varchar(20) NOT NULL DEFAULT 'efectivo',
    motivo varchar(200),
    asiento_id uuid,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  // facturacion_electronica: flag para habilitar/deshabilitar DIAN por tenant
  `ALTER TABLE tenants ADD COLUMN IF NOT EXISTS facturacion_electronica boolean NOT NULL DEFAULT false`,
  // usuario_pos: nombre corto para cajeros POS (sin email)
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS usuario_pos varchar(50)`,
  // tabla de remisiones (documentos de entrega sin valor fiscal)
  `CREATE TABLE IF NOT EXISTS remisiones (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    numero varchar(30) NOT NULL,
    consecutivo integer NOT NULL,
    cliente_id uuid REFERENCES clientes(id),
    nombre_cliente varchar(200),
    direccion_entrega varchar(300),
    fecha varchar(10) NOT NULL,
    fecha_entrega varchar(10),
    total numeric(14,2) NOT NULL DEFAULT 0,
    estado varchar(20) NOT NULL DEFAULT 'borrador',
    observaciones text,
    creado_por uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  // ítems de cada remisión
  `CREATE TABLE IF NOT EXISTS items_remision (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    remision_id uuid NOT NULL REFERENCES remisiones(id) ON DELETE CASCADE,
    producto_id uuid REFERENCES productos(id),
    descripcion varchar(300) NOT NULL,
    cantidad numeric(10,4) NOT NULL,
    precio_unitario numeric(14,4) NOT NULL DEFAULT 0,
    total numeric(14,2) NOT NULL
  )`,
  // tenant hub para contadores (NIT especial 0000000001)
  `INSERT INTO tenants (nombre, nit, plan_id, plan_starts_at, plan_ends_at, activo, onboarding_completado)
   SELECT 'Hub Contadores Doravia', '0000000001',
          (SELECT id FROM plans WHERE slug = 'origen' LIMIT 1),
          now(), now() + interval '100 years', true, true
   WHERE EXISTS (SELECT 1 FROM plans WHERE slug = 'origen')
     AND NOT EXISTS (SELECT 1 FROM tenants WHERE nit = '0000000001')`,
  // TAREA 5 — índice único compuesto (tenant_id, usuario_pos) WHERE usuario_pos IS NOT NULL
  `CREATE UNIQUE INDEX IF NOT EXISTS users_usuario_pos_tenant_unique ON users(tenant_id, usuario_pos) WHERE usuario_pos IS NOT NULL`,
  // TAREA 6 — FK self-referencial en cuentas_contables (padre_id → id)
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'cuentas_padre_fk') THEN ALTER TABLE cuentas_contables ADD CONSTRAINT cuentas_padre_fk FOREIGN KEY (padre_id) REFERENCES cuentas_contables(id); END IF; END $$`,
  // TAREA 7 — FK explícita asiento_id en gastos_caja_pos
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'gastos_caja_asiento_fk') THEN ALTER TABLE gastos_caja_pos ADD CONSTRAINT gastos_caja_asiento_fk FOREIGN KEY (asiento_id) REFERENCES asientos_contables(id); END IF; END $$`,
  // TAREA 9 — normalizar fechas en remisiones (varchar → date)
  `ALTER TABLE remisiones ALTER COLUMN fecha TYPE date USING fecha::date`,
  `ALTER TABLE remisiones ALTER COLUMN fecha_entrega TYPE date USING fecha_entrega::date`,
  // TAREA 10 — bodega_id en turnos_pos para soporte multi-bodega en POS
  `ALTER TABLE turnos_pos ADD COLUMN IF NOT EXISTS bodega_id uuid REFERENCES bodegas(id)`,
  // BOLD — tabla de pagos Bold para suscripciones
  `CREATE TABLE IF NOT EXISTS bold_payments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    reference_id varchar(100) NOT NULL UNIQUE,
    transaction_id varchar(100),
    plan_id varchar(50),
    monto numeric(14,2) NOT NULL,
    moneda varchar(10) NOT NULL DEFAULT 'COP',
    metodo_pago varchar(30),
    estado varchar(30) NOT NULL DEFAULT 'PENDING',
    descripcion varchar(200),
    callback_url varchar(500),
    bold_response jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  // Índices únicos como segunda capa de protección contra consecutivos duplicados
  // P0-INT-001: la migración se detiene y preserva los registros si una base
  // histórica todavía tiene colisiones que requieren revisión humana.
  `DO $$ BEGIN
    IF EXISTS (
      SELECT 1 FROM ventas_pos
      GROUP BY tenant_id, consecutivo HAVING COUNT(*) > 1
    ) THEN
      RAISE EXCEPTION 'P0-INT-001: existen ventas POS duplicadas por tenant/consecutivo; revisar antes de crear índice único.';
    END IF;
  END $$`,
  `CREATE UNIQUE INDEX IF NOT EXISTS ventas_pos_tenant_consecutivo_unique ON ventas_pos(tenant_id, consecutivo)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS remisiones_tenant_consecutivo_unique ON remisiones(tenant_id, consecutivo)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS cotizaciones_tenant_consecutivo_unique ON cotizaciones(tenant_id, consecutivo)`,
  // condicion_pago y forma_pago en facturas (agregadas al schema pero no aplicadas)
  `ALTER TABLE facturas ADD COLUMN IF NOT EXISTS condicion_pago varchar(30)`,
  `ALTER TABLE facturas ADD COLUMN IF NOT EXISTS forma_pago varchar(30)`,
  // bold_payments.tenant_id nullable para pagos pre-registro (clientes nuevos sin cuenta)
  `ALTER TABLE bold_payments ALTER COLUMN tenant_id DROP NOT NULL`,
  // SEC-002 — secreto de registro de un solo uso para pagos Bold pre-registro.
  `ALTER TABLE bold_payments ADD COLUMN IF NOT EXISTS ciclo_pago varchar(20) NOT NULL DEFAULT 'anual'`,
  `ALTER TABLE bold_payments ADD COLUMN IF NOT EXISTS registro_email varchar(200)`,
  `ALTER TABLE bold_payments ADD COLUMN IF NOT EXISTS registro_secret_hash varchar(64)`,
  `ALTER TABLE bold_payments ADD COLUMN IF NOT EXISTS registro_secret_expires_at timestamptz`,
  `ALTER TABLE bold_payments ADD COLUMN IF NOT EXISTS registro_secret_used_at timestamptz`,
  // unidad_medida en items_factura (en schema pero nunca aplicada a la BD)
  `ALTER TABLE items_factura ADD COLUMN IF NOT EXISTS unidad_medida varchar(10) NOT NULL DEFAULT 'UN'`,
  // PLEMSI — integración facturación electrónica DIAN vía Plemsi
  `ALTER TABLE facturas ADD COLUMN IF NOT EXISTS plemsi_id varchar(100)`,
  `ALTER TABLE facturas ADD COLUMN IF NOT EXISTS estado_dian varchar(30) NOT NULL DEFAULT 'no_aplica'`,
  `ALTER TABLE facturas ADD COLUMN IF NOT EXISTS error_dian text`,
  `ALTER TABLE notas_credito ADD COLUMN IF NOT EXISTS cude varchar(256)`,
  `ALTER TABLE notas_credito ADD COLUMN IF NOT EXISTS plemsi_id varchar(100)`,
  `ALTER TABLE notas_credito ADD COLUMN IF NOT EXISTS estado_dian varchar(30) NOT NULL DEFAULT 'no_aplica'`,
  `ALTER TABLE notas_credito ADD COLUMN IF NOT EXISTS error_dian text`,
  `ALTER TABLE resoluciones_dian ADD COLUMN IF NOT EXISTS plemsi_id varchar(100)`,
  // Notas débito (documentos que aumentan el valor de una factura para la DIAN)
  `CREATE TABLE IF NOT EXISTS notas_debito (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    factura_id uuid NOT NULL REFERENCES facturas(id),
    cliente_id uuid NOT NULL REFERENCES clientes(id),
    numero varchar(30) NOT NULL,
    consecutivo integer NOT NULL,
    tipo varchar(20) NOT NULL,
    motivo text NOT NULL,
    estado varchar(20) NOT NULL DEFAULT 'aceptada',
    subtotal numeric(14,2) NOT NULL,
    iva_total numeric(14,2) NOT NULL,
    total numeric(14,2) NOT NULL,
    cude varchar(256),
    plemsi_id varchar(100),
    estado_dian varchar(30) DEFAULT 'no_aplica',
    error_dian text,
    asiento_id uuid,
    fecha_emision timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS items_nota_debito (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nota_debito_id uuid NOT NULL REFERENCES notas_debito(id),
    descripcion varchar(500) NOT NULL,
    cantidad numeric(10,4) NOT NULL,
    precio_unitario numeric(14,4) NOT NULL,
    iva_pct numeric(5,2) NOT NULL DEFAULT 19,
    subtotal numeric(14,2) NOT NULL,
    iva_valor numeric(14,2) NOT NULL,
    total numeric(14,2) NOT NULL
  )`,
  // Proveedores — campos adicionales para módulo completo
  `ALTER TABLE proveedores ADD COLUMN IF NOT EXISTS tipo_documento varchar(20) NOT NULL DEFAULT 'NIT'`,
  `ALTER TABLE proveedores ADD COLUMN IF NOT EXISTS direccion varchar(300)`,
  `ALTER TABLE proveedores ADD COLUMN IF NOT EXISTS ciudad varchar(100)`,
  `ALTER TABLE proveedores ADD COLUMN IF NOT EXISTS persona_contacto varchar(200)`,
  `ALTER TABLE proveedores ADD COLUMN IF NOT EXISTS terminos_pago integer NOT NULL DEFAULT 0`,
  `ALTER TABLE proveedores ADD COLUMN IF NOT EXISTS observaciones text`,
  // CREATE TABLE proveedores si no existe (tenants sin la tabla aún)
  `CREATE TABLE IF NOT EXISTS proveedores (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    nombre varchar(200) NOT NULL,
    tipo_documento varchar(20) NOT NULL DEFAULT 'NIT',
    nit varchar(30),
    correo varchar(200),
    telefono varchar(30),
    direccion varchar(300),
    ciudad varchar(100),
    persona_contacto varchar(200),
    terminos_pago integer NOT NULL DEFAULT 0,
    observaciones text,
    activo boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  // Índices de rendimiento — segunda ronda (tablas con mayor carga de lectura)
  `CREATE INDEX IF NOT EXISTS facturas_tenant_fecha_idx ON facturas(tenant_id, fecha_emision)`,
  `CREATE INDEX IF NOT EXISTS facturas_tenant_estado_idx ON facturas(tenant_id, estado)`,
  `CREATE INDEX IF NOT EXISTS facturas_tenant_pagada_idx ON facturas(tenant_id, pagada_at) WHERE pagada_at IS NULL`,
  `CREATE INDEX IF NOT EXISTS items_factura_factura_idx ON items_factura(factura_id)`,
  `CREATE INDEX IF NOT EXISTS refresh_tokens_user_idx ON refresh_tokens(user_id)`,
  `CREATE INDEX IF NOT EXISTS notas_debito_tenant_idx ON notas_debito(tenant_id)`,
  `CREATE INDEX IF NOT EXISTS notas_debito_factura_idx ON notas_debito(factura_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS notas_debito_tenant_consecutivo_unique ON notas_debito(tenant_id, consecutivo)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS notas_credito_tenant_consecutivo_unique ON notas_credito(tenant_id, consecutivo)`,
  `CREATE INDEX IF NOT EXISTS movimientos_inventario_producto_idx ON movimientos_inventario(producto_id)`,
  `CREATE INDEX IF NOT EXISTS movimientos_inventario_tenant_idx ON movimientos_inventario(tenant_id)`,
  // ── Auditoría de funcionalidades — feature/audit-implementations ─────────────
  // EAN / código de barras en productos
  `ALTER TABLE productos ADD COLUMN IF NOT EXISTS codigo_barras varchar(50)`,
  // Impoconsumo 8% — productos
  `ALTER TABLE productos ADD COLUMN IF NOT EXISTS impoconsumo_pct numeric(5,2) NOT NULL DEFAULT 0`,
  // Impoconsumo 8% — ítems de factura
  `ALTER TABLE items_factura ADD COLUMN IF NOT EXISTS impoconsumo_pct numeric(5,2) NOT NULL DEFAULT 0`,
  `ALTER TABLE items_factura ADD COLUMN IF NOT EXISTS impoconsumo_valor numeric(14,2) NOT NULL DEFAULT 0`,
  // Impoconsumo 8% — ítems de venta POS
  `ALTER TABLE items_venta_pos ADD COLUMN IF NOT EXISTS impoconsumo_pct numeric(5,2) NOT NULL DEFAULT 0`,
  `ALTER TABLE items_venta_pos ADD COLUMN IF NOT EXISTS impoconsumo_valor numeric(14,2) NOT NULL DEFAULT 0`,
  // Retenciones aplicadas a proveedores (para certificados anuales)
  `CREATE TABLE IF NOT EXISTS retenciones_proveedor (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    proveedor_id uuid REFERENCES proveedores(id),
    nombre_proveedor varchar(200) NOT NULL,
    nit_proveedor varchar(30),
    tipo varchar(20) NOT NULL,
    nombre_concepto varchar(100) NOT NULL,
    porcentaje numeric(6,4) NOT NULL,
    base numeric(14,2) NOT NULL,
    valor numeric(14,2) NOT NULL,
    fecha date NOT NULL,
    ano integer NOT NULL,
    mes integer NOT NULL,
    referencia_tipo varchar(30),
    referencia_id uuid,
    referencia_numero varchar(50),
    observaciones text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS ret_prov_tenant_ano_idx ON retenciones_proveedor(tenant_id, ano)`,
  `CREATE INDEX IF NOT EXISTS ret_prov_proveedor_idx ON retenciones_proveedor(tenant_id, proveedor_id, ano)`,
  // Activos fijos
  `CREATE TABLE IF NOT EXISTS activos_fijos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    codigo varchar(30),
    descripcion varchar(300) NOT NULL,
    categoria varchar(100),
    valor_adquisicion numeric(14,2) NOT NULL,
    valor_residual numeric(14,2) NOT NULL DEFAULT 0,
    depreciacion_acumulada numeric(14,2) NOT NULL DEFAULT 0,
    valor_neto numeric(14,2) NOT NULL,
    vida_util_meses integer NOT NULL,
    metodo varchar(20) NOT NULL DEFAULT 'lineal',
    fecha_adquisicion date NOT NULL,
    fecha_inicio_depreciacion date NOT NULL,
    cuenta_activo varchar(20),
    cuenta_depreciacion varchar(20),
    cuenta_gasto varchar(20),
    estado varchar(20) NOT NULL DEFAULT 'activo',
    observaciones text,
    activo boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS depreciaciones_activo (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    activo_id uuid NOT NULL REFERENCES activos_fijos(id),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    ano integer NOT NULL,
    mes integer NOT NULL,
    valor numeric(14,2) NOT NULL,
    valor_neto_al_final numeric(14,2) NOT NULL,
    asiento_id uuid,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS depreciacion_activo_mes_unique ON depreciaciones_activo(activo_id, ano, mes)`,
  `CREATE INDEX IF NOT EXISTS activos_fijos_tenant_idx ON activos_fijos(tenant_id)`,
  // Documentos soporte (adquisiciones a no obligados Art. 616-1 ET)
  `CREATE TABLE IF NOT EXISTS documentos_soporte (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    numero varchar(30) NOT NULL,
    consecutivo integer NOT NULL,
    nombre_vendedor varchar(200) NOT NULL,
    tipo_documento_vendedor varchar(20) NOT NULL DEFAULT 'CC',
    nit_vendedor varchar(30) NOT NULL,
    descripcion varchar(500) NOT NULL,
    subtotal numeric(14,2) NOT NULL,
    iva_asumido numeric(14,2) NOT NULL DEFAULT 0,
    retencion_fuente numeric(14,2) NOT NULL DEFAULT 0,
    total numeric(14,2) NOT NULL,
    fecha date NOT NULL,
    asiento_id uuid,
    observaciones text,
    anulado boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS items_documento_soporte (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    documento_id uuid NOT NULL REFERENCES documentos_soporte(id) ON DELETE CASCADE,
    descripcion varchar(300) NOT NULL,
    cantidad numeric(10,4) NOT NULL,
    valor_unitario numeric(14,4) NOT NULL,
    total numeric(14,2) NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS documentos_soporte_tenant_consecutivo_unique ON documentos_soporte(tenant_id, consecutivo)`,
  `CREATE INDEX IF NOT EXISTS documentos_soporte_tenant_fecha_idx ON documentos_soporte(tenant_id, fecha)`,
  // Corrección de dígitos de verificación en clientes NIT del set de habilitación DIAN
  `UPDATE clientes SET digito_verificacion = '6' WHERE numero_documento = '900456781' AND digito_verificacion = '3'`,
  `UPDATE clientes SET digito_verificacion = '5' WHERE numero_documento = '800123456' AND digito_verificacion = '7'`,
  `UPDATE clientes SET digito_verificacion = '7' WHERE numero_documento = '901234567' AND digito_verificacion = '1'`,
  `UPDATE clientes SET digito_verificacion = '8' WHERE numero_documento = '860012345' AND digito_verificacion = '9'`,
  // trial_ends_at: columna añadida en schema (commit 733c459) pero nunca aplicada a la BD
  `ALTER TABLE tenants ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz`,
  // ventas_pos — columnas DIAN/FE y auditoría de anulación (detectadas por drift check)
  `ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS tipo_documento varchar(30) NOT NULL DEFAULT 'tiquete_pos'`,
  `ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS estado_dian varchar(30) NOT NULL DEFAULT 'pendiente_envio'`,
  `ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS fecha_limite_envio timestamptz`,
  `ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS enviado_en timestamptz`,
  `ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS cufe varchar(150)`,
  `ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS error_dian text`,
  `ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS anulado_por uuid`,
  `ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS anulado_en timestamptz`,
  `ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS anulado_motivo text`,
  `ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS asiento_id uuid REFERENCES asientos_contables(id)`,
  // Cuenta 2410 Impuesto al Consumo por pagar — faltaba en el seed original
  `INSERT INTO cuentas_contables (id, tenant_id, codigo, nombre, tipo, naturaleza, nivel, padre_id, activo)
   SELECT gen_random_uuid(), NULL, '2410', 'Impuesto al Consumo por pagar', 'pasivo', 'credito', 3, NULL, true
   WHERE NOT EXISTS (SELECT 1 FROM cuentas_contables WHERE codigo = '2410' AND tenant_id IS NULL)`,
  // ── Conciliación bancaria ───────────────────────────────────────────────────
  // Cuentas bancarias del tenant (multi-banco desde el día uno)
  `CREATE TABLE IF NOT EXISTS cuentas_bancarias (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    nombre varchar(200) NOT NULL,
    banco varchar(100) NOT NULL,
    numero_cuenta varchar(50),
    cuenta_contable_id uuid REFERENCES cuentas_contables(id),
    activa boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS cuentas_bancarias_tenant_idx ON cuentas_bancarias(tenant_id)`,
  // Cabecera de cada proceso de conciliación
  `CREATE TABLE IF NOT EXISTS conciliaciones (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    cuenta_bancaria_id uuid NOT NULL REFERENCES cuentas_bancarias(id),
    fecha_desde date NOT NULL,
    fecha_hasta date NOT NULL,
    saldo_inicial_banco numeric(14,2) NOT NULL DEFAULT 0,
    saldo_final_banco numeric(14,2) NOT NULL DEFAULT 0,
    estado varchar(20) NOT NULL DEFAULT 'en_proceso',
    cerrada_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS conciliaciones_tenant_idx ON conciliaciones(tenant_id)`,
  `CREATE INDEX IF NOT EXISTS conciliaciones_cuenta_idx ON conciliaciones(cuenta_bancaria_id)`,
  // Movimientos importados del extracto bancario
  // monto: positivo=ingreso al banco (crédito extracto), negativo=salida (débito extracto)
  `CREATE TABLE IF NOT EXISTS movimientos_banco (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    conciliacion_id uuid NOT NULL REFERENCES conciliaciones(id) ON DELETE CASCADE,
    fecha date NOT NULL,
    descripcion text NOT NULL,
    monto numeric(14,2) NOT NULL,
    referencia varchar(100),
    estado varchar(20) NOT NULL DEFAULT 'pendiente',
    linea_asiento_id uuid REFERENCES lineas_asiento(id),
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS mov_banco_conciliacion_idx ON movimientos_banco(conciliacion_id)`,
  `CREATE INDEX IF NOT EXISTS mov_banco_estado_idx ON movimientos_banco(conciliacion_id, estado)`,
  // Columna en lineas_asiento para rastrear qué movimiento bancario cubre esta línea
  `ALTER TABLE lineas_asiento ADD COLUMN IF NOT EXISTS movimiento_banco_id uuid REFERENCES movimientos_banco(id)`,
  `CREATE INDEX IF NOT EXISTS lineas_asiento_mov_banco_idx ON lineas_asiento(movimiento_banco_id) WHERE movimiento_banco_id IS NOT NULL`,

  // ── Agenda de servicios — FASE 7 ────────────────────────────────────────────
  // Tabla sujetos del servicio (mascota, vehículo, prenda, etc.)
  `CREATE TABLE IF NOT EXISTS sujetos_servicio (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    cliente_id uuid REFERENCES clientes(id),
    nombre varchar(200) NOT NULL,
    tipo_notas text,
    activo boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS sujetos_servicio_tenant_idx ON sujetos_servicio(tenant_id)`,
  `CREATE INDEX IF NOT EXISTS sujetos_servicio_cliente_idx ON sujetos_servicio(cliente_id) WHERE cliente_id IS NOT NULL`,

  // Migración de estados viejos → nuevos en citas_pos
  `UPDATE citas_pos SET estado = 'agendada'          WHERE estado = 'programada'`,
  `UPDATE citas_pos SET estado = 'en_atencion'       WHERE estado = 'en_proceso'`,
  `UPDATE citas_pos SET estado = 'entregada_cobrada' WHERE estado = 'completada'`,

  // Nuevas columnas en citas_pos
  `ALTER TABLE citas_pos ADD COLUMN IF NOT EXISTS cliente_id uuid REFERENCES clientes(id)`,
  `ALTER TABLE citas_pos ADD COLUMN IF NOT EXISTS sujeto_id uuid REFERENCES sujetos_servicio(id)`,
  `ALTER TABLE citas_pos ADD COLUMN IF NOT EXISTS llegada_at timestamptz`,
  `ALTER TABLE citas_pos ADD COLUMN IF NOT EXISTS listo_at timestamptz`,
  `ALTER TABLE citas_pos ADD COLUMN IF NOT EXISTS recordatorio_enviado_at timestamptz`,
  `ALTER TABLE citas_pos ADD COLUMN IF NOT EXISTS venta_pos_id uuid REFERENCES ventas_pos(id)`,

  // Índices para consultas frecuentes
  `CREATE INDEX IF NOT EXISTS citas_pos_tenant_fecha_idx ON citas_pos(tenant_id, fecha_hora)`,
  `CREATE INDEX IF NOT EXISTS citas_pos_cliente_idx ON citas_pos(cliente_id) WHERE cliente_id IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS citas_pos_sujeto_idx ON citas_pos(sujeto_id) WHERE sujeto_id IS NOT NULL`,

  // ── Cotizaciones — campos de plan y pago (FASE 8) ───────────────────────────
  `ALTER TABLE cotizaciones ADD COLUMN IF NOT EXISTS descripcion_plan text`,
  `ALTER TABLE cotizaciones ADD COLUMN IF NOT EXISTS condiciones_pago varchar(150)`,
  `ALTER TABLE cotizaciones ADD COLUMN IF NOT EXISTS metodo_pago varchar(30)`,

  // ── Cuenta interna Doravia (andres@doravia.com) — sin renovación ─────────────
  // Plan_ends_at a 100 años para que nunca aparezca en renovaciones ni alertas
  `UPDATE tenants SET plan_ends_at = now() + interval '100 years'
   WHERE id IN (SELECT tenant_id FROM users WHERE email = 'andres@doravia.com' AND tenant_id IS NOT NULL)
     AND (plan_ends_at IS NULL OR plan_ends_at < now() + interval '99 years')`,

  // ── FASE 8 — Plemsi multi-tenant ───────────────────────────────────────────
  `ALTER TABLE tenants ADD COLUMN IF NOT EXISTS plemsi_empresa_id varchar(100)`,
  `ALTER TABLE tenants ADD COLUMN IF NOT EXISTS plemsi_api_key_encrypted text`,
  `ALTER TABLE tenants ADD COLUMN IF NOT EXISTS plemsi_ambiente varchar(20) NOT NULL DEFAULT 'pruebas'`,
  `ALTER TABLE tenants ADD COLUMN IF NOT EXISTS plemsi_habilitado boolean NOT NULL DEFAULT false`,
  `ALTER TABLE tenants ADD COLUMN IF NOT EXISTS dian_proveedor_anterior varchar(50)`,
  `ALTER TABLE tenants ADD COLUMN IF NOT EXISTS facturas_mes_actual integer NOT NULL DEFAULT 0`,
  `ALTER TABLE resoluciones_dian ADD COLUMN IF NOT EXISTS consecutivo_inicial integer NOT NULL DEFAULT 1`,
  `CREATE TABLE IF NOT EXISTS consumo_dian_mensual (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  ano integer NOT NULL,
  mes integer NOT NULL,
  cantidad integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS consumo_dian_tenant_ano_mes_unique ON consumo_dian_mensual(tenant_id, ano, mes)`,
  `CREATE INDEX IF NOT EXISTS consumo_dian_ano_mes_idx ON consumo_dian_mensual(ano, mes)`,
  // Migración one-shot: copiar API key existente (en texto plano en pos_config) a columna dedicada,
  // marcando ambiente pruebas y habilitado=true para tenants que ya tenían key configurada.
  // La encriptación se aplica manualmente después; esta migración solo mueve el valor.
  // La primera vez que el admin guarde la config desde el panel, el valor se reemplaza por el cifrado con AES-256-GCM.
  `UPDATE tenants
 SET plemsi_api_key_encrypted = (pos_config->>'plemsi_api_key'),
     plemsi_ambiente = 'pruebas',
     plemsi_habilitado = true
 WHERE pos_config->>'plemsi_api_key' IS NOT NULL
   AND pos_config->>'plemsi_api_key' <> ''
   AND plemsi_api_key_encrypted IS NULL`,

  // ── Índices de performance POS ────────────────────────────────────────────
  `CREATE INDEX IF NOT EXISTS idx_items_venta_pos_venta_id ON items_venta_pos(venta_id)`,
  `CREATE INDEX IF NOT EXISTS idx_ventas_pos_turno_id ON ventas_pos(turno_id)`,
  `CREATE INDEX IF NOT EXISTS idx_ventas_pos_tenant_estado ON ventas_pos(tenant_id, estado)`,
  `CREATE INDEX IF NOT EXISTS idx_gastos_caja_pos_turno_id ON gastos_caja_pos(turno_id)`,
  `CREATE INDEX IF NOT EXISTS idx_devoluciones_pos_turno_id ON devoluciones_pos(turno_id)`,
  `CREATE INDEX IF NOT EXISTS idx_citas_pos_tenant_fecha ON citas_pos(tenant_id, fecha_hora)`,
  `CREATE INDEX IF NOT EXISTS idx_fiados_tenant ON fiados(tenant_id)`,
  `CREATE INDEX IF NOT EXISTS idx_abonos_fiado_fiado_id ON abonos_fiado(fiado_id)`,

  // ── Profesionales con horarios — agenda de citas ──────────────────────────────
  `CREATE TABLE IF NOT EXISTS profesionales_pos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    nombre varchar(200) NOT NULL,
    especialidad varchar(100),
    telefono varchar(30),
    color varchar(7) NOT NULL DEFAULT '#6366F1',
    activo boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS horarios_profesional (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    profesional_id uuid NOT NULL REFERENCES profesionales_pos(id) ON DELETE CASCADE,
    dia_semana integer NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
    activo boolean NOT NULL DEFAULT true,
    hora_inicio varchar(5) NOT NULL DEFAULT '08:00',
    hora_fin varchar(5) NOT NULL DEFAULT '18:00',
    UNIQUE (profesional_id, dia_semana)
  )`,
  `CREATE TABLE IF NOT EXISTS bloqueos_profesional (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    profesional_id uuid NOT NULL REFERENCES profesionales_pos(id) ON DELETE CASCADE,
    fecha varchar(10) NOT NULL,
    hora_inicio varchar(5),
    hora_fin varchar(5),
    motivo varchar(200),
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE citas_pos ADD COLUMN IF NOT EXISTS profesional_id uuid REFERENCES profesionales_pos(id)`,
  `CREATE INDEX IF NOT EXISTS idx_profesionales_pos_tenant ON profesionales_pos(tenant_id)`,
  `CREATE INDEX IF NOT EXISTS idx_horarios_profesional ON horarios_profesional(profesional_id)`,
  `CREATE INDEX IF NOT EXISTS idx_bloqueos_profesional_fecha ON bloqueos_profesional(profesional_id, fecha)`,

  // ── FASE 0 — Config central de planes ─────────────────────────────────────
  // product: identifica a qué suite pertenece el plan ('erp' | 'pos' | 'origen')
  `ALTER TABLE plans ADD COLUMN IF NOT EXISTS product varchar(20) NOT NULL DEFAULT 'erp'`,
  // Tabla relacional de features: permite que fundadores activen/desactiven features
  // por plan desde backoffice sin necesidad de re-deploy.
  `CREATE TABLE IF NOT EXISTS plan_features (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
    feature_key varchar(50) NOT NULL,
    enabled boolean NOT NULL DEFAULT false,
    limit_value integer,
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (plan_id, feature_key)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_plan_features_plan_id ON plan_features(plan_id)`,
  // Seed one-shot: poblar plan_features desde el JSONB existente en plans.features
  `INSERT INTO plan_features (plan_id, feature_key, enabled)
   SELECT p.id, kv.key, (kv.value)::boolean
   FROM plans p
   CROSS JOIN LATERAL jsonb_each(p.features) AS kv
   ON CONFLICT (plan_id, feature_key) DO NOTHING`,

  // ── Pendientes Fase 0 — cierre de deuda técnica ───────────────────────────
  // Tabla de audit trail de cambios a plan_features
  `CREATE TABLE IF NOT EXISTS plan_feature_changes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
    feature_key varchar(50) NOT NULL,
    old_value boolean,
    new_value boolean NOT NULL,
    changed_by varchar(200) NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_plan_feature_changes_plan_id ON plan_feature_changes(plan_id)`,
  `CREATE INDEX IF NOT EXISTS idx_plan_feature_changes_at ON plan_feature_changes(changed_at DESC)`,
  // Modalidades de precio en plans (sin lógica de cobro — FASE 5)
  `ALTER TABLE plans ADD COLUMN IF NOT EXISTS precio_mensual_cop integer`,
  `ALTER TABLE plans ADD COLUMN IF NOT EXISTS precio_3cuotas_total_cop integer`,

  // ── feat/regulatory-parameters — parámetros tributarios con vigencias (R7) ─
  // Cada fila es inmutable: nunca se sobreescribe, se agrega una nueva por período.
  `CREATE TABLE IF NOT EXISTS tax_parameters (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    parametro varchar(80) NOT NULL,
    descripcion varchar(300) NOT NULL,
    valor numeric(18,4) NOT NULL,
    unidad varchar(20) NOT NULL DEFAULT 'cop',
    valido_desde date NOT NULL,
    valido_hasta date NOT NULL,
    fuente_normativa varchar(300),
    creado_por varchar(200),
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_tax_fechas CHECK (valido_hasta >= valido_desde),
    CONSTRAINT uq_tax_param_inicio UNIQUE (parametro, valido_desde)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tax_parameters_parametro ON tax_parameters(parametro)`,
  `CREATE INDEX IF NOT EXISTS idx_tax_parameters_vigencia ON tax_parameters(parametro, valido_desde, valido_hasta)`,
  // Seed inicial: UVT 2026 y parámetros tributarios principales
  // ON CONFLICT en (parametro, valido_desde) → idempotente
  `INSERT INTO tax_parameters (parametro, descripcion, valor, unidad, valido_desde, valido_hasta, fuente_normativa, creado_por)
   VALUES
     ('uvt',                          'Unidad de Valor Tributario',                      52374.00, 'cop', '2026-01-01', '2026-12-31', 'Resolución DIAN 000238 de 2025', 'seed'),
     ('iva_general_pct',              'Tarifa general IVA',                              19.00,    'pct', '2026-01-01', '9999-12-31', 'Art. 468 ET', 'seed'),
     ('impoconsumo_pct',              'Impoconsumo licores/comidas rápidas',             8.00,     'pct', '2026-01-01', '9999-12-31', 'Art. 512-1 ET', 'seed'),
     ('retefuente_compras_base_uvt',  'Base mínima ReteFuente compras (27 UVT)',         27.00,    'uvt', '2026-01-01', '9999-12-31', 'Art. 868-1 ET', 'seed'),
     ('retefuente_compras_pct',       'Tarifa ReteFuente compras generales',             2.50,     'pct', '2026-01-01', '9999-12-31', 'Art. 868-1 ET', 'seed'),
     ('retefuente_servicios_base_uvt','Base mínima ReteFuente servicios (4 UVT)',        4.00,     'uvt', '2026-01-01', '9999-12-31', 'Art. 868-1 ET', 'seed'),
     ('retefuente_servicios_pct',     'Tarifa ReteFuente servicios generales',           4.00,     'pct', '2026-01-01', '9999-12-31', 'Art. 868-1 ET', 'seed'),
     ('retefuente_honorarios_pct',    'Tarifa ReteFuente honorarios/comisiones',         10.00,    'pct', '2026-01-01', '9999-12-31', 'Art. 392 ET',   'seed'),
     ('retefuente_arrendamiento_pct', 'Tarifa ReteFuente arrendamiento inmuebles',       3.50,     'pct', '2026-01-01', '9999-12-31', 'Art. 401 ET',   'seed')
   ON CONFLICT (parametro, valido_desde) DO NOTHING`,

  // ── feat/notifications — pre-flight fix 1: document_limit en planes Origen ──
  // Cupo anual de documentos electrónicos. NULL = sin límite (ERP/POS). Prerrequisito FASE 3.
  `ALTER TABLE plans ADD COLUMN IF NOT EXISTS document_limit integer`,

  // ── FASE 6 — Motor de notificaciones ────────────────────────────────────────
  // Cola de notificaciones salientes (WhatsApp, Email, In-App).
  // Ventana activa 08:00-17:00 Bogotá para canales externos; in_app siempre inmediato.
  `CREATE TABLE IF NOT EXISTS notification_queue (
    id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id    uuid        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    template     varchar(50) NOT NULL,
    ref_id       varchar(100) NOT NULL,
    fecha_local  varchar(10)  NOT NULL,
    channel      varchar(20)  NOT NULL,
    status       varchar(20)  NOT NULL DEFAULT 'pending',
    scheduled_at timestamptz  NOT NULL,
    sent_at      timestamptz,
    error        text,
    retry_count  integer      NOT NULL DEFAULT 0,
    payload      jsonb,
    created_at   timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT uq_notif_dedup UNIQUE (tenant_id, template, ref_id, fecha_local, channel)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_notif_queue_tenant    ON notification_queue(tenant_id)`,
  `CREATE INDEX IF NOT EXISTS idx_notif_queue_scheduled ON notification_queue(scheduled_at) WHERE status = 'pending'`,
  `CREATE INDEX IF NOT EXISTS idx_notif_queue_status    ON notification_queue(status, scheduled_at)`,

  // Notificaciones in-app persistentes (campana + centro de notificaciones).
  `CREATE TABLE IF NOT EXISTS notifications (
    id         uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id  uuid         NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id    uuid         REFERENCES users(id) ON DELETE CASCADE,
    type       varchar(50)  NOT NULL,
    title      varchar(200) NOT NULL,
    body       text         NOT NULL,
    link       varchar(500),
    is_read    boolean      NOT NULL DEFAULT false,
    created_at timestamptz  NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_notifications_tenant_unread ON notifications(tenant_id, is_read) WHERE is_read = false`,
  `CREATE INDEX IF NOT EXISTS idx_notifications_user_id       ON notifications(user_id) WHERE user_id IS NOT NULL`,

  // ── FASE 9 — Cotizaciones: impoconsumo en ítems ──────────────────────────
  `ALTER TABLE items_cotizacion ADD COLUMN IF NOT EXISTS impoconsumo_pct   numeric(5,2)  NOT NULL DEFAULT 0`,
  `ALTER TABLE items_cotizacion ADD COLUMN IF NOT EXISTS impoconsumo_valor numeric(14,2) NOT NULL DEFAULT 0`,

  // ── FASE 9.1 — Pagos en cotizaciones ─────────────────────────────────────
  // Configuración de proveedor de pagos por tenant (1:1)
  `CREATE TABLE IF NOT EXISTS configuracion_pagos_tenant (
    tenant_id              uuid        PRIMARY KEY REFERENCES tenants(id),
    proveedor              varchar(30) NOT NULL,
    credenciales_encriptadas text      NOT NULL,
    habilitado             boolean     NOT NULL DEFAULT true,
    actualizado_por        uuid        REFERENCES users(id),
    actualizado_en         timestamptz NOT NULL DEFAULT now()
  )`,
  // Registro de cada link de pago generado por cotización
  `CREATE TABLE IF NOT EXISTS pagos_cotizacion (
    id                  uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id           uuid         NOT NULL REFERENCES tenants(id),
    cotizacion_id       uuid         NOT NULL REFERENCES cotizaciones(id),
    proveedor           varchar(30)  NOT NULL,
    referencia_externa  varchar(200) NOT NULL UNIQUE,
    monto               numeric(14,2) NOT NULL,
    moneda              varchar(10)  NOT NULL DEFAULT 'COP',
    estado              varchar(30)  NOT NULL DEFAULT 'pendiente',
    url_link_pago       text         NOT NULL,
    pagado_en           timestamptz,
    expira_en           timestamptz,
    metadata            jsonb,
    created_at          timestamptz  NOT NULL DEFAULT now(),
    updated_at          timestamptz  NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_pagos_cotizacion_tenant    ON pagos_cotizacion(tenant_id)`,
  `CREATE INDEX IF NOT EXISTS idx_pagos_cotizacion_cotizacion ON pagos_cotizacion(cotizacion_id)`,

  // ── FASE 9.2 — Precios promocionales 2026 ────────────────────────────────
  `ALTER TABLE plans ADD COLUMN IF NOT EXISTS num_cuotas                smallint`,
  `ALTER TABLE plans ADD COLUMN IF NOT EXISTS precio_regular_anual_cop  integer`,
  `ALTER TABLE plans ADD COLUMN IF NOT EXISTS precio_regular_mensual_cop integer`,

  // ── FASE 10 — Nómina electrónica — Etapa 1: modelo de datos ──────────────
  `CREATE TABLE IF NOT EXISTS empleados (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    cedula varchar(30) NOT NULL,
    nombres varchar(150) NOT NULL,
    apellidos varchar(150) NOT NULL,
    cargo varchar(100),
    fecha_ingreso date NOT NULL,
    salario_base numeric(14,2) NOT NULL,
    tipo_contrato varchar(30) NOT NULL,
    estado varchar(20) NOT NULL DEFAULT 'activo',
    fecha_retiro date,
    centro_costos_id uuid REFERENCES centros_costos(id),
    datos_bancarios_encrypted text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_empleado_tenant_cedula UNIQUE (tenant_id, cedula)
  )`,
  `CREATE TABLE IF NOT EXISTS contratos_empleado (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    empleado_id uuid NOT NULL REFERENCES empleados(id) ON DELETE CASCADE,
    fecha_inicio date NOT NULL,
    fecha_fin date,
    tipo varchar(30) NOT NULL,
    salario numeric(14,2) NOT NULL,
    observaciones text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS nominas_periodo (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    ano integer NOT NULL,
    mes integer NOT NULL,
    quincena integer,
    estado varchar(20) NOT NULL DEFAULT 'borrador',
    totales_calculados jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_periodo_tenant_ciclo UNIQUE (tenant_id, ano, mes, quincena)
  )`,
  `CREATE TABLE IF NOT EXISTS nominas_detalle (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nomina_periodo_id uuid NOT NULL REFERENCES nominas_periodo(id) ON DELETE CASCADE,
    empleado_id uuid NOT NULL REFERENCES empleados(id),
    salario_base numeric(14,2) NOT NULL,
    horas_extras_valor numeric(14,2) NOT NULL DEFAULT 0,
    recargos_valor numeric(14,2) NOT NULL DEFAULT 0,
    comisiones_valor numeric(14,2) NOT NULL DEFAULT 0,
    deducciones_totales numeric(14,2) NOT NULL DEFAULT 0,
    aportes_parafiscales numeric(14,2) NOT NULL DEFAULT 0,
    neto_pagar numeric(14,2) NOT NULL DEFAULT 0,
    documento_soporte_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_detalle_periodo_empleado UNIQUE (nomina_periodo_id, empleado_id)
  )`,
  `CREATE TABLE IF NOT EXISTS documentos_soporte_nomina (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    nomina_detalle_id uuid NOT NULL REFERENCES nominas_detalle(id) ON DELETE CASCADE,
    cude varchar(256),
    estado_dian varchar(20) NOT NULL DEFAULT 'pendiente',
    fecha_emision timestamptz,
    plemsi_response jsonb,
    error_dian text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS pool_documentos_nomina_tenant (
    tenant_id uuid PRIMARY KEY REFERENCES tenants(id),
    plan_slug varchar(20) NOT NULL,
    documentos_incluidos integer NOT NULL,
    documentos_consumidos_ciclo integer NOT NULL DEFAULT 0,
    documentos_acumulados_previos integer NOT NULL DEFAULT 0,
    documentos_adicionales_comprados integer NOT NULL DEFAULT 0,
    fecha_renovacion date NOT NULL,
    limite_acumulacion integer NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,

  // ── FASE 10 — Nómina electrónica — Etapa 2: cálculo, Plemsi, contabilización ─
  // Desglose de deducciones del empleado (deducciones_totales sigue siendo la suma)
  `ALTER TABLE nominas_detalle ADD COLUMN IF NOT EXISTS salud_empleado numeric(14,2) NOT NULL DEFAULT 0`,
  `ALTER TABLE nominas_detalle ADD COLUMN IF NOT EXISTS pension_empleado numeric(14,2) NOT NULL DEFAULT 0`,
  `ALTER TABLE nominas_detalle ADD COLUMN IF NOT EXISTS retencion_fuente numeric(14,2) NOT NULL DEFAULT 0`,
  `ALTER TABLE nominas_detalle ADD COLUMN IF NOT EXISTS otras_deducciones numeric(14,2) NOT NULL DEFAULT 0`,
  // Auxilio de transporte — no constitutivo de salario, no entra en IBC (ver calculadora.ts)
  `ALTER TABLE nominas_detalle ADD COLUMN IF NOT EXISTS auxilio_transporte numeric(14,2) NOT NULL DEFAULT 0`,
  // Asiento contable consolidado del período, creado al emitir
  `ALTER TABLE nominas_periodo ADD COLUMN IF NOT EXISTS asiento_id uuid`,
  // Cuenta PUC para retenciones y aportes de nómina por pagar (faltaba en el seed original — mismo caso que 2410)
  `INSERT INTO cuentas_contables (id, tenant_id, codigo, nombre, tipo, naturaleza, nivel, padre_id, activo)
   SELECT gen_random_uuid(), NULL, '2370', 'Retenciones y aportes de nómina por pagar', 'pasivo', 'credito', 3, NULL, true
   WHERE NOT EXISTS (SELECT 1 FROM cuentas_contables WHERE codigo = '2370' AND tenant_id IS NULL)`,
  `CREATE TABLE IF NOT EXISTS parametros_nomina_anuales (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ano integer NOT NULL,
    salario_minimo_cop integer NOT NULL,
    auxilio_transporte_cop integer NOT NULL,
    tope_auxilio_transporte_smlv numeric(4,2) NOT NULL,
    salud_empleado_pct numeric(5,2) NOT NULL,
    salud_empleador_pct numeric(5,2) NOT NULL,
    pension_empleado_pct numeric(5,2) NOT NULL,
    pension_empleador_pct numeric(5,2) NOT NULL,
    arl_pct_default numeric(5,4) NOT NULL,
    sena_pct numeric(5,2) NOT NULL,
    icbf_pct numeric(5,2) NOT NULL,
    caja_compensacion_pct numeric(5,2) NOT NULL,
    cesantias_pct numeric(5,2) NOT NULL,
    intereses_cesantias_pct numeric(5,2) NOT NULL,
    prima_pct numeric(5,2) NOT NULL,
    vacaciones_pct numeric(5,2) NOT NULL,
    retencion_base_uvt numeric(8,2) NOT NULL,
    retencion_pct_simplificada numeric(5,2) NOT NULL,
    fuente_normativa varchar(300),
    creado_por varchar(200),
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_parametros_nomina_ano UNIQUE (ano)
  )`,
  // Seed 2026 — salario mínimo y auxilio de transporte CONFIRMADOS oficialmente:
  // Decretos 1469 y 1470 de diciembre de 2025 (Min. Trabajo), vigentes 01/ene/2026 a 31/dic/2026.
  // Porcentajes de aportes: Art. 204/244 Ley 100 de 1993, Ley 21 de 1982 (norma estable, no decretada
  // anualmente). Retención simplificada: ver docs/NOMINA-DEUDA-TECNICA.md punto (c) — BLOQUEANTE
  // para nómina real, no implementa la tabla progresiva completa del Art. 383 ET.
  `INSERT INTO parametros_nomina_anuales (
     ano, salario_minimo_cop, auxilio_transporte_cop, tope_auxilio_transporte_smlv,
     salud_empleado_pct, salud_empleador_pct, pension_empleado_pct, pension_empleador_pct,
     arl_pct_default, sena_pct, icbf_pct, caja_compensacion_pct,
     cesantias_pct, intereses_cesantias_pct, prima_pct, vacaciones_pct,
     retencion_base_uvt, retencion_pct_simplificada, fuente_normativa, creado_por
   )
   VALUES (
     2026, 1750905, 249095, 2.00,
     4.00, 8.50, 4.00, 12.00,
     0.5220, 2.00, 3.00, 4.00,
     8.33, 12.00, 8.33, 4.17,
     95.00, 19.00,
     'Decretos 1469 y 1470 de diciembre de 2025 (Min. Trabajo) — SMLV y auxilio de transporte 2026. Porcentajes: Art. 204/244 Ley 100 de 1993, Ley 21 de 1982.',
     'seed'
   )
   ON CONFLICT (ano) DO NOTHING`,
  // Corrección one-shot: BDs que ya corrieron el seed con el valor ESTIMADO anterior
  // (1.509.000 / 212.000) quedan con la cifra vieja porque la tabla es inmutable por diseño
  // (ON CONFLICT DO NOTHING). Este UPDATE puntual las corrige una sola vez — solo toca la fila
  // si todavía tiene exactamente el valor estimado, nunca pisa una corrección manual posterior.
  `UPDATE parametros_nomina_anuales
   SET salario_minimo_cop = 1750905,
       auxilio_transporte_cop = 249095,
       fuente_normativa = 'Decretos 1469 y 1470 de diciembre de 2025 (Min. Trabajo) — SMLV y auxilio de transporte 2026. Porcentajes: Art. 204/244 Ley 100 de 1993, Ley 21 de 1982.'
   WHERE ano = 2026 AND salario_minimo_cop = 1509000 AND auxilio_transporte_cop = 212000`,
  // Config global del módulo de nómina — banner de advertencia mientras la deuda técnica
  // (docs/NOMINA-DEUDA-TECNICA.md) siga abierta. Fila única, id fijo 'global'.
  `CREATE TABLE IF NOT EXISTS nomina_config_global (
    id varchar(20) PRIMARY KEY DEFAULT 'global',
    banner_activo boolean NOT NULL DEFAULT true,
    banner_mensaje text NOT NULL DEFAULT 'MÓDULO EN CONFIGURACIÓN — No emitir nómina real hasta que se validen parámetros tributarios',
    actualizado_por varchar(200),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `INSERT INTO nomina_config_global (id, banner_activo) VALUES ('global', true) ON CONFLICT (id) DO NOTHING`,

  // ── Fundadores V1 ──────────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS sales_accounts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid REFERENCES tenants(id), tipo varchar(30) NOT NULL DEFAULT 'prospect',
    nombre_comercial varchar(200) NOT NULL, razon_social varchar(200), nit varchar(20), dv varchar(2), ciudad varchar(100), departamento varchar(100), direccion varchar(300), sitio_web varchar(200), industria varchar(100), numero_empleados integer, numero_sedes integer, tamano varchar(30), fuente_lead varchar(50), owner_id uuid REFERENCES users(id),
    current_acv numeric(14,2) NOT NULL DEFAULT 0, potential_acv numeric(14,2) NOT NULL DEFAULT 0, expansion_acv numeric(14,2) NOT NULL DEFAULT 0, notas text, tags jsonb NOT NULL DEFAULT '[]'::jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS sales_contacts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), account_id uuid NOT NULL REFERENCES sales_accounts(id) ON DELETE CASCADE, nombres varchar(150) NOT NULL, apellidos varchar(150), cargo varchar(100), telefono varchar(30), whatsapp varchar(30), email varchar(200), es_principal boolean NOT NULL DEFAULT false, es_decisor boolean NOT NULL DEFAULT false, es_influenciador boolean NOT NULL DEFAULT false, canal_preferido varchar(30), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS sales_opportunities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), account_id uuid NOT NULL REFERENCES sales_accounts(id), contact_id uuid REFERENCES sales_contacts(id), owner_id uuid REFERENCES users(id), nombre varchar(200) NOT NULL, etapa varchar(30) NOT NULL DEFAULT 'new_lead', fuente varchar(50), expected_acv numeric(14,2) NOT NULL DEFAULT 0, potential_acv numeric(14,2) NOT NULL DEFAULT 0, probability integer NOT NULL DEFAULT 10, forecast_category varchar(20) NOT NULL DEFAULT 'pipeline', expected_close_date date, competitor varchar(200), loss_reason varchar(100), notes text, discovery jsonb NOT NULL DEFAULT '{}'::jsonb, next_activity_at timestamptz, won_at timestamptz, lost_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS sales_activities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), opportunity_id uuid REFERENCES sales_opportunities(id) ON DELETE CASCADE, account_id uuid REFERENCES sales_accounts(id) ON DELETE CASCADE, contact_id uuid REFERENCES sales_contacts(id), owner_id uuid REFERENCES users(id), tipo varchar(30) NOT NULL, estado varchar(20) NOT NULL DEFAULT 'pending', scheduled_at timestamptz NOT NULL, completed_at timestamptz, notas text, resultado text, created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS sales_timeline_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), account_id uuid NOT NULL REFERENCES sales_accounts(id) ON DELETE CASCADE, opportunity_id uuid REFERENCES sales_opportunities(id) ON DELETE CASCADE, actor_id uuid REFERENCES users(id), tipo varchar(80) NOT NULL, payload jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sales_accounts_owner ON sales_accounts(owner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sales_opportunities_stage ON sales_opportunities(etapa, expected_close_date)`,
  // Cotizaciones comerciales internas (Fundadores).
  `CREATE TABLE IF NOT EXISTS sales_quotes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), quote_number varchar(40) NOT NULL UNIQUE,
    account_id uuid NOT NULL REFERENCES sales_accounts(id), contact_id uuid REFERENCES sales_contacts(id), opportunity_id uuid REFERENCES sales_opportunities(id), seller_id uuid REFERENCES users(id),
    currency varchar(3) NOT NULL DEFAULT 'COP', subtotal numeric(14,2) NOT NULL DEFAULT 0, discount_total numeric(14,2) NOT NULL DEFAULT 0, tax_total numeric(14,2) NOT NULL DEFAULT 0, total numeric(14,2) NOT NULL DEFAULT 0, acv numeric(14,2) NOT NULL DEFAULT 0,
    valid_until date, status varchar(30) NOT NULL DEFAULT 'draft', terms text, notes text, public_token varchar(96) NOT NULL UNIQUE, version integer NOT NULL DEFAULT 1,
    sent_at timestamptz, viewed_at timestamptz, view_count integer NOT NULL DEFAULT 0, accepted_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS sales_quote_line_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), quote_id uuid NOT NULL REFERENCES sales_quotes(id) ON DELETE CASCADE, plan_id uuid,
    kind varchar(30) NOT NULL DEFAULT 'plan', description varchar(300) NOT NULL, quantity integer NOT NULL DEFAULT 1, unit_price numeric(14,2) NOT NULL, discount_pct numeric(5,2) NOT NULL DEFAULT 0, line_total numeric(14,2) NOT NULL, billing_period varchar(30) NOT NULL DEFAULT 'annual', created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sales_quotes_account ON sales_quotes(account_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_sales_quotes_opportunity ON sales_quotes(opportunity_id, created_at DESC)`,
  `ALTER TABLE sales_quotes ADD COLUMN IF NOT EXISTS payment_option varchar(20) NOT NULL DEFAULT 'full'`,
  `ALTER TABLE sales_quotes ADD COLUMN IF NOT EXISTS installments integer NOT NULL DEFAULT 1`,
  `CREATE INDEX IF NOT EXISTS idx_sales_activities_owner_due ON sales_activities(owner_id, estado, scheduled_at)`,
  `CREATE INDEX IF NOT EXISTS idx_sales_timeline_account ON sales_timeline_events(account_id, created_at DESC)`,
  `ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS fuente_adquisicion varchar(50)`,
  // Nómina Plemsi: alistamiento por empresa, separado de credenciales de facturación.
  `ALTER TABLE empleados ADD COLUMN IF NOT EXISTS municipio_dian_id integer`,
  `ALTER TABLE empleados ADD COLUMN IF NOT EXISTS direccion varchar(300)`,
  `ALTER TABLE empleados ADD COLUMN IF NOT EXISTS tipo_trabajador_plemsi_id integer`,
  `ALTER TABLE empleados ADD COLUMN IF NOT EXISTS subtipo_trabajador_plemsi_id integer`,
  `ALTER TABLE empleados ADD COLUMN IF NOT EXISTS tipo_contrato_plemsi_id integer`,
  `ALTER TABLE empleados ADD COLUMN IF NOT EXISTS salario_integral boolean NOT NULL DEFAULT false`,
  `ALTER TABLE empleados ADD COLUMN IF NOT EXISTS pension_alto_riesgo boolean NOT NULL DEFAULT false`,
  `CREATE TABLE IF NOT EXISTS nomina_plemsi_config (
    tenant_id uuid PRIMARY KEY REFERENCES tenants(id),
    api_key_encrypted text,
    ambiente varchar(20) NOT NULL DEFAULT 'pruebas',
    habilitado boolean NOT NULL DEFAULT false,
    resolucion_individual varchar(100),
    prefijo_individual varchar(30),
    siguiente_numero_individual integer NOT NULL DEFAULT 1,
    resolucion_ajuste varchar(100),
    prefijo_ajuste varchar(30),
    siguiente_numero_ajuste integer NOT NULL DEFAULT 1,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_documento_nomina_detalle ON documentos_soporte_nomina(nomina_detalle_id)`,
  // Fidelización POS: se agregan como columnas para conservar clientes y
  // ventas existentes sin migraciones destructivas.
  `ALTER TABLE clientes ADD COLUMN IF NOT EXISTS puntos_fidelidad integer NOT NULL DEFAULT 0`,
  `ALTER TABLE ventas_pos ADD COLUMN IF NOT EXISTS puntos_fidelidad_otorgados integer NOT NULL DEFAULT 0`,
  // SEC-003: versioned authorization, additive upgrade. Legacy sessions require login.
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_version integer NOT NULL DEFAULT 0`,
  `ALTER TABLE user_accesos ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true`,
  `ALTER TABLE user_accesos ADD COLUMN IF NOT EXISTS auth_version integer NOT NULL DEFAULT 0`,
  `ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS auth_user_version integer NOT NULL DEFAULT -1`,
  `ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS auth_membership_id uuid`,
  `ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS auth_membership_version integer NOT NULL DEFAULT -1`,
  // Database triggers cover every existing mutation path (including POS password reset).
  // Do not permit application updates to reset the version or resurrect an old session.
  `CREATE OR REPLACE FUNCTION sec003_user_auth_version() RETURNS trigger LANGUAGE plpgsql AS $$
   BEGIN
     NEW.auth_version := OLD.auth_version;
     IF (NEW.password_hash, NEW.activo, NEW.tenant_id, NEW.role, NEW.permisos_contables, NEW.permisos_dian)
        IS DISTINCT FROM (OLD.password_hash, OLD.activo, OLD.tenant_id, OLD.role, OLD.permisos_contables, OLD.permisos_dian)
     THEN NEW.auth_version := OLD.auth_version + 1; END IF;
     RETURN NEW;
   END $$`,
  `CREATE OR REPLACE FUNCTION sec003_membership_auth_version() RETURNS trigger LANGUAGE plpgsql AS $$
   BEGIN
     NEW.auth_version := OLD.auth_version;
     IF (NEW.activo, NEW.user_id, NEW.tenant_id, NEW.role, NEW.permisos_contables, NEW.permisos_dian)
        IS DISTINCT FROM (OLD.activo, OLD.user_id, OLD.tenant_id, OLD.role, OLD.permisos_contables, OLD.permisos_dian)
     THEN NEW.auth_version := OLD.auth_version + 1; END IF;
     RETURN NEW;
   END $$`,
  `DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='sec003_user_auth_version' AND tgrelid='users'::regclass) THEN
      CREATE TRIGGER sec003_user_auth_version BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION sec003_user_auth_version();
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='sec003_membership_auth_version' AND tgrelid='user_accesos'::regclass) THEN
      CREATE TRIGGER sec003_membership_auth_version BEFORE UPDATE ON user_accesos FOR EACH ROW EXECUTE FUNCTION sec003_membership_auth_version();
    END IF;
  END $$`,

];

let releaseLock:(()=>Promise<void>)|undefined;
try{
releaseLock=await acquireMigrationLock(url,migrationWait(process.env));
for (const [index,migration] of migrations.entries()) {
  try {
    await sql.unsafe(migration);
    console.log(JSON.stringify({event:"migration_statement_completed",index:index+1}));
  } catch (e) {
    console.error("✗ MIGRACIÓN FALLIDA — abortando deploy");
    console.error("MIGRATION_STATEMENT_FAILED");

    throw Error("MIGRATION_FAILED");
  }
}

// SEC-004: atomic relational ownership checks; never repairs historical rows.
try { await installTenantIntegrity(sql); }
catch (err) {
  console.error("SEC004 integrity migration failed; no business data was repaired or deleted.");


  throw Error("MIGRATION_FAILED");
}

try { await installBoldPaymentIntegrity(sql); }
catch (err) {
  console.error("PAY002 migration failed; existing payments preserved.");

   throw Error("MIGRATION_FAILED");
}

try { await installSubscriptionLifecycle(sql); }
catch(err){console.error("SUB001 additive migration failed; business data preserved.");throw Error("MIGRATION_FAILED");}
try { await installFinancialIntegrity(sql); }
catch(err){console.error("FIN001 additive migration failed; business data preserved.");throw Error("MIGRATION_FAILED");}


try {await installCommercialCatalog(sql);}catch(err){console.error("COM002 additive migration failed");throw Error("MIGRATION_FAILED");}

try {await installAccountingCompletion(sql);}catch(err){console.error("FIN002 additive migration failed");throw Error("MIGRATION_FAILED");}

try {await installFiscalIntegrity(sql);}catch(err){console.error('FE001 additive migration failed');throw Error("MIGRATION_FAILED");}

// ── Verificación de drift entre schema Drizzle y BD real ─────────────────────
// Si falta cualquier tabla o columna definida en el schema → el deploy aborta.
// Cierra el hueco donde el schema se actualizó pero migrate.ts no (bug 2026-07-06).

const tables = (Object.values(schema) as unknown[]).filter((v): v is PgTable => is(v, PgTable));

const expected = new Map<string, Set<string>>();
for (const table of tables) {
  const config = getTableConfig(table);
  expected.set(config.name, new Set(config.columns.map((c) => c.name)));
}
try {await installAIIntegrity(sql);}catch(error){console.error('AI001 migration failed; no activation performed.');throw error;}


await installAIAssistant(sql);
await installFinancialIntelligence(sql);
await installPayrollIntegrity(sql);

const rows = await sql<{ table_name: string; column_name: string }[]>`
  SELECT c.table_name, c.column_name
  FROM information_schema.columns c
  JOIN information_schema.tables t
    ON t.table_name = c.table_name AND t.table_schema = c.table_schema
  WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
`;

const actual = new Map<string, Set<string>>();
for (const { table_name, column_name } of rows) {
  if (!actual.has(table_name)) actual.set(table_name, new Set());
  actual.get(table_name)!.add(column_name);
}

const drift: string[] = [];
for (const [tableName, expectedCols] of expected) {
  const actualCols = actual.get(tableName);
  if (!actualCols) {
    drift.push(`TABLA FALTANTE en BD: "${tableName}"`);
    continue;
  }
  for (const col of expectedCols) {
    if (!actualCols.has(col)) {
      drift.push(`COLUMNA FALTANTE en BD: "${tableName}.${col}"`);
    }
  }
}

if (drift.length > 0) {
  console.error("\n❌ DRIFT DE SCHEMA DETECTADO — abortando deploy:");
  for (const d of drift) {
    console.error("  •", d);
  }
  console.error("\nSolución: agrega el ALTER TABLE o CREATE TABLE correspondiente a migrate.ts");

  throw Error("MIGRATION_FAILED");
}

await installOperationalResilience(sql);
console.log("✓ Schema Drizzle coincide con la BD — sin drift");

console.log("Migración completada.");


}catch(error){console.error(JSON.stringify({event:"migration_failed",code:error instanceof Error&&["MIGRATION_COORDINATOR_BUSY","DIRECT_MIGRATION_CONNECTION_REQUIRED"].includes(error.message)?error.message:"MIGRATION_FAILED"}));process.exitCode=1;}finally{try{await sql.end({timeout:5});}finally{await releaseLock?.();}}
