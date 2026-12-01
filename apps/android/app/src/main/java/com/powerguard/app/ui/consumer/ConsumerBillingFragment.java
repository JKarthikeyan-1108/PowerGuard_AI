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

        ChartStyleHelper.styleBarChart(requireContext(), binding.chartBillHistory);
        binding.swipeRefreshBilling.setOnRefreshListener(this::loadBilling);

        viewModel.getProfileState().observe(getViewLifecycleOwner(), res -> {
            if (res != null && res.status == Resource.Status.SUCCESS && res.data != null
                    && res.data.getConsumerProfile() != null) {
                consumerId = res.data.getConsumerProfile().getId();
                viewModel.loadBillingBundle(consumerId);
            }
        });

        viewModel.getBillsState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            binding.swipeRefreshBilling.setRefreshing(res.status == Resource.Status.LOADING);
            if (res.status == Resource.Status.SUCCESS && res.data != null && !res.data.isEmpty()) {
                binding.billingStateView.showContent();
                ConsumerModels.BillItem b = res.data.get(0);
                binding.tvLatestBillAmount.setText(EnergyFormatter.formatCurrency(b.totalAmount));
                binding.tvBillBreakdown.setText(String.format(
                        Locale.US,
                        "Usage: %.1f kWh · Peak: %s · Off-Peak: %s",
                        b.totalUsageKwh,
                        EnergyFormatter.formatCurrency(b.peakCost),
                        EnergyFormatter.formatCurrency(b.offPeakCost)
                ));
                binding.tvBillStatus.setText(getString(
                        R.string.consumer_bill_status_fmt,
                        b.status != null ? b.status : "PENDING"
                ));
            } else if (res.status == Resource.Status.EMPTY) {
                binding.billingStateView.showContent();
                binding.tvLatestBillAmount.setText(R.string.dash_placeholder);
                binding.tvBillBreakdown.setText(R.string.consumer_bill_empty_breakdown);
                binding.tvBillStatus.setText(R.string.consumer_bill_forecast_only);
            } else if (res.status == Resource.Status.ERROR) {
                binding.billingStateView.showError(res.message, v -> loadBilling());
            }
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
                        "Base: $%.2f/kWh · Peak (%d:00–%d:00): $%.2f · Off-Peak: $%.2f",
                        plan.baseRate, plan.peakStartHour, plan.peakEndHour, plan.peakRate, plan.offPeakRate
                ));
            }
        });

        loadBilling();
    }

    private void loadBilling() {
        if (consumerId != null) {
            viewModel.loadBillingBundle(consumerId);
        } else {
            viewModel.loadBillChartOnly();
        }
    }

    private void renderBillChart(@NonNull List<ConsumerModels.BillChartPoint> items) {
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

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
