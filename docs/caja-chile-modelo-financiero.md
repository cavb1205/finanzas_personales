# Caja Chile: modelo financiero

## Principios

- **Tipo de movimiento** responde qué pasó con el dinero: ingreso, gasto,
  transferencia o ajuste.
- **Categoría** responde para qué se usó. Sólo ingresos y gastos necesitan una.
- **Ámbito** responde si el movimiento es personal, de trabajo o compartido.
- Las inversiones, pagos de tarjeta y capital de préstamos se tratarán como
  transferencias entre cuentas en la siguiente fase; intereses y comisiones sí
  son gastos.
- Caja Chile mide el **flujo personal mensual**, no el efectivo real ni la
  capacidad de prestar. La tesorería prestable chilena se administra de manera
  independiente en Cuadre de Caja.

El dashboard complementa el análisis mensual con un control de corto plazo:
movimientos reales de hoy y de la semana actual. La semana empieza el lunes y
se compara contra el mismo tramo de la semana anterior (por ejemplo,
lunes-miércoles contra lunes-miércoles), nunca contra una semana completa. Los
periodos se calculan con la zona horaria `America/Santiago`. Las recurrencias
pendientes y las proyecciones no se incluyen hasta que se registran como un
movimiento real.

## Límite del módulo

Caja Chile debe responder: “¿cómo van mis ingresos, gastos, presupuestos y
excedente mensual para ahorrar o invertir?”. No debe agregar saldos de bancos,
efectivo ni préstamos familiares de Colombia. Esto evita mostrar una liquidez
ficticia o mezclar patrimonios, monedas y operaciones distintas.

## Estado de implementación

Caja Chile ya usa PostgreSQL como fuente de verdad para lecturas y escrituras.
La taxonomía se aplica a movimientos nuevos y existe una pantalla para terminar de
revisar el historial importado. Las categorías se pueden administrar desde la aplicación.

Los presupuestos viven en `cash_category_budgets`. Las plantillas viven en
`cash_recurring_rules` y sus registros reales en
`cash_recurring_rule_occurrences`: una ocurrencia solo se crea cuando el usuario
la confirma, y la combinación de plantilla + fecha es única para evitar duplicados.

## Transición segura (histórico)

La migración `003_caja_chile_taxonomy.sql` no modifica importes, fechas ni
descripciones. Conserva la categoría de origen en `cash_transactions.category`,
asigna el tipo histórico a `movement_kind` y marca los movimientos para revisión
con `needs_category_review = true`.

La pantalla de revisión ya permite asignar categorías reales a cada descripción
histórica. Antes de ampliar Caja Chile con cuentas y conciliación, conservar este
historial como fuente trazable de la importación inicial.
