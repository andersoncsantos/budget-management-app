# Credit Card Statement Import & Dashboard API

**Date:** 2026-12-26  
**Branch:** `feat/credit-card-dashboard`

## Overview

Added backend support for importing, parsing, storing, and aggregating credit card PDF statements across multiple Brazilian issuers (**Itaú**, **Nubank**, **PicPay**, and **Porto Seguro / PortoBank**).

## Key Changes

### 1. PDF Statement Parsing (`CreditCardPdfParser.kt`)
- Added Apache PDFBox dependency (`org.apache.pdfbox:pdfbox:3.0.4`) in `build.gradle.kts` and increased Spring multipart upload limits in `application.yaml` (`50MB` per file / `200MB` per request).
- Implemented `PositionalPdfExtractor` for coordinate-aware line reconstruction and two-column page splitting (`findColumnSplitX`, `splitColumnLines`), handling kerned PDFs and multi-card statements.
- Added issuer-specific parsers:
  - **Itaú** (`Infinite`, `Black`, `Platinum`): supports multi-card breakdowns (`cardLast4` / `cardHolder`), `Lançamentos: compras e saques`, `Lançamentos: produtos e serviços`, kerned spacing/amounts, and ignores regulatory/summary sections (`Valor original da dívida`, `Juros e encargos financeiros até o momento`, `Valortotalapagar`, etc.).
  - **Nubank**: extracts due date, limit, summary total (`RESUMO DA FATURA ATUAL`), card last-4, refunds/credits, and payments.
  - **PicPay**: supports multi-card `Picpay Card final XXXX` sections and payments.
  - **Porto Seguro / PortoBank**: supports both the classic 2-page `DEMONSTRATIVO DE DESPESAS` format and the 7-page `PortoBank` `Detalhamento da fatura` layout.
- Gracefully rejects non-credit-card PDFs (such as checking account statements) with `BadRequestException`.

### 2. Persistence & Aggregation (`CreditCardStatement`, `CreditCardExpense`, `CreditCardService.kt`)
- Added `CreditCardStatement` and `CreditCardExpense` JPA entities with corresponding repositories (`CreditCardStatementRepository`, `CreditCardExpenseRepository`).
- Avoided PostgreSQL `lower(bytea)` errors on nullable string query parameters by normalizing/lowercasing optional filter parameters in `CreditCardService` before passing them to JPQL queries.
- Consolidated card spend grouping in `CreditCardService.getSummary` by `(issuer, normalized last4)` with fallback to statement totals for statements without parsed line items.

### 3. REST Endpoints (`CreditCardController.kt`)
- `POST /api/credit-cards/statements/import` — batch multipart PDF import with duplicate detection (`SKIPPED`), per-file status (`IMPORTED` / `SKIPPED` / `ERROR`), and expense counts.
- `GET /api/credit-cards/statements` — list imported statements filtered by `userId`, `year`, and `issuer`.
- `DELETE /api/credit-cards/statements/{id}` — delete a statement and its expenses.
- `GET /api/credit-cards/expenses` — list expenses filtered by `year`, `month`, `issuer`, `cardLast4`, `category`, and `includePayments`.
- `GET /api/credit-cards/summary` — consolidated KPIs, issuer breakdown, monthly spend trend, category distribution, and per-card totals.

### 4. Verification
- Added `CreditCardPdfParserTest.kt` verifying exact cent-level reconciliation (`totalAmount == sum(expenses)`) across real sample PDFs and full backend `./gradlew test` suite.
