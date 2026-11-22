# MiCaja — Agent Instructions

## Project Overview

Personal finance dashboard tracking Chile (CLP) and Colombia (COP) finances, investments, loans, savings goals, and busetas business. Data lives in **Google Sheets** (read/write via `googleapis`). No database.

**Stack:** Next.js 16 (App Router), React 19, Tailwind CSS v4, shadcn/ui (Base Nova), Chart.js, Zod, react-hook-form, Sonner, next-themes, googleapis.

## Dev Commands

```bash
npm run dev      # Dev server on localhost:3000
npm run build    # Production build
npm run lint     # ESLint (eslint-config-next)
```

No separate typecheck or test command. Build covers both.

## Architecture

- **Server Components** fetch data directly from `lib/sheets.ts` (no client-side caching)
- **Client Components** (`"use client"`) only for interactivity (forms, charts, sidebar toggle, FAB, theme)
- **API routes** at `src/app/api/transactions/` handle CRUD writes to Google Sheets, then call `revalidatePath()`
- **Auth:** Token-based with httpOnly cookie. API routes check `checkAuth()` before mutations
- **No state management library** — React hooks only

## CRITICAL: Performance Issues (Do Not Add More)

| Issue | File | Fix |
|-------|------|-----|
| **No caching on sheet reads** | `lib/sheets.ts` | Wrap fetchers with `unstable_cache` from `next/cache` |
| **QuickAddDrawer not dynamic** | `GlobalFab.tsx` | Use `dynamic(() => import(...), { ssr: false })` |
| **No useTransition on filters** | `TransactionTable.tsx` | Add `useTransition` for non-blocking filter updates |
| **Auth weak** | `lib/auth.ts` | Verify cookie value against `MICAJA_AUTH_TOKEN` env var |

### Caching Pattern
```tsx
import { unstable_cache } from "next/cache";

export const getCajaChile = unstable_cache(
  async () => { /* ... */ },
  ["caja-chile"],
  { revalidate: 300 }
);
```

### Dynamic Import Pattern
```tsx
import dynamic from "next/dynamic";

const QuickAddDrawer = dynamic(
  () => import("@/components/QuickAddDrawer"),
  { ssr: false }
);
```

## Data Layer

- All data read from `lib/sheets.ts` → Google Sheets API (`getSheetData`)
- All writes via `lib/sheets-write.ts` → `appendRow`, `updateRow`, `deleteRow`
- Validation with `lib/schemas.ts` (Zod)
- Parsing helpers in `lib/sheets.ts`: `parseCLPCOP`, `parseUSD`, `parsePercent`, `parseDateToSortKey`

## Styling

- **Tailwind CSS v4** — no `tailwind.config.js`, uses `@import "tailwindcss"` + `@theme inline` in `globals.css`
- **CSS variables** for light/dark theme in `globals.css`
- `cn()` from `lib/utils.ts` for conditional classes (clsx + tailwind-merge)
- Custom colors via oklch in `:root` / `.dark` blocks

## shadcn/ui / Component Setup

Components live in `src/components/ui/` and `src/components/`. Managed by shadcn CLI (`npx shadcn@latest add <component>`). Config in `components.json`.

## Important Conventions

- Date format in Google Sheets: **DD/MM/YYYY** (not ISO). Parsers handle both `/` and `-` separators
- Currency parsing: CLP/COP use dot as thousands separator (`$1.580.000`). USD uses comma as decimal (`$166,05`)
- Row index `rowIndex` is **1-based** (matches Google Sheets API)
- Every page uses `export const dynamic = "force-dynamic"` to bypass Next.js caching
- All forms use Zod schema + react-hook-form, imported from `lib/schemas.ts`
- Sonner toasts: `toast.success()` / `toast.error()` for user feedback after API calls
- **React 19 forms:** Prefer `useFormStatus` over prop drilling `isSubmitting`

## PWA / Mobile

Manifest at `/public/manifest.json`, icon at `/public/icon.svg`. Mobile layout:
- **Sidebar** visible only at `md:` breakpoint (desktop)
- **Bottom nav** with 4 quick tabs (Dashboard, Caja, Busetas, Portafolio)
- **Hamburger menu** opens sidebar overlay on mobile
- **FAB** at `bottom-20 right-4` on mobile, `bottom-8 right-8` on desktop

## Required Env Vars

```
GOOGLE_SERVICE_ACCOUNT_EMAIL
GOOGLE_PRIVATE_KEY
GOOGLE_SHEET_ID
MICAJA_AUTH_TOKEN
```

## Priority Refactors (Do Not Break)

When modifying the data layer (sheets.ts, sheets-write.ts, schemas.ts):
- Keep `rowIndex` and `rawRow` fields — used for optimistic concurrency control
- Keep `export const dynamic = "force-dynamic"` on all data pages
- Keep revalidation calls after writes (`router.refresh()` or `revalidatePath()`)
- Keep date format compatibility (DD/MM/YYYY and ISO fallback)

## Code Splitting

`QuickAddDrawer.tsx` (680 lines) should be split. Use dynamic imports for form components. Never load the full drawer on initial page load.

## Accessibility

- All icon buttons need `aria-label`
- Use `role="navigation"` and `aria-label` on nav elements
- Add skip-nav link for keyboard users
- Respect `prefers-reduced-motion`