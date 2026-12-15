# MiCaja — Plan de Mejoras y memoria operativa

> Última actualización: 15 de diciembre de 2026. Este documento registra el estado
> operativo real del proyecto; las fases históricas se conservan más abajo como
> referencia técnica y pueden estar desactualizadas (ver “Estado a diciembre de 2026”).

## Estado a diciembre de 2026

Ronda de mejoras del 9 de diciembre (analizar → mejorar por fases), ya en producción:

- **Fase 1 — seguridad y limpieza** (commit `b169456`): endurecimiento de autenticación
  (migración `022_auth_login_attempts.sql`, intentos de acceso) y carga de páginas más rápida.
- **Fase 2 — rendimiento** (commit `fd01af8`): las funciones de Vercel corren en `sfo1`
  (`vercel.json`), junto a PostgreSQL en DigitalOcean SFO2. No volver a `iad1`.
- **Fase 3 — móvil y claridad** (commit `92b890a`): barra inferior con cinco accesos
  (Inicio · Caja Chile · Cuadre · Colombia · Más), “+” con selector de módulo, inicio sin
  cifras duplicadas, Caja Chile con movimientos primero, textos de al menos 12 px,
  zonas seguras de iOS e íconos PNG.
- **Lint:** se quitó la fijación de `eslint-plugin-react-hooks` (7.0.1) en `overrides`; el
  proyecto resuelve 7.1.x con cero errores. Los efectos que reiniciaban estado al abrir un
  panel se reescribieron como ajuste durante el render (`CajaChileTransactionDrawer`,
  `BusetaDrawer`, `PayrollManager`, `PortfolioWorkspace`); el único `eslint-disable` es la
  sincronización única con my-money-app en `CashReconciliationManager`.
- **Migraciones aplicadas:** `001` a `022` en `db/migrations/` (incluyen Cuadre de Caja,
  portafolio, busetas, wallets de Colombia, préstamos e inmueble). Los módulos con fuente
  de datos configurable usan `CASH_CHILE_DATA_SOURCE`, `CASH_COLOMBIA_DATA_SOURCE`,
  `FINANCE_DATA_SOURCE` y `PRESTAMOS_DATA_SOURCE`.
- **Accesibilidad ya resuelta** (la Fase 2 histórica de abajo las lista como faltantes):
  enlace “Saltar al contenido”, `prefers-reduced-motion` en `globals.css` y `useTransition`
  en los filtros de `TransactionTable`.
- **Foco visible:** los componentes de `ui/` ya traen anillo de foco; el 15 de diciembre se
  oscureció `--ring` en modo claro (de `oklch(0.708)` a `oklch(0.55)`) para superar 3:1.
- **Zonas táctiles:** en pantallas táctiles (`pointer: coarse`) los botones `default`, `sm`, `lg`
  e `icon*`, los campos y los selectores miden 44 px (`pointer-coarse:` en `components/ui`).
  Las variantes `xs` e `icon-xs` (24 px) se dejaron igual, por cumplir el mínimo de WCAG 2.5.8.
- **Accesibilidad aún pendiente:** auditoría completa de contraste de texto secundario sobre
  fondos `muted`.
- **Pruebas de Caja Chile:** `caja-chile-recurring.test.ts` y `caja-chile-budgets.test.ts`
  cubren fechas recurrentes, bloqueo de duplicados, reversión de transacciones, alertas al 80 %
  y mes de Chile (63 pruebas en total). Usan un `getDatabasePool` simulado; `vitest.config.ts`
  define el alias `@/`. Siguen sin pruebas los formularios y las rutas API.
- **Presupuestos por ámbito (15 de diciembre):** `/caja-chile/presupuestos` muestra el gasto del mes
  repartido en personal / trabajo / compartido (total y por categoría) y, como referencia, el mes
  cerrado anterior y el promedio de hasta 3 meses cerrados. Sigue habiendo un solo límite por
  categoría; no hay migración. El promedio cuenta como cero los meses sin gasto y no incluye
  meses anteriores al primer movimiento de la cuenta. Los datos salen de
  `getCajaChileBudgetHistory()`, que solo llama esa página. Límites distintos por ámbito
  requerirían una migración y no están hechos.
- **Alertas configurables dentro de la app (15 de diciembre):** `/caja-chile/alertas` permite
  activar o desactivar cada aviso (presupuesto, gasto inusual, déficit y recurrentes por registrar)
  y ajustar dos umbrales: presupuesto (50–99 %, por defecto 80 %) y gasto inusual (10–200 %, por
  defecto 30 %). Se guardan en `cash_alert_settings` (migración `023_caja_chile_alert_settings.sql`,
  una fila por cuenta). Si la tabla o la fila no existen, la app usa los valores anteriores, así
  que el código no depende del orden de despliegue. No hay avisos fuera de la app (decisión del
  usuario). Descartados por decisión del usuario: importadores CSV/Sheets.
- **Pendiente menor:** `Sidebar.tsx` usa `window.location.assign()` hacia una ruta interna
  (aviso de `@next/next/no-location-assign-relative-destination`).

## Criterio visual transversal (agosto 2026)

Busetas y Portafolio establecen el patrón visual de referencia para todo el
producto: hero ejecutivo oscuro, métrica principal visible, KPI semánticos,
análisis separado del detalle operativo y experiencia móvil basada en tarjetas.
Toda pantalla nueva o mejora de Caja Chile, Cuadre de Caja, Resumen, Portafolio
o Busetas debe conservar ese lenguaje, aclarar moneda/periodo/fuente y mostrar
estados de carga, error y datos faltantes de forma explícita.

## Estado actual de Caja Chile

Caja Chile ya opera sobre PostgreSQL como fuente de verdad (`CASH_CHILE_DATA_SOURCE=postgres`),
mientras los demás módulos siguen con Google Sheets. La aplicación está publicada en
producción en `https://camilofinanzas.vercel.app`.

### Entregado y validado

- Migración de los movimientos de Caja Chile a PostgreSQL y CRUD protegido por autenticación.
- Clasificación por tipo (ingreso/gasto), categoría y ámbito (personal, trabajo o compartido).
- Formulario móvil de alta/edición, filtros avanzados y revisión de categorías históricas.
- Formulario móvil simplificado: tipo, monto, categoría, ámbito y fecha quedan visibles; la
  descripción es opcional y se captura solo si se abre el detalle adicional.
- Dashboard mensual con saldo del periodo, ritmo diario, categorías, ámbitos, últimos movimientos,
  proyección, comparativos, gasto inusual y un panel de prioridades accionables.
- La métrica principal del dashboard está expresada como excedente o déficit del periodo;
  deja explícito que mide flujo mensual y no efectivo físico ni capital prestable.
- Presupuestos mensuales por categoría, con alertas al 80% y al superar el límite.
- Categorías configurables: crear, editar, activar/desactivar; disponibles en el registro y los análisis.
- Plantillas recurrentes con crear, editar, pausar y eliminar.
- Las recurrencias se crean únicamente desde esas plantillas; el registro normal no duplica
  esa función con una casilla ambigua.
- Calendario recurrente de 30 días y panel de vencidos/hoy en el dashboard.
  Confirmar “Registrar” crea un movimiento real y bloquea duplicados por plantilla y fecha.
- Resumen ejecutivo consolidado, manteniendo CLP, COP y USD separados para no sumar monedas de forma engañosa.

### Esquema PostgreSQL aplicado

- `001_finance_core.sql` y `002_micaja_app_ownership.sql`: base financiera y rol de aplicación.
- `003_caja_chile_taxonomy.sql` y `004_caja_chile_permissions.sql`: taxonomía y permisos.
- `005_caja_chile_budgets.sql`: presupuestos.
- `006_caja_chile_recurring_rules.sql`: plantillas recurrentes.
- `007_caja_chile_recurring_occurrences.sql`: ocurrencias registradas, con protección contra duplicados.

### Próximo trabajo priorizado

1. **Validación funcional de Caja Chile.** Revisar en producción los flujos de alta/edición,
   categorías, presupuestos y ocurrencias recurrentes con datos reales del usuario.
2. **Preferencias de alertas.** Los avisos actuales cubren flujo negativo, presupuesto y pagos
   recurrentes; falta decidir umbrales configurables y si se requieren notificaciones fuera de la app.
3. **Presupuestos por ámbito y periodo.** Mantener el límite mensual actual y sumar vistas por
   personal/trabajo/compartido y comparación contra meses cerrados.
4. **Pruebas automatizadas de Caja Chile.** Cubrir cálculo de fechas recurrentes, bloqueo de
   duplicados, presupuesto, formularios y rutas API.
5. **Cuadre de Caja autónomo.** Después de estabilizar Caja Chile, rediseñarlo como tesorería
   chilena prestable: efectivo + bancos, reservas opcionales, capital colocado y cuadre de rutas.
6. ~~**Importación y trazabilidad.**~~ (descartado por el usuario) Crear importadores CSV/Sheets con deduplicación, vista previa
   y registro de origen para cada módulo que se migre a PostgreSQL.

### Trabajo posterior (no iniciar antes de cerrar Caja Chile)

- **Transferencias, tarjetas y deudas** pertenecen al futuro rediseño de Tesorería/Cuadre de Caja,
  no al flujo personal de Caja Chile.
- La migración de Cuadre de Caja a PostgreSQL debe ser independiente de Caja Chile y de Préstamos.
- Caja Colombia, préstamos, portafolio, busetas y metas conservan sus planes de migración propios.

### Reglas operativas

- Las plantillas recurrentes **no** crean movimientos automáticamente.
- Solo una confirmación explícita registra la ocurrencia real; no se puede repetir para la misma fecha.
- No activar sincronización bidireccional automática con Sheets sin una política de conflictos.
- Desplegar siempre a producción solo después de `npm run build` exitoso y verificación de Vercel.

### Frontera entre Caja Chile y Cuadre de Caja

Esta separación es deliberada y no debe romperse al implementar funcionalidades futuras:

| Módulo | Propósito | Moneda | Fuente de datos actual |
|---|---|---|---|
| **Caja Chile** | Flujo personal diario: ingresos, gastos, presupuestos y excedente mensual para ahorrar/invertir. | CLP | PostgreSQL |
| **Cuadre de Caja** | Tesorería real disponible en Chile para prestar: efectivo y saldos bancarios. | CLP | PostgreSQL |
| **Préstamos** | Cartera independiente de préstamos familiares en Colombia. No representa la tesorería chilena. | COP | Google Sheets |

- Todo el efectivo y saldo bancario registrado en **Cuadre de Caja** es potencialmente prestable;
  la prioridad operativa es colocar capital para generar intereses.
- La columna histórica `deuda` de las cuentas de Cuadre de Caja no tiene significado actual y no
  debe usarse para cálculos o decisiones hasta que se defina de nuevo.
- No añadir cuentas bancarias, efectivo, saldos de Cuadre de Caja ni cartera colombiana a Caja Chile.
- El “Disponible del periodo” de Caja Chile es flujo mensual, no liquidez física ni capital prestable.
- Primero se debe terminar y estabilizar Caja Chile; Cuadre de Caja se rediseñará después como
  módulo autónomo de tesorería chilena, sin depender del módulo Préstamos.

### Cuadre de Caja — inicio de migración

- PostgreSQL ya contiene el esquema vacío de tesorería: cuentas bancarias, rutas e historial de cambios.
- No se importaron los saldos ni las rutas del Sheet; el primer ingreso se hará desde la nueva interfaz
  para validar el flujo móvil con datos reales.
- `Disponible inmediato para prestar` = efectivo físico de rutas + saldos de cuentas bancarias.
- `Caja sistema` = dinero total que las rutas deberían tener bajo administración. La diferencia contra
  sistema se calcula como disponible inmediato menos caja sistema.
- La caja sistema puede ser negativa porque representa una posición contable de la ruta; el efectivo
  físico y los saldos bancarios no pueden ser negativos.
- Sueldos semanales: cada trabajador puede tener un porcentaje y varias rutas. El recaudo se registra
  de lunes a sábado; al marcar un sueldo como pagado se descuenta automáticamente de la cuenta o
  efectivo de ruta elegido, dentro de una única operación.
- Las semanas abiertas se conservan entre lunes y lunes: se pueden seleccionar,
  corregir y pagar hasta quedar cerradas. El dashboard enlaza directamente a
  las obligaciones pendientes y no elimina una semana por cambio de calendario.
- Se archivan, en vez de borrar, cuentas con saldo cero y rutas con ambos saldos en cero.

## Análisis histórico (pendiente de depurar)

**Stack de aquel análisis:** Next.js 16, React 19, Tailwind CSS v4, shadcn/ui, Chart.js, Google Sheets API.
El estado actual es híbrido: Caja Chile usa PostgreSQL y el resto mantiene Sheets durante la transición.

---

## Fases de Implementación

### Fase 1: Mobile-First Navigation ✅ COMPLETADA
- Bottom nav con 4 tabs rápidos (Dashboard, Caja, Busetas, Portafolio)
- Hamburguesa para sidebar overlay con todas las rutas
- FAB adaptive (mobile: bottom-20, desktop: bottom-8)
- `pb-20 md:pb-0` para clearance del bottom nav

**Archivos:**
- `src/components/BottomNav.tsx` ✅
- `src/components/Sidebar.tsx` ✅
- `src/app/layout.tsx` ✅
- `src/components/GlobalFab.tsx` ✅

---

### Fase 2: Accesibilidad WCAG 2.2
**Objetivo:** Audit completo y correcciones

**Issues a resolver:**
- `src/components/Sidebar.tsx` — Ya tiene `role="navigation"` y `aria-label` ✅
- `src/components/BottomNav.tsx` — Ya tiene `aria-label` y `aria-current` ✅
- skip-nav link para keyboard users ✅ (`AppShell.tsx`)
- `prefers-reduced-motion` en globals.css ✅
- **Falta:** focus-visible custom styles
- **Falta:** touch targets 44px verification
- **Falta:** color contrast audit

**Archivos a modificar:**
- `src/app/layout.tsx` (skip-nav)
- `src/app/globals.css` (reduced-motion, focus-visible)
- Todas las pages (verificación de aria-labels)

**Tiempo estimado:** 3-4h

---

### Fase 3: Performance — Caching + Bundle
**Objetivo:** Reducir API calls y mejorar load time (CRÍTICO según análisis)

**Issues a resolver:**
| Severidad | Issue |
|-----------|-------|
| **HIGH** | `lib/sheets.ts` — Sin cache, cada navegación llama Sheets API |
| **HIGH** | `QuickAddDrawer.tsx` — 680 líneas, debe usar `dynamic()` import |
| **HIGH** | `TransactionTable.tsx` — Falta `useTransition` para filtros |
| **MEDIUM** | API routes — revalidan 3 paths innecesariamente |
| **MEDIUM** | Auth débil en `lib/auth.ts` — solo verifica cookie existe |

**Cambios:**
1. **Cache sheets.ts** — Agregar `unstable_cache` de Next.js
2. **Dynamic import** — QuickAddDrawer con `dynamic({ ssr: false })`
3. **useTransition** — TransactionTable para filtros no-bloqueantes
4. **Revalidación granular** — Solo el path específico modificado
5. **Auth fix** — Verificar contra `MICAJA_AUTH_TOKEN` env var

**Archivos a modificar:**
- `src/lib/sheets.ts` (agregar caching)
- `src/components/GlobalFab.tsx` (dynamic import)
- `src/components/TransactionTable.tsx` (useTransition)
- `src/app/api/transactions/*/route.ts` (revalidación granular)
- `src/lib/auth.ts` (seguridad auth)

**Tiempo estimado:** 4-5h

---

### Fase 4: Code Architecture — Split QuickAddDrawer
**Objetivo:** Reducir complejidad y mejorar mantenibilidad

**Issue:** `QuickAddDrawer.tsx` tiene 680 líneas con 5 forms distintos.

**Solución:** Split en módulos separados con imports dinámicos

```
src/
  components/
    QuickAddDrawer.tsx          # Solo el shell y routing
    forms/
      QuickAddModuleSelector.tsx
      caja-chile/
        form.tsx
        schema.ts
      caja-colombia/
        form.tsx
        schema.ts
      prestamos/
        form.tsx
        schema.ts
      busetas/
        form.tsx
        schema.ts
      portafolio/
        form.tsx
        schema.ts
```

**Tiempo estimado:** 5-6h

---

### Fase 5: Alertas Inteligentes Multi-Módulo
**Objetivo:** Sistema de alertas configurable por historial

**Cambios:**
- Crear hook `src/hooks/useAlerts.ts` — calcula umbrales dinámicos por módulo
- Alertas cross-módulo:
  - `CajaChile`: Gasto > X% del promedio histórico (ya existe parcialmente)
  - `CajaColombia`: Remesa detectada o inversión busetas recuperada
  - `Préstamos`: Pago parcial vs esperado
  - `Metas`: Ritmo actual vs proyecciones
  - `Portafolio`: Pérdida > Y% or ganancia > Z%
- Badge visual en FAB cuando hay alertas activas
- Componente `AlertBanner.tsx` para mostrar alertas en dashboard

**Archivos a crear:**
- `src/hooks/useAlerts.ts`
- `src/components/AlertBanner.tsx`

**Archivos a modificar:**
- `src/app/caja-chile/AlertaGasto.tsx` (extender)
- `src/app/page.tsx` (agregar alertas al dashboard)
- `src/components/GlobalFab.tsx` (badge)

**Tiempo estimado:** 4-5h

---

### Fase 6: Dashboard Ejecutivo Avanzado
**Objetivo:** Resumen ejecutivo accionable

**Cambios:**
- KPI cards consolidados:
  - Patrimonio neto multi-moneda (CLP/COP/USD)
  - Tasa de ahorro mensual
  - Burn rate (gastos / ingresos)
- Mini-gráficos inline en cada KPI card (sparklines)
- Tendencias: vs mes anterior, vs promedio 3 meses
- Quick actions reorganizadas
- Eliminar hardcoded `["GOOG", "BTC"]` — generar dinámicamente

**Archivos a modificar:**
- `src/app/page.tsx`
- `src/app/resumen/page.tsx`
- `src/components/DashboardCard.tsx` (agregar sparkline option)

**Tiempo estimado:** 3-4h

---

### Fase 7: UX/UI Mobile Refinamiento
**Objetivo:** Visual mobile-first consistente

**Cambios:**
- Cards responsive: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`
- Tables con `overflow-x-auto` wrapper
- Charts responsive: Chart.js `responsive: true`
- Touch targets 44px verificación
- Spacing optimizado para móvil

**Archivos a modificar:**
- `src/app/page.tsx` (card grids)
- `src/app/caja-chile/page.tsx`
- `src/app/caja-colombia/page.tsx`
- `src/app/prestamos/page.tsx`
- `src/app/portafolio/page.tsx`
- `src/app/metas/page.tsx`
- `src/app/busetas/page.tsx`
- `src/app/cuadre-caja/page.tsx`
- `src/components/TransactionTable.tsx`
- `src/app/prestamos/HistorialPrestamos.tsx`

**Tiempo estimado:** 2-3h

---

### Fase 8: Lógica de Negocio Avanzada
**Objetivo:** Análisis smarter y menos manual

**Cambios:**
- **Remesas Cruzadas**: Flujo CLP → COP → invertido
- **Portfolio timeline**: Chart de gain/loss histórico
- **CuadreCaja smarter**: Diff detectado sistema vs caja, alertas de discrepancia
- **Busetas quick-entry**: Drawer simplificado (solo esencial fields)
- **Metas projections**: Comparación real vs simulado por ritmo
- **Fix fecha parsing**: `caja-colombia/page.tsx` — año inferido puede fallar

**Archivos a modificar:**
- `src/lib/sheets.ts` (nuevas funciones)
- `src/app/caja-colombia/page.tsx`
- `src/app/cuadre-caja/page.tsx`
- `src/app/busetas/page.tsx`

**Tiempo estimado:** 5-6h

---

### Fase 9: React 19 Modernization
**Objetivo:** Usar APIs modernas de React 19

**Cambios:**
- `useActionState` para forms en lugar de manual `isSubmitting`
- `useOptimistic` para actualizaciones UI instantáneas
- `useFormStatus` en lugar de prop drilling `isSubmitting`
- `use` hook para datos asíncronos donde aplique
- Server Components con `use cache` directive

**Archivos a modificar:**
- `src/components/QuickAddDrawer.tsx` (useFormStatus)
- `src/components/TransactionDrawer.tsx`
- `src/components/BusetaDrawer.tsx`
- `src/components/PortafolioDrawer.tsx`
- `src/components/PrestamoDrawer.tsx`

**Tiempo estimado:** 4-5h

---

## Orden de Implementación Sugerido (Actualizado)

```
1.  Fase 1: Mobile Navigation ✅         (ya completada)
2.  Fase 3: Caching + Bundle           (CRÍTICO - afecta todas las pages)
3.  Fase 2: Accesibilidad              (WCAG básico)
4.  Fase 4: Split QuickAddDrawer        (mantenibilidad)
5.  Fase 5: Alertas Inteligentes        (negocio)
6.  Fase 6: Dashboard Avanzado          (negocio)
7.  Fase 7: UX/UI Mobile                (polish)
8.  Fase 9: React 19 Modernization      (tech debt)
9.  Fase 8: Lógica de Negocio           (features)
```

**Total estimado:** ~30-35h

---

## Issues Críticos Descubiertos (del análisis profundo)

| Prioridad | Issue | Archivo | Solución |
|-----------|-------|---------|----------|
| 🔴 CRÍTICO | Sin cache en sheets.ts | `lib/sheets.ts` | Agregar `unstable_cache` |
| 🔴 CRÍTICO | QuickAddDrawer sin dynamic import | `GlobalFab.tsx` | Usar `dynamic()` |
| 🟠 ALTO | Auth débil | `lib/auth.ts` | Verificar contra env var |
| 🟠 ALTO | Sin useTransition en filtros | `TransactionTable.tsx` | Agregar `useTransition` |
| 🟡 MEDIO | QuickAddDrawer 680 líneas | `components/` | Split en módulos |
| 🟡 MEDIO | Hardcoded ETFs | `page.tsx:227` | Generar dinámicamente |
| 🟡 MEDIO | Date parsing frágil | `caja-colombia` | Mejorar parser |
| 🟢 BAJO | Double iteration en sheets | `lib/sheets.ts` | Optimizar loop |
| 🟢 BAJO | Revalidación excesiva | `api/routes` | Granular por path |

---

## Notas Técnicas Importantes

### Caching Strategy
```tsx
// lib/sheets.ts
import { unstable_cache } from "next/cache";

export const getCajaChile = unstable_cache(
  async () => { /* ... */ },
  ["caja-chile-data"],
  { revalidate: 300 } // 5 min cache
);
```

### Dynamic Import
```tsx
// GlobalFab.tsx
import dynamic from "next/dynamic";

const QuickAddDrawer = dynamic(
  () => import("@/components/QuickAddDrawer"),
  { ssr: false }
);
```

### useTransition Pattern
```tsx
// TransactionTable.tsx
const [isPending, startTransition] = useTransition();

function handleFilter(value: string) {
  startTransition(() => setFilter(value));
}
```

### Auth Fix
```tsx
// lib/auth.ts
export function checkAuth(cookie: string | undefined) {
  return cookie === process.env.MICAJA_AUTH_TOKEN;
}
```
