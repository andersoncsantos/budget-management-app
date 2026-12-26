package com.budgetapp.service

import com.budgetapp.dto.*
import com.budgetapp.entity.CreditCardExpense
import com.budgetapp.entity.CreditCardStatement
import com.budgetapp.exception.ResourceNotFoundException
import com.budgetapp.repository.CreditCardExpenseRepository
import com.budgetapp.repository.CreditCardStatementRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.multipart.MultipartFile
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.util.UUID

@Service
class CreditCardService(
	private val statementRepository: CreditCardStatementRepository,
	private val expenseRepository: CreditCardExpenseRepository,
	private val pdfParser: CreditCardPdfParser
) {
	private val monthLabels = listOf("Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez")

	@Transactional
	fun importStatements(userId: UUID, files: List<MultipartFile>): CreditCardImportResponse {
		val results = mutableListOf<CreditCardImportFileResult>()
		var importedStatements = 0
		var skippedStatements = 0
		var failedFiles = 0
		var importedExpenses = 0

		for (file in files) {
			val fileName = file.originalFilename ?: "statement.pdf"
			try {
				if (file.isEmpty) {
					failedFiles++
					results.add(
						CreditCardImportFileResult(
							fileName = fileName,
							status = "ERROR",
							message = "Empty file"
						)
					)
					continue
				}

				val parsed = pdfParser.parse(file.bytes, fileName)

				val alreadyExists = statementRepository.existsByUserIdAndIssuerAndDueDateAndTotalAmount(
					userId = userId,
					issuer = parsed.issuer,
					dueDate = parsed.dueDate,
					totalAmount = parsed.totalAmount
				)
				if (alreadyExists) {
					skippedStatements++
					results.add(
						CreditCardImportFileResult(
							fileName = fileName,
							status = "SKIPPED",
							issuer = parsed.issuer,
							dueDate = parsed.dueDate,
							totalAmount = parsed.totalAmount,
							message = "Statement already imported"
						)
					)
					continue
				}

				val statement = CreditCardStatement(
					userId = userId,
					issuer = parsed.issuer,
					cardLast4 = parsed.cardLast4,
					cardName = parsed.cardName,
					statementMonth = parsed.dueDate.monthValue,
					statementYear = parsed.dueDate.year,
					dueDate = parsed.dueDate,
					closingDate = parsed.closingDate,
					totalAmount = parsed.totalAmount,
					minimumPayment = parsed.minimumPayment,
					creditLimit = parsed.creditLimit,
					availableLimit = parsed.availableLimit,
					previousBalance = parsed.previousBalance,
					paymentReceived = parsed.paymentReceived,
					fileName = fileName.take(255)
				)

				parsed.expenses.forEach { item ->
					statement.expenses.add(
						CreditCardExpense(
							statement = statement,
							userId = userId,
							issuer = parsed.issuer,
							cardLast4 = item.cardLast4,
							cardHolder = item.cardHolder,
							purchaseDate = item.purchaseDate,
							statementMonth = parsed.dueDate.monthValue,
							statementYear = parsed.dueDate.year,
							description = item.description,
							category = item.category,
							amount = item.amount,
							installmentCurrent = item.installmentCurrent,
							installmentTotal = item.installmentTotal,
							isPayment = item.isPayment
						)
					)
				}

				val saved = statementRepository.save(statement)
				val nonPaymentCount = parsed.expenses.count { !it.isPayment }
				importedStatements++
				importedExpenses += nonPaymentCount
				results.add(
					CreditCardImportFileResult(
						fileName = fileName,
						status = "IMPORTED",
						issuer = saved.issuer,
						dueDate = saved.dueDate,
						totalAmount = saved.totalAmount,
						expenseCount = nonPaymentCount
					)
				)
			} catch (ex: Exception) {
				failedFiles++
				results.add(
					CreditCardImportFileResult(
						fileName = fileName,
						status = "ERROR",
						message = ex.message ?: "Failed to parse PDF"
					)
				)
			}
		}

		return CreditCardImportResponse(
			totalFiles = files.size,
			importedStatements = importedStatements,
			skippedStatements = skippedStatements,
			failedFiles = failedFiles,
			importedExpenses = importedExpenses,
			results = results
		)
	}

	@Transactional(readOnly = true)
	fun getStatements(userId: UUID, year: Int?, issuer: String?): List<CreditCardStatementResponse> {
		return statementRepository.findByFilters(userId, year, issuer.takeIf { !it.isNullOrBlank() }?.trim()?.lowercase())
			.map { it.toResponse() }
	}

	@Transactional
	fun deleteStatement(id: UUID) {
		if (!statementRepository.existsById(id)) {
			throw ResourceNotFoundException("Credit card statement not found")
		}
		statementRepository.deleteById(id)
	}

	@Transactional(readOnly = true)
	fun getExpenses(
		userId: UUID,
		year: Int?,
		month: Int?,
		issuer: String?,
		cardLast4: String?,
		category: String?,
		includePayments: Boolean
	): List<CreditCardExpenseResponse> {
		return expenseRepository.findByFilters(
			userId = userId,
			year = year,
			month = month,
			issuer = issuer.takeIf { !it.isNullOrBlank() }?.trim()?.lowercase(),
			cardLast4 = cardLast4.takeIf { !it.isNullOrBlank() }?.trim(),
			category = category.takeIf { !it.isNullOrBlank() }?.trim()?.lowercase(),
			includePayments = includePayments
		).map { it.toResponse() }
	}

	@Transactional(readOnly = true)
	fun getSummary(userId: UUID, year: Int?, issuer: String?): CreditCardSummaryResponse {
		val allUserStatements = statementRepository.findByUserIdOrderByDueDateDesc(userId)
		val availableYears = (allUserStatements.map { it.statementYear } + LocalDate.now().year)
			.distinct()
			.sortedDescending()

		val normalizedIssuer = issuer.takeIf { !it.isNullOrBlank() }?.trim()?.lowercase()
		val filteredStatements = allUserStatements.filter { s ->
			(year == null || s.statementYear == year) &&
				(normalizedIssuer == null || s.issuer.equals(normalizedIssuer, ignoreCase = true))
		}
		val filteredExpenses = expenseRepository.findByFilters(
			userId = userId,
			year = year,
			month = null,
			issuer = normalizedIssuer,
			cardLast4 = null,
			category = null,
			includePayments = false
		)

		val totalSpend = filteredStatements.fold(BigDecimal.ZERO) { acc, s -> acc.add(s.totalAmount) }
		val activeMonthsCount = filteredStatements
			.map { "${it.statementYear}-${it.statementMonth}" }
			.distinct()
			.size
			.coerceAtLeast(1)
		val averageMonthlySpend = if (filteredStatements.isEmpty()) {
			BigDecimal.ZERO
		} else {
			totalSpend.divide(BigDecimal.valueOf(activeMonthsCount.toLong()), 2, RoundingMode.HALF_UP)
		}

		val installmentExpenses = filteredExpenses.filter { (it.installmentTotal ?: 0) > 1 }
		val totalInstallments = installmentExpenses.fold(BigDecimal.ZERO) { acc, e -> acc.add(e.amount) }

		// Latest statement per issuer gives current limit snapshot without double-counting months
		val latestByIssuerAll = filteredStatements
			.groupBy { it.issuer }
			.mapValues { (_, list) -> list.maxByOrNull { it.dueDate } }

		val totalCreditLimit = latestByIssuerAll.values
			.mapNotNull { it?.creditLimit }
			.fold(BigDecimal.ZERO, BigDecimal::add)
		val totalAvailableLimit = latestByIssuerAll.values
			.mapNotNull { it?.availableLimit }
			.fold(BigDecimal.ZERO, BigDecimal::add)

		val issuers = filteredStatements
			.groupBy { it.issuer }
			.map { (issuerName, list) ->
				val spend = list.fold(BigDecimal.ZERO) { acc, s -> acc.add(s.totalAmount) }
				val latest = list.maxByOrNull { it.dueDate }
				val share = percentOf(spend, totalSpend)
				IssuerSummaryItem(
					issuer = issuerName,
					totalSpend = spend,
					statementCount = list.size,
					expenseCount = filteredExpenses.count { it.issuer.equals(issuerName, ignoreCase = true) },
					creditLimit = latest?.creditLimit ?: BigDecimal.ZERO,
					availableLimit = latest?.availableLimit ?: BigDecimal.ZERO,
					latestDueDate = latest?.dueDate,
					sharePercent = share
				)
			}
			.sortedByDescending { it.totalSpend }

		val monthlyTrend = (1..12).map { m ->
			val monthStatements = filteredStatements.filter { it.statementMonth == m }
			val byIssuerMap = monthStatements
				.groupBy { it.issuer }
				.mapValues { (_, list) -> list.fold(BigDecimal.ZERO) { acc, s -> acc.add(s.totalAmount) } }
			val monthTotal = byIssuerMap.values.fold(BigDecimal.ZERO, BigDecimal::add)
			MonthlyIssuerSpendItem(
				month = m,
				monthLabel = monthLabels[m - 1],
				totalSpend = monthTotal,
				byIssuer = byIssuerMap
			)
		}

		val expensePositiveTotal = filteredExpenses
			.groupBy { it.category }
			.mapValues { (_, list) -> list.fold(BigDecimal.ZERO) { acc, e -> acc.add(e.amount) } }
			.filterValues { it > BigDecimal.ZERO }
		val catGrandTotal = expensePositiveTotal.values.fold(BigDecimal.ZERO, BigDecimal::add)

		val categories = expensePositiveTotal
			.map { (catName, spend) ->
				CreditCardCategorySummaryItem(
					category = catName,
					totalSpend = spend,
					count = filteredExpenses.count { it.category == catName },
					sharePercent = percentOf(spend, catGrandTotal)
				)
			}
			.sortedByDescending { it.totalSpend }

		val normalizeLast4: (String?) -> String? = { raw ->
			raw?.trim()?.removePrefix("*")?.let {
				if (it.length == 3 && it.all(Char::isDigit)) "0$it" else it
			}
		}

		val expenseCards = filteredExpenses
			.groupBy { exp -> exp.issuer to normalizeLast4(exp.cardLast4) }
			.mapValues { (key, list) ->
				val holder = list.mapNotNull { it.cardHolder?.trim() }
					.filter { h ->
						val hc = h.replace(" ", "").uppercase()
						h.isNotBlank() &&
							!hc.contains("LANÇAMENTOS") &&
							!hc.contains("LANCAMENTOS") &&
							!hc.contains("SAOPAULO") &&
							!hc.contains("HEALTH")
					}
					.groupingBy { it }
					.eachCount()
					.maxByOrNull { it.value }
					?.key
				CardSpendSummaryItem(
					issuer = key.first,
					cardLast4 = key.second,
					cardHolder = holder,
					totalSpend = list.fold(BigDecimal.ZERO) { acc, e -> acc.add(e.amount) },
					count = list.size
				)
			}
			.toMutableMap()

		val statementIdsWithExpenses = filteredExpenses.map { it.statement.id }.toSet()
		filteredStatements
			.filter { it.id !in statementIdsWithExpenses }
			.groupBy { stmt -> stmt.issuer to normalizeLast4(stmt.cardLast4) }
			.forEach { (key, stmts) ->
				val fallbackSpend = stmts.fold(BigDecimal.ZERO) { acc, s -> acc.add(s.totalAmount) }
				val existing = expenseCards[key]
				if (existing == null) {
					expenseCards[key] = CardSpendSummaryItem(
						issuer = key.first,
						cardLast4 = key.second,
						cardHolder = stmts.firstNotNullOfOrNull { it.cardName },
						totalSpend = fallbackSpend,
						count = 0
					)
				} else {
					expenseCards[key] = existing.copy(totalSpend = existing.totalSpend.add(fallbackSpend))
				}
			}

		val cards = expenseCards.values
			.sortedByDescending { it.totalSpend }

		return CreditCardSummaryResponse(
			totalSpend = totalSpend,
			statementCount = filteredStatements.size,
			expenseCount = filteredExpenses.size,
			averageMonthlySpend = averageMonthlySpend,
			totalInstallments = totalInstallments,
			installmentCount = installmentExpenses.size,
			totalCreditLimit = totalCreditLimit,
			totalAvailableLimit = totalAvailableLimit,
			availableYears = availableYears,
			issuers = issuers,
			monthlyTrend = monthlyTrend,
			categories = categories,
			cards = cards
		)
	}

	private fun percentOf(part: BigDecimal, total: BigDecimal): BigDecimal {
		if (total <= BigDecimal.ZERO) return BigDecimal.ZERO
		return part.divide(total, 4, RoundingMode.HALF_UP)
			.multiply(BigDecimal(100))
			.setScale(2, RoundingMode.HALF_UP)
	}

	private fun CreditCardStatement.toResponse() = CreditCardStatementResponse(
		id = id,
		userId = userId,
		issuer = issuer,
		cardLast4 = cardLast4,
		cardName = cardName,
		statementMonth = statementMonth,
		statementYear = statementYear,
		dueDate = dueDate,
		closingDate = closingDate,
		totalAmount = totalAmount,
		minimumPayment = minimumPayment,
		creditLimit = creditLimit,
		availableLimit = availableLimit,
		previousBalance = previousBalance,
		paymentReceived = paymentReceived,
		fileName = fileName,
		expenseCount = expenses.count { !it.isPayment },
		importedAt = importedAt
	)

	private fun CreditCardExpense.toResponse() = CreditCardExpenseResponse(
		id = id,
		statementId = statement.id,
		userId = userId,
		issuer = issuer,
		cardLast4 = cardLast4,
		cardHolder = cardHolder,
		purchaseDate = purchaseDate,
		statementMonth = statementMonth,
		statementYear = statementYear,
		description = description,
		category = category,
		amount = amount,
		installmentCurrent = installmentCurrent,
		installmentTotal = installmentTotal,
		isPayment = isPayment
	)
}
