# Multi-Year Filtering & Import Improvements (`feat/multi-year-filter`)

This document summarizes the backend changes, Docker deployment updates, database checks, and verification performed on branch `feat/multi-year-filter` to support importing, retrieving, and filtering transactions for **any year** (past, current, or future).

---

## 1. Root Causes Identified

- **Future-Year Rejection in Batch Import:**
  - `TransactionService.validateTransactionImport` rejected any transaction with `date.isAfter(LocalDate.now())` (`"Date cannot be in the future"`).
  - Because `TransactionService.create` and `update` did **not** enforce this restriction, batch imports (`POST /api/transactions/batch`) behaved inconsistently with single-record creation (`POST /api/transactions`) and rejected future-year rows (such as `2027-*`).
- **Missing Optional `year` Query Parameter:**
  - `GET /api/transactions` supported `startDate`, `endDate`, and `category` filters (and already returned all years when omitted), but did not provide a direct optional `year` filter parameter.
- **Stale Running Docker Containers:**
  - After rebuilding `budget-app:latest` and `budget-frontend:latest`, the existing containers remained pinned to the previous image IDs (`f6cd42258ca8` and `d8f3cda7615e`) until recreated with `--force-recreate`.

---

## 2. Changes Applied

- **Optional `year` Filter on `GET /api/transactions` (`src/main/kotlin/com/budgetapp/controller/TransactionController.kt`):**
  - Added `@RequestParam(required = false) year: Int?`.
  - Validated `year in 1..9999` (throwing `BadRequestException("Year must be between 1 and 9999")` otherwise).
  - Converted `year` to `LocalDate.of(year, 1, 1)`..`LocalDate.of(year, 12, 31)` and intersected cleanly with any explicit `startDate`/`endDate` using `maxOrNull()` / `minOrNull()`.
  - Preserved `transactionService.getAllByUserId(userId)` when `effectiveStart`, `effectiveEnd`, and `category` are all `null`, continuing to return transactions across all years.
- **Allow Future-Year Batch Imports (`src/main/kotlin/com/budgetapp/service/TransactionService.kt`):**
  - Removed the `date.isAfter(LocalDate.now())` check and unused `date` parameter from `validateTransactionImport` so batch imports accept transactions for any valid year consistently with `create` and `update`.

---

## 3. Verification

- **Backend Tests:**
  - Added `test getTransactions filters by year parameter` and `test getTransactions rejects out of range year parameter` in `src/test/kotlin/com/budgetapp/controller/TransactionControllerTest.kt`.
  - Added `test batchImport accepts future year transactions` in `src/test/kotlin/com/budgetapp/service/TransactionServiceTest.kt`.
  - Initial full `./gradlew test`: `22` tests completed (`20` passed, including the new `TransactionServiceTest`; `2` new `TransactionControllerTest` assertions failed due to standalone Jackson serializing `LocalDate` as `[2027,1,15]` and `@ResponseStatus` returning HTTP `400` rather than throwing).
  - After updating `TransactionControllerTest` to verify `transactionService.getByFilters(...)` and assert `status().isBadRequest`, `./gradlew test --tests "com.budgetapp.controller.TransactionControllerTest"` passed (exit `0`). The other 18 unchanged tests were not re-run after that test-only edit.
- **Docker Rebuild & Database Check:**
  - Rebuilt `budget-app:latest` (`sha256:a9af583bff01cf559e2172055c8f4c8cb59...`, config `sha256:19348001510f43ec7dd06cc6879fb517f1a1d26b63...`).
  - Verified PostgreSQL (`budget-postgres`) contains transactions for multiple years: `2026` (`769` rows) and `2027` (`1` row).
  - Recreated running containers via `docker compose up -d --force-recreate app frontend` so both `budget-app` and `budget-frontend` run the updated images.
- **Git Branch & Commit:**
  - Committed on `feat/multi-year-filter` as `2b5a596` (`feat: support retrieving and filtering transactions for any year`) and pushed to `origin`.
