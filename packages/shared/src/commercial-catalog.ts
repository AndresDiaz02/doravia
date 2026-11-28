/** Authoritative versioned commercial proposal. Unknown values are never unlimited.
 * Changes require a new version; existing plan rows and signed snapshots remain immutable. */
export type CommercialState="disponible"|"beta"|"proximamente"|"bloqueado"|"dependiente_proveedor"|"pendiente_validacion_comercial";
export const COMMERCIAL_CATALOG = {
  "version": "com002-2026-11-27-v1",
  "currency": "COP",
  "provisional": true,
  "live_payments_enabled": false,
  "free_signup_enabled": false,
  "financing": {
    "enabled": false,
    "installments": null,
    "down_payment_cop": null,
    "interest_bps": null,
    "late_policy": null,
    "requires": [
      "operational_approval",
      "contractual_approval",
      "bold_validation"
    ]
  },
  "trial_days": 7,
  "grace_days": 3,
  "annual_service_months": 12,
  "annual_price_months": 10,
  "margin_target_bps": 8000,
  "margin_minimum_bps": 7000,
  "accountant_policy": {
    "rate_bps": 1500,
    "eligible_service_months": 6,
    "reactivation_resets": false,
    "basis": "cash_received_net_indirect_taxes_refunds",
    "automatic_settlement_enabled": false
  },
  "document_policy": {
    "annual": "calendar_year_utc_legacy",
    "monthly": "subscription_month_candidate_disabled",
    "additional_packs_enabled": false,
    "pooling_enabled": false,
    "retry_identity": "tenant_product_document_type_business_id",
    "state_machine": [
      "generated",
      "reserved",
      "sent",
      "accepted",
      "rejected",
      "annulled"
    ],
    "cost_by_type": {
      "factura_electronica": null,
      "nota_credito": null,
      "nota_debito": null,
      "equivalente_pos": null,
      "documento_soporte": null,
      "nomina_electronica": null,
      "ajuste_nomina": null
    },
    "rollover": null,
    "fixed_provider_cost_cop": null,
    "company_enablement_cost_cop": null
  },
  "offers": [
    {
      "sku": "origen",
      "name": "Gratis",
      "brand": "Doravia Nova",
      "product": "origen",
      "monthly_cop": 0,
      "annual_cop": 0,
      "provisional": true,
      "availability": "bloqueado",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation",
        "free_sustainability"
      ],
      "limits": {
        "max_usuarios": 1,
        "max_bodegas": 0,
        "max_facturas_mes": null,
        "max_facturas_ano": 10,
        "max_empleados": null,
        "document_limit": 10,
        "max_ia_docs_mes": 0,
        "empresas": 1,
        "cajas": null,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 0,
      "features": {
        "pos": false,
        "pos_multi_caja": false,
        "inventario": false,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": false,
        "reportes_comparativos": false,
        "centros_costos": false,
        "multi_sede": false,
        "ensamble": false,
        "cartera_avanzada": false,
        "cotizaciones": false,
        "cotizacion_a_factura": false,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": false,
        "cuentas_por_pagar": false,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": false,
        "conciliacion_bancaria": false
      },
      "fiscal": {
        "factura_electronica": {
          "limit": 10,
          "period": "calendar_year_utc",
          "status": "legacy_counter_preserved"
        },
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": null,
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": true,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": 0,
      "support": {
        "intelligent": "budget_pending",
        "personalized": false
      }
    },
    {
      "sku": "origen_24",
      "name": "Inicial",
      "brand": "Doravia Nova",
      "product": "origen",
      "monthly_cop": 12900,
      "annual_cop": 129000,
      "provisional": true,
      "availability": "pendiente_validacion_comercial",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation"
      ],
      "limits": {
        "max_usuarios": 1,
        "max_bodegas": 0,
        "max_facturas_mes": null,
        "max_facturas_ano": 24,
        "max_empleados": null,
        "document_limit": 24,
        "max_ia_docs_mes": 0,
        "empresas": 1,
        "cajas": null,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 0,
      "features": {
        "pos": false,
        "pos_multi_caja": false,
        "inventario": false,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": false,
        "reportes_comparativos": false,
        "centros_costos": false,
        "multi_sede": false,
        "ensamble": false,
        "cartera_avanzada": false,
        "cotizaciones": false,
        "cotizacion_a_factura": false,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": false,
        "cuentas_por_pagar": false,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": false,
        "conciliacion_bancaria": false
      },
      "fiscal": {
        "factura_electronica": {
          "limit": 24,
          "period": "calendar_year_utc",
          "status": "legacy_counter_preserved"
        },
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": null,
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": true,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": 0,
      "support": {
        "intelligent": "budget_pending",
        "personalized": null
      }
    },
    {
      "sku": "origen_60",
      "name": "Esencial",
      "brand": "Doravia Nova",
      "product": "origen",
      "monthly_cop": 19900,
      "annual_cop": 199000,
      "provisional": true,
      "availability": "pendiente_validacion_comercial",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation"
      ],
      "limits": {
        "max_usuarios": 1,
        "max_bodegas": 0,
        "max_facturas_mes": null,
        "max_facturas_ano": 60,
        "max_empleados": null,
        "document_limit": 60,
        "max_ia_docs_mes": 0,
        "empresas": 1,
        "cajas": null,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 0,
      "features": {
        "pos": false,
        "pos_multi_caja": false,
        "inventario": false,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": false,
        "reportes_comparativos": false,
        "centros_costos": false,
        "multi_sede": false,
        "ensamble": false,
        "cartera_avanzada": false,
        "cotizaciones": false,
        "cotizacion_a_factura": false,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": false,
        "cuentas_por_pagar": false,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": false,
        "conciliacion_bancaria": false
      },
      "fiscal": {
        "factura_electronica": {
          "limit": 60,
          "period": "calendar_year_utc",
          "status": "legacy_counter_preserved"
        },
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": null,
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": true,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": 0,
      "support": {
        "intelligent": "budget_pending",
        "personalized": null
      }
    },
    {
      "sku": "origen_120",
      "name": "Plus",
      "brand": "Doravia Nova",
      "product": "origen",
      "monthly_cop": 29900,
      "annual_cop": 299000,
      "provisional": true,
      "availability": "pendiente_validacion_comercial",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation"
      ],
      "limits": {
        "max_usuarios": 1,
        "max_bodegas": 0,
        "max_facturas_mes": null,
        "max_facturas_ano": 120,
        "max_empleados": null,
        "document_limit": 120,
        "max_ia_docs_mes": 0,
        "empresas": 1,
        "cajas": null,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 0,
      "features": {
        "pos": false,
        "pos_multi_caja": false,
        "inventario": false,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": false,
        "reportes_comparativos": false,
        "centros_costos": false,
        "multi_sede": false,
        "ensamble": false,
        "cartera_avanzada": false,
        "cotizaciones": false,
        "cotizacion_a_factura": false,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": false,
        "cuentas_por_pagar": false,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": false,
        "conciliacion_bancaria": false
      },
      "fiscal": {
        "factura_electronica": {
          "limit": 120,
          "period": "calendar_year_utc",
          "status": "legacy_counter_preserved"
        },
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": null,
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": true,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": 0,
      "support": {
        "intelligent": "budget_pending",
        "personalized": null
      }
    },
    {
      "sku": "origen_300",
      "name": "Pro",
      "brand": "Doravia Nova",
      "product": "origen",
      "monthly_cop": 44900,
      "annual_cop": 449000,
      "provisional": true,
      "availability": "pendiente_validacion_comercial",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation"
      ],
      "limits": {
        "max_usuarios": 1,
        "max_bodegas": 0,
        "max_facturas_mes": null,
        "max_facturas_ano": 300,
        "max_empleados": null,
        "document_limit": 300,
        "max_ia_docs_mes": 0,
        "empresas": 1,
        "cajas": null,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 0,
      "features": {
        "pos": false,
        "pos_multi_caja": false,
        "inventario": false,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": false,
        "reportes_comparativos": false,
        "centros_costos": false,
        "multi_sede": false,
        "ensamble": false,
        "cartera_avanzada": false,
        "cotizaciones": false,
        "cotizacion_a_factura": false,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": false,
        "cuentas_por_pagar": false,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": false,
        "conciliacion_bancaria": false
      },
      "fiscal": {
        "factura_electronica": {
          "limit": 300,
          "period": "calendar_year_utc",
          "status": "legacy_counter_preserved"
        },
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": null,
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": true,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": 0,
      "support": {
        "intelligent": "budget_pending",
        "personalized": null
      }
    },
    {
      "sku": "semilla",
      "name": "Esencial",
      "brand": "Doravia Órbita",
      "product": "erp",
      "monthly_cop": 69900,
      "annual_cop": 699000,
      "provisional": true,
      "availability": "pendiente_validacion_comercial",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation"
      ],
      "limits": {
        "max_usuarios": 3,
        "max_bodegas": 2,
        "max_facturas_mes": null,
        "max_facturas_ano": null,
        "max_empleados": null,
        "document_limit": null,
        "max_ia_docs_mes": 30,
        "empresas": 1,
        "cajas": null,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 1,
      "features": {
        "pos": false,
        "pos_multi_caja": false,
        "inventario": true,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": false,
        "reportes_comparativos": false,
        "centros_costos": false,
        "multi_sede": false,
        "ensamble": false,
        "cartera_avanzada": true,
        "cotizaciones": true,
        "cotizacion_a_factura": true,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": true,
        "cuentas_por_pagar": true,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": false,
        "conciliacion_bancaria": true
      },
      "fiscal": {
        "factura_electronica": {
          "candidate": 100,
          "period": "subscription_month",
          "limit": null,
          "status": "pending_approval"
        },
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": null,
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": true,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": 30,
      "support": {
        "intelligent": "budget_pending",
        "personalized": null
      }
    },
    {
      "sku": "raiz",
      "name": "Plus",
      "brand": "Doravia Órbita",
      "product": "erp",
      "monthly_cop": 99900,
      "annual_cop": 999000,
      "provisional": true,
      "availability": "pendiente_validacion_comercial",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation"
      ],
      "limits": {
        "max_usuarios": 5,
        "max_bodegas": 3,
        "max_facturas_mes": null,
        "max_facturas_ano": null,
        "max_empleados": null,
        "document_limit": null,
        "max_ia_docs_mes": 100,
        "empresas": 1,
        "cajas": null,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 2,
      "features": {
        "pos": false,
        "pos_multi_caja": false,
        "inventario": true,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": false,
        "reportes_comparativos": false,
        "centros_costos": false,
        "multi_sede": false,
        "ensamble": true,
        "cartera_avanzada": true,
        "cotizaciones": true,
        "cotizacion_a_factura": true,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": true,
        "cuentas_por_pagar": true,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": false,
        "conciliacion_bancaria": true
      },
      "fiscal": {
        "factura_electronica": {
          "candidate": 300,
          "period": "subscription_month",
          "limit": null,
          "status": "pending_approval"
        },
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": null,
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": true,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": 100,
      "support": {
        "intelligent": "budget_pending",
        "personalized": null
      }
    },
    {
      "sku": "brote",
      "name": "Pro",
      "brand": "Doravia Órbita",
      "product": "erp",
      "monthly_cop": 139900,
      "annual_cop": 1399000,
      "provisional": true,
      "availability": "pendiente_validacion_comercial",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation"
      ],
      "limits": {
        "max_usuarios": 10,
        "max_bodegas": 5,
        "max_facturas_mes": null,
        "max_facturas_ano": null,
        "max_empleados": null,
        "document_limit": null,
        "max_ia_docs_mes": 300,
        "empresas": 1,
        "cajas": null,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 3,
      "features": {
        "pos": false,
        "pos_multi_caja": false,
        "inventario": true,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": true,
        "reportes_comparativos": true,
        "centros_costos": false,
        "multi_sede": false,
        "ensamble": true,
        "cartera_avanzada": true,
        "cotizaciones": true,
        "cotizacion_a_factura": true,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": true,
        "cuentas_por_pagar": true,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": false,
        "conciliacion_bancaria": true
      },
      "fiscal": {
        "factura_electronica": {
          "candidate": 1000,
          "period": "subscription_month",
          "limit": null,
          "status": "pending_approval"
        },
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": null,
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": true,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": 300,
      "support": {
        "intelligent": "budget_pending",
        "personalized": null
      }
    },
    {
      "sku": "cosecha",
      "name": "Empresarial",
      "brand": "Doravia Órbita",
      "product": "erp",
      "monthly_cop": 179900,
      "annual_cop": 1799000,
      "provisional": true,
      "availability": "pendiente_validacion_comercial",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation",
        "finite_limits"
      ],
      "limits": {
        "max_usuarios": null,
        "max_bodegas": null,
        "max_facturas_mes": null,
        "max_facturas_ano": null,
        "max_empleados": null,
        "document_limit": null,
        "max_ia_docs_mes": null,
        "empresas": 1,
        "cajas": null,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 4,
      "features": {
        "inventario": true,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": true,
        "reportes_comparativos": true,
        "centros_costos": true,
        "multi_sede": false,
        "ensamble": true,
        "cartera_avanzada": true,
        "cotizaciones": true,
        "cotizacion_a_factura": true,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": true,
        "cuentas_por_pagar": true,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": false,
        "conciliacion_bancaria": true,
        "pos": false,
        "pos_multi_caja": false
      },
      "fiscal": {
        "factura_electronica": {
          "candidate": 3000,
          "period": "subscription_month",
          "limit": null,
          "status": "pending_approval"
        },
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": null,
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": true,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": null,
      "support": {
        "intelligent": "budget_pending",
        "personalized": null
      }
    },
    {
      "sku": "punto",
      "name": "Esencial",
      "brand": "Doravia Satélite",
      "product": "pos",
      "monthly_cop": 34900,
      "annual_cop": 349000,
      "provisional": true,
      "availability": "pendiente_validacion_comercial",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation"
      ],
      "limits": {
        "max_usuarios": 2,
        "max_bodegas": 1,
        "max_facturas_mes": null,
        "max_facturas_ano": null,
        "max_empleados": null,
        "document_limit": null,
        "max_ia_docs_mes": 0,
        "empresas": 1,
        "cajas": 1,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 0,
      "features": {
        "pos": true,
        "pos_multi_caja": false,
        "inventario": true,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": false,
        "reportes_comparativos": false,
        "centros_costos": false,
        "multi_sede": false,
        "ensamble": false,
        "cartera_avanzada": false,
        "cotizaciones": false,
        "cotizacion_a_factura": false,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": false,
        "cuentas_por_pagar": false,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": false,
        "conciliacion_bancaria": false
      },
      "fiscal": {
        "factura_electronica": null,
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": {
          "candidate": 1000,
          "period": "subscription_month",
          "limit": null,
          "status": "proposal_only"
        },
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": true,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": 0,
      "support": {
        "intelligent": "budget_pending",
        "personalized": null
      }
    },
    {
      "sku": "punto_plus",
      "name": "Plus",
      "brand": "Doravia Satélite",
      "product": "pos",
      "monthly_cop": 59900,
      "annual_cop": 599000,
      "provisional": true,
      "availability": "pendiente_validacion_comercial",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation",
        "finite_limits"
      ],
      "limits": {
        "max_usuarios": null,
        "max_bodegas": 3,
        "max_facturas_mes": null,
        "max_facturas_ano": null,
        "max_empleados": null,
        "document_limit": null,
        "max_ia_docs_mes": 0,
        "empresas": 1,
        "cajas": null,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 1,
      "features": {
        "pos": true,
        "pos_multi_caja": true,
        "inventario": true,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": false,
        "reportes_comparativos": false,
        "centros_costos": false,
        "multi_sede": false,
        "ensamble": false,
        "cartera_avanzada": false,
        "cotizaciones": false,
        "cotizacion_a_factura": false,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": false,
        "cuentas_por_pagar": false,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": true,
        "conciliacion_bancaria": false
      },
      "fiscal": {
        "factura_electronica": null,
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": {
          "candidate": 3000,
          "period": "subscription_month",
          "limit": null,
          "status": "proposal_only"
        },
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": true,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": 0,
      "support": {
        "intelligent": "budget_pending",
        "personalized": null
      }
    },
    {
      "sku": "nomina_semilla",
      "name": "Inicial",
      "brand": "Doravia Nómina",
      "product": "nomina",
      "monthly_cop": 14900,
      "annual_cop": 149000,
      "provisional": true,
      "availability": "bloqueado",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation",
        "NOM-001"
      ],
      "limits": {
        "max_usuarios": null,
        "max_bodegas": null,
        "max_facturas_mes": null,
        "max_facturas_ano": null,
        "max_empleados": 3,
        "document_limit": 36,
        "max_ia_docs_mes": 0,
        "empresas": 1,
        "cajas": null,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 0,
      "features": {
        "pos": false,
        "pos_multi_caja": false,
        "inventario": false,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": false,
        "reportes_comparativos": false,
        "centros_costos": false,
        "multi_sede": false,
        "ensamble": false,
        "cartera_avanzada": false,
        "cotizaciones": false,
        "cotizacion_a_factura": false,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": false,
        "cuentas_por_pagar": false,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": false,
        "conciliacion_bancaria": false
      },
      "fiscal": {
        "factura_electronica": null,
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": null,
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": false,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": 0,
      "support": {
        "intelligent": "budget_pending",
        "personalized": null
      }
    },
    {
      "sku": "nomina_raiz",
      "name": "Esencial",
      "brand": "Doravia Nómina",
      "product": "nomina",
      "monthly_cop": 29900,
      "annual_cop": 299000,
      "provisional": true,
      "availability": "bloqueado",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation",
        "NOM-001"
      ],
      "limits": {
        "max_usuarios": null,
        "max_bodegas": null,
        "max_facturas_mes": null,
        "max_facturas_ano": null,
        "max_empleados": 10,
        "document_limit": 120,
        "max_ia_docs_mes": 0,
        "empresas": 1,
        "cajas": null,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 0,
      "features": {
        "pos": false,
        "pos_multi_caja": false,
        "inventario": false,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": false,
        "reportes_comparativos": false,
        "centros_costos": false,
        "multi_sede": false,
        "ensamble": false,
        "cartera_avanzada": false,
        "cotizaciones": false,
        "cotizacion_a_factura": false,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": false,
        "cuentas_por_pagar": false,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": false,
        "conciliacion_bancaria": false
      },
      "fiscal": {
        "factura_electronica": null,
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": null,
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": false,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": 0,
      "support": {
        "intelligent": "budget_pending",
        "personalized": null
      }
    },
    {
      "sku": "nomina_brote",
      "name": "Plus",
      "brand": "Doravia Nómina",
      "product": "nomina",
      "monthly_cop": 54900,
      "annual_cop": 549000,
      "provisional": true,
      "availability": "bloqueado",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation",
        "NOM-001"
      ],
      "limits": {
        "max_usuarios": null,
        "max_bodegas": null,
        "max_facturas_mes": null,
        "max_facturas_ano": null,
        "max_empleados": 25,
        "document_limit": 300,
        "max_ia_docs_mes": 0,
        "empresas": 1,
        "cajas": null,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 0,
      "features": {
        "pos": false,
        "pos_multi_caja": false,
        "inventario": false,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": false,
        "reportes_comparativos": false,
        "centros_costos": false,
        "multi_sede": false,
        "ensamble": false,
        "cartera_avanzada": false,
        "cotizaciones": false,
        "cotizacion_a_factura": false,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": false,
        "cuentas_por_pagar": false,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": false,
        "conciliacion_bancaria": false
      },
      "fiscal": {
        "factura_electronica": null,
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": null,
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": false,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": 0,
      "support": {
        "intelligent": "budget_pending",
        "personalized": null
      }
    },
    {
      "sku": "nomina_plus",
      "name": "Pro",
      "brand": "Doravia Nómina",
      "product": "nomina",
      "monthly_cop": 89900,
      "annual_cop": 899000,
      "provisional": true,
      "availability": "bloqueado",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation",
        "NOM-001"
      ],
      "limits": {
        "max_usuarios": null,
        "max_bodegas": null,
        "max_facturas_mes": null,
        "max_facturas_ano": null,
        "max_empleados": 50,
        "document_limit": null,
        "max_ia_docs_mes": 0,
        "empresas": 1,
        "cajas": null,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 0,
      "features": {
        "pos": false,
        "pos_multi_caja": false,
        "inventario": false,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": false,
        "reportes_comparativos": false,
        "centros_costos": false,
        "multi_sede": false,
        "ensamble": false,
        "cartera_avanzada": false,
        "cotizaciones": false,
        "cotizacion_a_factura": false,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": false,
        "cuentas_por_pagar": false,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": false,
        "conciliacion_bancaria": false
      },
      "fiscal": {
        "factura_electronica": null,
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": null,
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": false,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": 0,
      "support": {
        "intelligent": "budget_pending",
        "personalized": null
      }
    },
    {
      "sku": "nomina_pro",
      "name": "Empresarial",
      "brand": "Doravia Nómina",
      "product": "nomina",
      "monthly_cop": 139900,
      "annual_cop": 1399000,
      "provisional": true,
      "availability": "bloqueado",
      "blockers": [
        "commercial_validation",
        "provider_costs",
        "indirect_taxes",
        "bold_channel",
        "fiscal_validation",
        "NOM-001"
      ],
      "limits": {
        "max_usuarios": null,
        "max_bodegas": null,
        "max_facturas_mes": null,
        "max_facturas_ano": null,
        "max_empleados": 100,
        "document_limit": null,
        "max_ia_docs_mes": 0,
        "empresas": 1,
        "cajas": null,
        "almacenamiento_mb": null,
        "importaciones": null,
        "exportaciones": null,
        "sucursales": null
      },
      "accounting_level": 0,
      "features": {
        "pos": false,
        "pos_multi_caja": false,
        "inventario": false,
        "facturacion_ilimitada": false,
        "facturacion_recurrente": false,
        "reportes_comparativos": false,
        "centros_costos": false,
        "multi_sede": false,
        "ensamble": false,
        "cartera_avanzada": false,
        "cotizaciones": false,
        "cotizacion_a_factura": false,
        "oportunidades_crm": false,
        "pipeline_comercial": false,
        "gastos": false,
        "cuentas_por_pagar": false,
        "programacion_pagos": false,
        "flujo_caja": false,
        "ia_asistente": false,
        "agenda_servicios": false,
        "conciliacion_bancaria": false
      },
      "fiscal": {
        "factura_electronica": null,
        "nota_credito": null,
        "nota_debito": null,
        "equivalente_pos": null,
        "documento_soporte": null,
        "nomina_electronica": null,
        "ajuste_nomina": null
      },
      "fiscal_coverage_included": false,
      "ai": {
        "included": true,
        "assistant_included": true,
        "credits": null,
        "weights": {},
        "max_budget_cop": null,
        "expiry_days": null,
        "purchasable_packs": false,
        "availability": "pendiente_validacion_comercial"
      },
      "legacy_ai_document_quota": 0,
      "support": {
        "intelligent": "budget_pending",
        "personalized": null
      }
    }
  ],
  "packages": [
    {
      "sku": "comercio",
      "name": "Comercio",
      "components": [
        "semilla",
        "punto"
      ],
      "monthly_cop": 89900,
      "annual_cop": 899000,
      "availability": "bloqueado",
      "blockers": [
        "component_readiness",
        "allocation_policy",
        "taxes",
        "bold_channel"
      ],
      "allocation_policy": "proportional_standalone_price_largest_remainder_provisional",
      "shared_quotas": "not_summed"
    },
    {
      "sku": "business",
      "name": "Business",
      "components": [
        "raiz",
        "punto_plus"
      ],
      "monthly_cop": 139900,
      "annual_cop": 1399000,
      "availability": "bloqueado",
      "blockers": [
        "component_readiness",
        "allocation_policy",
        "taxes",
        "bold_channel"
      ],
      "allocation_policy": "proportional_standalone_price_largest_remainder_provisional",
      "shared_quotas": "not_summed"
    },
    {
      "sku": "business_nomina",
      "name": "Business Nómina",
      "components": [
        "raiz",
        "punto_plus",
        "nomina_raiz"
      ],
      "monthly_cop": 159900,
      "annual_cop": 1599000,
      "availability": "bloqueado",
      "blockers": [
        "component_readiness",
        "allocation_policy",
        "taxes",
        "bold_channel"
      ],
      "allocation_policy": "proportional_standalone_price_largest_remainder_provisional",
      "shared_quotas": "not_summed"
    },
    {
      "sku": "doravia_360",
      "name": "Doravia 360",
      "components": [
        "cosecha",
        "punto_plus",
        "nomina_brote"
      ],
      "monthly_cop": 249900,
      "annual_cop": 2499000,
      "availability": "bloqueado",
      "blockers": [
        "component_readiness",
        "allocation_policy",
        "taxes",
        "bold_channel"
      ],
      "allocation_policy": "proportional_standalone_price_largest_remainder_provisional",
      "shared_quotas": "not_summed"
    }
  ],
  "addons": [
    {
      "sku": "ai_credit_pack",
      "resource": "ai",
      "quantity": null,
      "monthly_cop": null,
      "annual_cop": null,
      "availability": "pendiente_validacion_comercial",
      "enabled": false,
      "expiry_days": null
    },
    {
      "sku": "factura_electronica_pack",
      "resource": "factura_electronica",
      "quantity": null,
      "monthly_cop": null,
      "annual_cop": null,
      "availability": "pendiente_validacion_comercial",
      "enabled": false,
      "expiry_days": null
    },
    {
      "sku": "nota_credito_pack",
      "resource": "nota_credito",
      "quantity": null,
      "monthly_cop": null,
      "annual_cop": null,
      "availability": "pendiente_validacion_comercial",
      "enabled": false,
      "expiry_days": null
    },
    {
      "sku": "nota_debito_pack",
      "resource": "nota_debito",
      "quantity": null,
      "monthly_cop": null,
      "annual_cop": null,
      "availability": "pendiente_validacion_comercial",
      "enabled": false,
      "expiry_days": null
    },
    {
      "sku": "equivalente_pos_pack",
      "resource": "equivalente_pos",
      "quantity": null,
      "monthly_cop": null,
      "annual_cop": null,
      "availability": "pendiente_validacion_comercial",
      "enabled": false,
      "expiry_days": null
    },
    {
      "sku": "documento_soporte_pack",
      "resource": "documento_soporte",
      "quantity": null,
      "monthly_cop": null,
      "annual_cop": null,
      "availability": "pendiente_validacion_comercial",
      "enabled": false,
      "expiry_days": null
    },
    {
      "sku": "nomina_electronica_pack",
      "resource": "nomina_electronica",
      "quantity": null,
      "monthly_cop": null,
      "annual_cop": null,
      "availability": "pendiente_validacion_comercial",
      "enabled": false,
      "expiry_days": null
    },
    {
      "sku": "ajuste_nomina_pack",
      "resource": "ajuste_nomina",
      "quantity": null,
      "monthly_cop": null,
      "annual_cop": null,
      "availability": "pendiente_validacion_comercial",
      "enabled": false,
      "expiry_days": null
    }
  ],
  "ai_operations": {
    "business_assistant": {
      "credits_weight": null,
      "cost_model": null,
      "availability": "pendiente_validacion_comercial"
    },
    "intelligent_support": {
      "credits_weight": null,
      "cost_model": null,
      "availability": "pendiente_validacion_comercial"
    },
    "document_reading": {
      "credits_weight": null,
      "cost_model": null,
      "availability": "pendiente_validacion_comercial"
    },
    "image_processing": {
      "credits_weight": null,
      "cost_model": null,
      "availability": "pendiente_validacion_comercial"
    },
    "dictation": {
      "credits_weight": null,
      "cost_model": null,
      "availability": "pendiente_validacion_comercial"
    },
    "financial_analysis": {
      "credits_weight": null,
      "cost_model": null,
      "availability": "pendiente_validacion_comercial"
    },
    "accounting_suggestions": {
      "credits_weight": null,
      "cost_model": null,
      "availability": "pendiente_validacion_comercial"
    },
    "report_generation": {
      "credits_weight": null,
      "cost_model": null,
      "availability": "pendiente_validacion_comercial"
    },
    "advanced_analysis": {
      "credits_weight": null,
      "cost_model": null,
      "availability": "pendiente_validacion_comercial"
    },
    "business_predictions": {
      "credits_weight": null,
      "cost_model": null,
      "availability": "proximamente"
    },
    "intelligent_automation": {
      "credits_weight": null,
      "cost_model": null,
      "availability": "proximamente"
    }
  },
  "ai_model_costs": {
    "provider": null,
    "model": null,
    "input_per_million_tokens_cop": null,
    "output_per_million_tokens_cop": null,
    "currency_conversion": null
  }
} as const;
export type CommercialOffer = typeof COMMERCIAL_CATALOG.offers[number];
export type CommercialPackage = typeof COMMERCIAL_CATALOG.packages[number];
export type CommercialCycle = "mensual"|"anual";
export function commercialOffer(sku:string){return COMMERCIAL_CATALOG.offers.find(p=>p.sku===sku);}
export function commercialPackage(sku:string){return COMMERCIAL_CATALOG.packages.find(p=>p.sku===sku);}
export function commercialPrice(sku:string,cycle:string){const p=commercialOffer(sku)??commercialPackage(sku);if(!p)throw Error("SKU desconocido");if(cycle!=="mensual"&&cycle!=="anual")throw Error("Financiación no habilitada");return cycle==="mensual"?p.monthly_cop:p.annual_cop;}
export function commercialPlanSlug(sku:string,version:string=COMMERCIAL_CATALOG.version){if(!commercialOffer(sku)||!/^com[a-z0-9-]{1,29}$/.test(version))throw Error("SKU o revisión desconocida");return sku+"__"+version;}
/** Provisional allocation, exact COP cents, stable largest-remainder tie break by component order.
 * Not an accounting revenue-recognition policy; operational activation still needs approval. */
export function allocatePackage(sku:string,cycle:CommercialCycle){const p=commercialPackage(sku);if(!p)throw Error("Paquete desconocido");const weights=p.components.map(s=>BigInt(commercialPrice(s,cycle)));const total=BigInt(commercialPrice(sku,cycle))*100n;const sum=weights.reduce((a,b)=>a+b,0n);const rows=weights.map((w,i)=>({sku:p.components[i],minor:total*w/sum,remainder:total*w%sum}));let left=total-rows.reduce((a,b)=>a+b.minor,0n);for(const row of [...rows].sort((a,b)=>a.remainder===b.remainder?rows.indexOf(a)-rows.indexOf(b):a.remainder>b.remainder?-1:1)){if(left-->0n)row.minor++;}return rows.map(r=>({sku:r.sku,amount_cop:`${r.minor/100n}.${String(r.minor%100n).padStart(2,"0")}`}));}
