# Protocolo de seguridad

Revalidar usuario, empresa, membresía, rol, permiso y suscripción en servidor; no confiar en tenant_id o permisos del cliente/modelo. Aislar datos, documentos, trabajadores y exportaciones. Usar esquemas estrictos y SQL parametrizado. Cifrar credenciales y evidencia salarial sensible con servicios existentes; no logs con salarios, identificaciones, tokens o cuentas. Confirmación humana no equivale a autorización autónoma. Revalidar antes de efectos e idempotency replay; historial revocado no se reutiliza. Ningún ejecutor financiero del modelo. Costos desconocidos no son cero. Aplicar límites temporales, de filas, archivos, concurrencia y presupuesto.


Restricciones permanentes: sin push, PR, merge hacia main, despliegue, producción, datos/credenciales reales, cobros, emisiones, contratos externos o IA facturable salvo autorización posterior explícita y específica. No alterar precios, contratos históricos, políticas contables, cierres o bloqueos FE002. Ningún simulador acredita cumplimiento legal/fiscal o calidad semántica real.


## OPS001 — privacidad operacional
Registrar solo campos permitidos y request_id generado en servidor; nunca argumentos console heredados, SQL/params, tokens, salarios, conversaciones o documentos. Métricas globales solo fundador y no-store. Sentry debe reconstruir eventos sin payloads privados; transporte externo requiere evaluación autorizada. Clave AES de backup aleatoria0600 fuera de Git/ZIP y custodia separada; checksum no sustituye autenticidad ni IAM. No ampliar acceso a pg_stat_activity o DDL del runtime sin revisión.
