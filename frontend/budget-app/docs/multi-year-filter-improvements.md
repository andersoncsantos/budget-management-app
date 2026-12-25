# Multi-Year Filtering & Rollup Improvements (`feat/multi-year-filter`)

This document summarizes the diagnosis, frontend changes, Docker deployment updates, and verification performed on branch `feat/multi-year-filter` (branched from `feat/modern-web-design`) so the application can retrieve, display, and filter transactions for **any year** (past, current, or future).

---

## 1. Root Causes Identified

- **Hardcoded `2026` Year Labels & Missing Year Dimension:**
  - `src/shared/hooks/usePortalUrlState.ts` defaulted `formatPeriodLabel` to `2026` and only tracked `?period=YEAR|Q1..Q4|Jan..Dez` with no `?year=` parameter.
  - `src/components/layout/MainLayout.tsx` hardcoded `Ano Completo (2026)` and `{m} / 2026`.
  - `src/pages/DashboardPage.tsx` hardcoded `Orçamento 2026`.
  - `src/context/BudgetContext.tsx` built `BudgetData` across all loaded transactions with no year filter, merging records from different years into the same 12 monthly buckets (`Jan`–`Dez`).
  - `src/pages/StatementPage.tsx` filtered periods only by month name, not by year.
- **Stale Batch Retry Error Reporting:**
  - `src/context/BudgetContext.tsx` kept batch validation errors (such as `"Date cannot be in the future"`) in `allErrors` even when individual fallback retries succeeded via `POST /api/transactions`.
- **Timezone-Unsafe Month Calculation on Offline Save:**
  - `saveEntry` in `src/context/BudgetContext.tsx` used `new Date(date).toLocaleString('en-US', { month: 'short' })`, which shifts UTC-midnight dates like `'2027-01-01'` back to `Dec` in `America/Sao_Paulo` (`-03:00`) and produces English month abbreviations instead of Portuguese `Month` values (`Fev`, `Abr`, `Mai`, `Ago`, `Set`, `Out`, `Dez`).
- **Stale Running Docker Containers:**
  - After rebuilding `budget-frontend:latest` and `budget-app:latest`, the existing containers remained pinned to the previous image IDs (`d8f3cda7615e` and `f6cd42258ca8`) until recreated with `--force-recreate`.

---

## 2. Changes Applied

- **Dynamic URL Year State (`src/shared/hooks/usePortalUrlState.ts`):**
  - Replaced hardcoded `2026` with `getCurrentYear()` (`new Date().getFullYear()`).
  - Added `PortalYear` (`number | 'ALL'`), `parsePortalYear`, `year`, `hasExplicitYear`, and `setYear` backed by `?year=YYYY|ALL` (omitting `?year=` when equal to the current year to keep default URLs clean).
  - Updated `formatPeriodLabel` and `toPeriodFilter` to accept `PortalYear`.
- **Optional `year` API Filter (`src/services/ApiClient.ts`, `src/hooks/useApi.ts`):**
  - Added optional `year?: number` to `apiClient.getTransactions` and `useTransactions` so API callers can request a specific year directly.
- **Year-Scoped Rollups & Date/Import Fixes (`src/context/budgetContextValue.ts`, `src/context/BudgetContext.tsx`):**
  - Exposed `availableYears: number[]` (unique years parsed from loaded transactions via `parseISODateParts`, plus the current year, sorted descending) and `getBudgetDataForYear(year)`.
  - Replaced `new Date(date).toLocaleString(...)` in `saveEntry` with timezone-safe `getMonthFromDate(date)`.
  - Updated `addTransactions` batch retry handling so per-row errors are only reported if the individual retry also fails (keeping global errors where `line === null`).
- **Global Year Selector & Dynamic Navigation (`src/components/layout/MainLayout.tsx`):**
  - Added `#global-year-select` (`aria-label="Ano de análise"`) with `Todos os anos` (`ALL`) and all available years merged with any numeric `?year=` from the URL.
  - Updated period option labels dynamically (`Ano Completo (Todos)`, `Ano Completo ({year})`, `{m} / {year}`).
  - Preserved both `year` and `period` query params in sidebar navigation links.
- **Year-Scoped Dashboard & Analytics (`src/pages/DashboardPage.tsx`, `src/components/AnalyticsSection.tsx`):**
  - Updated `DashboardPage` to compute KPIs, comparisons, and charts from `getBudgetDataForYear(year)` and render `Orçamento {year}` or `Orçamento (Todos os anos)`.
  - Added optional `data` prop to `AnalyticsSection` and preserved explicit `?year=` parameters on the `/statement` drill-down link.
- **Year-Aware Statement Filtering (`src/pages/StatementPage.tsx`):**
  - Filtered rows by `year` when `year !== 'ALL'` and either `?year=` is explicitly set or no `start`/`end` date range is active (so explicit date-range filters can span across years when `?year=` is omitted).
  - Added an empty-state hint when no rows match the active year but transactions exist in other years.

---

## 3. Verification

- **Frontend Checks (`npm test && npm run build && npm run lint`):**
  - Added tests in `src/features/budgets/__tests__/detailsAndStatementSlice.test.tsx` (`?year=2027`, `?year=ALL`, and cross-year `start`/`end` date range), `src/features/budgets/__tests__/dashboardSlice.test.tsx` (`/?year=2027&period=Jan`), and updated `src/shared/__tests__/primitives.test.tsx` (`BudgetProvider` wrapper + `Ano de análise` selector check).
  - `vitest run`: `13/13` test files passed (`123/123` tests).
  - `tsc -b && vite build`: Passed.
  - `eslint .`: Passed (`0` errors, `0` warnings).
- **Docker Rebuild & Live Check:**
  - Rebuilt `budget-frontend:latest` (`sha256:772660653b1f301f97645d9108e5879d619...`, config `sha256:fe71a3cdd42a3c160ebee90e39523937bfbd7baefa...`).
  - Recreated running containers with `docker compose up -d --force-recreate app frontend` (from `backend/budget-app`) and verified `global-year-select` in `/usr/share/nginx/html/assets/index-BQ6m4F8i.js`.
  - Confirmed live at `http://localhost:8083`:
    - **Extrato (`2027`)**: Shows `2027-01-02 · Receita · Prêmio · +R$ 10.000,00 · Itaú`.
    - **Painel (`2027`)**: Shows `Orçamento 2027 · Jan–Dez 2027` with `R$ 10.000,00` income/net balance and the `Jan` trend bar.
- **Git Branch & Commit:**
  - Committed on `feat/multi-year-filter` as `2b5a596` (`feat: support retrieving and filtering transactions for any year`) and pushed to `origin`.
