package com.powerguard.app.utils;

import androidx.annotation.NonNull;

import com.powerguard.app.data.models.ConsumerModels;

import java.util.ArrayList;
import java.util.List;

/**
 * Deterministic TNPDCL LT-IA Domestic Bi-Monthly tariff calculator in integer paise.
 * Branch eligibility is determined from total cycle units BEFORE slabbing:
 *  - total <= 500: 0-200 Free, 201-400 ₹4.70, 401-500 ₹6.30
 *  - total > 500:  0-100 Free, 101-400 ₹4.70, 401-500 ₹6.30, 501-600 ₹8.40,
 *                  601-800 ₹9.45, 801-1000 ₹10.50, >1000 ₹11.55
 */
public final class TnpdclTariffCalculator {

    private static final int LOW_BRANCH_MAX_UNITS = 500;
    private static final double MAX_SAFE_UNITS = 1_000_000_000.0;

    private TnpdclTariffCalculator() {}

    @NonNull
    public static ConsumerModels.TariffCalculationResult calculate(double totalUnitsKwh) {
        double safeUnits;
        if (!Double.isFinite(totalUnitsKwh) || totalUnitsKwh <= 0.0) {
            safeUnits = 0.0;
        } else {
            double clamped = Math.min(totalUnitsKwh, MAX_SAFE_UNITS);
            safeUnits = Math.round(clamped * 1000.0) / 1000.0;
        }
        long totalMilli = Math.round(safeUnits * 1000.0);
        boolean lowBranch = safeUnits <= LOW_BRANCH_MAX_UNITS;

        ConsumerModels.TariffVersionSummary ver = new ConsumerModels.TariffVersionSummary();
        ver.id = "default-tnpdcl-lt-ia-2026-v1";
        ver.code = "TNPDCL-LT-IA-2026-V1";
        ver.name = "TNPDCL LT-IA Domestic Bi-Monthly (2026 Initial Schedule)";
        ver.verificationStatus = "PENDING_REGULATORY_VERIFICATION";

        ConsumerModels.CliffImpact cliff = new ConsumerModels.CliffImpact();
        cliff.thresholdUnits = LOW_BRANCH_MAX_UNITS;
        cliff.cliffJumpPaise = 47840L;
        cliff.cliffJumpInr = 478.40;
        cliff.explanation = "Crossing 500 units drops free subsidy from 200 to 100 units (+₹478.40 jump from 500u ₹1,570.00 to 501u ₹2,048.40).";

        List<ConsumerModels.SlabLine> slabs = new ArrayList<>();
        if (lowBranch) {
            slabs.add(computeSlab("LOW_UPTO_500", "0–200", 0, 200, 0L, true, totalMilli));
            slabs.add(computeSlab("LOW_UPTO_500", "201–400", 201, 400, 470L, false, totalMilli));
            slabs.add(computeSlab("LOW_UPTO_500", "401–500", 401, 500, 630L, false, totalMilli));
        } else {
            slabs.add(computeSlab("HIGH_ABOVE_500", "0–100", 0, 100, 0L, true, totalMilli));
            slabs.add(computeSlab("HIGH_ABOVE_500", "101–400", 101, 400, 470L, false, totalMilli));
            slabs.add(computeSlab("HIGH_ABOVE_500", "401–500", 401, 500, 630L, false, totalMilli));
            slabs.add(computeSlab("HIGH_ABOVE_500", "501–600", 501, 600, 840L, false, totalMilli));
            slabs.add(computeSlab("HIGH_ABOVE_500", "601–800", 601, 800, 945L, false, totalMilli));
            slabs.add(computeSlab("HIGH_ABOVE_500", "801–1000", 801, 1000, 1050L, false, totalMilli));
            slabs.add(computeSlab("HIGH_ABOVE_500", "Above 1000", 1001, null, 1155L, false, totalMilli));
        }

        long totalPaise = 0L;
        for (ConsumerModels.SlabLine line : slabs) {
            totalPaise += line.chargePaise;
        }

        ConsumerModels.TariffCalculationResult result = new ConsumerModels.TariffCalculationResult();
        result.currency = "INR";
        result.billedUnitsKwh = safeUnits;
        result.eligibilityBranch = lowBranch ? "LOW_UPTO_500" : "HIGH_ABOVE_500";
        result.eligibilityLabel = lowBranch
                ? "<= 500 units (200 free units)"
                : "> 500 units (100 free units)";
        result.freeUnitsConsumed = Math.min(safeUnits, lowBranch ? 200.0 : 100.0);
        result.slabs = slabs;
        result.totalPaise = totalPaise;
        result.totalInr = totalPaise / 100.0;
        result.tariffVersion = ver;
        result.cliffImpact = cliff;
        return result;
    }

    private static ConsumerModels.SlabLine computeSlab(
            String branch,
            String label,
            int fromUnit,
            Integer toUnit,
            long ratePaise,
            boolean isFree,
            long totalMilli
    ) {
        long lowerMilli = (fromUnit <= 0 ? 0L : (fromUnit - 1L)) * 1000L;
        long upperMilli = toUnit != null ? toUnit * 1000L : Long.MAX_VALUE;
        long unitsMilli = Math.max(0L, Math.min(totalMilli, upperMilli) - lowerMilli);
        long chargePaise = isFree ? 0L : ((unitsMilli * ratePaise) + 500L) / 1000L;

        ConsumerModels.SlabLine line = new ConsumerModels.SlabLine();
        line.branch = branch;
        line.label = label;
        line.consumedUnits = unitsMilli / 1000.0;
        line.ratePaise = ratePaise;
        line.chargePaise = chargePaise;
        line.chargeInr = chargePaise / 100.0;
        line.isFreeSlab = isFree;
        return line;
    }
}
