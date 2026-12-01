package com.powerguard.app.utils;

import java.util.Locale;

/**
 * Formats electrical telemetry metrics with consistent precision and units.
 */
public final class EnergyFormatter {

    private EnergyFormatter() {}

    public static String formatVoltage(double volts) {
        return String.format(Locale.US, "%.1f", volts);
    }

    public static String formatCurrent(double amps) {
        return String.format(Locale.US, "%.2f", amps);
    }

    public static String formatPowerKw(double watts) {
        return String.format(Locale.US, "%.2f", watts / 1000.0);
    }

    public static String formatEnergyKwh(double kwh) {
        return String.format(Locale.US, "%.1f", kwh);
    }

    public static String formatFrequency(double hz) {
        return String.format(Locale.US, "%.2f", hz);
    }

    public static String formatPowerFactor(double pf) {
        return String.format(Locale.US, "%.2f", pf);
    }

    public static String formatCurrency(double amount) {
        return String.format(Locale.US, "$%.2f", amount);
    }

    public static int computeEfficiencyScore(double powerFactor, int activeAlerts) {
        double clampedPf = Math.max(0.0, Math.min(1.0, powerFactor));
        int penalty = Math.min(40, Math.max(0, activeAlerts) * 10);
        return Math.max(0, Math.min(100, (int) Math.round(clampedPf * 100.0) - penalty));
    }
}
