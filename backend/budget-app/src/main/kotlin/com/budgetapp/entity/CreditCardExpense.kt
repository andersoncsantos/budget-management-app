package com.budgetapp.entity

import jakarta.persistence.*
import java.math.BigDecimal
import java.time.LocalDate
import java.util.UUID

@Entity
@Table(
	name = "credit_card_expenses",
	indexes = [
		Index(name = "idx_cc_exp_user_year", columnList = "user_id, statement_year"),
		Index(name = "idx_cc_exp_stmt", columnList = "statement_id"),
		Index(name = "idx_cc_exp_issuer", columnList = "user_id, issuer")
	]
)
class CreditCardExpense(
	@Id
	@GeneratedValue(strategy = GenerationType.UUID)
	val id: UUID? = null,

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "statement_id", nullable = false)
	val statement: CreditCardStatement,

	@Column(name = "user_id", nullable = false)
	val userId: UUID,

	@Column(nullable = false, length = 60)
	val issuer: String,

	@Column(name = "card_last4", length = 4)
	val cardLast4: String? = null,

	@Column(name = "card_holder", length = 120)
	val cardHolder: String? = null,

	@Column(name = "purchase_date", nullable = false)
	val purchaseDate: LocalDate,

	@Column(name = "statement_month", nullable = false)
	val statementMonth: Int,

	@Column(name = "statement_year", nullable = false)
	val statementYear: Int,

	@Column(nullable = false, length = 255)
	val description: String,

	@Column(nullable = false, length = 100)
	val category: String,

	@Column(precision = 19, scale = 2, nullable = false)
	val amount: BigDecimal,

	@Column(name = "installment_current")
	val installmentCurrent: Int? = null,

	@Column(name = "installment_total")
	val installmentTotal: Int? = null,

	@Column(name = "is_payment", nullable = false)
	val isPayment: Boolean = false
)
