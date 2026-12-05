# Protocolo de desarrollo

Partir del SHA/bundle exacto indicado y verificar hash DELIVERY, ascendencia, git fsck --full, rama y árbol limpio. Crear rama local de tarea. Leer informes y AGENTS aplicables; no atribuir correcciones heredadas a la nueva tarea. Identificar flujos y contratos antes de editar. Reutilizar FIN, FE, COM, PAY, SUB y gateway IA; no crear ledgers comerciales paralelos. Políticas no verificadas permanecen deshabilitadas. Código y cambios de esquema aditivos, explícitos y trazables. Revisar vigencia normativa con fuentes oficiales; una consulta no sustituye revisión laboral/contable.


Restricciones permanentes: sin push, PR, merge hacia main, despliegue, producción, datos/credenciales reales, cobros, emisiones, contratos externos o IA facturable salvo autorización posterior explícita y específica. No alterar precios, contratos históricos, políticas contables, cierres o bloqueos FE002. Ningún simulador acredita cumplimiento legal/fiscal o calidad semántica real.


## OPS001 — límites operacionales
No equiparar configuración IaC con servicio activo. Mantener Node22/pnpm11.13.1. Presupuestar conexiones por proceso (negocio10+readiness1+coordinación2; CLI/migradores adicionales), deadlines y almacenamiento antes de ejecutar. Sesiones advisory requieren conexión directa comprobada; no declarar seguro un pooler por una variable de entorno. Relojes globales alterados no son necesarios para las suites OPS. Ver docs/operations/OPS-001-RESILIENCE.md.
