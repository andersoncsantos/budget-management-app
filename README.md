# Personal Budget Portal

Full-stack personal finance and budget tracking application built with **Kotlin / Spring Boot** on the backend, **React / TypeScript / Vite** on the frontend, and **PostgreSQL** for persistence.

---

## System Architecture

```mermaid
flowchart LR
    User([Browser]) -->|HTTP :8083| Frontend[Nginx + React SPA<br/>budget-frontend]
    Frontend -->|/api/* JSON + JWT| Backend[Spring Boot 3.5 API<br/>budget-app :8081]
    Backend -->|JDBC / JPA| DB[(PostgreSQL 18<br/>budget-postgres :5434)]
```

---

## Repository Structure

```text
ai_react_app_test/
├── backend/
│   └── budget-app/                 # Kotlin + Spring Boot 3.5 REST API
│       ├── compose.yaml            # Full-stack Docker Compose (Postgres, API, Frontend)
│       ├── Dockerfile
│       ├── build.gradle.kts
│       └── src/
│           ├── main/kotlin/com/budgetapp/
│           │   ├── config/         # SecurityConfig (JWT filter, CORS)
│           │   ├── controller/     # REST controllers
│           │   ├── dto/            # Request / Response DTOs
│           │   ├── entity/         # JPA entities (User, Category, Transaction, Budget)
│           │   ├── exception/      # GlobalExceptionHandler & custom exceptions
│           │   ├── repository/     # Spring Data JPA repositories
│           │   └── service/        # Business logic & financial reporting
│           └── test/kotlin/com/budgetapp/
└── frontend/
    └── budget-app/                 # React 19 + TypeScript + Vite 8 + Tailwind CSS 4
        ├── Dockerfile
        ├── nginx.conf
        ├── package.json
        ├── docs/                   # Architecture specs & session summaries
        └── src/
            ├── components/         # Layout shell, AnalyticsSection, modals, UI badges
            ├── context/            # AuthContext, BudgetContext, ThemeContext
            ├── features/budgets/   # Pure integer minor-unit domain rollups, periods, variance
            ├── hooks/              # React Query API hooks
            ├── lib/                # Category styling
            ├── pages/              # DashboardPage, StatementPage, LoginPage
            ├── services/           # ApiClient, ImportService (CSV/PDF), LocalStorageAdapter
            ├── shared/             # Money value objects, URL state, privacy mask, UI primitives
            ├── types/              # API TypeScript types
            └── utils/              # BRL currency formatting/parsing
```

---

## Backend Architecture (`backend/budget-app`)

**Stack:** Kotlin 2.3 · Spring Boot 3.5 · Java 21 · Spring Security (JWT / JJWT 0.12) · Spring Data JPA · PostgreSQL 18 · Gradle

```mermaid
flowchart TB
    subgraph Security
        SC[SecurityConfig + JwtService]
    end

    subgraph Controllers["REST Controllers (/api/*)"]
        AC[AuthController]
        TC[TransactionController]
        CC[CategoryController]
        BC[BudgetController]
        RC[ReportController]
        UC[UserController]
    end

    subgraph Services["Service Layer"]
        AS[AuthService]
        TS[TransactionService]
        CS[CategoryService]
        BS[BudgetService]
        RS[ReportService]
    end

    subgraph Repositories["Spring Data JPA Repositories"]
        UR[UserRepository]
        TR[TransactionRepository]
        CR[CategoryRepository]
        BR[BudgetRepository]
    end

    SC --> Controllers
    AC --> AS --> UR
    TC --> TS --> TR
    CC --> CS --> CR
    BC --> BS --> BR
    RC --> RS --> TR
    UC --> UR
```

### Data Model

```mermaid
erDiagram
    USERS ||--o{ CATEGORIES : owns
    USERS ||--o{ TRANSACTIONS : owns
    USERS ||--o{ BUDGETS : owns
    CATEGORIES ||--o{ TRANSACTIONS : categorizes

    USERS {
        uuid id PK
        string email UK
        string password_hash
        decimal real_balance
        timestamp updated_date
    }

    CATEGORIES {
        uuid id PK
        uuid user_id FK
        string name
        timestamp created_at
    }

    TRANSACTIONS {
        uuid id PK
        uuid user_id FK
        uuid category_id FK
        decimal amount
        date date
        string category
        string description
        string bank
        string type "INCOME | EXPENSE"
    }

    BUDGETS {
        uuid id PK
        uuid user_id FK
        string category
        decimal monthly_limit
    }
```

---

## Frontend Architecture (`frontend/budget-app`)

**Stack:** React 19 · TypeScript 6 · Vite 8 · Tailwind CSS 4 · React Router 7 · TanStack React Query 5 · Recharts 3 · PapaParse · PDF.js · Vitest + fast-check

```mermaid
flowchart TB
    subgraph Shell["App Shell & Routing"]
        App[App.tsx<br/>Lazy Routes + ProtectedRoute]
        ML[MainLayout<br/>Sidebar · Period Selector · Privacy · Theme]
    end

    subgraph Pages["Pages"]
        DP[DashboardPage<br/>KPI Cards · Saldo Real · AnalyticsSection]
        SP[StatementPage<br/>Filter Bar · Paginated Grid · CSV/PDF Export · CRUD Modals]
        LP[LoginPage]
    end

    subgraph State["State & Data Layer"]
        BC[BudgetContext<br/>API / Offline Switch]
        RQ[TanStack React Query<br/>useApi hooks]
        AC[ApiClient]
        LSA[LocalStorageAdapter]
    end

    subgraph Domain["Pure Financial Domain (Integer Centavos)"]
        RU[rollups.ts<br/>Category Netting · KPIs · Distribution · Trends]
        PR[periods.ts<br/>YEAR · Q1–Q4 · Month]
        VR[variance.ts<br/>Budget Variance & Savings Rate]
    end

    App --> ML
    ML --> DP
    ML --> SP
    App --> LP
    DP --> BC
    SP --> BC
    BC --> RQ --> AC
    BC --> LSA
    BC --> RU
    DP --> RU
    RU --> PR
    RU --> VR
```

### Key Financial Integrity Rules
- All monetary aggregations run in **integer minor units (`centavos`)** to eliminate floating-point drift.
- Transactions are **netted per category and month** before classifying income vs. expense so refunds/reimbursements inside expense categories reduce that category's spend rather than inflating both total income and total expenses.
- Period filtering (`?period=YEAR|Q1..Q4|Jan..Dez`) and statement filters (`?q=`, `?category=`, `?perPage=`, `?page=`) are synchronized with URL search parameters.

---

## Getting Started

### Option 1: Docker Compose (Recommended)

Runs PostgreSQL (`5434`), Backend API (`8081`), and Frontend (`8083`):

```bash
cd backend/budget-app
docker compose up -d --build
```

- **Frontend:** http://localhost:8083
- **Backend API:** http://localhost:8081

### Option 2: Local Development

**1. Start PostgreSQL:**
```bash
cd backend/budget-app
docker compose up -d postgres
```

**2. Run Backend:**
```bash
cd backend/budget-app
./gradlew bootRun
```

**3. Run Frontend:**
```bash
cd frontend/budget-app
npm install
npm run dev
```

---

## Testing

**Backend (JUnit 5 + Spring Security Test):**
```bash
cd backend/budget-app
./gradlew test
```

**Frontend (Vitest + React Testing Library + fast-check):**
```bash
cd frontend/budget-app
npm test
npm run build
```
