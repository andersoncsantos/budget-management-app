# Modern Web Design Improvements (`feat/modern-web-design`)

This document summarizes the modern web platform, accessibility, and UI/UX improvements applied across the portal on branch `feat/modern-web-design` (after merging `feature/frontend-modernization`), guided by **Modern Web Guidance**.

---

## 1. Theme & Color-Scheme Synchronization

- **Document Color-Scheme Meta (`index.html`)**:
  - Added `<meta name="color-scheme" content="light dark" />` in `<head>` and updated the pre-paint FOUC-prevention script to sync `meta[name="color-scheme"]` safely (with `try/catch` around `localStorage`).
- **Context & Cross-Tab Sync (`src/context/ThemeContext.tsx`)**:
  - Synchronized `meta[name="color-scheme"]` (`light` / `dark`) whenever the theme changes so native browser UI (scrollbars, `<select>` menus, `<input type="date">` pickers) matches the active theme.
  - Added a `window` `storage` event listener to keep theme overrides synchronized across open browser tabs.
- **CSS Cascade Mapping (`src/styles/tokens.css`)**:
  - Declared `color-scheme: light dark;` on `:root` and mapped `:root:has(> head > meta[name="color-scheme"][content="dark" | "light"])` to `color-scheme: dark` / `color-scheme: light`.

---

## 2. Form Autofill, Validation & IME Safety

- **Login & Registration Form (`src/pages/LoginPage.tsx`)**:
  - Switched password `autoComplete` dynamically (`current-password` for sign-in vs. `new-password` for sign-up) so password managers offer strong-password generation on registration.
  - Added `spellCheck={false}` on the email field and `enterKeyHint` (`next` / `done`) for mobile keyboards.
  - Replaced blocking `window.alert('As senhas não coincidem')` with inline accessible validation (`role="alert"`, `aria-invalid`, `aria-describedby`).
  - Added a **Mostrar senha / Ocultar senha** toggle (`aria-pressed`) and localized `sr-only` labels to Portuguese (`pt-BR`).
- **IME-Safe Inline Balance Editing (`src/pages/DashboardPage.tsx`)**:
  - Guarded `handleRealBalanceKeyDown` against active Input Method Editor (IME) composition (`e.nativeEvent.isComposing || e.keyCode === 229`) before saving on `Enter`.

---

## 3. Native `<dialog>` Modals & Top-Layer Toggletips

- **Shared `Dialog` Primitive (`src/shared/ui/Dialog.tsx`)**:
  - Migrated from a custom `div[role="dialog"]` + manual focus trap + `document.body.style.overflow = 'hidden'` to a native `<dialog>` element using `showModal()`, `onCancel`, `<h1>` modal headings, and `closedby` (`any` / `closerequest`) with a pointer-outside fallback for browsers without `closedBy`.
- **Modal Unification (`src/components/AddTransactionModal.tsx`, `src/components/ImportModal.tsx`, `src/pages/StatementPage.tsx`)**:
  - Migrated `AddTransactionModal` to native `<dialog>` and wrapped `ImportModal` in the shared `<Dialog>` primitive.
  - Added an accessible `aria-label` to the file `<input type="file">` in `ImportModal` and replaced hardcoded hex colors (`#92400e`, `#991b1b`) with semantic design tokens (`text-warning`, `text-error`).
  - Configured `closeOnBackdropClick={!isDirty}` on `EditTransactionModal` in `StatementPage.tsx` to protect unsaved edits.
- **Top-Layer Modal Styling (`src/index.css`)**:
  - Added `dialog:modal` and `dialog::backdrop` rules with `overscroll-behavior: contain` (preventing background scroll chaining without layout shift) and `@starting-style` entry animations (respecting `prefers-reduced-motion`).
- **Native Popover Toggletip (`src/shared/ui/KpiCard.tsx`, `src/index.css`)**:
  - Upgraded the `?` info toggletip to native `popover="auto"` with `popoverTarget`, `toggle`-event-synced `aria-expanded`, and CSS Anchor Positioning inside `@supports (position-area: block-end)`.

---

## 4. Responsive Statement Table

- **Keyboard Scroll Region & Sticky Header (`src/pages/StatementPage.tsx`)**:
  - Added `tabIndex={0}`, `role="region"`, and `aria-label` to the statement table scroll container and made `<thead>` sticky (`sticky top-0 z-10`) inside a `max-h-[70vh]` viewport.
- **Container-Query Mobile Cards (`src/index.css`, `src/pages/StatementPage.tsx`)**:
  - Added `container-type: inline-size` (`.statement-table-region`) and `@container (width < 640px)` rules with `data-label` cell attributes so narrow viewports render transactions as stacked cards instead of requiring horizontal scrolling.

---

## 5. Native `structuredClone()` in Data Adapters

- **Deep-Copy Modernization (`src/services/InMemoryAdapter.ts`, `src/services/LocalStorageAdapter.ts`)**:
  - Replaced `JSON.parse(JSON.stringify(...))` deep-copy workarounds in `getBudgetData()` with native `structuredClone(...)`.

---

## 6. Verification

- **`npx -y modern-web-guidance@latest legacy-scan budget-app/src --json`**: `0` findings across `59` scanned files.
- **`npm run lint`**: Passed (`0` errors, `0` warnings).
- **`npm run build`** (`tsc -b && vite build`): Passed.
- **`npm run test`** (`vitest run`): `13/13` test files passed (`120/120` tests), with `HTMLDialogElement` / `popover` test stubs in `src/setupTests.ts`.
