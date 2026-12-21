package com.powerguard.app;

import static org.junit.Assert.assertEquals;

import com.powerguard.app.utils.EnergyFormatter;

import org.junit.Test;

public class EnergyFormatterTest {

    @Test
    public void formatsElectricalReadingsWithExpectedPrecision() {
        assertEquals("230.5", EnergyFormatter.formatVoltage(230.54));
        assertEquals("4.82", EnergyFormatter.formatCurrent(4.824));
        assertEquals("1.11", EnergyFormatter.formatPowerKw(1106.4));
        assertEquals("1420.5", EnergyFormatter.formatEnergyKwh(1420.52));
        assertEquals("50.00", EnergyFormatter.formatFrequency(50.0));
        assertEquals("0.98", EnergyFormatter.formatPowerFactor(0.981));
        assertEquals("$61.59", EnergyFormatter.formatCurrency(61.59));
        assertEquals("₹2,048.40", EnergyFormatter.formatInrFromPaise(204840L));
        assertEquals("₹1,570.00", EnergyFormatter.formatCurrencyWithCode(1570.0, "INR"));
    }

    @Test
    public void computesBoundedEfficiencyScore() {
        assertEquals(98, EnergyFormatter.computeEfficiencyScore(0.98, 0));
        assertEquals(78, EnergyFormatter.computeEfficiencyScore(0.98, 2));
        assertEquals(0, EnergyFormatter.computeEfficiencyScore(0.2, 5));
        assertEquals(0, EnergyFormatter.computeEfficiencyScore(Double.NaN, 0));
    }

    @Test
    public void formatsNegativeAndNonFiniteCurrenciesCleanly() {
        assertEquals("-₹50.00", EnergyFormatter.formatInr(-50.0));
        assertEquals("-₹1,570.00", EnergyFormatter.formatInr(-1570.0));
        assertEquals("-₹50.00", EnergyFormatter.formatInrFromPaise(-5000L));
        assertEquals("-₹50.00", EnergyFormatter.formatCurrencyWithCode(-50.0, "INR"));
        assertEquals("-$50.00", EnergyFormatter.formatCurrency(-50.0));
        assertEquals("-$50.00", EnergyFormatter.formatCurrencyWithCode(-50.0, "USD"));

        assertEquals("₹0.00", EnergyFormatter.formatInr(-0.001));
        assertEquals("$0.00", EnergyFormatter.formatCurrency(-0.001));

        assertEquals("₹0.00", EnergyFormatter.formatInr(Double.NaN));
        assertEquals("₹0.00", EnergyFormatter.formatInr(Double.POSITIVE_INFINITY));
        assertEquals("₹0.00", EnergyFormatter.formatInr(Double.NEGATIVE_INFINITY));
        assertEquals("$0.00", EnergyFormatter.formatCurrency(Double.NaN));
        assertEquals("$0.00", EnergyFormatter.formatCurrency(Double.POSITIVE_INFINITY));
        assertEquals("$0.00", EnergyFormatter.formatCurrency(Double.NEGATIVE_INFINITY));
        assertEquals("₹0.00", EnergyFormatter.formatCurrencyWithCode(Double.NaN, "INR"));

        assertEquals("0.0", EnergyFormatter.formatVoltage(Double.NaN));
        assertEquals("0.00", EnergyFormatter.formatPowerKw(Double.POSITIVE_INFINITY));
    }
}
