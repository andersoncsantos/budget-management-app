# Credit Card Dashboard & Modal Layout Improvements

**Date:** 2026-12-26  
**Branch:** `feat/credit-card-dashboard`

## Overview

Added the **Cartões de Crédito** (`/credit-cards`) dashboard, batch PDF statement import modal, and modernized the **Adicionar Transação** modal layout.

## Key Changes

### 1. Credit Cards Dashboard (`CreditCardsPage.tsx`, `ImportStatementsModal.tsx`)
- Added `/credit-cards` route in `App.tsx` and navigation item in `MainLayout.tsx`.
- Added `creditCards` API client methods (`ApiClient.ts`), React Query hooks (`useApi.ts`), and TypeScript types (`types/api.ts`).
- Implemented `CreditCardsPage.tsx` with:
  - KPI cards (`Total em Faturas`, `Média Mensal`, `Gastos Parcelados`, `Limite Total` with utilization delta).
  - Interactive issuer breakdown strip (click to filter by issuer).
  - Stacked monthly spend bar chart by issuer and category donut chart (`ChartCard`).
  - Interactive per-card spend breakdown (`Gastos por Cartão`) to filter transactions by card.
  - Searchable/filterable `Lançamentos` table with installment badges and filtered totals.
  - `Faturas Importadas` table positioned at the bottom of the page in a scrollable container (`max-h-[60vh]`) with a sticky header and delete confirmation dialog.
- Implemented `ImportStatementsModal.tsx` supporting multi-file PDF upload, per-file import status (`IMPORTED` / `SKIPPED` / `ERROR`), and summary counters.
- Updated `nginx.conf` (`client_max_body_size 100m;`) to support batch PDF uploads through the frontend proxy.

### 2. Add Transaction Modal Modernization (`AddTransactionModal.tsx`, `TransactionForm.tsx`, `DatePickerInput.tsx`, `DescriptionInput.tsx`)
- Widened `AddTransactionModal` (`sm:max-w-[680px]`) and reorganized `TransactionForm` into a responsive 2-column grid (`Valor` + `Data da Transação`, `Categoria` + `Banco`, full-width `Tipo de Transação` and `Descrição`) to eliminate unnecessary vertical scrolling on desktop.
- Fixed `DescriptionInput.tsx` auto-resize `useEffect` so it does not lock `<textarea>` height to `0px` when mounted inside a closed `<dialog>`, and set `rows={2}` with `min-h-[3.25rem]`.
- Removed the redundant custom calendar icon overlay in `DatePickerInput.tsx` so only the native `<input type="date">` picker icon is shown.

## Verification
- Verified TypeScript & production bundle via `npm run build` (`tsc -b && vite build`) and rebuilt/tested both `budget-app` and `budget-frontend` Docker images.
