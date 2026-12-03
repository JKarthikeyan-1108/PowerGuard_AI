package com.powerguard.app.ui.utility;

import android.content.Intent;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;
import androidx.recyclerview.widget.LinearLayoutManager;

import com.github.mikephil.charting.data.BarData;
import com.github.mikephil.charting.data.BarDataSet;
import com.github.mikephil.charting.data.BarEntry;
import com.github.mikephil.charting.formatter.IndexAxisValueFormatter;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.powerguard.app.R;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.UtilityModels;
import com.powerguard.app.databinding.FragmentUtilityOverviewBinding;
import com.powerguard.app.ui.components.ChartStyleHelper;
import com.powerguard.app.utils.EnergyFormatter;
import com.powerguard.app.utils.MotionUtils;
import com.powerguard.app.viewmodel.UtilityViewModel;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Utility Officer hub: grid KPIs, theft trend analytics, CSV export,
 * smart meter live inspection, and searchable consumer directory.
 */
public class UtilityOverviewFragment extends Fragment {

    private FragmentUtilityOverviewBinding binding;
    private UtilityViewModel viewModel;
    private UtilityMeterAdapter meterAdapter;
    private ConsumerDirectoryAdapter consumerAdapter;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentUtilityOverviewBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(UtilityViewModel.class);

        ChartStyleHelper.styleBarChart(requireContext(), binding.chartUtilityTheftTrend);

        meterAdapter = new UtilityMeterAdapter(meter -> viewModel.loadMeterReadings(meter.id));
        binding.rvUtilityMeters.setLayoutManager(new LinearLayoutManager(requireContext()));
        binding.rvUtilityMeters.setAdapter(meterAdapter);

        consumerAdapter = new ConsumerDirectoryAdapter(consumer -> viewModel.loadConsumerDetail(consumer.id));
        binding.rvUtilityConsumers.setLayoutManager(new LinearLayoutManager(requireContext()));
        binding.rvUtilityConsumers.setAdapter(consumerAdapter);

        binding.swipeRefreshUtility.setOnRefreshListener(() -> viewModel.loadOverviewBundle(currentSearch()));
        binding.btnExportAlertsCsv.setOnClickListener(v -> viewModel.exportAlertsCsv());
        binding.etSearchConsumers.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_SEARCH) {
                viewModel.searchConsumers(currentSearch());
                return true;
            }
            return false;
        });

        observeViewModel();
        MotionUtils.animateCardEntrance(binding.kpiTotalMeters, 0);
        MotionUtils.animateCardEntrance(binding.kpiTotalConsumers, 1);
        MotionUtils.animateCardEntrance(binding.kpiUtilityAlerts, 2);
        MotionUtils.animateCardEntrance(binding.kpiTheftEvents, 3);
        viewModel.loadOverviewBundle(null);
    }

    private String currentSearch() {
        return binding.etSearchConsumers.getText() != null
                ? binding.etSearchConsumers.getText().toString().trim() : null;
    }

    private void observeViewModel() {
        viewModel.getOverviewState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            binding.swipeRefreshUtility.setRefreshing(res.status == Resource.Status.LOADING);
            if (res.status == Resource.Status.LOADING) {
                binding.utilityStateView.showLoading();
            } else if (res.status == Resource.Status.ERROR) {
                binding.utilityStateView.showError(res.message, v -> viewModel.loadOverviewBundle(currentSearch()));
            } else if (res.status == Resource.Status.SUCCESS && res.data != null) {
                binding.utilityStateView.showContent();
                ConsumerModels.DashboardOverview o = res.data;
                binding.kpiTotalMeters.setValue(String.valueOf(o.totalMeters));
                binding.kpiTotalConsumers.setValue(String.valueOf(o.totalConsumers));
                binding.kpiUtilityAlerts.setValue(String.valueOf(o.activeAlerts));
                binding.kpiTheftEvents.setValue(String.valueOf(o.highRiskTheftsLast30Days));
            }
        });

        viewModel.getChartsState().observe(getViewLifecycleOwner(), res -> {
            if (res != null && res.status == Resource.Status.SUCCESS && res.data != null
                    && res.data.theftTrendData != null) {
                renderTheftTrendChart(res.data.theftTrendData);
            }
        });

        viewModel.getMetersState().observe(getViewLifecycleOwner(), res -> {
            if (res != null && res.status == Resource.Status.SUCCESS && res.data != null) {
                meterAdapter.submitList(res.data);
            }
        });

        viewModel.getConsumersState().observe(getViewLifecycleOwner(), res -> {
            if (res != null && res.status == Resource.Status.SUCCESS && res.data != null) {
                consumerAdapter.submitList(res.data);
            }
        });

        viewModel.getConsumerDetailState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status != Resource.Status.SUCCESS || res.data == null) return;
            UtilityModels.ConsumerDirectoryItem c = res.data;
            String name = c.user != null ? c.user.getFullName() : "Consumer";
            String email = c.user != null && c.user.getEmail() != null ? c.user.getEmail() : "—";
            String phone = c.user != null && c.user.getPhone() != null ? c.user.getPhone() : "—";
            String msg = String.format(
                    Locale.US,
                    "Account: %s\nEmail: %s\nPhone: %s\nAddress: %s, %s\nTariff: $%.2f/kWh (%s)\nMeters: %d",
                    c.accountNumber, email, phone, c.address, c.city,
                    c.tariffRate, c.connectionType, c.meters != null ? c.meters.size() : 0
            );
            new MaterialAlertDialogBuilder(requireContext())
                    .setTitle(name)
                    .setMessage(msg)
                    .setPositiveButton(android.R.string.ok, null)
                    .show();
            viewModel.consumeConsumerDetail();
        });

        viewModel.getSelectedMeterReadingsState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status == Resource.Status.LOADING) return;
            String message;
            if (res.status == Resource.Status.SUCCESS && res.data != null && !res.data.isEmpty()) {
                ConsumerModels.MeterReading r = res.data.get(res.data.size() - 1);
                message = String.format(
                        Locale.US,
                        "Latest Reading (%s)\nVoltage: %s V\nCurrent: %s A\nPower: %s kW\nFrequency: %s Hz\nPower Factor: %s\nAnomaly: %s",
                        r.timestamp != null ? r.timestamp : "—",
                        EnergyFormatter.formatVoltage(r.voltage != null ? r.voltage : 0.0),
                        EnergyFormatter.formatCurrent(r.current != null ? r.current : 0.0),
                        EnergyFormatter.formatPowerKw(r.value),
                        EnergyFormatter.formatFrequency(r.frequency != null ? r.frequency : 50.0),
                        EnergyFormatter.formatPowerFactor(r.powerFactor != null ? r.powerFactor : 0.0),
                        r.isAnomaly ? "YES (Flagged)" : "No"
                );
            } else {
                message = res.message != null ? res.message : "No readings recorded for this meter.";
            }
            new MaterialAlertDialogBuilder(requireContext())
                    .setTitle("Live Meter Telemetry")
                    .setMessage(message)
                    .setPositiveButton(android.R.string.ok, null)
                    .show();
            viewModel.consumeMeterReadings();
        });

        viewModel.getCsvExportState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status == Resource.Status.LOADING) return;
            if (res.status == Resource.Status.SUCCESS && res.data != null) {
                Intent share = new Intent(Intent.ACTION_SEND);
                share.setType("text/csv");
                share.putExtra(Intent.EXTRA_SUBJECT, "PowerGuard Alerts Report CSV");
                share.putExtra(Intent.EXTRA_TEXT, res.data);
                startActivity(Intent.createChooser(share, "Export Alerts CSV"));
            } else if (res.status == Resource.Status.ERROR) {
                Toast.makeText(requireContext(), res.message, Toast.LENGTH_SHORT).show();
            }
            viewModel.consumeCsvExport();
        });
    }

    private void renderTheftTrendChart(@NonNull List<UtilityModels.TheftTrendPoint> points) {
        List<BarEntry> detected = new ArrayList<>();
        List<BarEntry> resolved = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        for (int i = 0; i < points.size(); i++) {
            UtilityModels.TheftTrendPoint p = points.get(i);
            detected.add(new BarEntry(i, p.detected));
            resolved.add(new BarEntry(i, p.resolved));
            labels.add(p.month != null ? p.month : "");
        }

        BarDataSet detectedSet = new BarDataSet(detected, "Detected");
        detectedSet.setColor(ContextCompat.getColor(requireContext(), R.color.pg_status_critical));
        detectedSet.setDrawValues(false);

        BarDataSet resolvedSet = new BarDataSet(resolved, "Resolved");
        resolvedSet.setColor(ContextCompat.getColor(requireContext(), R.color.pg_energy_primary));
        resolvedSet.setDrawValues(false);

        BarData data = new BarData(detectedSet, resolvedSet);
        data.setBarWidth(0.38f);
        binding.chartUtilityTheftTrend.getXAxis().setValueFormatter(new IndexAxisValueFormatter(labels));
        binding.chartUtilityTheftTrend.setData(data);
        binding.chartUtilityTheftTrend.groupBars(-0.5f, 0.16f, 0.04f);
        binding.chartUtilityTheftTrend.animateY(350);
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
