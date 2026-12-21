package com.powerguard.app.utils;

import java.util.Locale;

/**
 * Formats electrical telemetry metrics with consistent precision and units.
 */
public final class EnergyFormatter {

    private EnergyFormatter() {}

    public static String formatVoltage(double volts) {
        return String.format(Locale.US, "%.1f", finiteOrZero(volts));
    }

    public static String formatCurrent(double amps) {
        return String.format(Locale.US, "%.2f", finiteOrZero(amps));
    }

    public static String formatPowerKw(double watts) {
        return String.format(Locale.US, "%.2f", finiteOrZero(watts) / 1000.0);
    }

    public static String formatEnergyKwh(double kwh) {
        return String.format(Locale.US, "%.1f", finiteOrZero(kwh));
    }

    public static String formatFrequency(double hz) {
        return String.format(Locale.US, "%.2f", finiteOrZero(hz));
    }

    public static String formatPowerFactor(double pf) {
        return String.format(Locale.US, "%.2f", finiteOrZero(pf));
    }

    public static String formatCurrency(double amount) {
        return formatSignedCurrency(Locale.US, "$", "%.2f", amount);
    }

    public static String formatInr(double amountInr) {
        return formatSignedCurrency(Locale.forLanguageTag("en-IN"), "₹", "%,.2f", amountInr);
    }

    public static String formatInrFromPaise(long paise) {
        return formatInr(paise / 100.0);
    }

    public static String formatCurrencyWithCode(double amount, String currency) {
        if ("INR".equalsIgnoreCase(currency)) {
            return formatInr(amount);
        }
        return formatCurrency(amount);
    }

    public static int computeEfficiencyScore(double powerFactor, int activeAlerts) {
        double clampedPf = Math.max(0.0, Math.min(1.0, finiteOrZero(powerFactor)));
        int penalty = Math.min(40, Math.max(0, activeAlerts) * 10);
        return Math.max(0, Math.min(100, (int) Math.round(clampedPf * 100.0) - penalty));
    }

    private static double finiteOrZero(double value) {
        return Double.isFinite(value) ? value : 0.0;
    }

    private static String formatSignedCurrency(Locale locale, String symbol, String numberPattern, double amount) {
        if (!Double.isFinite(amount)) {
            return symbol + String.format(locale, numberPattern, 0.0);
        }
        String formattedNumber = String.format(locale, numberPattern, Math.abs(amount));
        String zeroNumber = String.format(locale, numberPattern, 0.0);
        boolean negative = amount < 0.0 && !formattedNumber.equals(zeroNumber);
        return (negative ? "-" : "") + symbol + formattedNumber;
    }
}
