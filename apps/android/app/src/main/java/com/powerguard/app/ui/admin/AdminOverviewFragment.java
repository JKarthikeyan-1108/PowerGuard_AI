package com.powerguard.app.ui.admin;

import android.graphics.Color;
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
import com.github.mikephil.charting.data.PieData;
import com.github.mikephil.charting.data.PieDataSet;
import com.github.mikephil.charting.data.PieEntry;
import com.github.mikephil.charting.formatter.IndexAxisValueFormatter;
import com.powerguard.app.R;
import com.powerguard.app.data.models.AdminModels;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.UtilityModels;
import com.powerguard.app.databinding.FragmentAdminOverviewBinding;
import com.powerguard.app.ui.components.ChartStyleHelper;
import com.powerguard.app.utils.MotionUtils;
import com.powerguard.app.viewmodel.AdminViewModel;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/**
 * Admin system overview: platform KPIs, theft statistics, risk distribution, and AI summary.
 */
public class AdminOverviewFragment extends Fragment {

    private FragmentAdminOverviewBinding binding;
    private AdminViewModel viewModel;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentAdminOverviewBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(AdminViewModel.class);

        ChartStyleHelper.styleBarChart(requireContext(), binding.chartAdminTheftStats);
        configurePieChart();

        binding.swipeRefreshAdmin.setOnRefreshListener(() -> viewModel.loadOverviewBundle());
        observeViewModel();
        MotionUtils.animateCardEntrance(binding.kpiAdminMeters, 0);
        MotionUtils.animateCardEntrance(binding.kpiAdminConsumers, 1);
        MotionUtils.animateCardEntrance(binding.kpiAdminAlerts, 2);
        MotionUtils.animateCardEntrance(binding.kpiAdminHealthScore, 3);
        viewModel.loadOverviewBundle();
    }

    private void configurePieChart() {
        binding.chartAdminRiskPie.getDescription().setEnabled(false);
        binding.chartAdminRiskPie.setDrawHoleEnabled(true);
        binding.chartAdminRiskPie.setHoleColor(Color.TRANSPARENT);
        binding.chartAdminRiskPie.setEntryLabelColor(ContextCompat.getColor(requireContext(), R.color.pg_text_primary));
        binding.chartAdminRiskPie.getLegend().setTextColor(ContextCompat.getColor(requireContext(), R.color.pg_text_secondary));
    }

    private void observeViewModel() {
        viewModel.getOverviewState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            binding.swipeRefreshAdmin.setRefreshing(res.status == Resource.Status.LOADING);
            if (res.status == Resource.Status.LOADING) {
                binding.adminOverviewStateView.showLoading();
            } else if (res.status == Resource.Status.ERROR) {
                binding.adminOverviewStateView.showError(res.message, v -> viewModel.loadOverviewBundle());
            } else if (res.status == Resource.Status.SUCCESS && res.data != null) {
                binding.adminOverviewStateView.showContent();
                ConsumerModels.DashboardOverview o = res.data;
                binding.kpiAdminMeters.setValue(String.valueOf(o.totalMeters));
                binding.kpiAdminConsumers.setValue(String.valueOf(o.totalConsumers));
                binding.kpiAdminAlerts.setValue(String.valueOf(o.activeAlerts));
            }
        });

        viewModel.getChartsState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status != Resource.Status.SUCCESS || res.data == null) return;
            if (res.data.theftTrendData != null) {
                renderTheftBarChart(res.data.theftTrendData);
            }
            if (res.data.riskDistribution != null) {
                renderRiskPieChart(res.data.riskDistribution);
            }
        });

        viewModel.getHealthDashboardState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status != Resource.Status.SUCCESS || res.data == null) return;
            AdminModels.HealthDashboard d = res.data;
            binding.kpiAdminHealthScore.setValue(String.valueOf(d.score));
            if (d.ai != null) {
                binding.tvAdminAiSummary.setText(String.format(
                        Locale.US,
                        "AI Engine: %s · Models Loaded: %d · Predictions: %d · Avg Inference: %.1f ms",
                        d.ai.status, d.ai.modelsLoaded, d.ai.totalPredictions, d.ai.avgInferenceTimeMs
                ));
            }
        });
    }

    private void renderTheftBarChart(@NonNull List<UtilityModels.TheftTrendPoint> points) {
        List<BarEntry> detected = new ArrayList<>();
        List<BarEntry> resolved = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        for (int i = 0; i < points.size(); i++) {
            UtilityModels.TheftTrendPoint p = points.get(i);
            detected.add(new BarEntry(i, p.detected));
            resolved.add(new BarEntry(i, p.resolved));
            labels.add(p.month != null ? p.month : "");
        }

        BarDataSet dSet = new BarDataSet(detected, "Detected");
        dSet.setColor(ContextCompat.getColor(requireContext(), R.color.pg_status_critical));
        dSet.setDrawValues(false);

        BarDataSet rSet = new BarDataSet(resolved, "Resolved");
        rSet.setColor(ContextCompat.getColor(requireContext(), R.color.pg_energy_primary));
        rSet.setDrawValues(false);

        BarData data = new BarData(dSet, rSet);
        data.setBarWidth(0.38f);
        binding.chartAdminTheftStats.getXAxis().setValueFormatter(new IndexAxisValueFormatter(labels));
        binding.chartAdminTheftStats.setData(data);
        binding.chartAdminTheftStats.groupBars(-0.5f, 0.16f, 0.04f);
        binding.chartAdminTheftStats.animateY(350);
    }

    private void renderRiskPieChart(@NonNull List<UtilityModels.RiskSlice> slices) {
        List<PieEntry> entries = new ArrayList<>();
        for (UtilityModels.RiskSlice s : slices) {
            entries.add(new PieEntry((float) s.value, s.name != null ? s.name : ""));
        }
        PieDataSet dataSet = new PieDataSet(entries, "");
        dataSet.setColors(Arrays.asList(
                ContextCompat.getColor(requireContext(), R.color.pg_energy_primary),
                ContextCompat.getColor(requireContext(), R.color.pg_analytics_blue),
                ContextCompat.getColor(requireContext(), R.color.pg_status_warning),
                ContextCompat.getColor(requireContext(), R.color.pg_status_critical)
        ));
        dataSet.setValueTextColor(Color.WHITE);
        dataSet.setValueTextSize(11f);
        binding.chartAdminRiskPie.setData(new PieData(dataSet));
        binding.chartAdminRiskPie.animateY(350);
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
