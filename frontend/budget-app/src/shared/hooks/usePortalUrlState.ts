import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Month } from '../../budgetData';
import {
  ALL_MONTHS,
  getMonthsForQuarter,
  type PeriodFilter,
  type Quarter,
} from '../../features/budgets';

export type PortalPeriodCode = 'YEAR' | Quarter | Month;
export type PortalYear = number | 'ALL';

const VALID_QUARTERS: readonly Quarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];

export function getCurrentYear(): number {
  return new Date().getFullYear();
}

export function isQuarter(code: string): code is Quarter {
  return (VALID_QUARTERS as readonly string[]).includes(code);
}

export function isMonth(code: string): code is Month {
  return (ALL_MONTHS as readonly string[]).includes(code);
}

export function parsePortalYear(raw: string | null): PortalYear | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.toUpperCase() === 'ALL') return 'ALL';
  if (/^\d{4}$/.test(trimmed)) {
    const parsed = Number.parseInt(trimmed, 10);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 9999) {
      return parsed;
    }
  }
  return null;
}

export function parsePortalPeriodCode(raw: string | null): PortalPeriodCode {
  if (!raw) return 'YEAR';
  if (raw === 'YEAR') return 'YEAR';
  if (isQuarter(raw)) return raw;
  if (isMonth(raw)) return raw;
  return 'YEAR';
}

export function resolveActiveMonths(period: PortalPeriodCode): readonly Month[] {
  if (period === 'YEAR') return ALL_MONTHS;
  if (isQuarter(period)) return getMonthsForQuarter(period);
  return [period];
}

export function formatPeriodLabel(
  period: PortalPeriodCode,
  year: PortalYear = getCurrentYear()
): string {
  const yearSuffix = year === 'ALL' ? 'Todos os anos' : String(year);
  if (period === 'YEAR') {
    return year === 'ALL' ? 'Jan–Dez (Todos os anos)' : `Jan–Dez ${yearSuffix}`;
  }
  if (isQuarter(period)) {
    const qMonths = getMonthsForQuarter(period);
    return `${period} (${qMonths[0]}–${qMonths[qMonths.length - 1]} · ${yearSuffix})`;
  }
  return year === 'ALL' ? `${period} (Todos os anos)` : `${period} ${yearSuffix}`;
}

export function toPeriodFilter(period: PortalPeriodCode, year?: PortalYear): PeriodFilter {
  const resolvedYear = year === 'ALL' ? undefined : year;
  if (period === 'YEAR') {
    return { year: resolvedYear, mode: 'YEAR' };
  }
  if (isQuarter(period)) {
    return { year: resolvedYear, mode: 'QUARTER', quarter: period };
  }
  return { year: resolvedYear, mode: 'MONTH', month: period };
}

/**
 * Synchronizes global year (`?year=YYYY|ALL`), period (`?period=YEAR|Q1..Q4|Jan..Dez`),
 * and search query (`?q=...`) with URL search params so every dashboard, matrix, and
 * statement view is shareable and back-button safe (§3.1, §6.1).
 */
export function usePortalUrlState() {
  const [searchParams, setSearchParams] = useSearchParams();

  const currentYear = getCurrentYear();
  const explicitYear = parsePortalYear(searchParams.get('year'));
  const year: PortalYear = explicitYear ?? currentYear;
  const hasExplicitYear = explicitYear !== null;

  const period: PortalPeriodCode = parsePortalPeriodCode(searchParams.get('period'));
  const globalQuery: string = searchParams.get('q') ?? '';

  const activeMonths = useMemo(() => resolveActiveMonths(period), [period]);
  const periodLabel = useMemo(() => formatPeriodLabel(period, year), [period, year]);

  const setYear = useCallback(
    (nextYear: PortalYear) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextYear === currentYear) {
            next.delete('year');
          } else {
            next.set('year', String(nextYear));
          }
          next.delete('page');
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams, currentYear]
  );

  const setPeriod = useCallback(
    (nextPeriod: PortalPeriodCode) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextPeriod === 'YEAR') {
            next.delete('period');
          } else {
            next.set('period', nextPeriod);
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const setGlobalQuery = useCallback(
    (nextQuery: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!nextQuery) {
            next.delete('q');
          } else {
            next.set('q', nextQuery);
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  return {
    year,
    hasExplicitYear,
    setYear,
    period,
    activeMonths,
    periodLabel,
    globalQuery,
    setPeriod,
    setGlobalQuery,
    searchParams,
    setSearchParams,
  };
}
