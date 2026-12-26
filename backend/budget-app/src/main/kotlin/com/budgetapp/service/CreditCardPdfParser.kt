package com.budgetapp.service

import com.budgetapp.exception.BadRequestException
import org.apache.pdfbox.Loader
import org.apache.pdfbox.text.PDFTextStripper
import org.apache.pdfbox.text.TextPosition
import org.springframework.stereotype.Component
import java.io.ByteArrayOutputStream
import java.io.OutputStreamWriter
import java.math.BigDecimal
import java.time.LocalDate
import java.time.YearMonth

data class ParsedExpense(
	val cardLast4: String?,
	val cardHolder: String?,
	val purchaseDate: LocalDate,
	val description: String,
	val category: String,
	val amount: BigDecimal,
	val installmentCurrent: Int?,
	val installmentTotal: Int?,
	val isPayment: Boolean
)

data class ParsedStatement(
	val issuer: String,
	val cardLast4: String?,
	val cardName: String?,
	val dueDate: LocalDate,
	val closingDate: LocalDate?,
	val totalAmount: BigDecimal,
	val minimumPayment: BigDecimal?,
	val creditLimit: BigDecimal?,
	val availableLimit: BigDecimal?,
	val previousBalance: BigDecimal?,
	val paymentReceived: BigDecimal?,
	val expenses: List<ParsedExpense>
)

private data class PositionedChunk(
	val page: Int,
	val x: Float,
	val y: Float,
	val endX: Float,
	val text: String
)

private class PositionalPdfExtractor : PDFTextStripper() {
	val chunks = mutableListOf<PositionedChunk>()
	val pageWidths = mutableMapOf<Int, Float>()

	init {
		sortByPosition = false
	}

	override fun startPage(page: org.apache.pdfbox.pdmodel.PDPage) {
		super.startPage(page)
		pageWidths[currentPageNo] = page.mediaBox?.width ?: 595f
	}

	override fun writeString(text: String, textPositions: MutableList<TextPosition>) {
		if (text.isBlank() || textPositions.isEmpty()) return
		val first = textPositions.first()
		val last = textPositions.last()
		chunks.add(
			PositionedChunk(
				page = currentPageNo,
				x = first.xDirAdj,
				y = first.yDirAdj,
				endX = last.xDirAdj + last.widthDirAdj,
				text = text
			)
		)
	}

	fun allText(): String =
		chunks.groupBy { it.page }.toSortedMap().values.joinToString("\n") { pageChunks ->
			buildLines(pageChunks).joinToString("\n") { it.text }
		}

	fun pageLines(page: Int): List<LineWithX> =
		buildLines(chunks.filter { it.page == page })

	fun pageChunks(page: Int): List<PositionedChunk> =
		chunks.filter { it.page == page }

	fun findColumnSplitX(page: Int, pageWidth: Float): Float? {
		val items = chunks.filter { it.page == page }
		if (items.isEmpty()) return null
		val grouped = mutableListOf<MutableList<PositionedChunk>>()
		for (chunk in items.sortedBy { it.y }) {
			val lastGroup = grouped.lastOrNull()
			if (lastGroup != null && kotlin.math.abs(lastGroup.first().y - chunk.y) <= 2.6f) {
				lastGroup.add(chunk)
			} else {
				grouped.add(mutableListOf(chunk))
			}
		}
		val candidates = mutableListOf<Float>()
		val leftValorEndX = mutableListOf<Float>()
		for (group in grouped) {
			val ordered = group.sortedBy { it.x }
			var segStartX = ordered.first().x
			var segEndX = ordered.first().endX
			val segText = StringBuilder(ordered.first().text)
			fun flush() {
				val compact = segText.toString().replace(" ", "").uppercase()
				if ((compact == "DATA" || compact.startsWith("DATA")) &&
					!compact.any { it.isDigit() } &&
					segStartX > pageWidth * 0.42f &&
					segStartX < pageWidth * 0.72f
				) {
					candidates.add(segStartX - 6f)
				}
				if ((compact.contains("VALOREMR$") || compact.contains("PRODUTOS/SERVIÇOS")) &&
					segStartX < pageWidth * 0.58f &&
					segEndX < pageWidth * 0.61f
				) {
					leftValorEndX.add(segEndX)
				}
			}
			for (idx in 1 until ordered.size) {
				val c = ordered[idx]
				if (c.x - segEndX <= 5.0f) {
					segText.append(c.text)
					segEndX = maxOf(segEndX, c.endX)
				} else {
					flush()
					segStartX = c.x
					segEndX = c.endX
					segText.clear()
					segText.append(c.text)
				}
			}
			flush()
		}
		return candidates.minOrNull() ?: leftValorEndX.maxOrNull()?.let { it + 6f }
	}

	fun splitColumnLines(page: Int, splitX: Float): Pair<List<String>, List<String>> {
		val pChunks = chunks.filter { it.page == page }
		val left = buildLines(pChunks.filter { it.x < splitX }).map { it.text }
		val right = buildLines(pChunks.filter { it.x >= splitX }).map { it.text }
		return left to right
	}

	data class LineWithX(val y: Float, val minX: Float, val text: String)

	private fun buildLines(items: List<PositionedChunk>): List<LineWithX> {
		if (items.isEmpty()) return emptyList()
		val sortedByY = items.sortedBy { it.y }
		val grouped = mutableListOf<MutableList<PositionedChunk>>()
		for (chunk in sortedByY) {
			val lastGroup = grouped.lastOrNull()
			if (lastGroup != null && kotlin.math.abs(lastGroup.first().y - chunk.y) <= 2.6f) {
				lastGroup.add(chunk)
			} else {
				grouped.add(mutableListOf(chunk))
			}
		}
		return grouped.map { group ->
			val ordered = group.sortedBy { it.x }
			val sb = StringBuilder()
			var prevEndX: Float? = null
			for (c in ordered) {
				val trimmed = c.text.trim()
				if (trimmed.isEmpty()) continue
				if (prevEndX != null && c.x - prevEndX > 1.8f && !sb.endsWith(" ")) {
					sb.append(' ')
				}
				sb.append(trimmed)
				prevEndX = c.endX
			}
			LineWithX(
				y = ordered.first().y,
				minX = ordered.first().x,
				text = sb.toString().replace(Regex("\\s+"), " ").trim()
			)
		}.filter { it.text.isNotEmpty() }
	}
}

@Component
class CreditCardPdfParser {

	private val ptMonths = mapOf(
		"JAN" to 1, "FEV" to 2, "MAR" to 3, "ABR" to 4, "MAI" to 5, "JUN" to 6,
		"JUL" to 7, "AGO" to 8, "SET" to 9, "OUT" to 10, "NOV" to 11, "DEZ" to 12,
		"JANEIRO" to 1, "FEVEREIRO" to 2, "MARÇO" to 3, "MARCO" to 3, "ABRIL" to 4,
		"MAIO" to 5, "JUNHO" to 6, "JULHO" to 7, "AGOSTO" to 8, "SETEMBRO" to 9,
		"OUTUBRO" to 10, "NOVEMBRO" to 11, "DEZEMBRO" to 12
	)

	fun parse(pdfBytes: ByteArray, fileName: String? = null): ParsedStatement {
		val extractor = PositionalPdfExtractor()
		Loader.loadPDF(pdfBytes).use { doc ->
			OutputStreamWriter(ByteArrayOutputStream()).use { writer ->
				extractor.writeText(doc, writer)
			}
		}

		val rawText = extractor.allText()
		if (rawText.isBlank()) {
			throw BadRequestException("PDF contains no extractable text${fileName?.let { ": $it" } ?: ""}")
		}
		val normalized = rawText.replace(Regex("\\s+"), " ").uppercase()
		val compacted = rawText.replace(Regex("\\s+"), "").uppercase()

		return when {
			normalized.contains("NU PAGAMENTOS") || normalized.contains("FATURA") && normalized.contains("NUBANK") ->
				parseNubank(extractor, rawText)
			normalized.contains("PICPAY") && (normalized.contains("PICPAY CARD") || normalized.contains("MASTERCARD")) ->
				parsePicPay(extractor, rawText)
			normalized.contains("PORTOSEG") || normalized.contains("PORTOBANK") || normalized.contains("PORTO BANK") || normalized.contains("PORTO SEGURO") && normalized.contains("DEMONSTRATIVO DE DESPESAS") ->
				parsePortoSeguro(extractor, rawText)
			compacted.contains("ITAUUNIBANCO") || compacted.contains("ITAÚCARTÕES") || compacted.contains("ITAUCARTOES") || compacted.contains("BANCOITAÚ") || compacted.contains("LANÇAMENTOSNOCARTÃO") ->
				parseItau(extractor, rawText)
			else ->
				throw BadRequestException(
					"Unsupported or non-credit-card statement PDF (supported: Itaú, Nubank, PicPay, Porto Seguro)"
				)
		}
	}

	private fun parseNubank(extractor: PositionalPdfExtractor, rawText: String): ParsedStatement {
		val dueDate = findPtMonthDate(rawText, Regex("(?:FATURA|vencimento:)\\s*(\\d{2})\\s+([A-ZÇ]{3})\\s+(\\d{4})", RegexOption.IGNORE_CASE))
			?: throw BadRequestException("Could not determine due date from Nubank statement")

		val closingDate = findPtMonthDate(rawText, Regex("EMISSÃO E ENVIO\\s+(\\d{2})\\s+([A-ZÇ]{3})\\s+(\\d{4})", RegexOption.IGNORE_CASE))

		val totalAmount = findAmount(rawText, Regex("RESUMO DA FATURA ATUAL[\\s\\S]{0,400}?Total a pagar\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: findAmount(rawText, Regex("valor de\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: findAmount(rawText, Regex("Pagamento total da fatura\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: throw BadRequestException("Could not determine total amount from Nubank statement")

		val minimumPayment = findAmount(rawText, Regex("Pagamento mínimo para não ficar em atraso\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: findAmount(rawText, Regex("Pagamento mínimo de\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))

		val creditLimit = findAmount(rawText, Regex("Limite total do cartão de crédito:\\s*R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: findAmount(rawText, Regex("Limite total\\s+R\\$\\s*[\\d.,]+\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))

		val previousBalance = findAmount(rawText, Regex("Fatura anterior\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
		val paymentReceived = findAmount(rawText, Regex("Pagamento recebido\\s+[−\\-]?R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))

		val expenses = mutableListOf<ParsedExpense>()
		var inTransactions = false
		var inPayments = false
		var currentHolder: String? = null
		val txRegex = Regex("^(\\d{2})\\s+([A-ZÇ]{3})\\s+(?:[•·*\\u2022●▪◦]+\\s*(\\d{4})\\s+)?(.+?)\\s+([−\\-]?)\\s*R\\$\\s*([\\d.,]+)$")
		val holderRegex = Regex("^([A-Za-zÀ-ÿ\\s]+)\\s+R\\$\\s*[\\d.,]+$")
		val stopRegex = Regex("^(Em cumprimento|Como assegurado|O Nubank declara|\\d+ de \\d+$)", RegexOption.IGNORE_CASE)

		val allLines = extractor.pageWidths.keys.sorted().flatMap { extractor.pageLines(it) }
		for (lineObj in allLines) {
			val line = lineObj.text
			if (line.startsWith("TRANSAÇÕES", ignoreCase = true)) {
				inTransactions = true
				inPayments = false
				continue
			}
			if (!inTransactions) continue
			if (line.startsWith("Pagamentos", ignoreCase = true) && line.contains("R$")) {
				inPayments = true
				continue
			}
			if (stopRegex.containsMatchIn(line)) {
				if (inPayments) break
				continue
			}
			if (line.startsWith("ANDERSON ", ignoreCase = true) && line.contains("FATURA ", ignoreCase = true)) continue
			if (line.startsWith("DE ", ignoreCase = true) && line.contains(" A ", ignoreCase = true)) continue

			val m = txRegex.matchEntire(line)
			if (m != null) {
				val day = m.groupValues[1].toInt()
				val month = ptMonths[m.groupValues[2].uppercase()] ?: continue
				val card4 = m.groupValues[3].ifBlank { null }
				val rawDesc = m.groupValues[4].trim()
				val sign = m.groupValues[5]
				val rawAmt = parseBrAmount(m.groupValues[6]) ?: continue
				val amount = if (sign == "−" || sign == "-") rawAmt.negate() else rawAmt
				val isPayment = inPayments || rawDesc.startsWith("Pagamento em", ignoreCase = true)
				val (instCur, instTot) = extractInstallment(rawDesc)
				expenses.add(
					ParsedExpense(
						cardLast4 = card4,
						cardHolder = currentHolder,
						purchaseDate = resolvePurchaseDate(day, month, dueDate),
						description = rawDesc.take(255),
						category = if (isPayment) "Pagamento" else categorize(null, rawDesc),
						amount = amount,
						installmentCurrent = instCur,
						installmentTotal = instTot,
						isPayment = isPayment
					)
				)
			} else if (!inPayments) {
				val hm = holderRegex.matchEntire(line)
				if (hm != null && !line.contains("Total", ignoreCase = true)) {
					currentHolder = hm.groupValues[1].trim()
				}
			}
		}

		val primaryLast4 = expenses.mapNotNull { it.cardLast4 }.groupingBy { it }.eachCount().maxByOrNull { it.value }?.key
		return ParsedStatement(
			issuer = "Nubank",
			cardLast4 = primaryLast4,
			cardName = "Nubank",
			dueDate = dueDate,
			closingDate = closingDate,
			totalAmount = totalAmount,
			minimumPayment = minimumPayment,
			creditLimit = creditLimit,
			availableLimit = if (creditLimit != null) (creditLimit - totalAmount).max(BigDecimal.ZERO) else null,
			previousBalance = previousBalance,
			paymentReceived = paymentReceived,
			expenses = expenses
		)
	}

	private fun parsePicPay(extractor: PositionalPdfExtractor, rawText: String): ParsedStatement {
		val dueDate = findSlashDate(rawText, Regex("Vencimento:?[^\\d]{0,30}(\\d{2}\\s*/\\s*\\d{2}\\s*/\\s*\\d{4})", RegexOption.IGNORE_CASE))
			?: findSlashDate(rawText, Regex("(\\d{2}/\\d{2}/\\d{4})"))
			?: throw BadRequestException("Could not determine due date from PicPay statement")
		val closingDate = findSlashDate(rawText, Regex("Fechamento:?[^\\d]{0,30}(\\d{2}\\s*/\\s*\\d{2}\\s*/\\s*\\d{4})", RegexOption.IGNORE_CASE))

		val totalAmount = findAmount(rawText, Regex("Total da sua fatura\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: findAmount(rawText, Regex("Total da fatura\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: findAmount(rawText, Regex("Total geral dos lançamentos\\s+([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: throw BadRequestException("Could not determine total amount from PicPay statement")

		val minimumPayment = findAmount(rawText, Regex("Pagamento mínimo[^\\n]*R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
		val creditLimit = findAmount(rawText, Regex("Limite total\\s+([\\d.,]+)", RegexOption.IGNORE_CASE))
		val availableLimit = findAmount(rawText, Regex("Limite disponível\\s+([\\d.,]+)", RegexOption.IGNORE_CASE))
		val previousBalance = findAmount(rawText, Regex("Fatura anterior\\s+([\\d.,]+)", RegexOption.IGNORE_CASE))
		val paymentReceived = findAmount(rawText, Regex("Pagamento recebido\\s+[−\\-]?([\\d.,]+)", RegexOption.IGNORE_CASE))

		val cardName = Regex("PicPay\\s+(Mastercard®?\\s*[A-Z]+|Visa\\s*[A-Z]+)", RegexOption.IGNORE_CASE)
			.find(rawText)?.groupValues?.get(1)?.replace(Regex("\\s+"), " ")?.trim() ?: "PicPay Card"

		val expenses = mutableListOf<ParsedExpense>()
		var currentCardLast4: String? = null
		var currentHolder: String? = null
		var prevLine: String? = null
		var inTxTable = false
		val cardHeaderRegex = Regex("Picpay Card final\\s+(\\d{4})", RegexOption.IGNORE_CASE)
		val txRegex = Regex("^(\\d{2})/(\\d{2})\\s+(.+?)\\s+(-?[\\d.,]+)$")

		for (page in extractor.pageWidths.keys.sorted()) {
			for (lineObj in extractor.pageLines(page)) {
				val line = lineObj.text
				val cm = cardHeaderRegex.find(line)
				if (cm != null) {
					currentCardLast4 = cm.groupValues[1]
					if (prevLine != null && !prevLine.contains("Picpay", ignoreCase = true) && prevLine.matches(Regex("[A-ZÀ-ÿ\\s]+"))) {
						currentHolder = prevLine.trim()
					}
					inTxTable = false
					prevLine = line
					continue
				}
				if (line.startsWith("Transações ", ignoreCase = true)) {
					inTxTable = true
					prevLine = line
					continue
				}
				if (line.startsWith("Total geral dos lançamentos", ignoreCase = true) ||
					line.startsWith("Total parcelado", ignoreCase = true) ||
					line.startsWith("Página ", ignoreCase = true)
				) {
					inTxTable = false
					prevLine = line
					continue
				}
				if (line.startsWith("Subtotal dos lançamentos", ignoreCase = true) ||
					line.startsWith("Data Estabelecimento", ignoreCase = true)
				) {
					prevLine = line
					continue
				}
				if (inTxTable) {
					val m = txRegex.matchEntire(line)
					if (m != null) {
						val day = m.groupValues[1].toInt()
						val month = m.groupValues[2].toInt()
						val desc = m.groupValues[3].trim()
						val amount = parseBrAmount(m.groupValues[4]) ?: continue
						val isPayment = desc.contains("PAGAMENTO DE FATURA", ignoreCase = true) ||
							desc.contains("PAGAMENTO RECEBIDO", ignoreCase = true)
						val (instCur, instTot) = extractInstallment(desc)
						expenses.add(
							ParsedExpense(
								cardLast4 = currentCardLast4,
								cardHolder = currentHolder,
								purchaseDate = resolvePurchaseDate(day, month, dueDate),
								description = desc.take(255),
								category = if (isPayment) "Pagamento" else categorize(null, desc),
								amount = amount,
								installmentCurrent = instCur,
								installmentTotal = instTot,
								isPayment = isPayment
							)
						)
					}
				}
				prevLine = line
			}
		}

		val primaryLast4 = expenses.mapNotNull { it.cardLast4 }.groupingBy { it }.eachCount().maxByOrNull { it.value }?.key
		return ParsedStatement(
			issuer = "PicPay",
			cardLast4 = primaryLast4,
			cardName = cardName,
			dueDate = dueDate,
			closingDate = closingDate,
			totalAmount = totalAmount,
			minimumPayment = minimumPayment,
			creditLimit = creditLimit,
			availableLimit = availableLimit,
			previousBalance = previousBalance,
			paymentReceived = paymentReceived,
			expenses = expenses
		)
	}

	private fun parsePortoSeguro(extractor: PositionalPdfExtractor, rawText: String): ParsedStatement {
		if (rawText.contains("DETALHAMENTO DA FATURA", ignoreCase = true) ||
			rawText.contains("Esta fatura vence em", ignoreCase = true) ||
			rawText.contains("O valor total é", ignoreCase = true)
		) {
			return parsePortoBank(extractor, rawText)
		}

		val dueDate = findSlashDate(rawText, Regex("(\\d{2}/\\d{2}/\\d{4})"))
			?: throw BadRequestException("Could not determine due date from Porto Seguro statement")

		val totalAmount = findAmount(rawText, Regex("Total desta fatura:\\s*R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: findAmount(rawText, Regex("Despesas/Debitos\\s*\\(\\+\\)\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: findAmount(rawText, Regex("Saldo\\s+([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: throw BadRequestException("Could not determine total amount from Porto Seguro statement")

		val minimumPayment = findAmount(rawText, Regex("Pagamento\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
		val creditLimit = findAmount(rawText, Regex("LIMITE DE CRÉDITO\\s+LIMITE DE SAQUE\\s+([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: findAmount(rawText, Regex("([\\d.]+,\\d{2})\\s+[\\d.]+,\\d{2}\\s+TOTAL DAS DESPESAS", RegexOption.IGNORE_CASE))
		val previousBalance = findAmount(rawText, Regex("Saldo da fatura anterior\\s+([\\d.,]+)", RegexOption.IGNORE_CASE))
		val paymentReceived = findAmount(rawText, Regex("Pagamentos/Créditos\\s*\\(-\\)\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
		val primaryLast4 = Regex("\\*{2,}\\s*\\*{2,}\\s*(\\d{4})").find(rawText)?.groupValues?.get(1)
			?: Regex("NR\\.(\\d{4})").find(rawText)?.groupValues?.get(1)

		val expenses = mutableListOf<ParsedExpense>()
		val page1Chunks = extractor.pageChunks(1)
		val demoHeader = page1Chunks.firstOrNull { it.text.contains("DEMONSTRATIVO", ignoreCase = true) || it.text.contains("Dia/Mês", ignoreCase = true) }
		val splitX = (demoHeader?.x ?: 260f) - 10f
		val (_, rightLines) = extractor.splitColumnLines(1, splitX)

		var currentCardLast4 = primaryLast4
		var currentHolder: String? = null
		var inExpenses = false
		val holderRegex = Regex("^([A-ZÀ-ÿ\\s]+?)\\s*-\\s*NR\\.(\\d{4})", RegexOption.IGNORE_CASE)
		val txRegex = Regex("^(\\d{2})/(\\d{2})(?:/\\d{1,4})?\\s+(.+?)\\s+(-?[\\d.,]+)$")

		for (line in rightLines) {
			if (line.contains("DESPESAS NO BRASIL", ignoreCase = true) || line.contains("DESPESAS NO EXTERIOR", ignoreCase = true)) {
				inExpenses = true
				continue
			}
			if (line.startsWith("RESUMO DAS DESPESAS", ignoreCase = true) ||
				line.startsWith("Total Nacional", ignoreCase = true) ||
				line.startsWith("ENCARGOS", ignoreCase = true)
			) {
				if (inExpenses && line.startsWith("Total Nacional", ignoreCase = true)) {
					inExpenses = false
				}
				continue
			}
			val hm = holderRegex.find(line)
			if (hm != null) {
				currentHolder = hm.groupValues[1].trim()
				currentCardLast4 = hm.groupValues[2]
				inExpenses = true
				continue
			}
			if (!inExpenses) continue
			val m = txRegex.matchEntire(line)
			if (m != null) {
				val day = m.groupValues[1].toInt()
				val month = m.groupValues[2].toInt()
				val desc = m.groupValues[3].trim()
				val amount = parseBrAmount(m.groupValues[4]) ?: continue
				val isPayment = desc.equals("PAGAMENTO", ignoreCase = true) || desc.contains("PAGAMENTO", ignoreCase = true) && amount < BigDecimal.ZERO
				val (instCur, instTot) = extractInstallment(desc)
				expenses.add(
					ParsedExpense(
						cardLast4 = currentCardLast4,
						cardHolder = currentHolder,
						purchaseDate = resolvePurchaseDate(day, month, dueDate),
						description = desc.take(255),
						category = if (isPayment) "Pagamento" else categorize(null, desc),
						amount = amount,
						installmentCurrent = instCur,
						installmentTotal = instTot,
						isPayment = isPayment
					)
				)
			}
		}

		return ParsedStatement(
			issuer = "Porto Seguro",
			cardLast4 = primaryLast4,
			cardName = "Porto Seguro",
			dueDate = dueDate,
			closingDate = null,
			totalAmount = totalAmount,
			minimumPayment = minimumPayment,
			creditLimit = creditLimit,
			availableLimit = if (creditLimit != null) (creditLimit - totalAmount).max(BigDecimal.ZERO) else null,
			previousBalance = previousBalance,
			paymentReceived = paymentReceived,
			expenses = expenses
		)
	}

	private fun parsePortoBank(extractor: PositionalPdfExtractor, rawText: String): ParsedStatement {
		val dueDate = findSlashDate(rawText, Regex("Esta fatura vence em\\s+(\\d{2}/\\d{2}/\\d{4})", RegexOption.IGNORE_CASE))
			?: findSlashDate(rawText, Regex("Data de Vencimento\\s+(\\d{2}/\\d{2}/\\d{4})", RegexOption.IGNORE_CASE))
			?: findSlashDate(rawText, Regex("(\\d{2}/\\d{2}/\\d{4})"))
			?: throw BadRequestException("Could not determine due date from Porto Seguro statement")

		val totalAmount = findAmount(rawText, Regex("O valor total é\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: findAmount(rawText, Regex("O VALOR DA FATURA É\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: findAmount(rawText, Regex("Despesas/d[eé]bitos\\s*\\(\\+\\)\\s*R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: findAmount(rawText, Regex("Lançamentos no cartão[^\\n]*?\\s+([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: throw BadRequestException("Could not determine total amount from Porto Seguro statement")

		val minimumPayment = findAmount(rawText, Regex("Pagamento mínimo(?:\\s+de)?\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
		val creditLimit = findAmount(rawText, Regex("Limite total de crédito\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
			?: findAmount(rawText, Regex("Limite total\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
		val availableLimit = findAmount(rawText, Regex("Limites de crédito[\\s\\S]{0,160}?Disponível\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
		val previousBalance = findAmount(rawText, Regex("Saldo fatura anterior\\s+R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))
		val paymentReceived = findAmount(rawText, Regex("Pagamento/cr[eé]ditos\\s*\\(-\\)\\s*R\\$\\s*([\\d.,]+)", RegexOption.IGNORE_CASE))

		val primaryLast4 = Regex("Cartão\\s+[\\d*\\s]+\\*+(\\d{3,4})", RegexOption.IGNORE_CASE).find(rawText)?.groupValues?.get(1)
			?: Regex("\\(final\\s*\\*?(\\d{3,4})\\)", RegexOption.IGNORE_CASE).find(rawText)?.groupValues?.get(1)

		val expenses = mutableListOf<ParsedExpense>()
		var currentCardLast4 = primaryLast4
		var currentHolder: String? = null
		var inExpenses = false
		val holderRegex = Regex("^(.+?)\\s*\\(final\\s*\\*?(\\d{3,4})\\)$", RegexOption.IGNORE_CASE)
		val txRegex = Regex("^(\\d{2})/(\\d{2})(?:/\\d{1,4})?\\s+(.+?)\\s+(-?[\\d.,]+)$")

		for (page in extractor.pageWidths.keys.sorted()) {
			for (lineObj in extractor.pageLines(page)) {
				val line = lineObj.text.trim()
				if (line.startsWith("Lançamentos: compras e saques", ignoreCase = true) ||
					line.startsWith("Lancamentos: compras e saques", ignoreCase = true)
				) {
					inExpenses = true
					continue
				}
				if (!inExpenses) continue
				if (line.startsWith("Lançamentos no cartão", ignoreCase = true) ||
					line.startsWith("Lancamentos no cartao", ignoreCase = true) ||
					line.startsWith("Contestações", ignoreCase = true) ||
					line.startsWith("Detalhamento geral", ignoreCase = true)
				) {
					inExpenses = false
					continue
				}
				val hm = holderRegex.matchEntire(line)
				if (hm != null) {
					currentHolder = hm.groupValues[1].trim()
					currentCardLast4 = hm.groupValues[2]
					continue
				}
				if (line.startsWith("Data ", ignoreCase = true) && line.contains("Estabelecimento", ignoreCase = true)) {
					continue
				}
				val m = txRegex.matchEntire(line)
				if (m != null) {
					val day = m.groupValues[1].toInt()
					val month = m.groupValues[2].toInt()
					val desc = m.groupValues[3].trim()
					val amount = parseBrAmount(m.groupValues[4]) ?: continue
					val isPayment = desc.equals("PAGAMENTO", ignoreCase = true) ||
						(desc.contains("PAGAMENTO", ignoreCase = true) && amount < BigDecimal.ZERO)
					val (instCur, instTot) = extractInstallment(desc)
					expenses.add(
						ParsedExpense(
							cardLast4 = currentCardLast4,
							cardHolder = currentHolder,
							purchaseDate = resolvePurchaseDate(day, month, dueDate),
							description = desc.take(255),
							category = if (isPayment) "Pagamento" else categorize(null, desc),
							amount = amount,
							installmentCurrent = instCur,
							installmentTotal = instTot,
							isPayment = isPayment
						)
					)
				}
			}
		}

		return ParsedStatement(
			issuer = "Porto Seguro",
			cardLast4 = primaryLast4,
			cardName = "PortoBank",
			dueDate = dueDate,
			closingDate = null,
			totalAmount = totalAmount,
			minimumPayment = minimumPayment,
			creditLimit = creditLimit,
			availableLimit = availableLimit ?: if (creditLimit != null) (creditLimit - totalAmount).max(BigDecimal.ZERO) else null,
			previousBalance = previousBalance,
			paymentReceived = paymentReceived,
			expenses = expenses
		)
	}

	private fun parseItau(extractor: PositionalPdfExtractor, rawText: String): ParsedStatement {
		// Compact whitespace around digits/slashes for resilient header matching across kerned Itaú PDFs
		val page1Lines = extractor.pageLines(1).map { it.text }
		val page1Text = page1Lines.joinToString("\n")
		val page1Compact = page1Lines.joinToString("\n") { it.replace(" ", "") }
		val allCompact = rawText.lines().joinToString("\n") { it.replace(" ", "") }

		val dueDate = findSlashDate(page1Compact, Regex("Vencimento:(\\d{2}/\\d{2}/\\d{4})", RegexOption.IGNORE_CASE))
			?: findSlashDate(page1Compact, Regex("vencimentoem:(\\d{2}/\\d{2}/\\d{4})", RegexOption.IGNORE_CASE))
			?: findSlashDate(page1Compact, Regex("(\\d{2}/\\d{2}/\\d{4})"))
			?: findSlashDate(allCompact, Regex("(\\d{2}/\\d{2}/\\d{4})"))
			?: throw BadRequestException("Could not determine due date from Itaú statement")

		val closingDate = findSlashDate(page1Compact, Regex("Emissão:(\\d{2}/\\d{2}/\\d{4})", RegexOption.IGNORE_CASE))

		val totalAmount = findAmountFlexible(page1Compact, Regex("Lançamentosatuais([\\d.]+,\\d{2})", RegexOption.IGNORE_CASE))
			?: findAmountFlexible(page1Compact, Regex("Totaldestafatura([\\d.]+,\\d{2})", RegexOption.IGNORE_CASE))
			?: findAmountFlexible(allCompact, Regex("Totaldoslançamentosatuais([\\d.]+,\\d{2})", RegexOption.IGNORE_CASE))
			?: throw BadRequestException("Could not determine total amount from Itaú statement")

		val minimumPayment = findAmountFlexible(page1Compact, Regex("Pagamentomínimo:[^\\d]{0,30}R\\$([\\d.]+,\\d{2})", RegexOption.IGNORE_CASE))
		val creditLimit = findAmountFlexible(allCompact, Regex("Limitetotaldecrédito([\\d.]+,\\d{2})(?!:)", RegexOption.IGNORE_CASE))
			?: findAmountFlexible(page1Compact, Regex("Limitetotaldecrédito:[\\s\\S]{0,60}?R\\$[\\d.]+,\\d{2}[^\\d]{0,30}R\\$([\\d.]+,\\d{2})", RegexOption.IGNORE_CASE))
			?: findAmountFlexible(allCompact, Regex("Limitetotaldecrédito:?R\\$([\\d.]+,\\d{2})", RegexOption.IGNORE_CASE))
		val availableLimit = findAmountFlexible(allCompact, Regex("Limitedisponível([\\d.]+,\\d{2})", RegexOption.IGNORE_CASE))
		val previousBalance = findAmountFlexible(page1Compact, Regex("Totaldafaturaanterior([\\d.]+,\\d{2})", RegexOption.IGNORE_CASE))
		val paymentReceived = findAmountFlexible(page1Compact, Regex("Pagamentoefetuado[^-\\d]{0,40}-([\\d.]+,\\d{2})", RegexOption.IGNORE_CASE))

		val primaryLast4 = Regex("[Xx*]{4}\\.[Xx*]{4}\\.(\\d{4})").find(page1Compact)?.groupValues?.get(1)
			?: Regex("final(\\d{4})", RegexOption.IGNORE_CASE).find(allCompact)?.groupValues?.get(1)

		val cardName = Regex("(Infinite|Black|Platinum|Gold|Signature|Uniclass)", RegexOption.IGNORE_CASE)
			.find(page1Compact)?.groupValues?.get(1)?.replaceFirstChar { it.uppercase() } ?: "Itaú"

		val expenses = mutableListOf<ParsedExpense>()
		var currentCardLast4 = primaryLast4
		var currentHolder: String? = null
		var inPaymentsSection = false

		val txRegex = Regex("^(\\d\\s*\\d\\s*/\\s*\\d\\s*\\d)\\s+(.+?)\\s+(-?\\s*(?:\\d{1,3}(?:\\.\\d{3})*|\\d+),\\s*\\d\\s*\\d)(?:\\s*\\d{1,2}/?(?:\\d{2})?)?$")
		val partialTxRegex = Regex("^(?:/\\s*(\\d{2})|(\\d{2}))?\\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9*\\s.'/-]{2,}?)\\s+(-?\\s*(?:\\d{1,3}(?:\\.\\d{3})*|\\d+),\\s*\\d\\s*\\d)$")
		val cardFinalRegex = Regex("^(.+?)\\(\\s*final\\s*(\\d{4})\\s*\\)$", RegexOption.IGNORE_CASE)
		val nonExpenseKeywords = listOf(
			"LANÇAMENTOS", "LANCAMENTOS", "TOTAL", "PAGAMENTO", "SALDO", "LIMIT",
			"VALORTOTAL", "VALORDAPARCELA", "VALORORIGINAL", "JUROS", "ENCARGOS",
			"MULTA", "IOF", "PROXIMAFATURA", "PRÓXIMAFATURA", "DEMAISFATURAS",
			"DETALHAMENTO", "TAXAS", "CRÉDITOROTATIVO", "CREDITOROTATIVO", "LTOTAL"
		)

		// Process page 2+ (page 1 is summary/boleto)
		for (page in extractor.pageWidths.keys.sorted()) {
			if (page == 1) continue
			val pageWidth = extractor.pageWidths[page] ?: 595f
			// Find transaction column split: locate merged "DATA" header in the right column
			val splitX = extractor.findColumnSplitX(page, pageWidth) ?: (pageWidth / 2f)
			val (leftLines, rightLines) = extractor.splitColumnLines(page, splitX)
			val pageText = (leftLines + rightLines).joinToString(" ").replace(Regex("\\s+"), "").uppercase()
			if (!pageText.contains("ESTABELECIMENTO") && !pageText.contains("LANÇAMENTOS:COMPRAS") && !pageText.contains("LANCAMENTOS:COMPRAS")) {
				continue
			}

			for (colLines in listOf(leftLines, rightLines)) {
				var i = 0
				while (i < colLines.size) {
					val line = colLines[i].trim()
					val compact = line.replace(" ", "").uppercase()

					if (compact.startsWith("PAGAMENTOSEFETUADOS")) {
						inPaymentsSection = true
						i++
						continue
					}
					if (compact.startsWith("TOTALDOSPAGAMENTOS")) {
						inPaymentsSection = false
						i++
						continue
					}
					if (compact.startsWith("LANÇAMENTOS:COMPRAS") || compact.startsWith("LANCAMENTOS:COMPRAS") ||
						compact.startsWith("LANÇAMENTOS:PRODUTOS") || compact.startsWith("LANCAMENTOS:PRODUTOS")
					) {
						inPaymentsSection = false
						i++
						continue
					}
					if (compact.contains("TOTALDOSLANÇAMENTOSATUAIS") || compact.contains("TOTALDOSLANCAMENTOSATUAIS") ||
						compact.startsWith("LIMITESDECRÉDITO") || compact.startsWith("LIMITESDECREDITO") ||
						compact.startsWith("SIMULAÇÃOSAQUE") || compact.startsWith("SIMULACAOSAQUE") ||
						compact.startsWith("NOVOTETODEJUROS") || compact.startsWith("ENCARGOSCOBRADOS") ||
						compact.startsWith("COMPRASPARCELADAS") || compact.startsWith("DEMAISTAXAS") ||
						compact.startsWith("CRÉDITOROTATIVO") || compact.startsWith("CREDITOROTATIVO") ||
						compact.startsWith("CONTINUA...")
					) {
						break
					}

					val cardMatch = cardFinalRegex.matchEntire(line)
					if (cardMatch != null) {
						val holderCandidate = cardMatch.groupValues[1].trim()
						val holderCandidateCompact = holderCandidate.replace(" ", "").uppercase()
						if (!holderCandidateCompact.startsWith("LANÇAMENTOSNOCARTÃO") &&
							!holderCandidateCompact.startsWith("LANCAMENTOSNOCARTAO")
						) {
							currentHolder = holderCandidate
						}
						currentCardLast4 = cardMatch.groupValues[2]
						inPaymentsSection = false
						i++
						continue
					}

					if (compact.startsWith("DATA") && compact.contains("ESTABELECIMENTO") ||
						compact.startsWith("LANÇAMENTOSNOCARTÃO") || compact.startsWith("LANCAMENTOSNOCARTAO") ||
						compact.startsWith("4004") || compact.startsWith("0800") || compact.startsWith("PC-00") ||
						compact.startsWith("CASOVOCÊPAGUE") || compact.startsWith("OPAGAMENTOOBRIGATÓRIO") ||
						compact.startsWith("PREVISÃO")
					) {
						i++
						continue
					}

					val m = txRegex.matchEntire(line)
					val pm = if (m == null && !inPaymentsSection && nonExpenseKeywords.none { compact.contains(it) }) {
						partialTxRegex.matchEntire(line)
					} else {
						null
					}
					if (m != null || pm != null) {
						val lastDate = expenses.lastOrNull { !it.isPayment }?.purchaseDate ?: dueDate.minusDays(15)
						val day: Int?
						val month: Int?
						val rawDesc: String
						val rawAmt: BigDecimal?
						if (m != null) {
							val datePart = m.groupValues[1].replace(" ", "")
							day = datePart.substringBefore("/").toIntOrNull()
							month = datePart.substringAfter("/").toIntOrNull()
							rawDesc = collapseKernedSpacing(m.groupValues[2])
							rawAmt = parseBrAmount(m.groupValues[3].replace(" ", ""))
						} else {
							day = lastDate.dayOfMonth
							month = pm!!.groupValues[1].ifBlank { pm.groupValues[2] }.toIntOrNull()?.takeIf { it in 1..12 } ?: lastDate.monthValue
							rawDesc = collapseKernedSpacing(pm.groupValues[3])
							rawAmt = parseBrAmount(pm.groupValues[4].replace(" ", ""))
						}

						if (day != null && month != null && month in 1..12 && rawAmt != null) {
							// Peek at next line for issuer category (e.g. "ALIMENTAÇÃO .SAO PAULO" or "supermercado MAUA")
							var issuerCategory: String? = null
							if (i + 1 < colLines.size) {
								val next = colLines[i + 1].trim()
								val nextCompact = next.replace(" ", "").uppercase()
								val looksLikeMeta = !txRegex.matches(next) &&
									!partialTxRegex.matches(next) &&
									!cardFinalRegex.matches(next) &&
									!nextCompact.startsWith("LANÇAMENTOSNOCARTÃO") &&
									!nextCompact.startsWith("TOTALDOS") &&
									!nextCompact.startsWith("CONTINUA") &&
									!nextCompact.startsWith("DATA") &&
									next.length <= 60
								if (looksLikeMeta && (next.contains(".") || next.lowercase().let {
										it.contains("alimenta") || it.contains("saude") || it.contains("saúde") ||
											it.contains("superm") || it.contains("restaur") || it.contains("outro") ||
											it.contains("servi") || it.contains("vestu") || it.contains("hobby") ||
											it.contains("turismo") || it.contains("divers")
									})) {
									issuerCategory = next.substringBefore(".").trim()
									i++
								}
							}
							val isPayment = inPaymentsSection || rawDesc.equals("PAGAMENTO", ignoreCase = true)
							val (instCur, instTot) = extractInstallment(rawDesc)
							expenses.add(
								ParsedExpense(
									cardLast4 = currentCardLast4,
									cardHolder = currentHolder,
									purchaseDate = resolvePurchaseDate(day, month, dueDate),
									description = rawDesc.take(255),
									category = if (isPayment) "Pagamento" else categorize(issuerCategory, rawDesc),
									amount = rawAmt,
									installmentCurrent = instCur,
									installmentTotal = instTot,
									isPayment = isPayment
								)
							)
						}
					} else if (!inPaymentsSection && line.matches(Regex("[A-ZÀ-ÿ\\s]{6,45}")) &&
						!compact.contains("PAGAMENTO") && !compact.contains("VALOREM")
					) {
						// Holder line in small Itaú variant (e.g. "VANESSA VACARO")
						val normalizedHolder = collapseKernedSpacing(line)
						val holderCompact = normalizedHolder.replace(" ", "").uppercase()
						val looksLikeMerchant = holderCompact.contains("CLAROFLEX") ||
							holderCompact.contains("UBER") ||
							holderCompact.contains("IFOOD") ||
							holderCompact.contains("KEETA") ||
							holderCompact.contains("TOTAL") ||
							holderCompact.contains("LANCAMENTOS") ||
							holderCompact.contains("LANÇAMENTOS") ||
							holderCompact.contains("OUTROS") ||
							holderCompact.contains("RESTAURANTE") ||
							holderCompact.contains("SUPERMERCADO") ||
							holderCompact.contains("SERVICOS") ||
							holderCompact.contains("SERVIÇOS")
						if (!looksLikeMerchant && line.trim().split(Regex("\\s+")).size >= 2) {
							currentHolder = normalizedHolder
							currentCardLast4 = primaryLast4
						}
					}
					i++
				}
			}
		}

		return ParsedStatement(
			issuer = "Itaú",
			cardLast4 = primaryLast4,
			cardName = cardName,
			dueDate = dueDate,
			closingDate = closingDate,
			totalAmount = totalAmount,
			minimumPayment = minimumPayment,
			creditLimit = creditLimit,
			availableLimit = availableLimit,
			previousBalance = previousBalance,
			paymentReceived = paymentReceived,
			expenses = expenses
		)
	}

	private fun collapseKernedSpacing(text: String): String {
		// Collapse isolated single-letter/punctuation gaps produced by PDF font kerning, while keeping normal words intact
		var cleaned = text.replace(Regex("\\s+"), " ").trim()
		cleaned = cleaned.replace(Regex("\\s*/\\s*"), "/")
		return cleaned
	}

	private fun findPtMonthDate(text: String, regex: Regex): LocalDate? {
		val m = regex.find(text) ?: return null
		val day = m.groupValues[1].toIntOrNull() ?: return null
		val month = ptMonths[m.groupValues[2].uppercase()] ?: return null
		val year = m.groupValues[3].toIntOrNull() ?: return null
		return safeDate(year, month, day)
	}

	private fun findSlashDate(text: String, regex: Regex): LocalDate? {
		val m = regex.find(text) ?: return null
		val cleaned = m.groupValues[1].replace(" ", "")
		val parts = cleaned.split("/")
		if (parts.size != 3) return null
		val day = parts[0].toIntOrNull() ?: return null
		val month = parts[1].toIntOrNull() ?: return null
		val year = parts[2].toIntOrNull() ?: return null
		return safeDate(year, month, day)
	}

	private fun findAmount(text: String, regex: Regex): BigDecimal? {
		val m = regex.find(text) ?: return null
		return parseBrAmount(m.groupValues[1])
	}

	private fun findAmountFlexible(text: String, regex: Regex): BigDecimal? {
		val m = regex.find(text) ?: return null
		return parseBrAmount(m.groupValues[1].replace(" ", ""))
	}

	private fun parseBrAmount(raw: String): BigDecimal? {
		val cleaned = raw
			.replace("−", "-")
			.replace("R$", "")
			.replace(" ", "")
			.replace(".", "")
			.replace(",", ".")
			.trim()
		return cleaned.toBigDecimalOrNull()?.setScale(2, java.math.RoundingMode.HALF_UP)
	}

	private fun resolvePurchaseDate(day: Int, month: Int, dueDate: LocalDate): LocalDate {
		val year = when {
			month > dueDate.monthValue + 1 -> dueDate.year - 1
			month == 1 && dueDate.monthValue == 12 -> dueDate.year + 1
			else -> dueDate.year
		}
		return safeDate(year, month, day)
	}

	private fun safeDate(year: Int, month: Int, day: Int): LocalDate {
		val validMonth = month.coerceIn(1, 12)
		val maxDay = YearMonth.of(year, validMonth).lengthOfMonth()
		return LocalDate.of(year, validMonth, day.coerceIn(1, maxDay))
	}

	private fun extractInstallment(description: String): Pair<Int?, Int?> {
		val match = Regex("(?:^|\\s|[^0-9])(\\d{2})/(\\d{2})(?:$|\\s|[^0-9])").find(description)
		if (match != null) {
			val cur = match.groupValues[1].toIntOrNull()
			val tot = match.groupValues[2].toIntOrNull()
			if (cur != null && tot != null && cur in 1..tot && tot in 2..48) {
				return cur to tot
			}
		}
		val paMatch = Regex("\\bPA/(\\d{2})\\b", RegexOption.IGNORE_CASE).find(description)
		if (paMatch != null) {
			val tot = paMatch.groupValues[1].toIntOrNull()
			if (tot != null && tot in 2..48) {
				return null to tot
			}
		}
		return null to null
	}

	private fun categorize(issuerCategory: String?, description: String): String {
		val catText = (issuerCategory ?: "").replace(" ", "").lowercase()
		val desc = description.replace(" ", "").lowercase()

		return when {
			catText.contains("alimenta") || catText.contains("superm") || catText.contains("restaur") -> "Alimentação"
			catText.contains("saude") || catText.contains("saúde") -> "Saúde"
			catText.contains("vestu") -> "Vestuário"
			catText.contains("hobby") -> "Lazer"
			catText.contains("turismo") || catText.contains("entreten") -> "Lazer"
			catText.contains("servi") -> "Serviços"
			desc.contains("uber") || desc.contains("99-") || desc.contains("nupay") || desc.contains("99app") || desc.contains("combust") || desc.contains("posto") -> "Transporte"
			desc.contains("rdsaude") || desc.contains("drog") || desc.contains("farm") || desc.contains("medic") || desc.contains("ortoped") -> "Saúde"
			desc.contains("ifd*") || desc.contains("ifood") || desc.contains("keeta") || desc.contains("padaria") || desc.contains("mercado") || desc.contains("hortifruti") || desc.contains("casa") && desc.contains("carne") || desc.contains("pizza") || desc.contains("bolo") || desc.contains("gastronom") || desc.contains("cuz") -> "Alimentação"
			desc.contains("pet") -> "Pet"
			desc.contains("claro") || desc.contains("vivo") || desc.contains("tim") || desc.contains("telefon") || desc.contains("amazonprime") || desc.contains("netflix") || desc.contains("spotify") || desc.contains("abril") -> "Assinaturas"
			desc.contains("seguro") || desc.contains("autocenter") || desc.contains("lavarapido") -> "Automóvel"
			desc.contains("magazine") || desc.contains("torra") || desc.contains("cea") || desc.contains("renner") || desc.contains("riachuelo") -> "Vestuário"
			desc.contains("amazon") || desc.contains("mercadolivre") || desc.contains("shopee") || desc.contains("macedo") -> "Compras"
			else -> "Outros"
		}
	}
}
