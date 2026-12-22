package com.budgetapp.service

import com.budgetapp.dto.CategoryBreakdown
import com.budgetapp.dto.FinancialSummary
import com.budgetapp.entity.TransactionType
import com.budgetapp.repository.TransactionRepository
import org.springframework.stereotype.Service
import java.math.BigDecimal
import java.math.RoundingMode
import java.util.UUID

@Service
class ReportService(
	private val transactionRepository: TransactionRepository
) {
	fun getFinancialSummary(userId: UUID): FinancialSummary {
		val transactions = transactionRepository.findByUserId(userId)

		val netByCategory = transactions
			.groupBy { it.category }
			.mapValues { (_, txns) ->
				txns.fold(BigDecimal.ZERO) { acc, tx ->
					val signed = if (tx.type == TransactionType.INCOME) {
						tx.amount.abs()
					} else {
						tx.amount.abs().negate()
					}
					acc.add(signed)
				}
			}

		val totalIncome = netByCategory.values
			.filter { it > BigDecimal.ZERO }
			.fold(BigDecimal.ZERO, BigDecimal::add)

		val expensesByCategory = netByCategory
			.filterValues { it < BigDecimal.ZERO }
			.mapValues { (_, net) -> net.negate() }

		val totalExpenses = expensesByCategory.values
			.fold(BigDecimal.ZERO, BigDecimal::add)

		val netSavings = totalIncome.subtract(totalExpenses)

		val categoryBreakdown = calculateCategoryBreakdown(expensesByCategory, totalExpenses)

		return FinancialSummary(
			totalIncome = totalIncome,
			totalExpenses = totalExpenses,
			netSavings = netSavings,
			categoryBreakdown = categoryBreakdown
		)
	}

	private fun calculateCategoryBreakdown(
		expensesByCategory: Map<String, BigDecimal>,
		totalExpenses: BigDecimal
	): List<CategoryBreakdown> {
		return expensesByCategory.map { (category, amount) ->
			val percentage = if (totalExpenses > BigDecimal.ZERO) {
				amount.divide(totalExpenses, 4, RoundingMode.HALF_UP)
					.multiply(BigDecimal(100))
			} else {
				BigDecimal.ZERO
			}

			CategoryBreakdown(
				category = category,
				totalAmount = amount,
				percentage = percentage
			)
		}.sortedByDescending { it.totalAmount }
	}
}