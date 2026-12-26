package com.budgetapp.entity

import jakarta.persistence.*
import java.math.BigDecimal
import java.time.LocalDate
import java.time.LocalDateTime
import java.util.UUID

@Entity
@Table(
	name = "credit_card_statements",
	indexes = [
		Index(name = "idx_cc_stmt_user_year", columnList = "user_id, statement_year"),
		Index(name = "idx_cc_stmt_user_issuer_due", columnList = "user_id, issuer, due_date")
	]
)
class CreditCardStatement(
	@Id
	@GeneratedValue(strategy = GenerationType.UUID)
	val id: UUID? = null,

	@Column(name = "user_id", nullable = false)
	val userId: UUID,

	@Column(nullable = false, length = 60)
	val issuer: String,

	@Column(name = "card_last4", length = 4)
	val cardLast4: String? = null,

	@Column(name = "card_name", length = 100)
	val cardName: String? = null,

	@Column(name = "statement_month", nullable = false)
	val statementMonth: Int,

	@Column(name = "statement_year", nullable = false)
	val statementYear: Int,

	@Column(name = "due_date", nullable = false)
	val dueDate: LocalDate,

	@Column(name = "closing_date")
	val closingDate: LocalDate? = null,

	@Column(name = "total_amount", precision = 19, scale = 2, nullable = false)
	val totalAmount: BigDecimal,

	@Column(name = "minimum_payment", precision = 19, scale = 2)
	val minimumPayment: BigDecimal? = null,

	@Column(name = "credit_limit", precision = 19, scale = 2)
	val creditLimit: BigDecimal? = null,

	@Column(name = "available_limit", precision = 19, scale = 2)
	val availableLimit: BigDecimal? = null,

	@Column(name = "previous_balance", precision = 19, scale = 2)
	val previousBalance: BigDecimal? = null,

	@Column(name = "payment_received", precision = 19, scale = 2)
	val paymentReceived: BigDecimal? = null,

	@Column(name = "file_name", length = 255)
	val fileName: String? = null,

	@Column(name = "imported_at", nullable = false)
	val importedAt: LocalDateTime = LocalDateTime.now(),

	@OneToMany(mappedBy = "statement", cascade = [CascadeType.ALL], orphanRemoval = true)
	val expenses: MutableList<CreditCardExpense> = mutableListOf()
)
