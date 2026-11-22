# MiCaja

Panel privado de finanzas personales y de trabajo. Está pensado para consulta y
operación desde el teléfono, especialmente durante viajes.

## Módulos y fuentes de datos

| Módulo | Moneda | Fuente de verdad | Propósito |
| --- | --- | --- | --- |
| Caja Chile | CLP | PostgreSQL | Flujo diario: ingresos, gastos, categorías, presupuestos y recurrencias. |
| Cuadre de Caja | CLP | PostgreSQL | Capital real disponible para prestar: bancos, efectivo, rutas, recaudos, sueldos y cierres. |
| Caja Colombia | PostgreSQL | PostgreSQL operativo desde el corte 10/08/2026 | Banco y efectivo separados; Sheets queda como histórico. |
| Préstamos | COP | PostgreSQL operativo desde agosto de 2026 | Obligaciones familiares por persona; Sheets queda como histórico. |
| Inmueble Fortezza | COP | PostgreSQL desde 11/08/2026 | Plan vigente, pagos, avance, hitos y documentos; los pagos nuevos pueden descontar Caja Colombia. |
| Busetas | COP | PostgreSQL desde el 01/08/2026 | Reportes diarios, gastos y resultado neto; la captura por WhatsApp usa n8n + Evolution API. |

Google Sheets ya no es la fuente operativa de Caja Chile ni de Cuadre de Caja.

## Documentación

- [Arquitectura de datos](docs/arquitectura-de-datos.md)
- [Modelo financiero de Caja Chile](docs/caja-chile-modelo-financiero.md)
- [Memoria operativa del proyecto](docs/memoria-proyecto.md)

## Desarrollo

```bash
npm run dev
npm run lint
npm test
npm run build
```

El proyecto usa Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui,
PostgreSQL y Google Sheets para los dominios que siguen en transición.

## Variables de entorno

No subir secretos al repositorio. La aplicación requiere la conexión PostgreSQL
configurada para Caja Chile, Cuadre de Caja y Busetas; las credenciales de Google
Sheets siguen siendo necesarias para los módulos que aún usan Sheets. La
sincronización de Caja Sistema con my-money-app usa únicamente variables de
entorno del servidor: `MY_MONEY_API_URL`, `MY_MONEY_USERNAME` y
`MY_MONEY_PASSWORD`. El endpoint de ingestión de Busetas valida
`BUSETA_INGEST_TOKEN` y `BUSETA_N8N_TOKEN`; el workflow activo usa una credencial
Header Auth cifrada de n8n asociada a la segunda clave.

## Despliegue

La producción se sirve en [camilofinanzas.vercel.app](https://camilofinanzas.vercel.app).
Antes de publicar, ejecutar como mínimo `npm run lint`, `npm test` y `npm run build`.
