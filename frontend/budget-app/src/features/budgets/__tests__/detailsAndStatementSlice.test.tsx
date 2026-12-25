import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  version: '0.0.0',
  getDocument: vi.fn(),
}));

import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { BudgetProvider } from '../../../context/BudgetContext';
import { AuthProvider } from '../../../context/AuthContext';
import { ThemeProvider } from '../../../context/ThemeContext';
import StatementPage from '../../../pages/StatementPage';
import { setPrivacyMask } from '../../../shared/hooks/usePrivacyMask';
import {
  buildSanitizedStatementCsv,
  buildSanitizedStatementPrintHtml,
  escapeHtml,
  sanitizeCsvCell,
} from '../../../shared/lib/exportSanitizer';

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

const mockFetch = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
global.fetch = mockFetch as unknown as typeof fetch;

function createSliceWrapper(initialEntry = '/statement') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <ThemeProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={[initialEntry]}>
              <BudgetProvider>{children}</BudgetProvider>
            </MemoryRouter>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    );
  };
}

describe('Export Security — CSV Formula Injection & Print HTML XSS Sanitization (§10.2)', () => {
  it('neutralizes CSV formula injection payloads (=, +, -, @, tab, CR) and escapes quotes', () => {
    expect(sanitizeCsvCell("=cmd|' /C calc'!A0")).toBe(`"'=cmd|' /C calc'!A0"`);
    expect(sanitizeCsvCell('+SUM(A1:A10)')).toBe(`"'+SUM(A1:A10)"`);
    expect(sanitizeCsvCell('-2+3')).toBe(`"'-2+3"`);
    expect(sanitizeCsvCell('@IMPORTXML()')).toBe(`"'@IMPORTXML()"`);
    expect(sanitizeCsvCell('  =HYPERLINK("http://evil")')).toBe(
      `"'  =HYPERLINK(""http://evil"")"`
    );
    expect(sanitizeCsvCell('Padaria "São Bento"')).toBe(`"Padaria ""São Bento"""`);

    const csv = buildSanitizedStatementCsv([
      {
        id: 'tx-1',
        data: '2026-03-10',
        categoria: 'Alimentação',
        descricao: '=1+1',
        valor: -50.25,
        banco: '@EvilBank',
        mes: 'Mar',
      },
    ]);

    expect(csv).toContain('\uFEFFDate,Category,Description,Amount,Bank');
    expect(csv).toContain(`"2026-03-10","Alimentação","'=1+1",-50.25,"'@EvilBank"`);
  });

  it('escapes HTML entities in buildSanitizedStatementPrintHtml to prevent XSS', () => {
    expect(escapeHtml('<script>alert("xss")</script>')).toBe(
      '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'
    );

    const html = buildSanitizedStatementPrintHtml(
      [
        {
          id: 'tx-xss',
          data: '2026-03-10',
          categoria: '<img src=x onerror=alert(1)>',
          descricao: '<script>evil()</script>',
          valor: -100,
          banco: 'Itaú & Co',
          mes: 'Mar',
        },
      ],
      '12/04/2026'
    );

    expect(html).not.toContain('<script>evil()</script>');
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
    expect(html).toContain('&lt;script&gt;evil()&lt;/script&gt;');
    expect(html).toContain('Itaú &amp; Co');
  });
});

describe('Phase 5 Vertical Slice — StatementPage Data Grid, URL State & Accessible Dialogs (§8, §9)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setPrivacyMask(false);
    mockFetch.mockReset();
    window.localStorage.setItem('authToken', 'token-slice5');
    window.localStorage.setItem('userId', 'user-slice5');
    window.localStorage.setItem('userEmail', 'analyst@example.com');

    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/transactions')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => [
            {
              id: 'tx-1',
              userId: 'user-slice5',
              amount: 5000,
              date: '2026-03-05',
              category: 'Receita',
              description: 'Salário Mensal',
              bank: 'Itaú',
              type: 'INCOME',
            },
            {
              id: 'tx-2',
              userId: 'user-slice5',
              amount: 1200,
              date: '2026-03-10',
              category: 'Alimentação',
              description: 'Supermercado Extra',
              bank: 'Nubank',
              type: 'EXPENSE',
            },
            {
              id: 'tx-3',
              userId: 'user-slice5',
              amount: 300,
              date: '2026-03-12',
              category: 'Farmácia',
              description: 'Drogaria São Paulo',
              bank: 'Bradesco',
              type: 'EXPENSE',
            },
          ],
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ realBalance: 0, updatedDate: null }),
      } as Response);
    });
  });

  it('reconciles filtered statement footer totals, supports column sorting with aria-sort, and opens accessible Edit/Delete Dialogs', async () => {
    render(<StatementPage />, { wrapper: createSliceWrapper('/statement') });

    await waitFor(() => {
      expect(screen.getByText('Salário Mensal')).toBeInTheDocument();
      expect(screen.getByText('Supermercado Extra')).toBeInTheDocument();
      expect(screen.getByText('Drogaria São Paulo')).toBeInTheDocument();
    });

    // Footer reconciles 3 transactions: +5000 - 1200 - 300 = +R$ 3.500,00
    expect(screen.getByText(/Total Filtrado \(3 registros\):/)).toBeInTheDocument();
    expect(screen.getByText(/\+R\$\s*3\.500,00/)).toBeInTheDocument();

    // Sort by Valor column
    const valorSortBtn = screen.getByRole('button', { name: 'Valor' });
    fireEvent.click(valorSortBtn);
    expect(valorSortBtn.closest('th')).toHaveAttribute('aria-sort', 'descending');

    // Open Edit modal for Supermercado Extra and verify accessible dialog + labeled inputs
    const editBtn = screen.getByRole('button', {
      name: /Editar transação Supermercado Extra/i,
    });
    fireEvent.click(editBtn);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('open');
    expect(within(dialog).getByLabelText(/Descrição/i)).toHaveValue('Supermercado Extra');

    // Close edit modal with Escape (native <dialog> cancel event)
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Open Delete modal and verify accessible dialog
    const deleteBtn = screen.getByRole('button', {
      name: /Excluir transação Drogaria São Paulo/i,
    });
    fireEvent.click(deleteBtn);
    expect(screen.getByRole('dialog')).toHaveTextContent('Excluir Transação');
  });

  it('allows selecting items per page up to 1000 and clamps oversized URL perPage values', async () => {
    render(<StatementPage />, { wrapper: createSliceWrapper('/statement?perPage=5000') });

    await waitFor(() => {
      expect(screen.getByText('Salário Mensal')).toBeInTheDocument();
    });

    const perPageSelect = screen.getByLabelText('Itens por página') as HTMLSelectElement;
    // URL ?perPage=5000 must be clamped to max 1000
    expect(perPageSelect.value).toBe('1000');

    fireEvent.change(perPageSelect, { target: { value: '50' } });
    expect(perPageSelect.value).toBe('50');
    expect(window.localStorage.getItem('budget-app:statement-per-page')).toBe('50');
  });

  it('filters transactions by any URL ?year=YYYY and shows all years with ?year=ALL', async () => {
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/transactions')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => [
            {
              id: 'tx-2026',
              userId: 'user-slice5',
              amount: 100,
              date: '2026-03-05',
              category: 'Alimentação',
              description: 'Compra 2026',
              bank: 'Itaú',
              type: 'EXPENSE',
            },
            {
              id: 'tx-2027',
              userId: 'user-slice5',
              amount: 250,
              date: '2027-01-15',
              category: 'Contas',
              description: 'Aluguel 2027',
              bank: 'Nubank',
              type: 'EXPENSE',
            },
            {
              id: 'tx-2025',
              userId: 'user-slice5',
              amount: 80,
              date: '2025-11-20',
              category: 'Farmácia',
              description: 'Remédio 2025',
              bank: 'Bradesco',
              type: 'EXPENSE',
            },
          ],
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ realBalance: 0, updatedDate: null }),
      } as Response);
    });

    const { unmount } = render(<StatementPage />, {
      wrapper: createSliceWrapper('/statement?year=2027'),
    });

    await waitFor(() => {
      expect(screen.getByText('Aluguel 2027')).toBeInTheDocument();
    });
    expect(screen.queryByText('Compra 2026')).not.toBeInTheDocument();
    expect(screen.queryByText('Remédio 2025')).not.toBeInTheDocument();

    unmount();

    render(<StatementPage />, {
      wrapper: createSliceWrapper('/statement?year=ALL'),
    });

    await waitFor(() => {
      expect(screen.getByText('Aluguel 2027')).toBeInTheDocument();
      expect(screen.getByText('Compra 2026')).toBeInTheDocument();
      expect(screen.getByText('Remédio 2025')).toBeInTheDocument();
    });
  });

  it('respects explicit start/end date filters across years when ?year= is not set', async () => {
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/transactions')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => [
            {
              id: 'tx-2026',
              userId: 'user-slice5',
              amount: 100,
              date: '2026-03-05',
              category: 'Alimentação',
              description: 'Compra 2026',
              bank: 'Itaú',
              type: 'EXPENSE',
            },
            {
              id: 'tx-2027',
              userId: 'user-slice5',
              amount: 250,
              date: '2027-01-15',
              category: 'Contas',
              description: 'Aluguel 2027',
              bank: 'Nubank',
              type: 'EXPENSE',
            },
          ],
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ realBalance: 0, updatedDate: null }),
      } as Response);
    });

    render(<StatementPage />, {
      wrapper: createSliceWrapper('/statement?start=2027-01-01&end=2027-12-31'),
    });

    await waitFor(() => {
      expect(screen.getByText('Aluguel 2027')).toBeInTheDocument();
    });
    expect(screen.queryByText('Compra 2026')).not.toBeInTheDocument();
  });
});
