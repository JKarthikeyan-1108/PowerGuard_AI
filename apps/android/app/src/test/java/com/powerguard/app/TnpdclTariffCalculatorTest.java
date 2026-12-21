package com.powerguard.app;

import static org.junit.Assert.assertEquals;

import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.utils.TnpdclTariffCalculator;

import org.junit.Test;

public class TnpdclTariffCalculatorTest {

    @Test
    public void calculatesAllMandatoryReferencePointsInPaise() {
        assertBill(0, "LOW_UPTO_500", 0L);
        assertBill(100, "LOW_UPTO_500", 0L);
        assertBill(200, "LOW_UPTO_500", 0L);
        assertBill(400, "LOW_UPTO_500", 94000L);
        assertBill(500, "LOW_UPTO_500", 157000L);
        assertBill(501, "HIGH_ABOVE_500", 204840L);
        assertBill(600, "HIGH_ABOVE_500", 288000L);
        assertBill(800, "HIGH_ABOVE_500", 477000L);
        assertBill(1000, "HIGH_ABOVE_500", 687000L);
        assertBill(1001, "HIGH_ABOVE_500", 688155L);
    }

    @Test
    public void verifies500To501CliffDiscontinuityAndRoundingBoundary() {
        ConsumerModels.TariffCalculationResult at500 = TnpdclTariffCalculator.calculate(500.0);
        ConsumerModels.TariffCalculationResult at501 = TnpdclTariffCalculator.calculate(501.0);
        assertEquals(47840L, at501.totalPaise - at500.totalPaise);

        assertBill(500.0004, "LOW_UPTO_500", 157000L);
        assertBill(500.001, "HIGH_ABOVE_500", 204001L);
    }

    @Test
    public void guardsNonFiniteAndNegativeInputsWithoutOverflow() {
        assertZeroResult(TnpdclTariffCalculator.calculate(Double.NaN));
        assertZeroResult(TnpdclTariffCalculator.calculate(Double.POSITIVE_INFINITY));
        assertZeroResult(TnpdclTariffCalculator.calculate(Double.NEGATIVE_INFINITY));
        assertZeroResult(TnpdclTariffCalculator.calculate(-42.5));
        assertZeroResult(TnpdclTariffCalculator.calculate(-0.0));
    }

    private static void assertZeroResult(ConsumerModels.TariffCalculationResult res) {
        assertEquals("LOW_UPTO_500", res.eligibilityBranch);
        assertEquals(0.0, res.billedUnitsKwh, 0.0);
        assertEquals(0.0, res.freeUnitsConsumed, 0.0);
        assertEquals(0L, res.totalPaise);
        assertEquals(0.0, res.totalInr, 0.0);
    }

    private static void assertBill(double units, String expectedBranch, long expectedPaise) {
        ConsumerModels.TariffCalculationResult res = TnpdclTariffCalculator.calculate(units);
        assertEquals("Branch mismatch at " + units, expectedBranch, res.eligibilityBranch);
        assertEquals("Paise mismatch at " + units, expectedPaise, res.totalPaise);
    }
}
