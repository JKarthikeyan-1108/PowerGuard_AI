package com.powerguard.app.ui.consumer;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;

import com.github.mikephil.charting.data.BarData;
import com.github.mikephil.charting.data.BarDataSet;
import com.github.mikephil.charting.data.BarEntry;
import com.github.mikephil.charting.formatter.IndexAxisValueFormatter;
import com.powerguard.app.R;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.databinding.FragmentConsumerBillingBinding;
import com.powerguard.app.ui.components.ChartStyleHelper;
import com.powerguard.app.utils.EnergyFormatter;
import com.powerguard.app.viewmodel.ConsumerViewModel;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Displays consumer billing breakdown, historical vs AI-predicted monthly bills, and tariff rates.
 */
public class ConsumerBillingFragment extends Fragment {

    private FragmentConsumerBillingBinding binding;
    private ConsumerViewModel viewModel;
    private String consumerId;
    private String lastLoadedConsumerId;
    private boolean hasLoadedInitialBilling;
    @Nullable
    private Resource<List<ConsumerModels.BillItem>> latestBillsResource;
    @Nullable
    private Resource<ConsumerModels.EBillPredictionPayload> latestPredictionResource;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentConsumerBillingBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(ConsumerViewModel.class);
        hasLoadedInitialBilling = false;
        lastLoadedConsumerId = null;

        ChartStyleHelper.styleBarChart(requireContext(), binding.chartBillHistory);
        binding.swipeRefreshBilling.setOnRefreshListener(this::loadBilling);

        viewModel.getProfileState().observe(getViewLifecycleOwner(), res -> {
            if (res != null && res.status == Resource.Status.SUCCESS && res.data != null
                    && res.data.getConsumerProfile() != null) {
                String resolvedId = res.data.getConsumerProfile().getId();
                if (resolvedId != null && !resolvedId.isEmpty() && !resolvedId.equals(lastLoadedConsumerId)) {
                    consumerId = resolvedId;
                    lastLoadedConsumerId = resolvedId;
                    hasLoadedInitialBilling = true;
                    viewModel.loadBillingBundle(consumerId);
                }
            }
        });

        viewModel.getBillsState().observe(getViewLifecycleOwner(), res -> {
            latestBillsResource = res;
            reconcileBillingSummaryAndRefreshState();
        });

        viewModel.getEBillPredictionState().observe(getViewLifecycleOwner(), res -> {
            latestPredictionResource = res;
            if (res != null && res.status == Resource.Status.SUCCESS && res.data != null) {
                renderEBillPrediction(res.data);
            }
            reconcileBillingSummaryAndRefreshState();
        });

        viewModel.getBillChartState().observe(getViewLifecycleOwner(), res -> {
            if (res != null && res.status == Resource.Status.SUCCESS && res.data != null) {
                renderBillChart(res.data);
            }
        });

        viewModel.getTariffsState().observe(getViewLifecycleOwner(), res -> {
            if (res != null && res.status == Resource.Status.SUCCESS && res.data != null && !res.data.isEmpty()) {
                ConsumerModels.TariffPlan plan = res.data.get(0);
                binding.tvTariffName.setText(plan.name);
                binding.tvTariffRates.setText(String.format(
                        Locale.US,
                        "Category: %s · Base/201–400: ₹%.2f/kWh · >500 Peak Slab: ₹%.2f/kWh",
                        plan.type != null ? plan.type : "LT-IA Domestic",
                        plan.baseRate,
                        plan.peakRate
                ));
            }
        });

        if (!hasLoadedInitialBilling) {
            hasLoadedInitialBilling = true;
            loadBilling();
        }
    }

    private void loadBilling() {
        if (consumerId != null) {
            lastLoadedConsumerId = consumerId;
            viewModel.loadBillingBundle(consumerId);
        } else {
            viewModel.loadBillChartOnly();
        }
    }

    private void reconcileBillingSummaryAndRefreshState() {
        if (binding == null) return;
        boolean billsLoading = latestBillsResource != null
                && latestBillsResource.status == Resource.Status.LOADING;
        boolean predLoading = latestPredictionResource != null
                && latestPredictionResource.status == Resource.Status.LOADING;
        binding.swipeRefreshBilling.setRefreshing(billsLoading || predLoading);

        boolean hasValidPrediction = latestPredictionResource != null
                && latestPredictionResource.status == Resource.Status.SUCCESS
                && latestPredictionResource.data != null
                && latestPredictionResource.data.prediction != null
                && latestPredictionResource.data.prediction.predictedBill != null;

        if (hasValidPrediction) {
            binding.billingStateView.showContent();
            return;
        }

        if (latestBillsResource == null) {
            if (latestPredictionResource != null && latestPredictionResource.status == Resource.Status.ERROR) {
                binding.billingStateView.showError(latestPredictionResource.message, v -> loadBilling());
            }
            return;
        }

        if (latestBillsResource.status == Resource.Status.SUCCESS
                && latestBillsResource.data != null
                && !latestBillsResource.data.isEmpty()) {
            binding.billingStateView.showContent();
            ConsumerModels.BillItem b = latestBillsResource.data.get(0);
            String currency = b.currency != null ? b.currency : "INR";
            binding.tvLatestBillAmount.setText(EnergyFormatter.formatCurrencyWithCode(b.totalAmount, currency));
            binding.tvBillBreakdown.setText(String.format(
                    Locale.US,
                    "Usage: %.1f kWh · Fixed: %s · Energy: %s",
                    b.totalUsageKwh,
                    EnergyFormatter.formatCurrencyWithCode(b.baseCost, currency),
                    EnergyFormatter.formatCurrencyWithCode(b.offPeakCost > 0 ? b.offPeakCost : b.peakCost, currency)
            ));
            binding.tvBillStatus.setText(getString(
                    R.string.consumer_bill_status_fmt,
                    b.status != null ? b.status : "PENDING"
            ));
        } else if (latestBillsResource.status == Resource.Status.EMPTY && !predLoading) {
            binding.billingStateView.showContent();
            binding.tvLatestBillAmount.setText(R.string.dash_placeholder);
            binding.tvBillBreakdown.setText(R.string.consumer_bill_empty_breakdown);
            binding.tvBillStatus.setText(R.string.consumer_bill_forecast_only);
        } else if (latestBillsResource.status == Resource.Status.ERROR && !predLoading) {
            binding.billingStateView.showError(latestBillsResource.message, v -> loadBilling());
        }
    }

    private void renderBillChart(@NonNull List<ConsumerModels.BillChartPoint> items) {
        if (binding == null) return;
        if (items.isEmpty()) {
            binding.chartBillHistory.clear();
            binding.chartBillHistory.invalidate();
            return;
        }
        List<BarEntry> prevEntries = new ArrayList<>();
        List<BarEntry> predEntries = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        for (int i = 0; i < items.size(); i++) {
            ConsumerModels.BillChartPoint p = items.get(i);
            prevEntries.add(new BarEntry(i, (float) p.previous));
            predEntries.add(new BarEntry(i, p.predicted != null ? p.predicted.floatValue() : 0f));
            labels.add(p.month != null ? p.month : "");
        }

        BarDataSet prevSet = new BarDataSet(prevEntries, "Actual / Prior");
        prevSet.setColor(ContextCompat.getColor(requireContext(), R.color.pg_analytics_blue));
        prevSet.setDrawValues(false);

        BarDataSet predSet = new BarDataSet(predEntries, "AI Predicted");
        predSet.setColor(ContextCompat.getColor(requireContext(), R.color.pg_energy_primary));
        predSet.setDrawValues(false);

        BarData data = new BarData(prevSet, predSet);
        data.setBarWidth(0.38f);
        binding.chartBillHistory.getXAxis().setValueFormatter(new IndexAxisValueFormatter(labels));
        binding.chartBillHistory.setData(data);
        binding.chartBillHistory.groupBars(-0.5f, 0.16f, 0.04f);
        binding.chartBillHistory.animateY(350);
    }

    private void renderEBillPrediction(@NonNull ConsumerModels.EBillPredictionPayload data) {
        if (binding == null || data.prediction == null || data.prediction.predictedBill == null) {
            return;
        }
        binding.cardTnpdclPredictor.setVisibility(View.VISIBLE);
        binding.billingStateView.showContent();

        String accruedInr = data.currentEstimate != null
                ? EnergyFormatter.formatInrFromPaise(data.currentEstimate.totalPaise)
                : EnergyFormatter.formatInr(0);
        String predictedInr = EnergyFormatter.formatInrFromPaise(data.prediction.predictedBill.totalPaise);

        binding.tvLatestBillAmount.setText(accruedInr);
        binding.tvPredictedFinalBill.setText(String.format(Locale.US, "Predicted Final: %s", predictedInr));

        double actualKwh = data.telemetry != null ? data.telemetry.consumedKwh : 0.0;
        String prov = data.telemetry != null && data.telemetry.authoritativeProvenance != null
                ? data.telemetry.authoritativeProvenance
                : "LIVE";
        int remDays = data.cycle != null ? data.cycle.remainingDays : 0;

        binding.tvBillBreakdown.setText(String.format(
                Locale.US,
                "Current Accrued (%s): %.1f kWh · Telemetry: %s",
                data.tariffCategory != null ? data.tariffCategory : "LT-IA Domestic",
                actualKwh,
                prov
        ));

        String cycleLabel = data.cycle != null && data.cycle.label != null
                ? data.cycle.label
                : "Current Bi-Monthly Cycle";
        binding.tvBillStatus.setText(String.format(Locale.US, "%s · Ongoing Estimate", cycleLabel));

        binding.tvPredictorMeta.setText(String.format(
                Locale.US,
                "Actual: %.1f kWh · Predicted: %.1f kWh (+%.1f rem) · Daily avg: %.2f kWh/d · %d days left",
                actualKwh,
                data.prediction.predictedTotalKwh,
                data.prediction.predictedRemainingKwh,
                data.prediction.dailyAverageKwh,
                remDays
        ));

        String prevText = "No previous cycle bill";
        if (data.previousCycle != null && data.previousCycle.totalInr != null && data.previousCycle.usageKwh != null) {
            prevText = String.format(
                    Locale.US,
                    "Prev cycle: %s (%.1f kWh)",
                    EnergyFormatter.formatInr(data.previousCycle.totalInr),
                    data.previousCycle.usageKwh
            );
        }
        String branchLabel = data.prediction.predictedBill.eligibilityLabel != null
                ? data.prediction.predictedBill.eligibilityLabel
                : "LT-IA Domestic";
        binding.tvSubsidyAndPrevCycle.setText(String.format(Locale.US, "Subsidy: %s · %s", branchLabel, prevText));

        if (data.alerts != null && !data.alerts.isEmpty()) {
            ConsumerModels.BillingAlert topAlert = data.alerts.get(0);
            String title = topAlert.title != null ? topAlert.title : "Billing Alert";
            String desc = topAlert.description != null ? topAlert.description : "";
            binding.tvThresholdAlertBanner.setVisibility(View.VISIBLE);
            binding.tvThresholdAlertBanner.setText(desc.isEmpty()
                    ? title
                    : String.format(Locale.US, "%s — %s", title, desc));
        } else {
            binding.tvThresholdAlertBanner.setVisibility(View.GONE);
        }

        if (data.prediction.predictedBill.slabs != null && !data.prediction.predictedBill.slabs.isEmpty()) {
            StringBuilder sb = new StringBuilder("Slabs: ");
            for (int i = 0; i < data.prediction.predictedBill.slabs.size(); i++) {
                ConsumerModels.SlabLine slab = data.prediction.predictedBill.slabs.get(i);
                if (i > 0) sb.append(" | ");
                sb.append(slab.label)
                        .append(" (")
                        .append(String.format(Locale.US, "%.0fu", slab.consumedUnits))
                        .append("): ")
                        .append(EnergyFormatter.formatInrFromPaise(slab.chargePaise));
            }
            binding.tvSlabBreakdownDetails.setText(sb.toString());
        }
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
