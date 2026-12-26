import { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  CartesianGrid,
  Cell,
  Legend,
  PieChart,
  Pie,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CreditCard,
  Layers,
  Receipt,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
  UploadCloud,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  useCreditCardExpenses,
  useCreditCardStatements,
  useCreditCardSummary,
  useDeleteCreditCardStatement,
} from '../hooks/useApi';
import { usePortalUrlState } from '../shared/hooks/usePortalUrlState';
import { ChartCard, type ChartTableColumn } from '../shared/charts/ChartCard';
import { KpiCard } from '../shared/ui/KpiCard';
import { MoneyDisplay } from '../shared/ui/MoneyDisplay';
import { Dialog } from '../shared/ui/Dialog';
import { CardSkeleton, ChartSkeleton } from '../shared/ui/Skeleton';
import { CategoryBadge } from '../components/ui/category-badge';
import { ImportStatementsModal } from '../components/ImportStatementsModal';
import { formatBRL } from '../utils/currency';
import { getCategoryStyle } from '../lib/category-styles';
import type {
  CreditCardCategorySummaryItem,
  CreditCardStatementResponse,
  MonthlyIssuerSpendItem,
} from '../types/api';

const ISSUER_COLORS: Record<string, { light: string; dark: string }> = {
  Itaú: { light: '#ea580c', dark: '#fb923c' },
  Nubank: { light: '#7c3aed', dark: '#a78bfa' },
  PicPay: { light: '#059669', dark: '#34d399' },
  'Porto Seguro': { light: '#2563eb', dark: '#60a5fa' },
};

const FALLBACK_ISSUER_COLOR = { light: '#64748b', dark: '#94a3b8' };

const getIssuerColor = (issuer: string, isDark: boolean) => {
  const palette = ISSUER_COLORS[issuer] ?? FALLBACK_ISSUER_COLOR;
  return isDark ? palette.dark : palette.light;
};

const formatDatePtBR = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
};

type MonthlyChartRow = Record<string, string | number> & {
  month: number;
  monthLabel: string;
  totalSpend: number;
};

const TREND_COLUMNS: readonly ChartTableColumn<MonthlyIssuerSpendItem>[] = [
  {
    key: 'month',
    header: 'Mês',
    renderCell: (row) => <span className="font-semibold">{row.monthLabel}</span>,
  },
  {
    key: 'total',
    header: 'Total (R$)',
    align: 'right',
    renderCell: (row) => <MoneyDisplay value={row.totalSpend} />,
  },
];

const CATEGORY_COLUMNS: readonly ChartTableColumn<CreditCardCategorySummaryItem>[] = [
  {
    key: 'category',
    header: 'Categoria',
    renderCell: (row) => <CategoryBadge categoria={row.category} />,
  },
  {
    key: 'total',
    header: 'Valor (R$)',
    align: 'right',
    renderCell: (row) => <MoneyDisplay value={row.totalSpend} />,
  },
  {
    key: 'share',
    header: '% do Total',
    align: 'right',
    renderCell: (row) => `${row.sharePercent.toFixed(1).replace('.', ',')}%`,
  },
];

const CreditCardsPage = () => {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { year, activeMonths, periodLabel } = usePortalUrlState();
  const isDark = theme === 'dark';

  const [selectedIssuer, setSelectedIssuer] = useState<string>('');
  const [selectedCard, setSelectedCard] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [statementToDelete, setStatementToDelete] =
    useState<CreditCardStatementResponse | null>(null);

  const apiYear = year === 'ALL' ? undefined : year;
  const issuerFilter = selectedIssuer || undefined;

  const {
    data: summary,
    isLoading: summaryLoading,
    error: summaryError,
  } = useCreditCardSummary(user?.userId, { year: apiYear, issuer: issuerFilter });

  const { data: statements = [] } = useCreditCardStatements(user?.userId, {
    year: apiYear,
    issuer: issuerFilter,
  });

  const { data: expenses = [] } = useCreditCardExpenses(user?.userId, {
    year: apiYear,
    issuer: issuerFilter,
    cardLast4: selectedCard || undefined,
    category: selectedCategory || undefined,
  });

  const deleteMutation = useDeleteCreditCardStatement();

  const activeMonthNumbers = useMemo(() => {
    const map: Record<string, number> = {
      Jan: 1,
      Fev: 2,
      Mar: 3,
      Abr: 4,
      Mai: 5,
      Jun: 6,
      Jul: 7,
      Ago: 8,
      Set: 9,
      Out: 10,
      Nov: 11,
      Dez: 12,
    };
    return new Set(activeMonths.map((m) => map[m]).filter((n): n is number => !!n));
  }, [activeMonths]);

  const issuerNames = useMemo(
    () => (summary?.issuers ?? []).map((i) => i.issuer),
    [summary]
  );

  const monthlyChartData = useMemo<MonthlyChartRow[]>(() => {
    if (!summary) return [];
    return summary.monthlyTrend
      .filter((m) => activeMonthNumbers.has(m.month))
      .map((m) => {
        const row: MonthlyChartRow = {
          month: m.month,
          monthLabel: m.monthLabel,
          totalSpend: Number(m.totalSpend),
        };
        for (const issuer of issuerNames) {
          row[issuer] = Number(m.byIssuer[issuer] ?? 0);
        }
        return row;
      });
  }, [summary, activeMonthNumbers, issuerNames]);

  const donutCategories = useMemo<CreditCardCategorySummaryItem[]>(() => {
    const cats = summary?.categories ?? [];
    if (cats.length <= 6) return cats;
    const head = cats.slice(0, 5);
    const tail = cats.slice(5);
    const tailSpend = tail.reduce((acc, c) => acc + Number(c.totalSpend), 0);
    const tailCount = tail.reduce((acc, c) => acc + c.count, 0);
    const tailShare = tail.reduce((acc, c) => acc + Number(c.sharePercent), 0);
    return [
      ...head,
      {
        category: 'Outras Categorias',
        totalSpend: tailSpend,
        count: tailCount,
        sharePercent: tailShare,
      },
    ];
  }, [summary]);

  const filteredExpenses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return expenses.filter((e) => {
      if (!activeMonthNumbers.has(e.statementMonth)) return false;
      if (!q) return true;
      return (
        e.description.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.issuer.toLowerCase().includes(q) ||
        (e.cardLast4 ?? '').includes(q) ||
        (e.cardHolder ?? '').toLowerCase().includes(q)
      );
    });
  }, [expenses, activeMonthNumbers, searchTerm]);

  const filteredExpensesTotal = useMemo(
    () => filteredExpenses.reduce((acc, e) => acc + Number(e.amount), 0),
    [filteredExpenses]
  );

  const uniqueCategories = useMemo(
    () => (summary?.categories ?? []).map((c) => c.category),
    [summary]
  );

  const limitUtilization =
    summary && summary.totalCreditLimit > 0
      ? Math.min(
          100,
          Math.max(
            0,
            ((summary.totalCreditLimit - summary.totalAvailableLimit) /
              summary.totalCreditLimit) *
              100
          )
        )
      : null;

  const handleConfirmDelete = async () => {
    if (!statementToDelete?.id) return;
    await deleteMutation.mutateAsync(statementToDelete.id);
    setStatementToDelete(null);
  };

  const hasData = (summary?.statementCount ?? 0) > 0;
  const hasTrendData = monthlyChartData.some((pt) => pt.totalSpend > 0);
  const unitAndPeriodSubtitle = `BRL (R$) · ${periodLabel}`;

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-12">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold text-text-primary tracking-tight">
              Cartões de Crédito
            </h1>
            <span className="px-3 py-1 text-xs font-semibold rounded-full bg-primary-light text-primary border border-primary/20">
              {periodLabel}
            </span>
            {selectedIssuer && (
              <button
                type="button"
                onClick={() => {
                  setSelectedIssuer('');
                  setSelectedCard('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full bg-bg-elevated text-text-secondary hover:text-text-primary border border-border-default"
              >
                <span>{selectedIssuer}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
          <p className="text-text-muted text-sm">
            Consolidado de faturas, gastos por emissor, cartão, categoria e parcelas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsImportOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary-hover text-text-inverse rounded-xl text-sm font-semibold shadow-sm transition-colors"
        >
          <UploadCloud className="w-4 h-4" aria-hidden="true" />
          Importar Faturas (PDF)
        </button>
      </header>

      {summaryError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-bg-error border border-error/30 text-error text-sm"
        >
          Não foi possível carregar o resumo de cartões:{' '}
          {summaryError instanceof Error ? summaryError.message : 'Erro desconhecido'}
        </div>
      )}

      {summaryLoading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ChartSkeleton />
            <ChartSkeleton />
          </div>
        </div>
      ) : !hasData ? (
        <section className="bg-bg-card border border-dashed border-border-default rounded-2xl p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-primary-light text-primary flex items-center justify-center mx-auto">
            <CreditCard className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-text-primary">
              Nenhuma fatura importada para {year === 'ALL' ? 'os anos selecionados' : year}
            </h2>
            <p className="text-sm text-text-muted max-w-md mx-auto">
              Envie suas faturas em PDF (Itaú, Nubank, PicPay ou Porto Seguro) para visualizar gastos
              consolidados, parcelas, limites e categorias.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary-hover text-text-inverse rounded-xl text-sm font-semibold shadow-sm transition-colors"
          >
            <UploadCloud className="w-4 h-4" aria-hidden="true" />
            Importar Faturas (PDF)
          </button>
        </section>
      ) : (
        <>
          {/* KPI Summary Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <KpiCard
              title="Total em Faturas"
              value={summary?.totalSpend ?? 0}
              icon={Receipt}
              tone="negative"
              description={periodLabel}
              tooltip="Soma dos valores totais das faturas importadas no filtro selecionado."
              delta={{
                direction: 'neutral',
                tone: 'neutral',
                label: `${summary?.statementCount ?? 0} fatura(s) · ${summary?.expenseCount ?? 0} itens`,
              }}
            />
            <KpiCard
              title="Média Mensal"
              value={summary?.averageMonthlySpend ?? 0}
              icon={TrendingUp}
              tone="primary"
              description={periodLabel}
              tooltip="Média mensal considerando apenas os meses com faturas importadas."
            />
            <KpiCard
              title="Gastos Parcelados"
              value={summary?.totalInstallments ?? 0}
              icon={Layers}
              tone="primary"
              description={periodLabel}
              tooltip="Soma dos lançamentos identificados com parcelamento (ex.: 02/03)."
              delta={{
                direction: 'neutral',
                tone: 'neutral',
                label: `${summary?.installmentCount ?? 0} compra(s) parcelada(s)`,
              }}
            />
            <KpiCard
              title="Limite Total"
              value={summary?.totalCreditLimit ?? 0}
              icon={ShieldCheck}
              tone="positive"
              description="Última fatura por emissor"
              tooltip="Soma do limite total informado na fatura mais recente de cada emissor."
              delta={
                limitUtilization !== null
                  ? {
                      direction: limitUtilization > 70 ? 'up' : 'neutral',
                      tone: limitUtilization > 70 ? 'negative' : 'positive',
                      label: `Utilização: ${limitUtilization.toFixed(1).replace('.', ',')}%`,
                    }
                  : undefined
              }
            />
          </div>

          {/* Issuer Breakdown Strip */}
          {summary && summary.issuers.length > 0 && (
            <section aria-label="Resumo por emissor" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {summary.issuers.map((item) => {
                const isActive = selectedIssuer === item.issuer;
                const color = getIssuerColor(item.issuer, isDark);
                return (
                  <button
                    key={item.issuer}
                    type="button"
                    onClick={() => {
                      setSelectedIssuer(isActive ? '' : item.issuer);
                      setSelectedCard('');
                    }}
                    aria-pressed={isActive}
                    className={`text-left p-4 rounded-2xl border transition-all bg-bg-card hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
                      isActive ? 'border-primary ring-2 ring-primary/20' : 'border-border-default'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="inline-flex items-center gap-2 font-bold text-sm text-text-primary">
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        {item.issuer}
                      </span>
                      <span className="text-xs font-semibold text-text-muted tabular-nums">
                        {item.sharePercent.toFixed(1).replace('.', ',')}%
                      </span>
                    </div>
                    <p className="text-lg font-bold text-text-primary tabular-nums">
                      <MoneyDisplay value={item.totalSpend} />
                    </p>
                    <div className="mt-2 h-1.5 w-full bg-bg-elevated rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, Math.max(3, item.sharePercent))}%`,
                          backgroundColor: color,
                        }}
                      />
                    </div>
                    <p className="mt-2 text-xs text-text-muted tabular-nums">
                      {item.statementCount} fatura(s) · {item.expenseCount} itens
                    </p>
                  </button>
                );
              })}
            </section>
          )}

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ChartCard
              title="Gastos Mensais por Emissor"
              subtitle={unitAndPeriodSubtitle}
              description="Total consolidado das faturas por mês de vencimento e emissor."
              isEmpty={!hasTrendData}
              emptyMessage="Nenhuma fatura no período selecionado"
              emptyHint="Altere o filtro de ano ou período para visualizar o histórico."
              tableData={summary?.monthlyTrend.filter((m) => activeMonthNumbers.has(m.month)) ?? []}
              tableColumns={TREND_COLUMNS}
              getRowKey={(row) => String(row.month)}
              tableCaption={`Gastos Mensais por Emissor — ${unitAndPeriodSubtitle}`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyChartData}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--color-border-default)"
                  />
                  <XAxis
                    dataKey="monthLabel"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `R$${Number(v) / 1000}k`}
                    tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--color-bg-elevated)',
                      borderColor: 'var(--color-border-default)',
                      color: 'var(--color-text-primary)',
                      borderRadius: '12px',
                    }}
                    formatter={(value) => formatBRL(Number(value))}
                  />
                  <Legend />
                  {issuerNames.map((issuer, idx) => (
                    <Bar
                      key={issuer}
                      dataKey={issuer}
                      stackId="spend"
                      fill={getIssuerColor(issuer, isDark)}
                      radius={
                        idx === issuerNames.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]
                      }
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Distribuição por Categoria"
              subtitle={unitAndPeriodSubtitle}
              description="Principais categorias de compra nas faturas (máx. 6 segmentos no anel)."
              isEmpty={donutCategories.length === 0}
              emptyMessage="Nenhuma categoria encontrada"
              emptyHint="Importe faturas com lançamentos detalhados para ver a distribuição."
              tableData={summary?.categories ?? []}
              tableColumns={CATEGORY_COLUMNS}
              getRowKey={(row) => row.category}
              tableCaption={`Distribuição por Categoria — ${unitAndPeriodSubtitle}`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutCategories}
                    dataKey="totalSpend"
                    nameKey="category"
                    cx="50%"
                    cy="46%"
                    innerRadius={62}
                    outerRadius={100}
                    paddingAngle={3}
                  >
                    {donutCategories.map((entry) => {
                      const style = getCategoryStyle(entry.category);
                      return (
                        <Cell
                          key={entry.category}
                          fill={isDark ? style.colorDark : style.colorLight}
                        />
                      );
                    })}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--color-bg-elevated)',
                      borderColor: 'var(--color-border-default)',
                      color: 'var(--color-text-primary)',
                      borderRadius: '12px',
                    }}
                    formatter={(value) => formatBRL(Number(value))}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          {/* Per-Card Breakdown */}
          {summary && summary.cards.length > 0 && (
            <section
              aria-label="Gastos por cartão"
              className="bg-bg-card p-6 rounded-2xl border border-border-default shadow-sm space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-text-primary uppercase tracking-wider">
                    Gastos por Cartão
                  </h2>
                  <p className="text-xs text-text-muted mt-0.5">
                    Clique em um cartão para filtrar os lançamentos abaixo.
                  </p>
                </div>
                {selectedCard && (
                  <button
                    type="button"
                    onClick={() => setSelectedCard('')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-bg-elevated text-text-secondary hover:text-text-primary"
                  >
                    Limpar filtro ({selectedCard})
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {summary.cards.map((card, idx) => {
                  const key = `${card.issuer}-${card.cardLast4 ?? 'na'}-${card.cardHolder ?? idx}`;
                  const isActive = !!card.cardLast4 && selectedCard === card.cardLast4;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={!card.cardLast4}
                      onClick={() =>
                        card.cardLast4 && setSelectedCard(isActive ? '' : card.cardLast4)
                      }
                      className={`text-left p-3.5 rounded-xl border transition-all ${
                        isActive
                          ? 'border-primary bg-primary-light/40'
                          : 'border-border-subtle bg-bg-input/40 hover:border-primary/40'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs text-text-muted mb-1">
                        <span className="font-semibold text-text-secondary">{card.issuer}</span>
                        <span className="font-mono tabular-nums">
                          {card.cardLast4 ? `•••• ${card.cardLast4}` : 'Principal'}
                        </span>
                      </div>
                      <p className="text-base font-bold text-text-primary tabular-nums">
                        <MoneyDisplay value={card.totalSpend} />
                      </p>
                      <p className="text-xs text-text-muted truncate mt-0.5">
                        {card.cardHolder || `${card.count} lançamento(s)`}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Expenses Table */}
          <section
            aria-label="Lançamentos das faturas"
            className="bg-bg-card rounded-2xl border border-border-default shadow-sm overflow-hidden"
          >
            <div className="p-5 border-b border-border-default flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <h2 className="text-base font-bold text-text-primary uppercase tracking-wider">
                Lançamentos ({filteredExpenses.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex items-center gap-2 bg-bg-input border border-border-default rounded-xl px-3">
                  <Search className="w-4 h-4 text-text-muted" aria-hidden="true" />
                  <input
                    type="text"
                    placeholder="Buscar estabelecimento..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    aria-label="Buscar lançamento na fatura"
                    className="py-1.5 text-sm bg-transparent text-text-primary outline-none placeholder:text-text-placeholder"
                  />
                </div>
                <select
                  aria-label="Filtrar por categoria do cartão"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-border-default bg-bg-input text-sm text-text-primary outline-none"
                >
                  <option value="">Todas as categorias</option>
                  {uniqueCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-auto max-h-[60vh]">
              <table className="w-full border-collapse text-sm min-w-[780px]">
                <thead className="sticky top-0 z-10 bg-bg-elevated border-b border-border-default">
                  <tr className="text-xs uppercase tracking-wider text-text-secondary">
                    <th className="py-3 px-4 text-left font-semibold">Data</th>
                    <th className="py-3 px-4 text-left font-semibold">Emissor / Cartão</th>
                    <th className="py-3 px-4 text-left font-semibold">Descrição</th>
                    <th className="py-3 px-4 text-left font-semibold">Categoria</th>
                    <th className="py-3 px-4 text-center font-semibold">Parcela</th>
                    <th className="py-3 px-4 text-right font-semibold">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {filteredExpenses.length > 0 ? (
                    filteredExpenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-bg-elevated/30 transition-colors">
                        <td className="py-2.5 px-4 tabular-nums text-text-secondary font-medium whitespace-nowrap">
                          {formatDatePtBR(exp.purchaseDate)}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span className="font-semibold text-text-primary">{exp.issuer}</span>
                          {exp.cardLast4 && (
                            <span className="ml-1.5 text-xs text-text-muted font-mono tabular-nums">
                              •••• {exp.cardLast4}
                            </span>
                          )}
                        </td>
                        <td
                          className="py-2.5 px-4 text-text-primary max-w-xs truncate"
                          title={exp.description}
                        >
                          {exp.description}
                        </td>
                        <td className="py-2.5 px-4">
                          <CategoryBadge categoria={exp.category} />
                        </td>
                        <td className="py-2.5 px-4 text-center tabular-nums text-xs">
                          {exp.installmentTotal && exp.installmentTotal > 1 ? (
                            <span className="px-2 py-0.5 rounded-full bg-primary-light text-primary font-semibold">
                              {exp.installmentCurrent ? `${exp.installmentCurrent}/` : ''}
                              {exp.installmentTotal}x
                            </span>
                          ) : (
                            <span className="text-text-disabled">—</span>
                          )}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            exp.amount < 0 ? 'text-positive' : 'text-negative'
                          }`}
                        >
                          <MoneyDisplay value={exp.amount < 0 ? -exp.amount : -exp.amount} />
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-text-muted italic">
                        Nenhum lançamento encontrado com os filtros aplicados.
                      </td>
                    </tr>
                  )}
                </tbody>
                {filteredExpenses.length > 0 && (
                  <tfoot>
                    <tr className="bg-bg-elevated/70 border-t-2 border-border-default font-bold">
                      <td colSpan={5} className="py-3 px-4 text-right text-xs uppercase tracking-wider text-text-secondary">
                        Total Filtrado ({filteredExpenses.length} itens):
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-negative">
                        <MoneyDisplay value={filteredExpensesTotal} />
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </section>

          {/* Imported Statements Table */}
          <section
            aria-label="Faturas importadas"
            className="bg-bg-card rounded-2xl border border-border-default shadow-sm overflow-hidden"
          >
            <div className="p-5 border-b border-border-default flex items-center justify-between">
              <h2 className="text-base font-bold text-text-primary uppercase tracking-wider">
                Faturas Importadas ({statements.length})
              </h2>
            </div>
            <div className="overflow-auto max-h-[60vh]">
              <table className="w-full border-collapse text-sm min-w-[700px]">
                <thead className="sticky top-0 z-10 bg-bg-elevated border-b border-border-default">
                  <tr className="text-xs uppercase tracking-wider text-text-secondary">
                    <th className="py-3 px-4 text-left font-semibold">Vencimento</th>
                    <th className="py-3 px-4 text-left font-semibold">Emissor</th>
                    <th className="py-3 px-4 text-left font-semibold">Cartão</th>
                    <th className="py-3 px-4 text-right font-semibold">Itens</th>
                    <th className="py-3 px-4 text-right font-semibold">Limite</th>
                    <th className="py-3 px-4 text-right font-semibold">Total</th>
                    <th className="py-3 px-4 text-right font-semibold">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {statements.map((stmt) => (
                    <tr key={stmt.id} className="hover:bg-bg-elevated/30 transition-colors">
                      <td className="py-3 px-4 tabular-nums text-text-secondary font-medium">
                        {formatDatePtBR(stmt.dueDate)}
                      </td>
                      <td className="py-3 px-4 font-semibold text-text-primary">
                        <span className="inline-flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: getIssuerColor(stmt.issuer, isDark) }}
                          />
                          {stmt.issuer}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-text-secondary text-xs font-mono tabular-nums">
                        {stmt.cardName ?? stmt.issuer}
                        {stmt.cardLast4 ? ` •••• ${stmt.cardLast4}` : ''}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-text-secondary">
                        {stmt.expenseCount}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-text-secondary">
                        {stmt.creditLimit ? <MoneyDisplay value={stmt.creditLimit} /> : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums text-negative">
                        <MoneyDisplay value={stmt.totalAmount} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setStatementToDelete(stmt)}
                          aria-label={`Excluir fatura ${stmt.issuer} de ${stmt.dueDate}`}
                          className="p-1.5 rounded-lg text-text-muted hover:text-error hover:bg-bg-elevated transition-colors"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <ImportStatementsModal isOpen={isImportOpen} onClose={() => setIsImportOpen(false)} />

      <Dialog
        isOpen={!!statementToDelete}
        onClose={() => setStatementToDelete(null)}
        title="Excluir Fatura"
        description="Todos os lançamentos vinculados a esta fatura também serão removidos."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setStatementToDelete(null)}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-bg-card border border-border-default text-text-secondary hover:bg-bg-elevated"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={deleteMutation.isPending}
              onClick={handleConfirmDelete}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-error hover:bg-error-hover text-text-inverse"
            >
              Excluir
            </button>
          </>
        }
      >
        <p className="text-sm text-text-secondary">
          Excluir fatura <strong>{statementToDelete?.issuer}</strong> com vencimento em{' '}
          <strong>{formatDatePtBR(statementToDelete?.dueDate)}</strong>?
        </p>
      </Dialog>
    </div>
  );
};

export default CreditCardsPage;
