package com.budgetapp.dto

import java.math.BigDecimal
import java.time.LocalDate
import java.time.LocalDateTime
import java.util.UUID

data class CreditCardStatementResponse(
	val id: UUID?,
	val userId: UUID,
	val issuer: String,
	val cardLast4: String?,
	val cardName: String?,
	val statementMonth: Int,
	val statementYear: Int,
	val dueDate: LocalDate,
	val closingDate: LocalDate?,
	val totalAmount: BigDecimal,
	val minimumPayment: BigDecimal?,
	val creditLimit: BigDecimal?,
	val availableLimit: BigDecimal?,
	val previousBalance: BigDecimal?,
	val paymentReceived: BigDecimal?,
	val fileName: String?,
	val expenseCount: Int,
	val importedAt: LocalDateTime
)

data class CreditCardExpenseResponse(
	val id: UUID?,
	val statementId: UUID?,
	val userId: UUID,
	val issuer: String,
	val cardLast4: String?,
	val cardHolder: String?,
	val purchaseDate: LocalDate,
	val statementMonth: Int,
	val statementYear: Int,
	val description: String,
	val category: String,
	val amount: BigDecimal,
	val installmentCurrent: Int?,
	val installmentTotal: Int?,
	val isPayment: Boolean
)

data class CreditCardImportFileResult(
	val fileName: String,
	val status: String, // "IMPORTED" | "SKIPPED" | "ERROR"
	val issuer: String? = null,
	val dueDate: LocalDate? = null,
	val totalAmount: BigDecimal? = null,
	val expenseCount: Int = 0,
	val message: String? = null
)

data class CreditCardImportResponse(
	val totalFiles: Int,
	val importedStatements: Int,
	val skippedStatements: Int,
	val failedFiles: Int,
	val importedExpenses: Int,
	val results: List<CreditCardImportFileResult>
)

data class IssuerSummaryItem(
	val issuer: String,
	val totalSpend: BigDecimal,
	val statementCount: Int,
	val expenseCount: Int,
	val creditLimit: BigDecimal,
	val availableLimit: BigDecimal,
	val latestDueDate: LocalDate?,
	val sharePercent: BigDecimal
)

data class MonthlyIssuerSpendItem(
	val month: Int,
	val monthLabel: String,
	val totalSpend: BigDecimal,
	val byIssuer: Map<String, BigDecimal>
)

data class CreditCardCategorySummaryItem(
	val category: String,
	val totalSpend: BigDecimal,
	val count: Int,
	val sharePercent: BigDecimal
)

data class CardSpendSummaryItem(
	val issuer: String,
	val cardLast4: String?,
	val cardHolder: String?,
	val totalSpend: BigDecimal,
	val count: Int
)

data class CreditCardSummaryResponse(
	val totalSpend: BigDecimal,
	val statementCount: Int,
	val expenseCount: Int,
	val averageMonthlySpend: BigDecimal,
	val totalInstallments: BigDecimal,
	val installmentCount: Int,
	val totalCreditLimit: BigDecimal,
	val totalAvailableLimit: BigDecimal,
	val availableYears: List<Int>,
	val issuers: List<IssuerSummaryItem>,
	val monthlyTrend: List<MonthlyIssuerSpendItem>,
	val categories: List<CreditCardCategorySummaryItem>,
	val cards: List<CardSpendSummaryItem>
)
