# AGENTS.md — budget-app Backend

Guidance for coding agents working in `backend/budget-app`.

## Project Overview

RESTful personal finance and budget tracking API built with:
- **Language / Runtime:** Kotlin `2.3.21` on Java `21`
- **Framework:** Spring Boot `3.5.0` (Web, Data JPA, Security, Validation)
- **Database:** PostgreSQL (`spring.jpa.hibernate.ddl-auto=update`)
- **Auth:** BCrypt + JJWT `0.12.6` (stateless JWT)
- **Build Tool:** Gradle (Kotlin DSL, `./gradlew`)
- **Sibling Frontend:** `../../frontend/budget-app` (React/TypeScript)

## Common Commands

```bash
./gradlew test              # Run unit and controller tests (JUnit 5)
./gradlew build             # Compile and run all checks/tests
./gradlew bootRun           # Run locally (default port 8080, DB localhost:5433/budgetapp)
docker compose up --build   # Run postgres (5434), backend (8081), and frontend (8083)
```

## Architecture & Package Layout

All production code lives under `src/main/kotlin/com/budgetapp/`:

- `config/` — `SecurityConfig` (stateless session policy, CORS, BCrypt `PasswordEncoder`, JWT filter)
- `controller/` — Thin REST controllers mapped under `/api/`:
  - `/api/auth` (`AuthController`)
  - `/api/transactions` (`TransactionController`, including `POST /batch` bulk CSV import)
  - `/api/budgets` (`BudgetController`)
  - `/api/categories` (`CategoryController`)
  - `/api/reports` (`ReportController` — `/summary`)
  - `/api/users` (`UserController` — `/{userId}/metadata`)
- `service/` — Business logic, aggregations, and transactional boundaries
- `repository/` — Spring Data JPA repositories
- `entity/` — JPA entities (`User`, `Transaction`, `Budget`, `Category`, `TransactionType`)
- `dto/` — Request/response DTOs and batch import parsers/summaries
- `exception/` — `ResourceNotFoundException`, `BadRequestException`, `UnauthorizedException`, `ErrorResponse`, and `GlobalExceptionHandler`

Configuration lives in `src/main/resources/application.yaml` (overrideable via `DATABASE_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`, `SERVER_PORT`, `CORS_ALLOWED_ORIGINS`, `JWT_SECRET`).

## Conventions & Guardrails

1. **Money & Dates:** Always represent monetary values with `BigDecimal` (`precision = 19, scale = 2` on JPA columns) — never `Double` or `Float`. Use `java.time.LocalDate` / `LocalDateTime` with ISO serialization (`write-dates-as-timestamps: false`).
2. **JPA Entities:** Keep `@Entity` classes as regular Kotlin `class` declarations (not `data class`) with `UUID` primary keys. The `kotlin("plugin.jpa")` plugin handles no-arg constructors.
3. **Layering:** Keep controllers thin (request binding + HTTP status mapping only). Place validation, domain rules, and persistence orchestration in `service/`.
4. **Error Handling:** Throw typed exceptions from `com.budgetapp.exception` so `GlobalExceptionHandler` returns consistent `ErrorResponse` payloads.
5. **Batch Import:** Preserve partial-failure semantics on `POST /api/transactions/batch` (invalid rows reported with line numbers without aborting valid rows; persist in bulk via `saveAll`).
6. **Frontend Contract:** Any change to endpoint paths, query parameters, status codes, or JSON field names must stay backward-compatible with `../../frontend/budget-app` (or be updated in lockstep).
7. **Security:** Never commit real secrets. Note that `SecurityConfig` currently permits all requests (`.anyRequest().permitAll()`) and does not yet populate `SecurityContextHolder` from validated JWTs; confirm impact on the frontend before enforcing authentication rules.
8. **Code Style:** Match surrounding formatting (tabs for indentation in `.kt` and `.gradle.kts` files) and follow existing Kotlin/Spring idioms.

## Testing Expectations

- Tests live in `src/test/kotlin/com/budgetapp/` mirroring the main package structure (`entity/`, `service/`, `controller/`).
- Uses JUnit 5 (`kotlin-test-junit5`), Mockito (`@ExtendWith(MockitoExtension::class)`), and standalone `MockMvc` for controller tests.
- Add or update tests alongside every behavior change or bug fix.
- Run `./gradlew test` and verify it passes before wrapping up.
