# Memoria operativa de MiCaja

Última actualización: 11 de agosto de 2026.

Este documento conserva las decisiones funcionales que deben mantenerse al
evolucionar el proyecto. No contiene contraseñas, tokens ni datos de acceso.

## Propósito y alcance

MiCaja es un panel privado, móvil y responsivo para controlar finanzas personales
y de trabajo. La prioridad funcional actual es dejar sólidos, por separado, Caja
Chile y Cuadre de Caja antes de extender otros módulos.

- **Caja Chile** sirve para entender el flujo diario de ingresos y gastos,
  presupuestos, categorías y excedente mensual.
- **Cuadre de Caja** sirve para saber cuánto capital chileno real está disponible
  para prestar de inmediato y cómo se compara con lo que las rutas deberían tener.
- Los préstamos familiares de Colombia no forman parte de Cuadre de Caja.
- No se mezclan CLP y COP ni flujo personal con capital prestable.

## Caja Chile

- Moneda: CLP.
- Fuente de verdad: PostgreSQL.
- Google Sheets no es su fuente operativa; queda para los dominios aún no migrados
  y como referencia de transición.
- Un movimiento tiene tipo, categoría y ámbito (`personal`, `trabajo` o
  `compartido`).
- Las categorías activas son la única lista disponible al registrar. El formulario
  global (incluido el botón `+` móvil) las consulta autenticadamente a PostgreSQL,
  muestra un estado de carga explícito y no permite guardar si no logra cargarlas.
- El formulario móvil prioriza tipo, monto, categoría, ámbito y fecha; las
  categorías se eligen desde un selector compacto y la descripción es opcional,
  disponible dentro de un panel de detalles para no bloquear registros rápidos.
- Las plantillas recurrentes generan propuestas; la ocurrencia real se confirma
  para evitar duplicados.
- Los gastos de tarjeta registrados uno a uno en el día ya cuentan como gasto. El
  pago total de la factura no debe volver a registrarse como gasto porque duplicaría
  el flujo.
- El dashboard muestra el mes como visión principal y añade control corto:
  gastos, ingresos y flujo neto reales de hoy; semana de lunes a hoy comparada
  contra el mismo tramo anterior; y ritmo proporcional de presupuestos. Todos
  esos cortes usan `America/Santiago` y no incluyen recurrencias pendientes.

## Cuadre de Caja

### Definiciones financieras

- Moneda: CLP.
- Todo efectivo y saldo de cuentas bancarias en Chile se considera disponible para
  prestar de inmediato.
- `Caja Sistema` es la referencia de lo que cada ruta debería tener; puede ser
  negativa.
- `Efectivo disponible` es el efectivo real de la ruta; no puede ser negativo.
- `Total caja + cuentas` = efectivo real de rutas + saldos bancarios. Es el
  disponible bruto para prestar.
- `Disponible neto` = disponible bruto - sueldos devengados aún no pagados.
- `Saldo a favor / contra` = disponible bruto - total de Caja Sistema.

### Operación diaria

- Las cuentas y rutas se crean, editan o archivan desde el módulo. Solo se permite
  archivar cuando sus saldos relevantes están en cero.
- El recaudo que reporta un trabajador se registra por ruta y día:
  - efectivo: aumenta automáticamente el efectivo disponible de la ruta;
  - transferencia: aumenta la cuenta bancaria elegida.
- Los recaudos no alteran Caja Sistema ni el sueldo del trabajador.
- Las salidas (préstamos, pagos de sueldo, transferencias u otros) modifican el
  origen/destino real correspondiente y quedan auditadas.
- Los préstamos, gastos y traslados manuales se pueden editar desde la actividad
  reciente. La corrección revierte el efecto anterior y aplica el nuevo de forma
  atómica, con versión para impedir ediciones simultáneas. Los pagos de sueldo se
  corrigen solo desde el módulo de Sueldos.
- El cierre diario compara saldos esperados con el dinero contado. Es una foto de
  control, nunca una modificación de saldos.

### Trabajadores y sueldos

- Un trabajador puede estar asignado a varias rutas.
- La comisión porcentual es configurable por trabajador.
- El sueldo semanal se administra manualmente; no se recalcula al editar recaudos.
- Los sueldos pendientes reducen el disponible neto hasta marcarlos como pagados.
- Cada semana de lunes a sábado permanece abierta y visible hasta que todos sus
  sueldos correspondientes sean pagados. El lunes siguiente inicia una semana
  nueva sin ocultar las obligaciones anteriores.
- La pantalla de Sueldos permite seleccionar semanas abiertas anteriores,
  corregir sus recaudos manuales y pagar desde la cuenta o efectivo disponible.
  Una semana pagada queda bloqueada para conservar el historial.

### Integración my-money-app

- Solo actualiza `Caja Sistema` de rutas vinculadas; nunca bancos, efectivo,
  recaudos, sueldos ni cierres.
- Cada ruta define opcionalmente su ID externo y el formato de la fuente:
  `Pesos CLP ×1` o `Miles de CLP ×1.000`.
- La sincronización se ejecuta al abrir Cuadre de Caja y también se puede solicitar
  manualmente desde la interfaz. La página no espera a my-money-app: se muestra
  con el último valor guardado y el navegador sincroniza en segundo plano (como
  máximo una vez por minuto) y refresca al terminar.
- Para fuentes en miles, se permiten decimales: `852,06` se convierte a `$852.060`.
- La ruta TyA está vinculada al ID externo `7` y usa escala `×1.000`.
- Si my-money-app falla, se conserva el último valor sincronizado y se muestra el
  estado de error; no se inventan ni se borran saldos.
- Las credenciales se configuran solo en el entorno del servidor bajo
  `MY_MONEY_API_URL`, `MY_MONEY_USERNAME` y `MY_MONEY_PASSWORD`.

## Caja Colombia

- Moneda: COP.
- Fuente operativa: PostgreSQL. Google Sheets conserva el histórico importado;
  no vuelve a ser la base de escritura después del corte.
- La posición real se separa en dos bolsillos: `Cuenta bancaria` y `Efectivo`.
- El saldo inicial del corte `2026-08-10` es $849.000 en banco y $0 en efectivo.
  El saldo disponible se calcula como esos saldos más los movimientos posteriores
  al corte. Los movimientos históricos anteriores conservan su trazabilidad, pero
  no se suman otra vez al saldo inicial.
- Cada registro nuevo debe indicar ingreso o egreso, categoría y bolsillo
  afectado. Un traslado entre bolsillos será neutro para el flujo cuando se
  integre esa operación.
- Las categorías COP distinguen préstamos entregados/recibidos, remesas y gastos
  personales o de trabajo. Se administran desde la pestaña Categorías: se pueden
  crear, editar y activar/desactivar; una categoría con movimientos no puede
  cambiar de ingreso a egreso para preservar el historial. La integración con
  Préstamos creará movimientos vinculados para evitar doble registro.
- El dashboard separa saldo disponible real de flujo neto del día, semana, mes y
  flujo desde el corte inicial. El histórico anterior al corte se conserva como
  referencia y no se mezcla con el saldo actual. Banco y efectivo siempre se
  muestran por separado y la pantalla es operable desde el teléfono.
- El CRUD de movimientos está validado en producción: crear ingresos y egresos,
  editar, eliminar con confirmación y actualizar correctamente el saldo de banco
  o efectivo. Las categorías se administran desde la pestaña Categorías.
- Busetas mantiene su propio dominio operativo; sus inversiones y recuperaciones
  no se duplican dentro de Caja Colombia.

## Préstamos

- Moneda: COP y únicamente obligaciones familiares de Colombia.
- Fuente operativa: PostgreSQL desde el corte de agosto de 2026; Google Sheets
  conserva el historial importado como respaldo.
- El modelo separa cada persona en dos relaciones posibles: `Me deben` o `Yo
  debo`. Cada movimiento es un `Préstamo` (aumenta el saldo) o un `Abono`
  (reduce el saldo).
- No se calculan intereses ni fechas de vencimiento. El saldo pendiente es
  principal acumulado menos abonos acumulados.
- El historial importado conserva 16 movimientos válidos: Jorge tiene pendiente
  $3.487.500 COP; Tatiana y Cristian están saldados. La fila de Angie con monto
  cero no se importó como movimiento.
- El módulo no modifica automáticamente Caja Colombia todavía. Cualquier
  vinculación futura debe ser explícita e idempotente para no duplicar dinero
  real en banco o efectivo.
- Los abonos deben seleccionar una persona existente por su identificador; si se
  escribe un nombre parecido (por ejemplo, `Jorje` en vez de `Jorge`) la API lo
  rechaza y no crea una deuda paralela. `Nueva persona` queda reservado para
  registrar una relación nueva, normalmente al crear el primer préstamo.
- El dashboard muestra por cobrar, por pagar, posición neta, progreso por
  persona, timeline y CRUD móvil con confirmación para eliminar.

## Portafolio

- Moneda operativa: USD. Es independiente de Caja Chile y Cuadre de Caja.
- Fuente de verdad: PostgreSQL. Google Sheets solo fue el origen de una importación
  inicial idempotente; las cuatro filas históricas sin unidades ni inversión se
  omitieron para no crear posiciones falsas.
- El modelo registra activos configurables, brokers y operaciones de compra,
  venta, dividendo o comisión. Las ventas usan costo FIFO y nunca pueden superar
  las unidades disponibles.
- El valor de mercado se consulta por el símbolo de cotización de cada activo y
  deja explícito cuando una posición no tiene precio disponible; no se sustituye
  con fórmulas antiguas de Sheets.

## Inmueble Fortezza

- Moneda: COP. Es una inversión inmobiliaria separada de Portafolio y reemplaza
  la antigua pantalla de Metas de apartamento.
- Fuente operativa: PostgreSQL. La fuente vigente es el plan confirmado en la
  imagen: Fortezza Living Torre 3, unidad 1603-3, valor estimado $314.448.750,
  cuota inicial objetivo $102.000.000, separación $3.000.000 y 33 cuotas de
  $3.000.000 desde el 15/08/2026 hasta el 15/04/2029.
- El comprobante de separación del 02/07/2026 se conserva como pago histórico y
  no descuenta el saldo inicial de Caja Colombia (corte 10/08/2026). El contrato
  firmado se conserva como antecedente documental, pero sus valores antiguos no
  gobiernan el calendario vigente.
- Los pagos nuevos se pueden registrar completos o parciales. Si se activa
  “Descontar de Caja Colombia”, el sistema exige banco o efectivo, valida saldo y
  fecha de corte, registra el egreso categorizado “Cuota de inmueble” y vincula
  ambos registros en una sola transacción. Editar o eliminar revierte o reemplaza
  ese egreso de forma atómica.
- El dashboard muestra avance de cuota inicial, pendiente, próxima cuota,
  vencidos, próximos 30 días, calendario, historial de pagos, hitos y documentos.

## Implementación y seguridad

- Stack: Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui,
  PostgreSQL, Zod, React Hook Form y Sonner.
- Las mutaciones requieren autenticación y validación Zod.
- Las pantallas móviles priorizan acciones de al menos 40 px, formularios cortos,
  estados de carga y mensajes de error claros.
- No exponer credenciales de PostgreSQL, Google Sheets ni my-money-app en el
  cliente, logs o repositorio.
- Las migraciones de Cuadre de Caja son aditivas y auditables; las últimas
  relevantes son `008` a `014`.
- Sesión web: la cookie `micaja_session` es un token firmado con HMAC (expira a
  los 30 días) y nunca contiene la clave de acceso. Firma con
  `MICAJA_SESSION_SECRET` o, si no existe, con `MICAJA_AUTH_TOKEN`; cambiar
  cualquiera de las dos cierra todas las sesiones.
- Login limitado a 5 intentos fallidos por IP cada 15 minutos (tabla
  `auth_login_attempts`, migración `022`; sin la tabla usa un respaldo en memoria).
- `/api/revalidate` usa su propio `MICAJA_REVALIDATE_TOKEN` (≥ 32 caracteres);
  ya no acepta la clave de acceso web.
- Las API devuelven mensajes de negocio, pero ocultan errores internos de
  PostgreSQL o de configuración (`src/lib/api-errors.ts`).

## Criterio visual permanente

Todos los módulos nuevos y los módulos existentes que se actualicen deben seguir
el lenguaje visual consolidado en Busetas y Portafolio:

- hero ejecutivo oscuro con el propósito del módulo, moneda/fuente y la métrica
  principal claramente destacada;
- tarjetas KPI con jerarquía, iconos discretos, colores semánticos y una
  explicación breve de qué significa cada cifra;
- secciones de análisis separadas del detalle operativo y de los formularios;
- lectura móvil prioritaria: tarjetas apiladas, acciones táctiles de al menos
  40 px y tablas de escritorio acompañadas por una alternativa móvil;
- estados vacíos, carga, error y datos incompletos visibles, sin valores
  inventados ni ambigüedad sobre moneda o periodo;
- consistencia de bordes, radios, sombras, tipografía monoespaciada para dinero
  y acentos contextuales por módulo, manteniendo el fondo ejecutivo `slate-950`
  como patrón compartido.

El objetivo es que cada pantalla se entienda en pocos segundos desde el teléfono:
primero qué está pasando, después por qué y finalmente el detalle para operar.

## Busetas

- Moneda: COP.
- Desde el `01/08/2026`, PostgreSQL es la fuente operativa de los reportes
  financieros de Busetas. Sheets conserva las filas anteriores como histórico y
  no recibe nuevas escrituras del flujo automatizado.
- Cada reporte puede ser un viaje, un gasto o un ajuste. Los viajes guardan
  vehículo, ruta, registros de salida/llegada, pasajeros reportados y calculados,
  tarifa, bruto, gastos desglosados y neto; los totales financieros se calculan
  en la base de datos para evitar discrepancias del OCR.
- El flujo WhatsApp usa Evolution API → n8n → Gemini → endpoint autenticado de
  MiCaja. `sourceEventId` hace idempotentes los reintentos. Confianza alta y
  datos mínimos completos se confirman automáticamente; confianza media/baja o
  datos incompletos quedan pendientes de revisión, nunca se eliminan en silencio.
- El endpoint acepta `BUSETA_INGEST_TOKEN` por compatibilidad y
  `BUSETA_N8N_TOKEN` como clave exclusiva de la integración. El workflow activo
  usa una credencial `httpHeaderAuth` cifrada de n8n, limitada al dominio de
  MiCaja; no se guardan credenciales de PostgreSQL ni tokens en el repositorio.
- El workflow activo de n8n ya apunta a MiCaja y mantiene desactivada la escritura
  a Sheets.
- La primera boleta enviada por WhatsApp después de la corrección de URL se
  registró correctamente. La lectura de fecha incluye reglas explícitas para no
  confundir agosto (`08`) con marzo (`03`) durante el período de prueba.
- El dashboard de Busetas separa `Resultado neto` de ingreso bruto y gastos,
  muestra margen, promedio por viaje, pendientes, rendimiento por ruta,
  actividad diaria y distribución de gastos. En móvil los registros se muestran
  como tarjetas; en escritorio se mantiene la tabla con edición y revisión.

## Validación y despliegue

Antes de desplegar cambios: `npm run lint`, `npm test` y `npm run build`.
Producción: `https://camilofinanzas.vercel.app`.

## Próximo criterio de trabajo

No ampliar otros dominios mientras Caja Chile, Cuadre de Caja y la ingesta de
Busetas no permanezcan estables tras uso real. Cualquier nueva función de
tesorería debe preservar las separaciones anteriores y no crear una
sincronización bidireccional con Sheets o my-money-app.

Las mejoras visuales deben reutilizar este criterio sin mezclar las fronteras
financieras: Caja Chile sigue siendo flujo CLP, Cuadre de Caja tesorería CLP
prestable, Portafolio inversiones USD y Busetas operación COP.
