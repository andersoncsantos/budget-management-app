// Backend DTO types mapping

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  userId: string;
  email: string;
  token: string;
}

export interface BudgetRequest {
  userId: string;
  category: string;
  limitAmount: number;
  period: string;
}

export interface BudgetResponse {
  id: string | null;
  userId: string;
  category: string;
  limitAmount: number;
  period: string;
}

export type TransactionType = 'EXPENSE' | 'INCOME';

export interface CategoryRequest {
  name: string;
  userId: string;
}

export interface CategoryResponse {
  id: string;
  name: string;
  userId: string;
  createdAt: string;
}

export interface TransactionRequest {
  userId: string;
  amount: number;
  date: string; // ISO 8601 date string
  categoryId?: string;
  category: string;
  description: string | null;
  bank: string | null;
  type: TransactionType;
}

export interface TransactionResponse {
  id: string | null;
  userId: string;
  categoryId?: string | null;
  amount: number;
  date: string;
  category: string;
  description: string | null;
  bank: string | null;
  type: TransactionType;
}

/**
 * Batch import types
 */
export interface TransactionImportItem {
  amount: number;
  date: string;
  category: string;
  description: string | null;
  bank: string | null;
  type: TransactionType;
  lineNumber?: number;
}

export interface TransactionBatchRequest {
  userId: string;
  transactions: TransactionImportItem[];
}

export interface TransactionImportError {
  line: number | null;
  message: string;
}

export interface TransactionBatchResponse {
  totalRecords: number;
  importedRecords: number;
  failedRecords: number;
  errors: TransactionImportError[];
}

export interface CategoryBreakdown {
  category: string;
  totalAmount: number;
  percentage: number;
}

export interface FinancialSummary {
  totalIncome: number;
  totalExpenses: number;
  netSavings: number;
  categoryBreakdown: CategoryBreakdown[];
}

export interface MetadataResponse {
  realBalance: number;
  updatedDate: string | null;
}

export interface MetadataUpdateRequest {
  realBalance: number;
}

export interface ApiError {
  message: string;
  status: number;
}

// Credit card statements (faturas) & expenses types
export interface CreditCardStatementResponse {
  id: string;
  userId: string;
  issuer: string;
  cardLast4: string | null;
  cardName: string | null;
  statementMonth: number;
  statementYear: number;
  dueDate: string;
  closingDate: string | null;
  totalAmount: number;
  minimumPayment: number | null;
  creditLimit: number | null;
  availableLimit: number | null;
  previousBalance: number | null;
  paymentReceived: number | null;
  fileName: string | null;
  expenseCount: number;
  importedAt: string;
}

export interface CreditCardExpenseResponse {
  id: string;
  statementId: string;
  userId: string;
  issuer: string;
  cardLast4: string | null;
  cardHolder: string | null;
  purchaseDate: string;
  statementMonth: number;
  statementYear: number;
  description: string;
  category: string;
  amount: number;
  installmentCurrent: number | null;
  installmentTotal: number | null;
  isPayment: boolean;
}

export interface CreditCardImportFileResult {
  fileName: string;
  status: 'IMPORTED' | 'SKIPPED' | 'ERROR';
  issuer: string | null;
  dueDate: string | null;
  totalAmount: number | null;
  expenseCount: number;
  message: string | null;
}

export interface CreditCardImportResponse {
  totalFiles: number;
  importedStatements: number;
  skippedStatements: number;
  failedFiles: number;
  importedExpenses: number;
  results: CreditCardImportFileResult[];
}

export interface IssuerSummaryItem {
  issuer: string;
  totalSpend: number;
  statementCount: number;
  expenseCount: number;
  creditLimit: number;
  availableLimit: number;
  latestDueDate: string | null;
  sharePercent: number;
}

export interface MonthlyIssuerSpendItem {
  month: number;
  monthLabel: string;
  totalSpend: number;
  byIssuer: Record<string, number>;
}

export interface CreditCardCategorySummaryItem {
  category: string;
  totalSpend: number;
  count: number;
  sharePercent: number;
}

export interface CardSpendSummaryItem {
  issuer: string;
  cardLast4: string | null;
  cardHolder: string | null;
  totalSpend: number;
  count: number;
}

export interface CreditCardSummaryResponse {
  totalSpend: number;
  statementCount: number;
  expenseCount: number;
  averageMonthlySpend: number;
  totalInstallments: number;
  installmentCount: number;
  totalCreditLimit: number;
  totalAvailableLimit: number;
  availableYears: number[];
  issuers: IssuerSummaryItem[];
  monthlyTrend: MonthlyIssuerSpendItem[];
  categories: CreditCardCategorySummaryItem[];
  cards: CardSpendSummaryItem[];
}