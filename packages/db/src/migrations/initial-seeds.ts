// Existing defaults, ONLY in a transaction whose initial public database was empty.
export const initialSeeds = [
  {
    "id": "legacy-0129",
    "sql": "INSERT INTO cuentas_contables (id, tenant_id, codigo, nombre, tipo, naturaleza, nivel, padre_id, activo)\n   SELECT gen_random_uuid(), NULL, '2410', 'Impuesto al Consumo por pagar', 'pasivo', 'credito', 3, NULL, true\n   WHERE NOT EXISTS (SELECT 1 FROM cuentas_contables WHERE codigo = '2410' AND tenant_id IS NULL)"
  },
  {
    "id": "legacy-0197",
    "sql": "INSERT INTO tax_parameters (parametro, descripcion, valor, unidad, valido_desde, valido_hasta, fuente_normativa, creado_por)\n   VALUES\n     ('uvt',                          'Unidad de Valor Tributario',                      52374.00, 'cop', '2026-01-01', '2026-12-31', 'Resolución DIAN 000238 de 2025', 'seed'),\n     ('iva_general_pct',              'Tarifa general IVA',                              19.00,    'pct', '2026-01-01', '9999-12-31', 'Art. 468 ET', 'seed'),\n     ('impoconsumo_pct',              'Impoconsumo licores/comidas rápidas',             8.00,     'pct', '2026-01-01', '9999-12-31', 'Art. 512-1 ET', 'seed'),\n     ('retefuente_compras_base_uvt',  'Base mínima ReteFuente compras (27 UVT)',         27.00,    'uvt', '2026-01-01', '9999-12-31', 'Art. 868-1 ET', 'seed'),\n     ('retefuente_compras_pct',       'Tarifa ReteFuente compras generales',             2.50,     'pct', '2026-01-01', '9999-12-31', 'Art. 868-1 ET', 'seed'),\n     ('retefuente_servicios_base_uvt','Base mínima ReteFuente servicios (4 UVT)',        4.00,     'uvt', '2026-01-01', '9999-12-31', 'Art. 868-1 ET', 'seed'),\n     ('retefuente_servicios_pct',     'Tarifa ReteFuente servicios generales',           4.00,     'pct', '2026-01-01', '9999-12-31', 'Art. 868-1 ET', 'seed'),\n     ('retefuente_honorarios_pct',    'Tarifa ReteFuente honorarios/comisiones',         10.00,    'pct', '2026-01-01', '9999-12-31', 'Art. 392 ET',   'seed'),\n     ('retefuente_arrendamiento_pct', 'Tarifa ReteFuente arrendamiento inmuebles',       3.50,     'pct', '2026-01-01', '9999-12-31', 'Art. 401 ET',   'seed')\n   ON CONFLICT (parametro, valido_desde) DO NOTHING"
  },
  {
    "id": "legacy-0227",
    "sql": "INSERT INTO cuentas_contables (id, tenant_id, codigo, nombre, tipo, naturaleza, nivel, padre_id, activo)\n   SELECT gen_random_uuid(), NULL, '2370', 'Retenciones y aportes de nómina por pagar', 'pasivo', 'credito', 3, NULL, true\n   WHERE NOT EXISTS (SELECT 1 FROM cuentas_contables WHERE codigo = '2370' AND tenant_id IS NULL)"
  },
  {
    "id": "legacy-0229",
    "sql": "INSERT INTO parametros_nomina_anuales (\n     ano, salario_minimo_cop, auxilio_transporte_cop, tope_auxilio_transporte_smlv,\n     salud_empleado_pct, salud_empleador_pct, pension_empleado_pct, pension_empleador_pct,\n     arl_pct_default, sena_pct, icbf_pct, caja_compensacion_pct,\n     cesantias_pct, intereses_cesantias_pct, prima_pct, vacaciones_pct,\n     retencion_base_uvt, retencion_pct_simplificada, fuente_normativa, creado_por\n   )\n   VALUES (\n     2026, 1750905, 249095, 2.00,\n     4.00, 8.50, 4.00, 12.00,\n     0.5220, 2.00, 3.00, 4.00,\n     8.33, 12.00, 8.33, 4.17,\n     95.00, 19.00,\n     'Decretos 1469 y 1470 de diciembre de 2025 (Min. Trabajo) — SMLV y auxilio de transporte 2026. Porcentajes: Art. 204/244 Ley 100 de 1993, Ley 21 de 1982.',\n     'seed'\n   )\n   ON CONFLICT (ano) DO NOTHING"
  },
  {
    "id": "legacy-0230",
    "sql": "UPDATE parametros_nomina_anuales\n   SET salario_minimo_cop = 1750905,\n       auxilio_transporte_cop = 249095,\n       fuente_normativa = 'Decretos 1469 y 1470 de diciembre de 2025 (Min. Trabajo) — SMLV y auxilio de transporte 2026. Porcentajes: Art. 204/244 Ley 100 de 1993, Ley 21 de 1982.'\n   WHERE ano = 2026 AND salario_minimo_cop = 1509000 AND auxilio_transporte_cop = 212000"
  },
  {
    "id": "legacy-0232",
    "sql": "INSERT INTO nomina_config_global (id, banner_activo) VALUES ('global', true) ON CONFLICT (id) DO NOTHING"
  }
] as const;
