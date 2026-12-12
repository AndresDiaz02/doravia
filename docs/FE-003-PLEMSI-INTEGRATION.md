# FE-003 — Plemsi: cierre local verificable y bloqueos externos

## Resumen para el fundador

Plemsi queda identificado como proveedor principal por decisión del fundador, con firma por mandato como preferencia sujeta a contrato y tipo documental. La arquitectura multiproveedor y todos los bloqueos productivos se conservan. Se corrigió el transporte heredado y se añadió diagnóstico integrado de habilitación; **no se declara completada la integración fiscal real**.

El sitio oficial https://plemsi.com enlaza a https://documenter.getpostman.com/view/15737545/UVJbJHv7. La documentación devuelve403 desde este entorno, incluido su gateway público. Las raíces de los hosts heredados responden404, lo que no confirma ni refuta rutas API, sandbox, autenticación o disponibilidad. No se atribuye el403 específicamente al proveedor. **Ningún endpoint técnico quedó oficialmente verificado.** La propuesta Red de Aliados2026 no se encontró como archivo entregado localmente; las condiciones indicadas por el fundador se conservan como referencia comercial, no como contrato o tarifa vigente2027.

No se utilizó ninguna credencial real ni se ejecutó sandbox externo. Se reducen pendientes internos comprobables, sin inventar esquemas, CUNE/CUFE, endpoints, firmas o garantías de idempotencia. El fundador debe aportar documentación oficial exportada y saneada o habilitar su consulta, contrato/mandato y autorización explícita de pruebas sin efectos/costos antes de validar transporte real.

## Base y preservación

Base NOM004 `420a362d56f5fc5a4e6043e29939e5aeae6d9a84`, rama `feat/fe-003-plemsi-integration`. Se verificaron26bundles por SHA256, árbol limpio y fsck. Se mantienen SEC/PAY/SUB/FIN/COM/FE/NOM/OPS e INT002B. No hay migración nueva ni checksum histórico cambiado. No se modifica main, producción, precios o contratos. No hay push, PR, despliegue, cobro, emisión, proveedor contratado o IA facturable. INT002 sigue aplazado.

## Auditoría y cambios necesarios

Ver AUDITORIA.csv/JSON: cada capacidad tiene referencia exacta, implementación heredada, clasificación, compatibilidad y acción mínima. ENDPOINTS.csv/JSON inventaría diez llamadas heredadas sin promoverlas a documentación oficial. CAPACIDADES.csv distingue factura, notas, soporte, POS, nómina/ajustes y recepción. Los proveedores reales siguen sin contrato verificado.

Se reutiliza el mismo cliente `plemsi.service.ts`; no se crea otro cliente de negocio. Su frontera HTTP ahora:

- Solo acepta HTTPS y dos orígenes heredados candidatos exactos; rechaza credenciales en URL, puertos alternos, hosts parecidos, rutas manipuladas y parámetros de redirección/secreto. Una URL de entorno no autoriza otro destino.
- Rechaza redirecciones con credenciales, exige verificación TLS y conserva timeouts/cancelación. No deshabilita CA/TLS ni prueba certificados autofirmados como si fueran producción.
- Realiza una sola solicitud, sin retry automático de POST ambiguo,429 o500. Se requiere reconciliación/consulta segura o revisión, según FE001; no se promete idempotencia remota.
- Limita respuestas JSON a2MiB mediante lectura acotada, sin guardar cuerpos del proveedor en mensajes de error. Errores de autenticación, rate limit y transporte son códigos seguros; logs operativos estructurados solo contienen ruta/método/estado/tamaño.
- Mantiene el formato heredado de éxito por compatibilidad y lo marca `fiscal_acceptance_verified=false`. No se interpreta `ok` como prueba fiscal. Los adaptadores reales permanecen bloqueados: ese resultado no puede promoverse al outbox como aceptación.

El cliente heredado solo admite la ejecución de sus contratos controlados en modo test, con base local doravia_test_ y autorización sintética explícita. Desarrollo, producción y cualquier destino DB remoto quedan bloqueados por contrato/autorización pendiente. No basta NODE_ENV=test ni guardar una clave. La barrera staging de INT002B bloquea el transporte externo antes de fetch; binding, aislamiento de red, almacenamiento y worker autorizado no tienen excepciones nuevas. El helper HTTP no habilita emisión por sí mismo y no sustituye los controles de negocio. Los hosts candidatos no quedan certificados como base productiva/sandbox por estar en una allowlist heredada; se deben confirmar antes de usar credenciales.

## Integración fiscal conservada

FE001 continúa siendo el único motor de identidad, numeración, outbox, leases, reconciliación, evidencia y efectos locales. FE002 mantiene configuración cifrada y catálogo de capacidades; Plemsi principal no significa send/lookup/evidence verificados. El adaptador Plemsi real se mantiene restringido porque faltan contratos verificables para mapear los DTO y normalizar aceptación.

No se duplican colas, ledgers o credenciales. Se preserva COM002/003: cuotas reservadas/consumidas por identidad, costos NULL cuando son desconocidos y ausencia de pooling automático. Se registra la intención aprobada de compartir cupos por NIT, pero no se inventan reglas de distribución, contabilización o cobro. No se suman bolsas entre empresas distintas, ni se habilitan documentos ilimitados, packs o precios definitivos. Tarifas2026 no se convierten en costo2027.

FIN001/002 conserva atomicidad e inventario/costo de ventas. La emisión de una venta POS existente no repite venta, despacho o asiento. Devolución física, monetaria y ajuste fiscal siguen separados. Impuestos, descuentos, documentos soporte, ajustes POS y eventos de recepción no se completan mediante campos inventados: sus mapeos pendientes están enumerados. Los formatos heredados con Number/toFixed y valores de relleno no se declaran seguros para emisión real; no se cambian reglas tributarias sin contrato y revisión.

NOM004 permanece íntegro: snapshot mensual aprobado y contabilizado, origen inmutable, CUNE exclusivamente simulado, ajustes candidatos sin cambios al histórico ni nuevos pagos/asientos. Quincenas, correcciones monetarias integrales y cadenas siguen bloqueadas. No se vuelve al detalle antiguo para fiscalizar una revisión.

## Activación y experiencia

La ruta de diagnóstico `/api/fiscal/plemsi/habilitacion` valida permisos fiscales vigentes y pertenencia. Consulta únicamente presencia de credencial y flags, nunca los valores. Diferencia identificación local, proveedor guardado, mandato/firma, habilitación DIAN, acceso a pruebas, numeración, validación por tipo y autorización productiva. Un flag heredado o una API Key no generan aprobación. Los estados externos permanecen pendientes hasta contar con evidencia verificable; no se simula un proceso de habilitación como si fuera Plemsi real.

El panel existente de proveedor muestra Plemsi principal, mandato preferente y pasos pendientes en español; se reutiliza en ERP y nómina. Satélite conserva su seguimiento y comunica la selección sin duplicar configuración. Nova utiliza la interfaz ERP según sus permisos. No se exige un certificado individual ni se cobra renovación inexistente. Certificados propios, mandato y disponibilidad por documento requieren contrato. Panel fundador conserva diagnóstico de cola, errores y costos desconocidos sin exponer salarios ni claves.

## Pruebas y límites de evidencia

NivelA: unitarias, PostgreSQL, contratos Node y contratos HTTP controlados. Los nuevos contratos HTTP inyectan fetch y Response: **no son solicitudes a Plemsi**. Las suites heredadas cubren doble clic, concurrencia, lease, aceptación simulada perdida, recuperación, errores, revocación, privacidad, cuotas y efectos únicos. Las pruebas nuevas cubren destinos/TLS/redirecciones/tamaño, ausencia de retry, errores redactados y diagnóstico multiempresa/revocado. No se debilitan pruebas antiguas.

NivelB: **no ejecutado**. No hay API Key de sandbox expresamente autorizada, endpoint/base de pruebas confirmado, emisor sintético habilitado, mandato/firma o garantía de ausencia de efectos/cobros. No se emite ni se habilita ante DIAN para obtener evidencia.

NivelC: fuera de alcance, **NO-GO**. Ninguna prueba local certifica fiscalidad, aprobación comercial o capacidad productiva. El webhook de FE001 es HMAC de fixture; no se etiqueta como mecanismo Plemsi. La aceptación HTTP200, respuestas incompletas o errores429/500 no se usan como aceptación fiscal.

Fallos conservados: caché efímera perdida al reiniciar y pnpm optimista detectando enlaces como instalación completa, resuelto reimportando lockfile congelado con comprobación optimista deshabilitada; fixture nuevo de staging que inicialmente combinaba NODE_ENV=test y staging, rechazado correctamente; primer recorrido de navegador buscó un componente ERP en POS, corregido al recorrido real por producto. No se cambian guardas para pasar pruebas. Advertencia heredada Vitest sobre vi.mock Plemsi persiste.

## Dependencias externas exactas y acción del fundador

1. Export oficial de colección/especificación versionada, sin credenciales, para cada tipo: base sandbox/producción, autenticación/alcance por emisor, request/response, catálogos, estados y errores.
2. Confirmación escrita de identidad inequívoca/idempotencia, consulta por identidad/CUFE/CUDE/CUNE, límites,429/backoff y comportamiento de respuesta perdida. Sin consulta segura: revisión manual, no reenvío automático.
3. Contrato de recuperación XML/PDF, hashes/identificadores, firma/mandato por tipo, alta/habilitación emisor y test-set. Automatizar solo operaciones documentadas; intervención humana explícita donde corresponda.
4. Contrato de webhooks: firma, secretos por ambiente/empresa, identidad, replay, duplicados y eventos fuera de orden. No activar URL genérica ni inventar HMAC Plemsi.
5. Autorización específica de sandbox con empresa/empleados sintéticos, credenciales de alcance mínimo en custodia segura fuera del chat/Git, aislamiento verificado y ausencia de cargos o efectos fiscales.
6. Contrato comercial, tarifas efectivas, seis años de conservación anunciados, mandato, soporte, costos por originales/rechazos/ajustes y reglas de bolsa compartida por NIT. Mantener costos desconocidos y GO comercial bloqueado hasta revisión.

## Ensayos reproducibles pendientes

Primero verificar catálogo/contrato contra AUDITORIA y ENDPOINTS; no tomar los endpoints heredados como fuente oficial. Añadir ejemplos sintéticos autorizados al contrato HTTP existente, conservando identidad y pruebas heredadas; nunca colocar API Keys en fixtures. Ejecutar suites locales con Node22/pnpm11.13.1/PG16.16 y bases exclusivas. Para sandbox, documentar autorización, destino, permisos, mandato/test-set, costos y aislamiento antes de habilitar transporte; no basta una variable. El escenario debe confirmar aceptación por documento, recuperar XML/PDF y demostrar que pérdida de respuesta consulta sin segunda emisión. Ninguno de esos ensayos externos se ha ejecutado aquí.

## Dictámenes

- Técnico local: GO condicionado para hardening, diagnóstico y arquitectura restringida; no equivale a integración Plemsi real completa.
- Integración sandbox: NO-GO por contrato/acceso/autorización pendientes.
- Fiscal: NO-GO por validación externa, firma, habilitación y mapeos pendientes.
- Comercial: NO-GO por contrato/costos, cuotas y demás políticas pendientes.
- Productivo: NO-GO; sin staging remoto aprobado ni emisiones reales autorizadas.

## Resultados finales verificables

**1149unitarias +840PostgreSQL +21contratos Node =2010pruebas**,32nuevas sobre1978heredadas. Fuentes de84archivos heredados de prueba intactas. API/ERP/POS/migraciones typechecks aprobados; builds oficiales API/ERP/POS, landing estática y builds de ensayo con URLs explícitas aprobados. Node22.23.5, pnpm11.13.1 y PostgreSQL16.16. Instalación congelada reproducida offline tras recuperar caché.

39comprobaciones Chromium con API local real, sin interceptar API, ERP/POS1280/820/390 y panel fundador; el panel Plemsi se verifica en la ruta fiscal ERP real, no se supone un componente inexistente en POS. Capturas en screenshots. Binding staging local preservado, orígenes productivos rechazados, altas/pagos/webhook real bloqueados. No acredita aislamiento remoto ni CI externo.

Restauración histórica:158tablas originales comparadas con ampliaciones esperadas/proyección de columnas heredadas de comisiones; datos/constraints/índices/secuencias invariantes dentro del fixture. Restauración actual:164tablas públicas,19orígenes NOM004 y sus documentos/evidencias simulados, seguida de migración sin transformaciones. Ambas aprobadas; cobertura poblada limitada a fixtures sintéticos. La comparación de constraints solo normaliza casts PostgreSQL de arrays ya previstos por OPS. Migraciones repetidas no aplican cambios.

No se volvió a consultar un proveedor fiscal para generar estos resultados. Las únicas consultas externas fueron documentación pública anónima y descarga de runtimes/dependencias para pruebas locales. No se leyó ni reutilizó ninguna clave real de sandbox/producción.
