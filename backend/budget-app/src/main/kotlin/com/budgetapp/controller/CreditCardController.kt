package com.budgetapp.controller

import com.budgetapp.dto.*
import com.budgetapp.exception.BadRequestException
import com.budgetapp.service.CreditCardService
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*
import org.springframework.web.multipart.MultipartFile
import java.util.UUID

@RestController
@RequestMapping("/api/credit-cards")
class CreditCardController(
	private val creditCardService: CreditCardService
) {
	@PostMapping("/statements/import", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
	fun importStatements(
		@RequestParam userId: UUID,
		@RequestParam("files") files: List<MultipartFile>
	): ResponseEntity<CreditCardImportResponse> {
		if (files.isEmpty()) {
			throw BadRequestException("At least one PDF file is required")
		}
		return ResponseEntity.ok(creditCardService.importStatements(userId, files))
	}

	@GetMapping("/statements")
	fun getStatements(
		@RequestParam userId: UUID,
		@RequestParam(required = false) year: Int?,
		@RequestParam(required = false) issuer: String?
	): ResponseEntity<List<CreditCardStatementResponse>> {
		return ResponseEntity.ok(creditCardService.getStatements(userId, year, issuer))
	}

	@DeleteMapping("/statements/{id}")
	fun deleteStatement(@PathVariable id: UUID): ResponseEntity<Void> {
		creditCardService.deleteStatement(id)
		return ResponseEntity.noContent().build()
	}

	@GetMapping("/expenses")
	fun getExpenses(
		@RequestParam userId: UUID,
		@RequestParam(required = false) year: Int?,
		@RequestParam(required = false) month: Int?,
		@RequestParam(required = false) issuer: String?,
		@RequestParam(required = false) cardLast4: String?,
		@RequestParam(required = false) category: String?,
		@RequestParam(required = false, defaultValue = "false") includePayments: Boolean
	): ResponseEntity<List<CreditCardExpenseResponse>> {
		return ResponseEntity.ok(
			creditCardService.getExpenses(userId, year, month, issuer, cardLast4, category, includePayments)
		)
	}

	@GetMapping("/summary")
	fun getSummary(
		@RequestParam userId: UUID,
		@RequestParam(required = false) year: Int?,
		@RequestParam(required = false) issuer: String?
	): ResponseEntity<CreditCardSummaryResponse> {
		return ResponseEntity.ok(creditCardService.getSummary(userId, year, issuer))
	}
}
