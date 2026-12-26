package com.budgetapp.repository

import com.budgetapp.entity.CreditCardStatement
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.query.Param
import org.springframework.stereotype.Repository
import java.math.BigDecimal
import java.time.LocalDate
import java.util.UUID

@Repository
interface CreditCardStatementRepository : JpaRepository<CreditCardStatement, UUID> {
	fun findByUserIdOrderByDueDateDesc(userId: UUID): List<CreditCardStatement>

	fun existsByUserIdAndIssuerAndDueDateAndTotalAmount(
		userId: UUID,
		issuer: String,
		dueDate: LocalDate,
		totalAmount: BigDecimal
	): Boolean

	@Query(
		"SELECT s FROM CreditCardStatement s WHERE s.userId = :userId " +
			"AND (:year IS NULL OR s.statementYear = :year) " +
			"AND (:issuer IS NULL OR LOWER(s.issuer) = :issuer) " +
			"ORDER BY s.dueDate DESC, s.issuer ASC"
	)
	fun findByFilters(
		@Param("userId") userId: UUID,
		@Param("year") year: Int?,
		@Param("issuer") issuer: String?
	): List<CreditCardStatement>
}
