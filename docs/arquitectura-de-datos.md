# Arquitectura de datos de MiCaja

## Decisión actual

Caja Chile, Cuadre de Caja, Caja Colombia, Préstamos, Busetas e Inmueble usan PostgreSQL como
fuente de verdad operativa. Google Sheets conserva históricos y funciona como
respaldo durante la transición.
Las cajas se consumen mediante el contrato `CashLedgerRepository`, no directamente
desde las pantallas o rutas API.

## Arquitectura objetivo

```text
Pantallas y API routes
          |
          v
Repositorios de dominio (cajas, préstamos, inversiones, negocio, inmueble)
          |
          +--> Google Sheets (transición e importación/exportación)
          |
          +--> PostgreSQL (fuente de verdad objetivo)
```

PostgreSQL es la fuente de verdad de Caja Chile para movimientos, categorías,
presupuestos y recurrencias. Sheets queda como importador/exportador y respaldo
legible; no debe volver a ser base operativa de Caja Chile.

## Límites de dominio vigentes

- **Caja Chile (CLP):** flujo personal diario y presupuesto. No posee cuentas
  bancarias ni efectivo de tesorería.
- **Cuadre de Caja (CLP):** consolidado de efectivo y bancos reales disponibles
  para prestar en Chile. Usa PostgreSQL de forma autónoma, sin sincronización con
  Sheets. Puede consultar my-money-app como fuente externa de la referencia
  `Caja Sistema` por ruta; esa consulta no convierte my-money-app en la fuente de
  verdad de las cuentas ni del efectivo real.
- **Busetas (COP):** reportes financieros diarios recibidos por WhatsApp. Desde
  `2026-08-01` cada reporte confirmado o pendiente de revisión se guarda en
  PostgreSQL; los registros anteriores siguen en Sheets como histórico. n8n y
  Evolution API funcionan como adaptador de entrada y nunca reciben credenciales
  de la base de datos.
- **Caja Colombia (COP):** flujo y posición disponible en Colombia, separando
  cuenta bancaria y efectivo. El corte inicial del 10/08/2026 parte de $849.000
  en banco y $0 en efectivo; los históricos anteriores al corte no alteran esa
  fotografía.
- **Préstamos (COP):** préstamos familiares de Colombia, independiente de la
  tesorería chilena. Sus abonos y entregas se vincularán a Caja Colombia sin
  agregación monetaria cruzada; actualmente la vinculación no es automática.
- **Inmueble Fortezza (COP):** inversión inmobiliaria independiente de Portafolio.
  El plan vigente es la imagen confirmada: separación de $3.000.000 y 33 cuotas
  de $3.000.000. El pago histórico del 02/07/2026 queda fuera del corte de Caja
  Colombia; cada pago futuro puede vincularse a banco o efectivo y descontar ese
  bolsillo en una transacción atómica.

## Modelo mínimo de la futura base

- `accounts`: cuenta, país, moneda y ámbito (`personal` o `trabajo`).
- `transactions`: fecha, monto, tipo, categoría, cuenta, contraparte y notas.
- `categories`: categorías configurables, jerárquicas y reutilizables.
- `investments`, `loans`, `business_operations` y `real_estate_projects`: dominios específicos.
- `imports` y `source_records`: trazabilidad de cada fila importada desde Sheets.

Todos los importes se guardarán como enteros en la unidad menor de su moneda o
como `numeric`, nunca como texto formateado. Las fechas se guardarán en ISO y la
interfaz seguirá aceptando DD/MM/YYYY al importar o editar.

## Migración sin corte

1. Caja Chile: migración aplicada y lecturas/escrituras activas en PostgreSQL.
2. Cuadre de Caja: esquema PostgreSQL para cuentas, rutas, trabajadores, sueldos,
   recaudos, salidas, cierres diarios y auditoría. La captura inicial se realiza
   desde la interfaz móvil, sin importar saldos históricos del Sheet.
3. Busetas: corte operativo aplicado desde `2026-08-01`; validar el flujo de
   WhatsApp y luego mantener Sheets solo como histórico/consulta.
4. Caja Colombia: corte operativo aplicado con dos bolsillos y saldo inicial;
   validar movimientos nuevos y su lectura móvil.
5. Préstamos: corte operativo aplicado con historial importado, validando saldos
   por persona y relación (`Me deben` / `Yo debo`) antes de añadir cualquier
   impacto automático en Caja Colombia.
6. Inmueble: aplicar el plan vigente, conservar contrato y comprobante como
   documentos de referencia y validar que los pagos vinculados descuenten Caja
   Colombia sin duplicar el histórico.

No se debe activar una sincronización bidireccional automática: sin reglas de
resolución de conflictos puede duplicar o sobrescribir movimientos financieros.

## Cuadre de Caja: reglas de datos

Las tablas `treasury_*` modelan la tesorería chilena. Sus importes se almacenan
como CLP enteros y las ediciones usan versión para detectar cambios concurrentes.

- `treasury_bank_accounts`: saldos bancarios reales y disponibles para prestar.
- `treasury_routes`: referencia `system_cash` por ruta y `physical_cash` real
  asignado a la ruta. `system_cash` puede ser negativo; `physical_cash` no.
- `treasury_workers`, `treasury_worker_routes`, `treasury_payroll_*`: trabajadores,
  asignaciones y cálculo/pago manual de sueldos.
- `treasury_collection_reports`: recaudos diarios. El efectivo suma a la ruta y
  las transferencias a la cuenta bancaria seleccionada; ninguno modifica
  `system_cash` ni el sueldo manual.
- `treasury_cash_movements`: salidas y transferencias de tesorería; actualizan los
  saldos reales correspondientes. Los movimientos manuales se pueden corregir
  con control de versión: se revierte su efecto anterior y se aplica el nuevo en
  una sola transacción. Los pagos de sueldo se corrigen desde su módulo propio.
- `treasury_daily_reconciliations`: fotografía de control entre lo contabilizado y
  lo realmente contado. Nunca modifica los saldos.
- `treasury_change_log`: trazabilidad de altas, cambios, archivos y sincronizaciones.

### Sincronización de Caja Sistema

Una ruta puede vincular opcionalmente su `my_money_store_id` y definir
`my_money_scale`: `1` para valores ya expresados en CLP o `1000` para valores en
miles de CLP. Al abrir Cuadre de Caja y al usar la acción manual de sincronizar,
el servidor inicia sesión en my-money-app y lee la caja de cada ruta vinculada.

Los valores externos pueden traer decimales cuando representan miles: por ejemplo,
`852,06` con escala `1000` se guarda como `$852.060`. El valor final se redondea a
CLP entero. Si la consulta externa falla, se conserva el último saldo sincronizado,
se registra el fallo de estado y no se cambian bancos, efectivo, recaudos ni sueldos.
Las credenciales viven exclusivamente en variables de entorno del servidor.

### Busetas: ingesta automatizada

El workflow de n8n recibe la imagen desde Evolution API, solicita OCR a Gemini,
valida la aritmética del reporte y hace `POST` al endpoint
`/api/integrations/busetas/ingest` con una credencial `httpHeaderAuth` cifrada de
n8n (`Authorization: Bearer <BUSETA_N8N_TOKEN>`). La aplicación también conserva
`BUSETA_INGEST_TOKEN` como clave de compatibilidad.
Solo los reportes con confianza alta y datos mínimos completos quedan
`confirmed`; los demás quedan `pending_review` para corregirlos desde MiCaja.
La operación es idempotente mediante `sourceEventId`, por lo que un reintento de
n8n no duplica el reporte. El nodo histórico de escritura directa a Sheets debe
permanecer desactivado en el workflow nuevo.
