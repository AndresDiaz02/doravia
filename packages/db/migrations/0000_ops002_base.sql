CREATE TABLE "activos_fijos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"codigo" varchar(30),
	"descripcion" varchar(300) NOT NULL,
	"categoria" varchar(100),
	"valor_adquisicion" numeric(14, 2) NOT NULL,
	"valor_residual" numeric(14, 2) DEFAULT '0' NOT NULL,
	"depreciacion_acumulada" numeric(14, 2) DEFAULT '0' NOT NULL,
	"valor_neto" numeric(14, 2) NOT NULL,
	"vida_util_meses" integer NOT NULL,
	"metodo" varchar(20) DEFAULT 'lineal' NOT NULL,
	"fecha_adquisicion" date NOT NULL,
	"fecha_inicio_depreciacion" date NOT NULL,
	"cuenta_activo" varchar(20),
	"cuenta_depreciacion" varchar(20),
	"cuenta_gasto" varchar(20),
	"estado" varchar(20) DEFAULT 'activo' NOT NULL,
	"observaciones" text,
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "depreciaciones_activo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"integrity_version" integer DEFAULT 1 NOT NULL,
	"activo_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ano" integer NOT NULL,
	"mes" integer NOT NULL,
	"valor" numeric(14, 2) NOT NULL,
	"valor_neto_al_final" numeric(14, 2) NOT NULL,
	"asiento_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"user_id" uuid,
	"accion" varchar(100) NOT NULL,
	"entidad_tipo" varchar(50),
	"entidad_id" uuid,
	"detalle" jsonb,
	"ip" varchar(45),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bodegas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nombre" varchar(200) NOT NULL,
	"descripcion" varchar(500),
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bold_payment_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_id" uuid NOT NULL,
	"kind" varchar(50) NOT NULL,
	"provider_state" varchar(30) NOT NULL,
	"application_state" varchar(30) NOT NULL,
	"attempt" integer DEFAULT 0 NOT NULL,
	"code" varchar(120),
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bold_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"reference_id" varchar(100) NOT NULL,
	"transaction_id" varchar(100),
	"plan_id" varchar(50),
	"ciclo_pago" varchar(20) DEFAULT 'anual' NOT NULL,
	"monto" numeric(14, 2) NOT NULL,
	"moneda" varchar(10) DEFAULT 'COP' NOT NULL,
	"metodo_pago" varchar(30),
	"estado" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"descripcion" varchar(200),
	"callback_url" varchar(500),
	"bold_response" jsonb,
	"registro_email" varchar(200),
	"registro_secret_hash" varchar(64),
	"registro_secret_expires_at" timestamp with time zone,
	"registro_secret_used_at" timestamp with time zone,
	"application_state" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"purchase_snapshot" jsonb,
	"provider_confirmation" jsonb,
	"confirmed_at" timestamp with time zone,
	"applied_at" timestamp with time zone,
	"applied_result" jsonb,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"check_attempts" integer DEFAULT 0 NOT NULL,
	"last_error_code" varchar(120),
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_checked_at" timestamp with time zone,
	"lease_token" uuid,
	"lease_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bold_payments_reference_id_unique" UNIQUE("reference_id")
);
--> statement-breakpoint
CREATE TABLE "centros_costos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"codigo" varchar(20) NOT NULL,
	"nombre" varchar(100) NOT NULL,
	"descripcion" varchar(300),
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clientes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"tipo_persona" varchar(20) NOT NULL,
	"tipo_documento" varchar(10) NOT NULL,
	"numero_documento" varchar(20) NOT NULL,
	"digito_verificacion" varchar(1),
	"nombre" varchar(300) NOT NULL,
	"correo" varchar(200),
	"telefono" varchar(20),
	"direccion" varchar(300),
	"municipio" varchar(100),
	"departamento" varchar(100),
	"puntos_fidelidad" integer DEFAULT 0 NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "comisiones_contador" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contador_user_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"bold_payment_id" uuid,
	"tipo" varchar(20) NOT NULL,
	"ano_renovacion" smallint DEFAULT 1 NOT NULL,
	"porcentaje" numeric(5, 2) NOT NULL,
	"base_cop" integer NOT NULL,
	"valor_cop" integer NOT NULL,
	"pagada" boolean DEFAULT false NOT NULL,
	"fecha_pago" timestamp with time zone,
	"notas" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conciliaciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"cuenta_bancaria_id" uuid NOT NULL,
	"fecha_desde" date NOT NULL,
	"fecha_hasta" date NOT NULL,
	"saldo_inicial_banco" numeric(14, 2) DEFAULT '0' NOT NULL,
	"saldo_final_banco" numeric(14, 2) DEFAULT '0' NOT NULL,
	"estado" varchar(20) DEFAULT 'en_proceso' NOT NULL,
	"cerrada_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cuentas_bancarias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nombre" varchar(200) NOT NULL,
	"banco" varchar(100) NOT NULL,
	"numero_cuenta" varchar(50),
	"cuenta_contable_id" uuid,
	"activa" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "movimientos_banco" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conciliacion_id" uuid NOT NULL,
	"fecha" date NOT NULL,
	"descripcion" text NOT NULL,
	"monto" numeric(14, 2) NOT NULL,
	"referencia" varchar(100),
	"estado" varchar(20) DEFAULT 'pendiente' NOT NULL,
	"linea_asiento_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consumo_dian_mensual" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ano" integer NOT NULL,
	"mes" integer NOT NULL,
	"cantidad" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "asientos_contables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"integrity_version" integer DEFAULT 1 NOT NULL,
	"source_type" varchar(40),
	"reverses_id" uuid,
	"numero" varchar(30) NOT NULL,
	"fecha" date NOT NULL,
	"descripcion" varchar(300) NOT NULL,
	"origen" varchar(20) NOT NULL,
	"referencia_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cuentas_contables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"codigo" varchar(20) NOT NULL,
	"nombre" varchar(200) NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"naturaleza" varchar(10) NOT NULL,
	"nivel" smallint NOT NULL,
	"padre_id" uuid,
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lineas_asiento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"asiento_id" uuid NOT NULL,
	"cuenta_id" uuid NOT NULL,
	"descripcion" varchar(200),
	"debito" numeric(14, 2) DEFAULT '0' NOT NULL,
	"credito" numeric(14, 2) DEFAULT '0' NOT NULL,
	"centro_costo_id" uuid,
	"movimiento_banco_id" uuid
);
--> statement-breakpoint
CREATE TABLE "periodos_contables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nombre" varchar(100) NOT NULL,
	"tipo" varchar(10) DEFAULT 'mensual' NOT NULL,
	"fecha_inicio" date NOT NULL,
	"fecha_fin" date NOT NULL,
	"estado" varchar(20) DEFAULT 'abierto' NOT NULL,
	"cerrado_at" timestamp with time zone,
	"cerrado_por_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contador_registrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nombre" varchar(200) NOT NULL,
	"email" varchar(200) NOT NULL,
	"celular" varchar(20),
	"firma_contable" varchar(200),
	"password_hash" varchar(200) NOT NULL,
	"token_confirmacion" varchar(100) NOT NULL,
	"confirmado" boolean DEFAULT false NOT NULL,
	"user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmado_at" timestamp with time zone,
	CONSTRAINT "contador_registrations_email_unique" UNIQUE("email"),
	CONSTRAINT "contador_registrations_token_confirmacion_unique" UNIQUE("token_confirmacion")
);
--> statement-breakpoint
CREATE TABLE "cotizaciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"cliente_id" uuid NOT NULL,
	"numero" varchar(30) NOT NULL,
	"estado" varchar(20) DEFAULT 'borrador' NOT NULL,
	"fecha_emision" timestamp with time zone NOT NULL,
	"fecha_vencimiento" timestamp with time zone,
	"subtotal" numeric(14, 2) NOT NULL,
	"descuento_total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"iva_total" numeric(14, 2) NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"factura_id" uuid,
	"consecutivo" integer NOT NULL,
	"observaciones" text,
	"descripcion_plan" text,
	"condiciones_pago" varchar(150),
	"metodo_pago" varchar(30),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "items_cotizacion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cotizacion_id" uuid NOT NULL,
	"producto_id" uuid,
	"descripcion" varchar(500) NOT NULL,
	"cantidad" numeric(10, 4) NOT NULL,
	"precio_unitario" numeric(14, 4) NOT NULL,
	"descuento_pct" numeric(5, 2) DEFAULT '0' NOT NULL,
	"iva_pct" numeric(5, 2) DEFAULT '19' NOT NULL,
	"subtotal" numeric(14, 2) NOT NULL,
	"iva_valor" numeric(14, 2) NOT NULL,
	"total" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documentos_soporte" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"numero" varchar(30) NOT NULL,
	"consecutivo" integer NOT NULL,
	"nombre_vendedor" varchar(200) NOT NULL,
	"tipo_documento_vendedor" varchar(20) DEFAULT 'CC' NOT NULL,
	"nit_vendedor" varchar(30) NOT NULL,
	"descripcion" varchar(500) NOT NULL,
	"subtotal" numeric(14, 2) NOT NULL,
	"iva_asumido" numeric(14, 2) DEFAULT '0' NOT NULL,
	"retencion_fuente" numeric(14, 2) DEFAULT '0' NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"fecha" date NOT NULL,
	"asiento_id" uuid,
	"observaciones" text,
	"anulado" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "items_documento_soporte" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"documento_id" uuid NOT NULL,
	"descripcion" varchar(300) NOT NULL,
	"cantidad" numeric(10, 4) NOT NULL,
	"valor_unitario" numeric(14, 4) NOT NULL,
	"total" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "componentes_producto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"producto_id" uuid NOT NULL,
	"componente_id" uuid NOT NULL,
	"cantidad" numeric(10, 4) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "facturas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"cliente_id" uuid NOT NULL,
	"resolucion_id" uuid NOT NULL,
	"bodega_id" uuid,
	"prefijo" varchar(10) NOT NULL,
	"consecutivo" integer NOT NULL,
	"numero" varchar(30) NOT NULL,
	"estado" varchar(20) DEFAULT 'borrador' NOT NULL,
	"cufe" varchar(256),
	"qr_code" text,
	"xml_firmado" text,
	"plemsi_id" varchar(100),
	"estado_dian" varchar(30) DEFAULT 'no_aplica',
	"error_dian" text,
	"fecha_emision" timestamp with time zone NOT NULL,
	"fecha_vencimiento" timestamp with time zone,
	"subtotal" numeric(14, 2) NOT NULL,
	"descuento_total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"iva_total" numeric(14, 2) NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"total_retenciones" numeric(14, 2) DEFAULT '0' NOT NULL,
	"neto_a_pagar" numeric(14, 2) DEFAULT '0' NOT NULL,
	"asiento_id" uuid,
	"condicion_pago" varchar(10) DEFAULT 'contado' NOT NULL,
	"forma_pago" varchar(30) DEFAULT 'efectivo' NOT NULL,
	"observaciones" text,
	"pagada_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "facturas_cufe_unique" UNIQUE("cufe")
);
--> statement-breakpoint
CREATE TABLE "items_factura" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"factura_id" uuid NOT NULL,
	"producto_id" uuid,
	"descripcion" varchar(500) NOT NULL,
	"cantidad" numeric(10, 4) NOT NULL,
	"precio_unitario" numeric(14, 4) NOT NULL,
	"descuento_pct" numeric(5, 2) DEFAULT '0' NOT NULL,
	"iva_pct" numeric(5, 2) DEFAULT '19' NOT NULL,
	"impoconsumo_pct" numeric(5, 2) DEFAULT '0' NOT NULL,
	"unidad_medida" varchar(10) DEFAULT 'UN' NOT NULL,
	"subtotal" numeric(14, 2) NOT NULL,
	"iva_valor" numeric(14, 2) NOT NULL,
	"impoconsumo_valor" numeric(14, 2) DEFAULT '0' NOT NULL,
	"total" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gastos_internos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"concepto" varchar(200) NOT NULL,
	"proveedor" varchar(100),
	"monto_cop" integer NOT NULL,
	"frecuencia" varchar(10) DEFAULT 'mensual' NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"notas" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gastos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"proveedor_id" uuid,
	"categoria" varchar(50) NOT NULL,
	"descripcion" varchar(500) NOT NULL,
	"monto" numeric(14, 2) NOT NULL,
	"iva" numeric(14, 2) DEFAULT '0' NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"fecha" date NOT NULL,
	"fecha_vencimiento" date,
	"estado" varchar(20) DEFAULT 'borrador' NOT NULL,
	"pagado_at" timestamp with time zone,
	"observaciones" text,
	"centro_costo_id" uuid,
	"asiento_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "proveedores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nombre" varchar(200) NOT NULL,
	"tipo_documento" varchar(20) DEFAULT 'NIT' NOT NULL,
	"nit" varchar(30),
	"correo" varchar(200),
	"telefono" varchar(30),
	"direccion" varchar(300),
	"ciudad" varchar(100),
	"persona_contacto" varchar(200),
	"terminos_pago" integer DEFAULT 0 NOT NULL,
	"observaciones" text,
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "uso_ia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"status" varchar(20) DEFAULT 'completed' NOT NULL,
	"tipo" varchar(50) DEFAULT 'analizar_documento' NOT NULL,
	"tokens_entrada" integer,
	"tokens_salida" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"operacion" varchar(80) NOT NULL,
	"clave" varchar(200) NOT NULL,
	"request_hash" varchar(64),
	"lease_token" varchar(64),
	"lease_expires_at" timestamp with time zone,
	"referencia_id" uuid,
	"estado" varchar(20) DEFAULT 'procesando' NOT NULL,
	"respuesta" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(80) NOT NULL,
	"nombre" varchar(50) NOT NULL,
	"product" varchar(20) DEFAULT 'erp' NOT NULL,
	"max_usuarios" smallint,
	"max_bodegas" smallint,
	"max_facturas_mes" integer,
	"max_facturas_ano" integer,
	"max_ia_docs_mes" integer,
	"max_empleados" smallint,
	"document_limit" integer,
	"accounting_level" smallint NOT NULL,
	"features" jsonb NOT NULL,
	"precio_anual_cop" integer NOT NULL,
	"precio_mensual_cop" integer,
	"precio_3cuotas_total_cop" integer,
	"num_cuotas" smallint,
	"precio_regular_anual_cop" integer,
	"precio_regular_mensual_cop" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plans_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nombre" varchar(200) NOT NULL,
	"nit" varchar(20) NOT NULL,
	"plan_id" uuid NOT NULL,
	"plan_starts_at" timestamp with time zone NOT NULL,
	"plan_ends_at" timestamp with time zone NOT NULL,
	"subscription_model_version" integer DEFAULT 1 NOT NULL,
	"account_status" varchar(20) DEFAULT 'active' NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"direccion" varchar(300),
	"ciudad" varchar(100),
	"telefono" varchar(30),
	"correo" varchar(200),
	"sitio_web" varchar(200),
	"regimen" varchar(50) DEFAULT 'comun',
	"representante_legal" varchar(200),
	"actividad_economica" varchar(10),
	"logo_base64" text,
	"pie_factura" varchar(500),
	"addons" jsonb DEFAULT '{}'::jsonb,
	"onboarding_completado" boolean DEFAULT false NOT NULL,
	"fuente_adquisicion" varchar(50),
	"cac_cop" integer,
	"ultimo_pago_confirmado_at" timestamp with time zone,
	"facturacion_electronica" boolean DEFAULT false NOT NULL,
	"pos_config" jsonb DEFAULT '{}'::jsonb,
	"plemsi_empresa_id" varchar(100),
	"plemsi_api_key_encrypted" text,
	"plemsi_ambiente" varchar(20) DEFAULT 'pruebas',
	"plemsi_habilitado" boolean DEFAULT false NOT NULL,
	"dian_proveedor_anterior" varchar(50),
	"facturas_mes_actual" integer DEFAULT 0 NOT NULL,
	"trial_ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenants_nit_unique" UNIQUE("nit")
);
--> statement-breakpoint
CREATE TABLE "user_accesos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"role" varchar(50) DEFAULT 'contador' NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"auth_version" integer DEFAULT 0 NOT NULL,
	"invitado_por" uuid,
	"permisos_contables" boolean DEFAULT false NOT NULL,
	"permisos_dian" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"email" varchar(200) NOT NULL,
	"nombre" varchar(200) NOT NULL,
	"role" varchar(50) DEFAULT 'operario' NOT NULL,
	"auth_version" integer DEFAULT 0 NOT NULL,
	"password_hash" varchar(255) NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"permisos_contables" boolean DEFAULT false NOT NULL,
	"permisos_dian" boolean DEFAULT false NOT NULL,
	"dark_mode" boolean DEFAULT false NOT NULL,
	"usuario_pos" varchar(50),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "productos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"codigo" varchar(50) NOT NULL,
	"nombre" varchar(300) NOT NULL,
	"descripcion" varchar(500),
	"categoria" varchar(100),
	"imagen_url" varchar(500),
	"tipo" varchar(20) DEFAULT 'producto' NOT NULL,
	"unidad" varchar(30) DEFAULT 'und',
	"precio_base" numeric(14, 2) NOT NULL,
	"costo_adquisicion" numeric(18, 6),
	"precio_venta" numeric(14, 2),
	"iva_pct" numeric(5, 2) DEFAULT '19' NOT NULL,
	"impoconsumo_pct" numeric(5, 2) DEFAULT '0' NOT NULL,
	"codigo_barras" varchar(50),
	"stock_actual" numeric(12, 4) DEFAULT '0',
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resoluciones_dian" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"numero_resolucion" varchar(50) NOT NULL,
	"fecha_resolucion" date NOT NULL,
	"prefijo" varchar(10) NOT NULL,
	"consecutivo_desde" integer NOT NULL,
	"consecutivo_hasta" integer NOT NULL,
	"consecutivo_actual" integer NOT NULL,
	"consecutivo_inicial" integer DEFAULT 1 NOT NULL,
	"fecha_desde" date NOT NULL,
	"fecha_hasta" date NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"clave_tecnica" text,
	"plemsi_id" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"token_hash" varchar(64),
	"auth_user_version" integer DEFAULT -1 NOT NULL,
	"auth_membership_id" uuid,
	"auth_membership_version" integer DEFAULT -1 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refresh_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "movimientos_inventario" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"bodega_id" uuid NOT NULL,
	"producto_id" uuid NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"cantidad" numeric(10, 4) NOT NULL,
	"costo_unitario" numeric(14, 4),
	"referencia_tipo" varchar(20),
	"referencia_id" uuid,
	"observaciones" varchar(300),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plantillas_factura" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nombre" varchar(200) NOT NULL,
	"cliente_id" uuid NOT NULL,
	"frecuencia" varchar(20) NOT NULL,
	"dias_vencimiento" integer DEFAULT 30 NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"proxima_ejecucion" date NOT NULL,
	"ultima_ejecucion" date,
	"items" jsonb NOT NULL,
	"observaciones" varchar(500),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "retenciones_config" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nombre" varchar(100) NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"porcentaje" numeric(6, 4) NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "retenciones_factura" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"factura_id" uuid NOT NULL,
	"config_id" uuid,
	"nombre" varchar(100) NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"porcentaje" numeric(6, 4) NOT NULL,
	"base" numeric(14, 2) NOT NULL,
	"valor" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "items_nota_credito" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nota_credito_id" uuid NOT NULL,
	"descripcion" varchar(500) NOT NULL,
	"cantidad" numeric(10, 4) NOT NULL,
	"precio_unitario" numeric(14, 4) NOT NULL,
	"iva_pct" numeric(5, 2) DEFAULT '19' NOT NULL,
	"subtotal" numeric(14, 2) NOT NULL,
	"iva_valor" numeric(14, 2) NOT NULL,
	"total" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notas_credito" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"factura_id" uuid NOT NULL,
	"cliente_id" uuid NOT NULL,
	"numero" varchar(30) NOT NULL,
	"consecutivo" integer NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"motivo" text NOT NULL,
	"estado" varchar(20) DEFAULT 'borrador' NOT NULL,
	"subtotal" numeric(14, 2) NOT NULL,
	"iva_total" numeric(14, 2) NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"cufe_nota" varchar(256),
	"cude" varchar(256),
	"plemsi_id" varchar(100),
	"estado_dian" varchar(30) DEFAULT 'no_aplica',
	"error_dian" text,
	"asiento_id" uuid,
	"fecha_emision" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "items_nota_debito" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nota_debito_id" uuid NOT NULL,
	"descripcion" varchar(500) NOT NULL,
	"cantidad" numeric(10, 4) NOT NULL,
	"precio_unitario" numeric(14, 4) NOT NULL,
	"iva_pct" numeric(5, 2) DEFAULT '19' NOT NULL,
	"subtotal" numeric(14, 2) NOT NULL,
	"iva_valor" numeric(14, 2) NOT NULL,
	"total" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notas_debito" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"factura_id" uuid NOT NULL,
	"cliente_id" uuid NOT NULL,
	"numero" varchar(30) NOT NULL,
	"consecutivo" integer NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"motivo" text NOT NULL,
	"estado" varchar(20) DEFAULT 'aceptada' NOT NULL,
	"subtotal" numeric(14, 2) NOT NULL,
	"iva_total" numeric(14, 2) NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"cude" varchar(256),
	"plemsi_id" varchar(100),
	"estado_dian" varchar(30) DEFAULT 'no_aplica',
	"error_dian" text,
	"asiento_id" uuid,
	"fecha_emision" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "abonos_fiado" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fiado_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"monto" numeric(14, 2) NOT NULL,
	"metodo_pago" varchar(20) DEFAULT 'efectivo' NOT NULL,
	"notas" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bloqueos_profesional" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profesional_id" uuid NOT NULL,
	"fecha" varchar(10) NOT NULL,
	"hora_inicio" varchar(5),
	"hora_fin" varchar(5),
	"motivo" varchar(200),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cajas_pos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nombre" varchar(100) NOT NULL,
	"descripcion" varchar(200),
	"activo" boolean DEFAULT true NOT NULL,
	"config" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "citas_pos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"caja_id" uuid,
	"cliente_id" uuid,
	"cliente_nombre" varchar(200) NOT NULL,
	"cliente_telefono" varchar(30),
	"sujeto_id" uuid,
	"fecha_hora" timestamp with time zone NOT NULL,
	"servicio" varchar(200) NOT NULL,
	"profesional" varchar(200),
	"profesional_id" uuid,
	"duracion_min" integer DEFAULT 30,
	"notas" text,
	"estado" varchar(20) DEFAULT 'agendada' NOT NULL,
	"llegada_at" timestamp with time zone,
	"listo_at" timestamp with time zone,
	"recordatorio_enviado_at" timestamp with time zone,
	"venta_pos_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "devoluciones_pos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"venta_id" uuid NOT NULL,
	"turno_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"monto_devuelto" numeric(14, 2) NOT NULL,
	"metodo_devolucion" varchar(20) DEFAULT 'efectivo' NOT NULL,
	"motivo" varchar(200),
	"asiento_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fiados" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"caja_id" uuid,
	"cliente_id" uuid,
	"nombre_cliente" varchar(200) NOT NULL,
	"telefono_cliente" varchar(30),
	"monto_total" numeric(14, 2) NOT NULL,
	"monto_pagado" numeric(14, 2) DEFAULT '0' NOT NULL,
	"estado" varchar(20) DEFAULT 'pendiente' NOT NULL,
	"fecha_vencimiento" text,
	"notas" text,
	"asiento_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gastos_caja_pos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"turno_id" uuid NOT NULL,
	"caja_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"monto" numeric(14, 2) NOT NULL,
	"concepto" varchar(30) DEFAULT 'otros' NOT NULL,
	"descripcion" varchar(200),
	"asiento_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "horarios_profesional" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profesional_id" uuid NOT NULL,
	"dia_semana" integer NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"hora_inicio" varchar(5) DEFAULT '08:00' NOT NULL,
	"hora_fin" varchar(5) DEFAULT '18:00' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "items_fiado" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fiado_id" uuid NOT NULL,
	"producto_id" uuid,
	"descripcion" varchar(300) NOT NULL,
	"cantidad" numeric(10, 4) NOT NULL,
	"precio_unitario" numeric(14, 4) NOT NULL,
	"total" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "items_venta_pos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"venta_id" uuid NOT NULL,
	"producto_id" uuid,
	"descripcion" varchar(300) NOT NULL,
	"cantidad" numeric(10, 4) NOT NULL,
	"precio_unitario" numeric(14, 4) NOT NULL,
	"descuento_pct" numeric(5, 2) DEFAULT '0' NOT NULL,
	"iva_pct" numeric(5, 2) DEFAULT '0' NOT NULL,
	"impoconsumo_pct" numeric(5, 2) DEFAULT '0' NOT NULL,
	"subtotal" numeric(14, 2) NOT NULL,
	"iva_valor" numeric(14, 2) DEFAULT '0' NOT NULL,
	"impoconsumo_valor" numeric(14, 2) DEFAULT '0' NOT NULL,
	"total" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pagos_venta_pos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"venta_id" uuid NOT NULL,
	"metodo_pago" varchar(20) NOT NULL,
	"monto" numeric(14, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profesionales_pos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nombre" varchar(200) NOT NULL,
	"especialidad" varchar(100),
	"telefono" varchar(30),
	"color" varchar(7) DEFAULT '#6366F1' NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sujetos_servicio" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"cliente_id" uuid,
	"nombre" varchar(200) NOT NULL,
	"tipo_notas" text,
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "turnos_pos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"caja_id" uuid NOT NULL,
	"bodega_id" uuid,
	"usuario_id" uuid NOT NULL,
	"monto_inicial" numeric(14, 2) DEFAULT '0' NOT NULL,
	"monto_final_declarado" numeric(14, 2),
	"arqueo_efectivo" jsonb,
	"total_ventas" numeric(14, 2) DEFAULT '0' NOT NULL,
	"estado" varchar(20) DEFAULT 'abierto' NOT NULL,
	"apertura_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cierre_at" timestamp with time zone,
	"notas_cierre" text
);
--> statement-breakpoint
CREATE TABLE "ventas_pos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"turno_id" uuid NOT NULL,
	"caja_id" uuid NOT NULL,
	"numero" varchar(30) NOT NULL,
	"consecutivo" integer NOT NULL,
	"cliente_id" uuid,
	"nombre_cliente" varchar(200),
	"subtotal" numeric(14, 2) NOT NULL,
	"descuento_total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"iva_total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"metodo_pago" varchar(20) DEFAULT 'efectivo' NOT NULL,
	"monto_recibido" numeric(14, 2),
	"vuelto" numeric(14, 2),
	"puntos_fidelidad_otorgados" integer DEFAULT 0 NOT NULL,
	"estado" varchar(20) DEFAULT 'completada' NOT NULL,
	"tipo_documento" varchar(30) DEFAULT 'tiquete_pos' NOT NULL,
	"estado_dian" varchar(30) DEFAULT 'pendiente_envio' NOT NULL,
	"fecha_limite_envio" timestamp with time zone,
	"enviado_en" timestamp with time zone,
	"cufe" varchar(150),
	"error_dian" text,
	"anulado_por" uuid,
	"anulado_en" timestamp with time zone,
	"anulado_motivo" text,
	"asiento_id" uuid,
	"observaciones" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "retencion_seguimiento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"etapa" varchar(30) DEFAULT 'en_riesgo' NOT NULL,
	"notas" text,
	"responsable" varchar(100),
	"proxima_accion_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "retencion_seguimiento_tenant_id_unique" UNIQUE("tenant_id")
);
--> statement-breakpoint
CREATE TABLE "leads_doravia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa" varchar(200) NOT NULL,
	"contacto" varchar(200),
	"email" varchar(200),
	"telefono" varchar(30),
	"fuente" varchar(50),
	"etapa" varchar(30) DEFAULT 'prospecto' NOT NULL,
	"valor_potencial_cop" integer,
	"notas" text,
	"responsable" varchar(100),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pending_registrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_slug" varchar(20) NOT NULL,
	"tenant_nombre" varchar(200) NOT NULL,
	"nit" varchar(20) NOT NULL,
	"usuario_nombre" varchar(100) NOT NULL,
	"email" varchar(200) NOT NULL,
	"password_hash" text NOT NULL,
	"fuente_adquisicion" varchar(50),
	"wompi_reference" varchar(120) NOT NULL,
	"completed_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pending_registrations_email_unique" UNIQUE("email"),
	CONSTRAINT "pending_registrations_wompi_reference_unique" UNIQUE("wompi_reference")
);
--> statement-breakpoint
CREATE TABLE "wompi_events" (
	"wompi_tx_id" text PRIMARY KEY NOT NULL,
	"reference" text NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"product" varchar(20) NOT NULL,
	"plan_id" uuid NOT NULL,
	"status" varchar(20) DEFAULT 'active' NOT NULL,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"billing_cycle" varchar(20) DEFAULT 'legacy_unknown' NOT NULL,
	"origin" varchar(20) DEFAULT 'legacy' NOT NULL,
	"grace_days" integer DEFAULT 0 NOT NULL,
	"suspension_reason" varchar(100),
	"recurring_amount_cop" numeric(14, 2),
	"first_paid_at" timestamp with time zone,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscription_transitions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"subscription_id" uuid NOT NULL,
	"from_state" varchar(20) NOT NULL,
	"to_state" varchar(20) NOT NULL,
	"reason" varchar(100) NOT NULL,
	"payment_id" uuid,
	"actor_id" uuid,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "password_reset_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "password_reset_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "tutorial_progress" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"slug" varchar(64) NOT NULL,
	"completado_at" timestamp with time zone,
	"saltado_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "items_remision" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"remision_id" uuid NOT NULL,
	"producto_id" uuid,
	"descripcion" varchar(300) NOT NULL,
	"cantidad" numeric(10, 4) NOT NULL,
	"precio_unitario" numeric(14, 4) DEFAULT '0' NOT NULL,
	"total" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "remisiones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"numero" varchar(30) NOT NULL,
	"consecutivo" integer NOT NULL,
	"cliente_id" uuid,
	"nombre_cliente" varchar(200),
	"direccion_entrega" varchar(300),
	"fecha" date NOT NULL,
	"fecha_entrega" date,
	"total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"estado" varchar(20) DEFAULT 'borrador' NOT NULL,
	"observaciones" text,
	"creado_por" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "retenciones_proveedor" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"proveedor_id" uuid,
	"nombre_proveedor" varchar(200) NOT NULL,
	"nit_proveedor" varchar(30),
	"tipo" varchar(20) NOT NULL,
	"nombre_concepto" varchar(100) NOT NULL,
	"porcentaje" numeric(6, 4) NOT NULL,
	"base" numeric(14, 2) NOT NULL,
	"valor" numeric(14, 2) NOT NULL,
	"fecha" date NOT NULL,
	"ano" integer NOT NULL,
	"mes" integer NOT NULL,
	"referencia_tipo" varchar(30),
	"referencia_id" uuid,
	"referencia_numero" varchar(50),
	"observaciones" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plan_features" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"feature_key" varchar(50) NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"limit_value" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_plan_feature" UNIQUE("plan_id","feature_key")
);
--> statement-breakpoint
CREATE TABLE "plan_feature_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"feature_key" varchar(50) NOT NULL,
	"old_value" boolean,
	"new_value" boolean NOT NULL,
	"changed_by" varchar(200) NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tax_parameters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parametro" varchar(80) NOT NULL,
	"descripcion" varchar(300) NOT NULL,
	"valor" numeric(18, 4) NOT NULL,
	"unidad" varchar(20) DEFAULT 'cop' NOT NULL,
	"valido_desde" date NOT NULL,
	"valido_hasta" date NOT NULL,
	"fuente_normativa" varchar(300),
	"creado_por" varchar(200),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_tax_param_inicio" UNIQUE("parametro","valido_desde"),
	CONSTRAINT "chk_tax_fechas" CHECK ("tax_parameters"."valido_hasta" >= "tax_parameters"."valido_desde")
);
--> statement-breakpoint
CREATE TABLE "notification_queue" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"template" varchar(50) NOT NULL,
	"ref_id" varchar(100) NOT NULL,
	"fecha_local" varchar(10) NOT NULL,
	"channel" varchar(20) NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"sent_at" timestamp with time zone,
	"lease_token" uuid,
	"lease_until" timestamp with time zone,
	"provider_id" varchar(100),
	"error" text,
	"retry_count" integer DEFAULT 0 NOT NULL,
	"payload" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_notif_dedup" UNIQUE("tenant_id","template","ref_id","fecha_local","channel")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"user_id" uuid,
	"type" varchar(50) NOT NULL,
	"title" varchar(200) NOT NULL,
	"body" text NOT NULL,
	"link" varchar(500),
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "configuracion_pagos_tenant" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"proveedor" varchar(30) NOT NULL,
	"credenciales_encriptadas" text NOT NULL,
	"habilitado" boolean DEFAULT true NOT NULL,
	"actualizado_por" uuid,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pagos_cotizacion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"cotizacion_id" uuid NOT NULL,
	"proveedor" varchar(30) NOT NULL,
	"referencia_externa" varchar(200) NOT NULL,
	"monto" numeric(14, 2) NOT NULL,
	"moneda" varchar(10) DEFAULT 'COP' NOT NULL,
	"estado" varchar(30) DEFAULT 'pendiente' NOT NULL,
	"url_link_pago" text NOT NULL,
	"pagado_en" timestamp with time zone,
	"expira_en" timestamp with time zone,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pagos_cotizacion_referencia_externa_unique" UNIQUE("referencia_externa")
);
--> statement-breakpoint
CREATE TABLE "contratos_empleado" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empleado_id" uuid NOT NULL,
	"fecha_inicio" date NOT NULL,
	"fecha_fin" date,
	"tipo" varchar(30) NOT NULL,
	"salario" numeric(14, 2) NOT NULL,
	"observaciones" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documentos_soporte_nomina" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nomina_detalle_id" uuid NOT NULL,
	"cude" varchar(256),
	"estado_dian" varchar(20) DEFAULT 'pendiente' NOT NULL,
	"fecha_emision" timestamp with time zone,
	"plemsi_response" jsonb,
	"error_dian" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_documento_nomina_detalle" UNIQUE("nomina_detalle_id")
);
--> statement-breakpoint
CREATE TABLE "empleados" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"cedula" varchar(30) NOT NULL,
	"nombres" varchar(150) NOT NULL,
	"apellidos" varchar(150) NOT NULL,
	"cargo" varchar(100),
	"fecha_ingreso" date NOT NULL,
	"salario_base" numeric(14, 2) NOT NULL,
	"tipo_contrato" varchar(30) NOT NULL,
	"estado" varchar(20) DEFAULT 'activo' NOT NULL,
	"fecha_retiro" date,
	"centro_costos_id" uuid,
	"datos_bancarios_encrypted" text,
	"municipio_dian_id" integer,
	"direccion" varchar(300),
	"tipo_trabajador_plemsi_id" integer,
	"subtipo_trabajador_plemsi_id" integer,
	"tipo_contrato_plemsi_id" integer,
	"salario_integral" boolean DEFAULT false NOT NULL,
	"pension_alto_riesgo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_empleado_tenant_cedula" UNIQUE("tenant_id","cedula")
);
--> statement-breakpoint
CREATE TABLE "nomina_config_global" (
	"id" varchar(20) PRIMARY KEY DEFAULT 'global' NOT NULL,
	"banner_activo" boolean DEFAULT true NOT NULL,
	"banner_mensaje" text DEFAULT 'MÓDULO EN CONFIGURACIÓN — No emitir nómina real hasta que se validen parámetros tributarios' NOT NULL,
	"actualizado_por" varchar(200),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nomina_plemsi_config" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"api_key_encrypted" text,
	"ambiente" varchar(20) DEFAULT 'pruebas' NOT NULL,
	"habilitado" boolean DEFAULT false NOT NULL,
	"resolucion_individual" varchar(100),
	"prefijo_individual" varchar(30),
	"siguiente_numero_individual" integer DEFAULT 1 NOT NULL,
	"resolucion_ajuste" varchar(100),
	"prefijo_ajuste" varchar(30),
	"siguiente_numero_ajuste" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nominas_detalle" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nomina_periodo_id" uuid NOT NULL,
	"empleado_id" uuid NOT NULL,
	"salario_base" numeric(14, 2) NOT NULL,
	"horas_extras_valor" numeric(14, 2) DEFAULT '0' NOT NULL,
	"recargos_valor" numeric(14, 2) DEFAULT '0' NOT NULL,
	"comisiones_valor" numeric(14, 2) DEFAULT '0' NOT NULL,
	"auxilio_transporte" numeric(14, 2) DEFAULT '0' NOT NULL,
	"salud_empleado" numeric(14, 2) DEFAULT '0' NOT NULL,
	"pension_empleado" numeric(14, 2) DEFAULT '0' NOT NULL,
	"retencion_fuente" numeric(14, 2) DEFAULT '0' NOT NULL,
	"otras_deducciones" numeric(14, 2) DEFAULT '0' NOT NULL,
	"deducciones_totales" numeric(14, 2) DEFAULT '0' NOT NULL,
	"aportes_parafiscales" numeric(14, 2) DEFAULT '0' NOT NULL,
	"neto_pagar" numeric(14, 2) DEFAULT '0' NOT NULL,
	"documento_soporte_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_detalle_periodo_empleado" UNIQUE("nomina_periodo_id","empleado_id")
);
--> statement-breakpoint
CREATE TABLE "nominas_periodo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ano" integer NOT NULL,
	"mes" integer NOT NULL,
	"quincena" integer,
	"quota_reserved_at" timestamp with time zone,
	"quota_reserved_count" integer DEFAULT 0 NOT NULL,
	"estado" varchar(20) DEFAULT 'borrador' NOT NULL,
	"totales_calculados" jsonb,
	"asiento_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_periodo_tenant_ciclo" UNIQUE("tenant_id","ano","mes","quincena")
);
--> statement-breakpoint
CREATE TABLE "pool_documentos_nomina_tenant" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"plan_slug" varchar(80) NOT NULL,
	"documentos_incluidos" integer NOT NULL,
	"documentos_consumidos_ciclo" integer DEFAULT 0 NOT NULL,
	"documentos_acumulados_previos" integer DEFAULT 0 NOT NULL,
	"documentos_adicionales_comprados" integer DEFAULT 0 NOT NULL,
	"fecha_renovacion" date NOT NULL,
	"limite_acumulacion" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "parametros_nomina_anuales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ano" integer NOT NULL,
	"salario_minimo_cop" integer NOT NULL,
	"auxilio_transporte_cop" integer NOT NULL,
	"tope_auxilio_transporte_smlv" numeric(4, 2) NOT NULL,
	"salud_empleado_pct" numeric(5, 2) NOT NULL,
	"salud_empleador_pct" numeric(5, 2) NOT NULL,
	"pension_empleado_pct" numeric(5, 2) NOT NULL,
	"pension_empleador_pct" numeric(5, 2) NOT NULL,
	"arl_pct_default" numeric(5, 4) NOT NULL,
	"sena_pct" numeric(5, 2) NOT NULL,
	"icbf_pct" numeric(5, 2) NOT NULL,
	"caja_compensacion_pct" numeric(5, 2) NOT NULL,
	"cesantias_pct" numeric(5, 2) NOT NULL,
	"intereses_cesantias_pct" numeric(5, 2) NOT NULL,
	"prima_pct" numeric(5, 2) NOT NULL,
	"vacaciones_pct" numeric(5, 2) NOT NULL,
	"retencion_base_uvt" numeric(8, 2) NOT NULL,
	"retencion_pct_simplificada" numeric(5, 2) NOT NULL,
	"fuente_normativa" varchar(300),
	"creado_por" varchar(200),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_parametros_nomina_ano" UNIQUE("ano")
);
--> statement-breakpoint
CREATE TABLE "sales_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"tipo" varchar(30) DEFAULT 'prospect' NOT NULL,
	"nombre_comercial" varchar(200) NOT NULL,
	"razon_social" varchar(200),
	"nit" varchar(20),
	"dv" varchar(2),
	"ciudad" varchar(100),
	"departamento" varchar(100),
	"direccion" varchar(300),
	"sitio_web" varchar(200),
	"industria" varchar(100),
	"numero_empleados" integer,
	"numero_sedes" integer,
	"tamano" varchar(30),
	"fuente_lead" varchar(50),
	"owner_id" uuid,
	"current_acv" numeric(14, 2) DEFAULT '0' NOT NULL,
	"potential_acv" numeric(14, 2) DEFAULT '0' NOT NULL,
	"expansion_acv" numeric(14, 2) DEFAULT '0' NOT NULL,
	"notas" text,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"opportunity_id" uuid,
	"account_id" uuid,
	"contact_id" uuid,
	"owner_id" uuid,
	"tipo" varchar(30) NOT NULL,
	"estado" varchar(20) DEFAULT 'pending' NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"notas" text,
	"resultado" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"nombres" varchar(150) NOT NULL,
	"apellidos" varchar(150),
	"cargo" varchar(100),
	"telefono" varchar(30),
	"whatsapp" varchar(30),
	"email" varchar(200),
	"es_principal" boolean DEFAULT false NOT NULL,
	"es_decisor" boolean DEFAULT false NOT NULL,
	"es_influenciador" boolean DEFAULT false NOT NULL,
	"canal_preferido" varchar(30),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_opportunities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"contact_id" uuid,
	"owner_id" uuid,
	"nombre" varchar(200) NOT NULL,
	"etapa" varchar(30) DEFAULT 'new_lead' NOT NULL,
	"fuente" varchar(50),
	"expected_acv" numeric(14, 2) DEFAULT '0' NOT NULL,
	"potential_acv" numeric(14, 2) DEFAULT '0' NOT NULL,
	"probability" integer DEFAULT 10 NOT NULL,
	"forecast_category" varchar(20) DEFAULT 'pipeline' NOT NULL,
	"expected_close_date" date,
	"competitor" varchar(200),
	"loss_reason" varchar(100),
	"notes" text,
	"discovery" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"next_activity_at" timestamp with time zone,
	"won_at" timestamp with time zone,
	"lost_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_quote_line_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quote_id" uuid NOT NULL,
	"plan_id" uuid,
	"kind" varchar(30) DEFAULT 'plan' NOT NULL,
	"description" varchar(300) NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"unit_price" numeric(14, 2) NOT NULL,
	"discount_pct" numeric(5, 2) DEFAULT '0' NOT NULL,
	"line_total" numeric(14, 2) NOT NULL,
	"billing_period" varchar(30) DEFAULT 'annual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quote_number" varchar(40) NOT NULL,
	"account_id" uuid NOT NULL,
	"contact_id" uuid,
	"opportunity_id" uuid,
	"seller_id" uuid,
	"currency" varchar(3) DEFAULT 'COP' NOT NULL,
	"subtotal" numeric(14, 2) DEFAULT '0' NOT NULL,
	"discount_total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"tax_total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"acv" numeric(14, 2) DEFAULT '0' NOT NULL,
	"valid_until" date,
	"status" varchar(30) DEFAULT 'draft' NOT NULL,
	"payment_option" varchar(20) DEFAULT 'full' NOT NULL,
	"installments" integer DEFAULT 1 NOT NULL,
	"terms" text,
	"notes" text,
	"public_token" varchar(96) NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"sent_at" timestamp with time zone,
	"viewed_at" timestamp with time zone,
	"view_count" integer DEFAULT 0 NOT NULL,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sales_quotes_quote_number_unique" UNIQUE("quote_number"),
	CONSTRAINT "sales_quotes_public_token_unique" UNIQUE("public_token")
);
--> statement-breakpoint
CREATE TABLE "sales_timeline_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"opportunity_id" uuid,
	"actor_id" uuid,
	"tipo" varchar(80) NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "activos_fijos" ADD CONSTRAINT "activos_fijos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "depreciaciones_activo" ADD CONSTRAINT "depreciaciones_activo_activo_id_activos_fijos_id_fk" FOREIGN KEY ("activo_id") REFERENCES "public"."activos_fijos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "depreciaciones_activo" ADD CONSTRAINT "depreciaciones_activo_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bodegas" ADD CONSTRAINT "bodegas_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bold_payment_events" ADD CONSTRAINT "bold_payment_events_payment_id_bold_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."bold_payments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bold_payments" ADD CONSTRAINT "bold_payments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "centros_costos" ADD CONSTRAINT "centros_costos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comisiones_contador" ADD CONSTRAINT "comisiones_contador_contador_user_id_users_id_fk" FOREIGN KEY ("contador_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comisiones_contador" ADD CONSTRAINT "comisiones_contador_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comisiones_contador" ADD CONSTRAINT "comisiones_contador_bold_payment_id_bold_payments_id_fk" FOREIGN KEY ("bold_payment_id") REFERENCES "public"."bold_payments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conciliaciones" ADD CONSTRAINT "conciliaciones_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conciliaciones" ADD CONSTRAINT "conciliaciones_cuenta_bancaria_id_cuentas_bancarias_id_fk" FOREIGN KEY ("cuenta_bancaria_id") REFERENCES "public"."cuentas_bancarias"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuentas_bancarias" ADD CONSTRAINT "cuentas_bancarias_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuentas_bancarias" ADD CONSTRAINT "cuentas_bancarias_cuenta_contable_id_cuentas_contables_id_fk" FOREIGN KEY ("cuenta_contable_id") REFERENCES "public"."cuentas_contables"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos_banco" ADD CONSTRAINT "movimientos_banco_conciliacion_id_conciliaciones_id_fk" FOREIGN KEY ("conciliacion_id") REFERENCES "public"."conciliaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos_banco" ADD CONSTRAINT "movimientos_banco_linea_asiento_id_lineas_asiento_id_fk" FOREIGN KEY ("linea_asiento_id") REFERENCES "public"."lineas_asiento"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consumo_dian_mensual" ADD CONSTRAINT "consumo_dian_mensual_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asientos_contables" ADD CONSTRAINT "asientos_contables_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuentas_contables" ADD CONSTRAINT "cuentas_contables_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuentas_contables" ADD CONSTRAINT "cuentas_contables_padre_id_cuentas_contables_id_fk" FOREIGN KEY ("padre_id") REFERENCES "public"."cuentas_contables"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_asiento" ADD CONSTRAINT "lineas_asiento_asiento_id_asientos_contables_id_fk" FOREIGN KEY ("asiento_id") REFERENCES "public"."asientos_contables"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_asiento" ADD CONSTRAINT "lineas_asiento_cuenta_id_cuentas_contables_id_fk" FOREIGN KEY ("cuenta_id") REFERENCES "public"."cuentas_contables"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "periodos_contables" ADD CONSTRAINT "periodos_contables_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contador_registrations" ADD CONSTRAINT "contador_registrations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cotizaciones" ADD CONSTRAINT "cotizaciones_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cotizaciones" ADD CONSTRAINT "cotizaciones_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cotizaciones" ADD CONSTRAINT "cotizaciones_factura_id_facturas_id_fk" FOREIGN KEY ("factura_id") REFERENCES "public"."facturas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items_cotizacion" ADD CONSTRAINT "items_cotizacion_cotizacion_id_cotizaciones_id_fk" FOREIGN KEY ("cotizacion_id") REFERENCES "public"."cotizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos_soporte" ADD CONSTRAINT "documentos_soporte_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items_documento_soporte" ADD CONSTRAINT "items_documento_soporte_documento_id_documentos_soporte_id_fk" FOREIGN KEY ("documento_id") REFERENCES "public"."documentos_soporte"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "componentes_producto" ADD CONSTRAINT "componentes_producto_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "componentes_producto" ADD CONSTRAINT "componentes_producto_producto_id_productos_id_fk" FOREIGN KEY ("producto_id") REFERENCES "public"."productos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "componentes_producto" ADD CONSTRAINT "componentes_producto_componente_id_productos_id_fk" FOREIGN KEY ("componente_id") REFERENCES "public"."productos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facturas" ADD CONSTRAINT "facturas_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facturas" ADD CONSTRAINT "facturas_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facturas" ADD CONSTRAINT "facturas_resolucion_id_resoluciones_dian_id_fk" FOREIGN KEY ("resolucion_id") REFERENCES "public"."resoluciones_dian"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facturas" ADD CONSTRAINT "facturas_bodega_id_bodegas_id_fk" FOREIGN KEY ("bodega_id") REFERENCES "public"."bodegas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items_factura" ADD CONSTRAINT "items_factura_factura_id_facturas_id_fk" FOREIGN KEY ("factura_id") REFERENCES "public"."facturas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos" ADD CONSTRAINT "gastos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos" ADD CONSTRAINT "gastos_proveedor_id_proveedores_id_fk" FOREIGN KEY ("proveedor_id") REFERENCES "public"."proveedores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proveedores" ADD CONSTRAINT "proveedores_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "uso_ia" ADD CONSTRAINT "uso_ia_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_accesos" ADD CONSTRAINT "user_accesos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_accesos" ADD CONSTRAINT "user_accesos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_accesos" ADD CONSTRAINT "user_accesos_invitado_por_users_id_fk" FOREIGN KEY ("invitado_por") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "productos" ADD CONSTRAINT "productos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resoluciones_dian" ADD CONSTRAINT "resoluciones_dian_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos_inventario" ADD CONSTRAINT "movimientos_inventario_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos_inventario" ADD CONSTRAINT "movimientos_inventario_bodega_id_bodegas_id_fk" FOREIGN KEY ("bodega_id") REFERENCES "public"."bodegas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos_inventario" ADD CONSTRAINT "movimientos_inventario_producto_id_productos_id_fk" FOREIGN KEY ("producto_id") REFERENCES "public"."productos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plantillas_factura" ADD CONSTRAINT "plantillas_factura_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plantillas_factura" ADD CONSTRAINT "plantillas_factura_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retenciones_config" ADD CONSTRAINT "retenciones_config_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retenciones_factura" ADD CONSTRAINT "retenciones_factura_factura_id_facturas_id_fk" FOREIGN KEY ("factura_id") REFERENCES "public"."facturas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retenciones_factura" ADD CONSTRAINT "retenciones_factura_config_id_retenciones_config_id_fk" FOREIGN KEY ("config_id") REFERENCES "public"."retenciones_config"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items_nota_credito" ADD CONSTRAINT "items_nota_credito_nota_credito_id_notas_credito_id_fk" FOREIGN KEY ("nota_credito_id") REFERENCES "public"."notas_credito"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_credito" ADD CONSTRAINT "notas_credito_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_credito" ADD CONSTRAINT "notas_credito_factura_id_facturas_id_fk" FOREIGN KEY ("factura_id") REFERENCES "public"."facturas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_credito" ADD CONSTRAINT "notas_credito_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items_nota_debito" ADD CONSTRAINT "items_nota_debito_nota_debito_id_notas_debito_id_fk" FOREIGN KEY ("nota_debito_id") REFERENCES "public"."notas_debito"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_debito" ADD CONSTRAINT "notas_debito_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_debito" ADD CONSTRAINT "notas_debito_factura_id_facturas_id_fk" FOREIGN KEY ("factura_id") REFERENCES "public"."facturas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_debito" ADD CONSTRAINT "notas_debito_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "abonos_fiado" ADD CONSTRAINT "abonos_fiado_fiado_id_fiados_id_fk" FOREIGN KEY ("fiado_id") REFERENCES "public"."fiados"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bloqueos_profesional" ADD CONSTRAINT "bloqueos_profesional_profesional_id_profesionales_pos_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales_pos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cajas_pos" ADD CONSTRAINT "cajas_pos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citas_pos" ADD CONSTRAINT "citas_pos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citas_pos" ADD CONSTRAINT "citas_pos_caja_id_cajas_pos_id_fk" FOREIGN KEY ("caja_id") REFERENCES "public"."cajas_pos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citas_pos" ADD CONSTRAINT "citas_pos_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citas_pos" ADD CONSTRAINT "citas_pos_sujeto_id_sujetos_servicio_id_fk" FOREIGN KEY ("sujeto_id") REFERENCES "public"."sujetos_servicio"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citas_pos" ADD CONSTRAINT "citas_pos_profesional_id_profesionales_pos_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales_pos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citas_pos" ADD CONSTRAINT "citas_pos_venta_pos_id_ventas_pos_id_fk" FOREIGN KEY ("venta_pos_id") REFERENCES "public"."ventas_pos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devoluciones_pos" ADD CONSTRAINT "devoluciones_pos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devoluciones_pos" ADD CONSTRAINT "devoluciones_pos_venta_id_ventas_pos_id_fk" FOREIGN KEY ("venta_id") REFERENCES "public"."ventas_pos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devoluciones_pos" ADD CONSTRAINT "devoluciones_pos_turno_id_turnos_pos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos_pos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiados" ADD CONSTRAINT "fiados_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiados" ADD CONSTRAINT "fiados_caja_id_cajas_pos_id_fk" FOREIGN KEY ("caja_id") REFERENCES "public"."cajas_pos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiados" ADD CONSTRAINT "fiados_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos_caja_pos" ADD CONSTRAINT "gastos_caja_pos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos_caja_pos" ADD CONSTRAINT "gastos_caja_pos_turno_id_turnos_pos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos_pos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos_caja_pos" ADD CONSTRAINT "gastos_caja_pos_caja_id_cajas_pos_id_fk" FOREIGN KEY ("caja_id") REFERENCES "public"."cajas_pos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos_caja_pos" ADD CONSTRAINT "gastos_caja_pos_asiento_id_asientos_contables_id_fk" FOREIGN KEY ("asiento_id") REFERENCES "public"."asientos_contables"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "horarios_profesional" ADD CONSTRAINT "horarios_profesional_profesional_id_profesionales_pos_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales_pos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items_fiado" ADD CONSTRAINT "items_fiado_fiado_id_fiados_id_fk" FOREIGN KEY ("fiado_id") REFERENCES "public"."fiados"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items_fiado" ADD CONSTRAINT "items_fiado_producto_id_productos_id_fk" FOREIGN KEY ("producto_id") REFERENCES "public"."productos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items_venta_pos" ADD CONSTRAINT "items_venta_pos_venta_id_ventas_pos_id_fk" FOREIGN KEY ("venta_id") REFERENCES "public"."ventas_pos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items_venta_pos" ADD CONSTRAINT "items_venta_pos_producto_id_productos_id_fk" FOREIGN KEY ("producto_id") REFERENCES "public"."productos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos_venta_pos" ADD CONSTRAINT "pagos_venta_pos_venta_id_ventas_pos_id_fk" FOREIGN KEY ("venta_id") REFERENCES "public"."ventas_pos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profesionales_pos" ADD CONSTRAINT "profesionales_pos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sujetos_servicio" ADD CONSTRAINT "sujetos_servicio_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sujetos_servicio" ADD CONSTRAINT "sujetos_servicio_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turnos_pos" ADD CONSTRAINT "turnos_pos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turnos_pos" ADD CONSTRAINT "turnos_pos_caja_id_cajas_pos_id_fk" FOREIGN KEY ("caja_id") REFERENCES "public"."cajas_pos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turnos_pos" ADD CONSTRAINT "turnos_pos_bodega_id_bodegas_id_fk" FOREIGN KEY ("bodega_id") REFERENCES "public"."bodegas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ventas_pos" ADD CONSTRAINT "ventas_pos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ventas_pos" ADD CONSTRAINT "ventas_pos_turno_id_turnos_pos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos_pos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ventas_pos" ADD CONSTRAINT "ventas_pos_caja_id_cajas_pos_id_fk" FOREIGN KEY ("caja_id") REFERENCES "public"."cajas_pos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ventas_pos" ADD CONSTRAINT "ventas_pos_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ventas_pos" ADD CONSTRAINT "ventas_pos_asiento_id_asientos_contables_id_fk" FOREIGN KEY ("asiento_id") REFERENCES "public"."asientos_contables"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retencion_seguimiento" ADD CONSTRAINT "retencion_seguimiento_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_subscriptions" ADD CONSTRAINT "product_subscriptions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_subscriptions" ADD CONSTRAINT "product_subscriptions_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_transitions" ADD CONSTRAINT "subscription_transitions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_transitions" ADD CONSTRAINT "subscription_transitions_subscription_id_product_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."product_subscriptions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutorial_progress" ADD CONSTRAINT "tutorial_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutorial_progress" ADD CONSTRAINT "tutorial_progress_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items_remision" ADD CONSTRAINT "items_remision_remision_id_remisiones_id_fk" FOREIGN KEY ("remision_id") REFERENCES "public"."remisiones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items_remision" ADD CONSTRAINT "items_remision_producto_id_productos_id_fk" FOREIGN KEY ("producto_id") REFERENCES "public"."productos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "remisiones" ADD CONSTRAINT "remisiones_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "remisiones" ADD CONSTRAINT "remisiones_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retenciones_proveedor" ADD CONSTRAINT "retenciones_proveedor_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retenciones_proveedor" ADD CONSTRAINT "retenciones_proveedor_proveedor_id_proveedores_id_fk" FOREIGN KEY ("proveedor_id") REFERENCES "public"."proveedores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_features" ADD CONSTRAINT "plan_features_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_feature_changes" ADD CONSTRAINT "plan_feature_changes_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_queue" ADD CONSTRAINT "notification_queue_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "configuracion_pagos_tenant" ADD CONSTRAINT "configuracion_pagos_tenant_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "configuracion_pagos_tenant" ADD CONSTRAINT "configuracion_pagos_tenant_actualizado_por_users_id_fk" FOREIGN KEY ("actualizado_por") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos_cotizacion" ADD CONSTRAINT "pagos_cotizacion_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos_cotizacion" ADD CONSTRAINT "pagos_cotizacion_cotizacion_id_cotizaciones_id_fk" FOREIGN KEY ("cotizacion_id") REFERENCES "public"."cotizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratos_empleado" ADD CONSTRAINT "contratos_empleado_empleado_id_empleados_id_fk" FOREIGN KEY ("empleado_id") REFERENCES "public"."empleados"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos_soporte_nomina" ADD CONSTRAINT "documentos_soporte_nomina_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos_soporte_nomina" ADD CONSTRAINT "documentos_soporte_nomina_nomina_detalle_id_nominas_detalle_id_fk" FOREIGN KEY ("nomina_detalle_id") REFERENCES "public"."nominas_detalle"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empleados" ADD CONSTRAINT "empleados_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empleados" ADD CONSTRAINT "empleados_centro_costos_id_centros_costos_id_fk" FOREIGN KEY ("centro_costos_id") REFERENCES "public"."centros_costos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_plemsi_config" ADD CONSTRAINT "nomina_plemsi_config_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nominas_detalle" ADD CONSTRAINT "nominas_detalle_nomina_periodo_id_nominas_periodo_id_fk" FOREIGN KEY ("nomina_periodo_id") REFERENCES "public"."nominas_periodo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nominas_detalle" ADD CONSTRAINT "nominas_detalle_empleado_id_empleados_id_fk" FOREIGN KEY ("empleado_id") REFERENCES "public"."empleados"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nominas_periodo" ADD CONSTRAINT "nominas_periodo_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pool_documentos_nomina_tenant" ADD CONSTRAINT "pool_documentos_nomina_tenant_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_accounts" ADD CONSTRAINT "sales_accounts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_accounts" ADD CONSTRAINT "sales_accounts_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_activities" ADD CONSTRAINT "sales_activities_opportunity_id_sales_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."sales_opportunities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_activities" ADD CONSTRAINT "sales_activities_account_id_sales_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."sales_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_activities" ADD CONSTRAINT "sales_activities_contact_id_sales_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."sales_contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_activities" ADD CONSTRAINT "sales_activities_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_contacts" ADD CONSTRAINT "sales_contacts_account_id_sales_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."sales_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_opportunities" ADD CONSTRAINT "sales_opportunities_account_id_sales_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."sales_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_opportunities" ADD CONSTRAINT "sales_opportunities_contact_id_sales_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."sales_contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_opportunities" ADD CONSTRAINT "sales_opportunities_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_quote_line_items" ADD CONSTRAINT "sales_quote_line_items_quote_id_sales_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."sales_quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_quote_line_items" ADD CONSTRAINT "sales_quote_line_items_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_quotes" ADD CONSTRAINT "sales_quotes_account_id_sales_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."sales_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_quotes" ADD CONSTRAINT "sales_quotes_contact_id_sales_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."sales_contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_quotes" ADD CONSTRAINT "sales_quotes_opportunity_id_sales_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."sales_opportunities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_quotes" ADD CONSTRAINT "sales_quotes_seller_id_users_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_timeline_events" ADD CONSTRAINT "sales_timeline_events_account_id_sales_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."sales_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_timeline_events" ADD CONSTRAINT "sales_timeline_events_opportunity_id_sales_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."sales_opportunities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_timeline_events" ADD CONSTRAINT "sales_timeline_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bold_payment_events_payment_created_idx" ON "bold_payment_events" USING btree ("payment_id","created_at");--> statement-breakpoint
CREATE INDEX "bold_payments_application_queue_idx" ON "bold_payments" USING btree ("application_state","next_attempt_at","lease_until");--> statement-breakpoint
CREATE INDEX "bold_payments_poll_queue_idx" ON "bold_payments" USING btree ("estado","next_attempt_at");--> statement-breakpoint
CREATE UNIQUE INDEX "bold_payments_tenant_id_unique" ON "bold_payments" USING btree ("tenant_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "bold_payments_transaction_unique" ON "bold_payments" USING btree ("transaction_id") WHERE "bold_payments"."transaction_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "comisiones_contador_bold_payment_unique" ON "comisiones_contador" USING btree ("bold_payment_id");--> statement-breakpoint
CREATE INDEX "facturas_tenant_fecha_idx" ON "facturas" USING btree ("tenant_id","fecha_emision");--> statement-breakpoint
CREATE INDEX "facturas_tenant_estado_idx" ON "facturas" USING btree ("tenant_id","estado");--> statement-breakpoint
CREATE INDEX "items_factura_factura_idx" ON "items_factura" USING btree ("factura_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idempotency_keys_tenant_operacion_clave_unique" ON "idempotency_keys" USING btree ("tenant_id","operacion","clave");--> statement-breakpoint
CREATE UNIQUE INDEX "user_accesos_user_tenant_idx" ON "user_accesos" USING btree ("user_id","tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_usuario_pos_tenant_unique" ON "users" USING btree ("tenant_id","usuario_pos") WHERE "users"."usuario_pos" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "refresh_tokens_user_idx" ON "refresh_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_tenant_idx" ON "refresh_tokens" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "movimientos_inventario_producto_tenant_idx" ON "movimientos_inventario" USING btree ("producto_id","tenant_id");--> statement-breakpoint
CREATE INDEX "product_subscriptions_expiry_idx" ON "product_subscriptions" USING btree ("ends_at","status");--> statement-breakpoint
CREATE UNIQUE INDEX "product_subscriptions_tenant_product_unique" ON "product_subscriptions" USING btree ("tenant_id","product");--> statement-breakpoint
CREATE INDEX "subscription_transitions_tenant_created_idx" ON "subscription_transitions" USING btree ("tenant_id","created_at");