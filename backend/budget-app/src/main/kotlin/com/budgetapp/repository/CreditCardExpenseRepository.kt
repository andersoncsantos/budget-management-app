package com.budgetapp.repository

import com.budgetapp.entity.CreditCardExpense
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.query.Param
import org.springframework.stereotype.Repository
import java.util.UUID

@Repository
interface CreditCardExpenseRepository : JpaRepository<CreditCardExpense, UUID> {
	@Query(
		"SELECT e FROM CreditCardExpense e WHERE e.userId = :userId " +
			"AND (:year IS NULL OR e.statementYear = :year) " +
			"AND (:month IS NULL OR e.statementMonth = :month) " +
			"AND (:issuer IS NULL OR LOWER(e.issuer) = :issuer) " +
			"AND (:cardLast4 IS NULL OR e.cardLast4 = :cardLast4) " +
			"AND (:category IS NULL OR LOWER(e.category) = :category) " +
			"AND (:includePayments = true OR e.isPayment = false) " +
			"ORDER BY e.purchaseDate DESC, e.issuer ASC"
	)
	fun findByFilters(
		@Param("userId") userId: UUID,
		@Param("year") year: Int?,
		@Param("month") month: Int?,
		@Param("issuer") issuer: String?,
		@Param("cardLast4") cardLast4: String?,
		@Param("category") category: String?,
		@Param("includePayments") includePayments: Boolean
	): List<CreditCardExpense>
}
