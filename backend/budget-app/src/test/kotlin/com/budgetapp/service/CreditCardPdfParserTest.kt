package com.budgetapp.service

import com.budgetapp.exception.BadRequestException
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.junit.jupiter.api.Test
import java.io.File
import java.math.BigDecimal

class CreditCardPdfParserTest {
	private val parser = CreditCardPdfParser()
	private val sampleDir = File("/home/anderson/.gemini/antigravity/brain/2b372702-2c47-4561-9a65-8eec113f82e3/scratch/faturas")

	private fun sampleFile(name: String): File {
		val file = File(sampleDir, name)
		assumeTrue(file.exists(), "Real sample PDF not present: $name")
		return file
	}

	@Test
	fun `parses Itau large multi-card statement`() {
		val parsed = parser.parse(sampleFile("itau_sample.pdf").readBytes(), "itau_sample.pdf")
		val expenseSum = parsed.expenses.filter { !it.isPayment }.fold(BigDecimal.ZERO) { acc, e -> acc.add(e.amount) }
		println("ITAU_LARGE: issuer=${parsed.issuer}, card=${parsed.cardName}/${parsed.cardLast4}, due=${parsed.dueDate}, total=${parsed.totalAmount}, limit=${parsed.creditLimit}, avail=${parsed.availableLimit}, count=${parsed.expenses.count { !it.isPayment }}, sum=$expenseSum")
		parsed.expenses.forEach { println("  ${it.purchaseDate} [${it.cardLast4}/${it.cardHolder}] ${it.description} (${it.category}) ${it.amount} inst=${it.installmentCurrent}/${it.installmentTotal} pay=${it.isPayment}") }
		assertEquals("Itaú", parsed.issuer)
		assertTrue(parsed.totalAmount > BigDecimal.ZERO)
		assertEquals(parsed.totalAmount, expenseSum, "Sum of Itaú large statement expenses should match total")
	}

	@Test
	fun `parses Itau small kerned statement`() {
		val parsed = parser.parse(sampleFile("itau_small_sample.pdf").readBytes(), "itau_small_sample.pdf")
		val expenseSum = parsed.expenses.filter { !it.isPayment }.fold(BigDecimal.ZERO) { acc, e -> acc.add(e.amount) }
		println("ITAU_SMALL: issuer=${parsed.issuer}, card=${parsed.cardName}/${parsed.cardLast4}, due=${parsed.dueDate}, total=${parsed.totalAmount}, limit=${parsed.creditLimit}, count=${parsed.expenses.count { !it.isPayment }}, sum=$expenseSum")
		parsed.expenses.forEach { println("  ${it.purchaseDate} [${it.cardLast4}/${it.cardHolder}] ${it.description} (${it.category}) ${it.amount} inst=${it.installmentCurrent}/${it.installmentTotal} pay=${it.isPayment}") }
		assertEquals("Itaú", parsed.issuer)
		assertTrue(parsed.totalAmount > BigDecimal.ZERO)
		assertEquals(parsed.totalAmount, expenseSum, "Sum of Itaú small statement expenses should match total")
	}

	@Test
	fun `parses Nubank statement`() {
		val parsed = parser.parse(sampleFile("nubank_sample.pdf").readBytes(), "nubank_sample.pdf")
		val expenseSum = parsed.expenses.filter { !it.isPayment }.fold(BigDecimal.ZERO) { acc, e -> acc.add(e.amount) }
		println("NUBANK: issuer=${parsed.issuer}, card=${parsed.cardLast4}, due=${parsed.dueDate}, total=${parsed.totalAmount}, limit=${parsed.creditLimit}, count=${parsed.expenses.count { !it.isPayment }}, sum=$expenseSum")
		parsed.expenses.forEach { println("  ${it.purchaseDate} [${it.cardLast4}] ${it.description} (${it.category}) ${it.amount} pay=${it.isPayment}") }
		assertEquals("Nubank", parsed.issuer)
		assertEquals(parsed.totalAmount, expenseSum, "Sum of Nubank expenses should match total")
	}

	@Test
	fun `parses PicPay statement`() {
		val parsed = parser.parse(sampleFile("picpay_sample.pdf").readBytes(), "picpay_sample.pdf")
		val expenseSum = parsed.expenses.filter { !it.isPayment }.fold(BigDecimal.ZERO) { acc, e -> acc.add(e.amount) }
		println("PICPAY: issuer=${parsed.issuer}, card=${parsed.cardName}/${parsed.cardLast4}, due=${parsed.dueDate}, total=${parsed.totalAmount}, limit=${parsed.creditLimit}, avail=${parsed.availableLimit}, count=${parsed.expenses.count { !it.isPayment }}, sum=$expenseSum")
		parsed.expenses.forEach { println("  ${it.purchaseDate} [${it.cardLast4}/${it.cardHolder}] ${it.description} (${it.category}) ${it.amount} pay=${it.isPayment}") }
		assertEquals("PicPay", parsed.issuer)
		assertEquals(parsed.totalAmount, expenseSum, "Sum of PicPay expenses should match total")
	}

	@Test
	fun `parses Porto Seguro statement`() {
		val parsed = parser.parse(sampleFile("porto_sample.pdf").readBytes(), "porto_sample.pdf")
		val expenseSum = parsed.expenses.filter { !it.isPayment }.fold(BigDecimal.ZERO) { acc, e -> acc.add(e.amount) }
		println("PORTO: issuer=${parsed.issuer}, card=${parsed.cardLast4}, due=${parsed.dueDate}, total=${parsed.totalAmount}, limit=${parsed.creditLimit}, count=${parsed.expenses.count { !it.isPayment }}, sum=$expenseSum")
		parsed.expenses.forEach { println("  ${it.purchaseDate} [${it.cardLast4}/${it.cardHolder}] ${it.description} (${it.category}) ${it.amount} inst=${it.installmentCurrent}/${it.installmentTotal} pay=${it.isPayment}") }
		assertEquals("Porto Seguro", parsed.issuer)
		assertEquals(parsed.totalAmount, expenseSum, "Sum of Porto Seguro expenses should match total")
	}

	@Test
	fun `rejects checking account statements gracefully`() {
		assertThrows(BadRequestException::class.java) {
			parser.parse(sampleFile("bf22d974.pdf").readBytes(), "bf22d974.pdf")
		}
		assertThrows(BadRequestException::class.java) {
			parser.parse(sampleFile("shareFile.pdf").readBytes(), "shareFile.pdf")
		}
	}

	@Test
	fun `audit all PDFs in Downloads Faturas`() {
		val dir = File("/home/anderson/Downloads/Faturas")
		assumeTrue(dir.exists())
		val pdfs = dir.listFiles { f -> f.extension.equals("pdf", ignoreCase = true) }?.sortedBy { it.name } ?: return
		var failures = 0
		for (pdf in pdfs) {
			try {
				val parsed = parser.parse(pdf.readBytes(), pdf.name)
				val sum = parsed.expenses.filter { !it.isPayment }.fold(BigDecimal.ZERO) { acc, e -> acc.add(e.amount) }
				val diff = parsed.totalAmount.subtract(sum).abs()
				if (diff > BigDecimal("0.05")) {
					failures++
					println("MISMATCH ${pdf.name}: issuer=${parsed.issuer} card=${parsed.cardName}/${parsed.cardLast4} due=${parsed.dueDate} total=${parsed.totalAmount} sum=$sum count=${parsed.expenses.count { !it.isPayment }}")
				}
			} catch (ex: Exception) {
				failures++
				println("ERROR ${pdf.name}: ${ex.message}")
			}
		}
		println("AUDIT SUMMARY: total=${pdfs.size}, mismatches_or_errors=$failures")
	}
}
