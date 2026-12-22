import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { budgetData, type Month } from '../../../../budgetData';
import type { Transaction } from '../../../../services/IBudgetService';
import { majorToMinor } from '../../../../shared/lib/money';
import {
  ALL_MONTHS,
  TOTAL_EXPENSES_KEY,
  calculateBudgetMatrixFromTransactions,
  calculateCategoryDistribution,
  calculateKpiSummary,
  calculateMonthlySummary,
  calculateMonthlyTrend,
  isSyntheticTotalCategory,
  reconcileBudgetData,
} from '../../index';

describe('Financial Aggregation Integrity & Reconciliation (§5.7, §11)', () => {
  it('reconciles default seed budgetData across KPI cards, donut chart, monthly bar chart, and details table', () => {
    const data = reconcileBudgetData(budgetData);

    // 1. KPI Card Totals
    const kpis = calculateKpiSummary(data);

    // 2. Donut Chart (Category Distribution) Total
    const distribution = calculateCategoryDistribution(data);
    const donutTotalMinor = distribution.reduce((acc, item) => acc + majorToMinor(item.value), 0);

    // 3. Monthly Trend Bar Chart Totals
    const trend = calculateMonthlyTrend(data);
    const trendIncomeMinor = trend.reduce((acc, pt) => acc + majorToMinor(pt.Income), 0);
    const trendExpensesMinor = trend.reduce((acc, pt) => acc + majorToMinor(pt.Expenses), 0);
    const trendNetMinor = trend.reduce((acc, pt) => acc + majorToMinor(pt.Net), 0);

    // 4. Financial Details Matrix Table Totals
    const tableIncomeMinor = Object.values(data.income).reduce(
      (acc, entry) => acc + majorToMinor(entry.total),
      0
    );
    const tableCategoryExpensesMinor = Object.entries(data.expenses)
      .filter(([name]) => !isSyntheticTotalCategory(name))
      .reduce((acc, [, entry]) => acc + Math.abs(majorToMinor(entry.total)), 0);
    const tableGastosTotalMinor = Math.abs(
      majorToMinor(data.expenses[TOTAL_EXPENSES_KEY]?.total ?? 0)
    );
    const tableBalanceMinor = majorToMinor(data.balance.total);

    // Assert 100% reconciliation across all 4 surfaces
    const kpiIncomeMinor = majorToMinor(kpis.totalIncome);
    const kpiExpensesMinor = majorToMinor(kpis.totalExpenses);
    const kpiNetMinor = majorToMinor(kpis.netBalance);

    expect(kpiIncomeMinor).toBe(62000_00);
    expect(kpiExpensesMinor).toBe(43600_00);
    expect(kpiNetMinor).toBe(18400_00);

    expect(donutTotalMinor).toBe(kpiExpensesMinor);
    expect(trendExpensesMinor).toBe(kpiExpensesMinor);
    expect(tableCategoryExpensesMinor).toBe(kpiExpensesMinor);
    expect(tableGastosTotalMinor).toBe(kpiExpensesMinor);

    expect(trendIncomeMinor).toBe(kpiIncomeMinor);
    expect(tableIncomeMinor).toBe(kpiIncomeMinor);

    expect(trendNetMinor).toBe(kpiNetMinor);
    expect(tableBalanceMinor).toBe(kpiNetMinor);
  });

  it('Property: KPI Card Total === Donut Chart Total === Bar Chart Sum === Details Table Total for any transaction set and period filter', () => {
    const arbMonth = fc.constantFrom<Month>(...ALL_MONTHS);
    const arbCategory = fc.constantFrom(
      'Receita',
      'Salário',
      'Alimentação',
      'Contas',
      'Farmácia',
      'Compras',
      'Transporte'
    );

    const arbTransaction: fc.Arbitrary<Transaction> = fc
      .record({
        id: fc.uuid(),
        cents: fc.integer({ min: -500_000, max: 500_000 }).filter((n) => n !== 0),
        categoria: arbCategory,
        mes: arbMonth,
      })
      .map(({ id, cents, categoria, mes }) => {
        const monthIndex = String(ALL_MONTHS.indexOf(mes) + 1).padStart(2, '0');
        return {
          id,
          valor: cents / 100,
          categoria,
          mes,
          data: `2026-${monthIndex}-15`,
          descricao: 'Test transaction',
        };
      });

    fc.assert(
      fc.property(
        fc.array(arbTransaction, { minLength: 0, maxLength: 40 }),
        fc.subarray([...ALL_MONTHS], { minLength: 1, maxLength: 12 }),
        (transactions, activeMonths) => {
          const matrix = calculateBudgetMatrixFromTransactions(transactions, budgetData.metadata);

          // KPI Cards for activeMonths
          const kpis = calculateKpiSummary(matrix, activeMonths);
          const kpiIncomeMinor = majorToMinor(kpis.totalIncome);
          const kpiExpensesMinor = majorToMinor(kpis.totalExpenses);
          const kpiNetMinor = majorToMinor(kpis.netBalance);

          // Donut Chart for activeMonths
          const dist = calculateCategoryDistribution(matrix, activeMonths);
          const donutExpensesMinor = dist.reduce((acc, d) => acc + majorToMinor(d.value), 0);

          // Bar Chart for activeMonths
          const trend = calculateMonthlyTrend(matrix, activeMonths);
          const barIncomeMinor = trend.reduce((acc, t) => acc + majorToMinor(t.Income), 0);
          const barExpensesMinor = trend.reduce((acc, t) => acc + majorToMinor(t.Expenses), 0);
          const barNetMinor = trend.reduce((acc, t) => acc + majorToMinor(t.Net), 0);

          // Table Matrix for activeMonths
          let tableIncomeMinor = 0;
          let tableExpensesMinor = 0;
          let tableBalanceMinor = 0;
          for (const m of activeMonths) {
            const summary = calculateMonthlySummary(matrix, m);
            tableIncomeMinor += majorToMinor(summary.income);
            tableExpensesMinor += majorToMinor(summary.expenses);
            tableBalanceMinor += majorToMinor(summary.balance);
          }

          // Donut Chart for full year always equals full-year KPI expenses
          const fullYearKpis = calculateKpiSummary(matrix);
          const fullYearDist = calculateCategoryDistribution(matrix);
          const fullYearDonutMinor = fullYearDist.reduce((acc, d) => acc + majorToMinor(d.value), 0);
          expect(fullYearDonutMinor).toBe(majorToMinor(fullYearKpis.totalExpenses));

          // For an arbitrary sub-period, a category with net refunds (> 0) in that sub-period
          // cannot be rendered as a positive donut slice; subtracting those net-credit offsets
          // reconciles donutExpensesMinor with kpiExpensesMinor identically.
          let netCreditInActiveMonthsMinor = 0;
          for (const [cat, entry] of Object.entries(matrix.expenses)) {
            if (isSyntheticTotalCategory(cat)) continue;
            let catMinor = 0;
            for (const m of activeMonths) {
              catMinor += -majorToMinor(entry.monthlyValues[m] ?? 0);
            }
            if (catMinor < 0) {
              netCreditInActiveMonthsMinor += -catMinor;
            }
          }

          expect(donutExpensesMinor - netCreditInActiveMonthsMinor).toBe(kpiExpensesMinor);
          expect(barExpensesMinor).toBe(kpiExpensesMinor);
          expect(tableExpensesMinor).toBe(kpiExpensesMinor);

          expect(barIncomeMinor).toBe(kpiIncomeMinor);
          expect(tableIncomeMinor).toBe(kpiIncomeMinor);

          expect(barNetMinor).toBe(kpiNetMinor);
          expect(tableBalanceMinor).toBe(kpiNetMinor);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('nets positive refunds/reimbursements inside expense categories instead of inflating income and expenses', () => {
    const transactions: Transaction[] = [
      {
        id: '1',
        valor: 148944.97,
        categoria: 'Receita',
        mes: 'Jan',
        data: '2026-01-10',
        descricao: 'Salário',
      },
      {
        id: '2',
        valor: -60.52,
        categoria: 'Alimentação',
        mes: 'Ago',
        data: '2026-08-10',
        descricao: 'Restaurante',
      },
      {
        id: '3',
        valor: 1.16,
        categoria: 'Alimentação',
        mes: 'Ago',
        data: '2026-08-20',
        descricao: 'Crédito em conta',
      },
      {
        id: '4',
        valor: -1919.85,
        categoria: 'Compras',
        mes: 'Nov',
        data: '2026-11-15',
        descricao: 'Amazon',
      },
      {
        id: '5',
        valor: 1258.99,
        categoria: 'Compras',
        mes: 'Nov',
        data: '2026-11-30',
        descricao: 'DEV PIX AMAZON.COM.28/11',
      },
    ];

    const matrix = calculateBudgetMatrixFromTransactions(transactions, budgetData.metadata);
    const kpis = calculateKpiSummary(matrix);
    const dist = calculateCategoryDistribution(matrix);
    const novSummary = calculateMonthlySummary(matrix, 'Nov');
    const agoSummary = calculateMonthlySummary(matrix, 'Ago');

    // Income must NOT include refunds from Compras (+1258.99) or Alimentação (+1.16)
    expect(kpis.totalIncome).toBe(148944.97);
    expect(Object.keys(matrix.income)).toEqual(['Receita']);

    // Expenses must reflect net spend per category: 59.36 (Alimentação) + 660.86 (Compras) = 720.22
    expect(kpis.totalExpenses).toBe(720.22);
    expect(matrix.expenses['Alimentação']?.monthlyValues.Ago).toBe(-59.36);
    expect(matrix.expenses['Compras']?.monthlyValues.Nov).toBe(-660.86);
    expect(matrix.expenses[TOTAL_EXPENSES_KEY]?.total).toBe(-720.22);

    // Net balance = 148944.97 - 720.22 = 148224.75
    expect(kpis.netBalance).toBe(148224.75);
    expect(matrix.balance.total).toBe(148224.75);

    // Monthly summaries match netted values
    expect(agoSummary).toEqual({ income: 0, expenses: 59.36, balance: -59.36 });
    expect(novSummary).toEqual({ income: 0, expenses: 660.86, balance: -660.86 });

    // Donut distribution matches netted category totals
    expect(dist.find((d) => d.name === 'Compras')?.value).toBe(660.86);
    expect(dist.find((d) => d.name === 'Alimentação')?.value).toBe(59.36);
  });
});
