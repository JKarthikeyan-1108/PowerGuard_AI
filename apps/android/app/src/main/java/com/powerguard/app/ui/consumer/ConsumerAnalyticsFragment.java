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
import androidx.recyclerview.widget.LinearLayoutManager;

import com.github.mikephil.charting.data.BarData;
import com.github.mikephil.charting.data.BarDataSet;
import com.github.mikephil.charting.data.BarEntry;
import com.github.mikephil.charting.formatter.IndexAxisValueFormatter;
import com.powerguard.app.R;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.databinding.FragmentConsumerAnalyticsBinding;
import com.powerguard.app.ui.components.ChartStyleHelper;
import com.powerguard.app.viewmodel.ConsumerViewModel;

import java.util.ArrayList;
import java.util.List;

/**
 * Consumer analytics (daily/weekly/monthly consumption), AI recommendations,
 * Copilot Q&A, and theft/grid alert feed.
 */
public class ConsumerAnalyticsFragment extends Fragment {

    private FragmentConsumerAnalyticsBinding binding;
    private ConsumerViewModel viewModel;
    private RecommendationAdapter recommendationAdapter;
    private AlertAdapter alertAdapter;
    private List<ConsumerModels.ConsumptionPoint> cachedDailyPoints = new ArrayList<>();

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentConsumerAnalyticsBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(ConsumerViewModel.class);

        ChartStyleHelper.styleBarChart(requireContext(), binding.chartConsumption);

        recommendationAdapter = new RecommendationAdapter();
        binding.rvRecommendations.setLayoutManager(new LinearLayoutManager(requireContext()));
        binding.rvRecommendations.setAdapter(recommendationAdapter);

        alertAdapter = new AlertAdapter();
        binding.rvAlerts.setLayoutManager(new LinearLayoutManager(requireContext()));
        binding.rvAlerts.setAdapter(alertAdapter);

        binding.swipeRefreshAnalytics.setOnRefreshListener(() -> viewModel.loadAnalyticsBundle());

        binding.chipGroupPeriod.setOnCheckedStateChangeListener((group, checkedIds) -> {
            if (checkedIds.contains(R.id.chipWeekly)) {
                renderAggregatedConsumption(7, "W");
            } else if (checkedIds.contains(R.id.chipMonthly)) {
                renderAggregatedConsumption(30, "M");
            } else {
                renderDailyConsumption(cachedDailyPoints);
            }
        });

        binding.btnAskCopilot.setOnClickListener(v -> {
            String prompt = binding.etCopilotPrompt.getText() != null
                    ? binding.etCopilotPrompt.getText().toString().trim() : "";
            if (!prompt.isEmpty()) {
                viewModel.askCopilot(prompt);
            }
        });

        observeViewModel();
        viewModel.loadAnalyticsBundle();
    }

    private void observeViewModel() {
        viewModel.getConsumptionState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            binding.swipeRefreshAnalytics.setRefreshing(res.status == Resource.Status.LOADING);
            if (res.status == Resource.Status.LOADING) {
                binding.analyticsStateView.showLoading();
            } else if (res.status == Resource.Status.ERROR) {
                binding.analyticsStateView.showError(res.message, v -> viewModel.loadAnalyticsBundle());
            } else if (res.status == Resource.Status.SUCCESS && res.data != null) {
                binding.analyticsStateView.showContent();
                cachedDailyPoints = res.data;
                renderDailyConsumption(cachedDailyPoints);
            }
        });

        viewModel.getRecommendationsState().observe(getViewLifecycleOwner(), res -> {
            if (res != null && res.status == Resource.Status.SUCCESS && res.data != null
                    && res.data.recommendations != null) {
                recommendationAdapter.submitList(res.data.recommendations);
            }
        });

        viewModel.getAlertsState().observe(getViewLifecycleOwner(), res -> {
            if (res != null && res.status == Resource.Status.SUCCESS && res.data != null) {
                alertAdapter.submitList(res.data);
            }
        });

        viewModel.getCopilotState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            if (res.status == Resource.Status.LOADING) {
                binding.btnAskCopilot.setEnabled(false);
            } else {
                binding.btnAskCopilot.setEnabled(true);
                binding.tvCopilotReply.setVisibility(View.VISIBLE);
                if (res.status == Resource.Status.SUCCESS && res.data != null) {
                    binding.tvCopilotReply.setText(res.data.getDisplayReply());
                } else if (res.status == Resource.Status.ERROR) {
                    binding.tvCopilotReply.setText(res.message);
                }
            }
        });
    }

    private void renderDailyConsumption(@NonNull List<ConsumerModels.ConsumptionPoint> points) {
        if (points.isEmpty()) return;
        List<BarEntry> entries = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        for (int i = 0; i < points.size(); i++) {
            entries.add(new BarEntry(i, (float) points.get(i).usage));
            labels.add(points.get(i).day != null ? points.get(i).day : String.valueOf(i + 1));
        }
        applyBarChart(entries, labels, "Daily kWh");
    }

    private void renderAggregatedConsumption(int bucketSize, @NonNull String prefix) {
        if (cachedDailyPoints.isEmpty()) return;
        List<BarEntry> entries = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        int bucketIndex = 0;
        for (int i = 0; i < cachedDailyPoints.size(); i += bucketSize) {
            double sum = 0;
            for (int j = i; j < Math.min(i + bucketSize, cachedDailyPoints.size()); j++) {
                sum += cachedDailyPoints.get(j).usage;
            }
            entries.add(new BarEntry(bucketIndex, (float) sum));
            labels.add(prefix + (bucketIndex + 1));
            bucketIndex++;
        }
        applyBarChart(entries, labels, "Aggregated kWh");
    }

    private void applyBarChart(List<BarEntry> entries, List<String> labels, String legendLabel) {
        BarDataSet dataSet = new BarDataSet(entries, legendLabel);
        dataSet.setColor(ContextCompat.getColor(requireContext(), R.color.pg_analytics_blue));
        dataSet.setDrawValues(false);
        binding.chartConsumption.getXAxis().setValueFormatter(new IndexAxisValueFormatter(labels));
        binding.chartConsumption.setData(new BarData(dataSet));
        binding.chartConsumption.animateY(350);
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
