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
    }

    @Test
    public void computesBoundedEfficiencyScore() {
        assertEquals(98, EnergyFormatter.computeEfficiencyScore(0.98, 0));
        assertEquals(78, EnergyFormatter.computeEfficiencyScore(0.98, 2));
        assertEquals(0, EnergyFormatter.computeEfficiencyScore(0.2, 5));
    }
}
