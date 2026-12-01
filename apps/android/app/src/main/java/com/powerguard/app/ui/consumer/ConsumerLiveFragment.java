package com.powerguard.app.ui.consumer;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;
import androidx.recyclerview.widget.LinearLayoutManager;

import com.github.mikephil.charting.data.Entry;
import com.github.mikephil.charting.data.LineData;
import com.github.mikephil.charting.data.LineDataSet;
import com.github.mikephil.charting.formatter.IndexAxisValueFormatter;
import com.powerguard.app.R;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.realtime.SocketManager;
import com.powerguard.app.databinding.FragmentConsumerLiveBinding;
import com.powerguard.app.ui.components.ChartStyleHelper;
import com.powerguard.app.ui.components.DataSourceBadgeView;
import com.powerguard.app.viewmodel.ConsumerViewModel;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Live real-time power curve (MPAndroidChart) and immutable meter reading history log.
 */
public class ConsumerLiveFragment extends Fragment {

    private FragmentConsumerLiveBinding binding;
    private ConsumerViewModel viewModel;
    private ReadingHistoryAdapter historyAdapter;
    private String meterId;
    private final List<ConsumerModels.RealtimePowerPoint> livePoints = new ArrayList<>();
    private final List<ConsumerModels.MeterReading> liveHistory = new ArrayList<>();

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentConsumerLiveBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(ConsumerViewModel.class);

        ChartStyleHelper.styleLineChart(requireContext(), binding.chartRealtimePower);
        historyAdapter = new ReadingHistoryAdapter();
        binding.rvReadingHistory.setLayoutManager(new LinearLayoutManager(requireContext()));
        binding.rvReadingHistory.setAdapter(historyAdapter);

        binding.swipeRefreshLive.setOnRefreshListener(this::loadData);

        viewModel.getProfileState().observe(getViewLifecycleOwner(), res -> {
            if (res != null && res.status == Resource.Status.SUCCESS && res.data != null
                    && res.data.getConsumerProfile() != null
                    && res.data.getConsumerProfile().getMeters() != null
                    && !res.data.getConsumerProfile().getMeters().isEmpty()) {
                User.MeterSummary m = res.data.getConsumerProfile().getMeters().get(0);
                meterId = m.getId();
                SocketManager.getInstance().subscribeMeter(meterId);
                viewModel.loadLiveTelemetry(meterId, 7);
            }
        });

        viewModel.getRealtimePowerState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            binding.swipeRefreshLive.setRefreshing(res.status == Resource.Status.LOADING);
            if (res.status == Resource.Status.SUCCESS && res.data != null) {
                livePoints.clear();
                livePoints.addAll(res.data);
                renderPowerChart(livePoints);
                binding.tvLiveTimestamp.setText(getString(
                        R.string.consumer_last_updated,
                        new SimpleDateFormat("HH:mm:ss", Locale.US).format(new Date())
                ));
            }
        });

        viewModel.getMeterReadingsState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            if (res.status == Resource.Status.LOADING) {
                binding.liveStateView.showLoading();
            } else if (res.status == Resource.Status.SUCCESS && res.data != null) {
                binding.liveStateView.showContent();
                liveHistory.clear();
                liveHistory.addAll(res.data);
                historyAdapter.submitList(liveHistory);
                boolean simulated = "ESTIMATED".equalsIgnoreCase(res.data.get(0).source);
                binding.liveSourceBadge.setMode(simulated
                        ? DataSourceBadgeView.Mode.SIMULATED
                        : DataSourceBadgeView.Mode.LIVE_HARDWARE);
            } else if (res.status == Resource.Status.EMPTY) {
                binding.liveSourceBadge.setMode(DataSourceBadgeView.Mode.SIMULATED);
                binding.liveStateView.showEmpty("No hardware readings yet",
                        "Chart displays baseline series until an ESP32/PZEM-004T meter reports.");
            } else if (res.status == Resource.Status.ERROR) {
                binding.liveStateView.showError(res.message, v -> loadData());
            }
        });

        SocketManager.getInstance().getLiveReading().observe(getViewLifecycleOwner(), r -> {
            if (r == null) return;
            if (meterId != null && r.meterId != null && !meterId.equals(r.meterId)) return;
            binding.liveStateView.showContent();
            binding.liveSourceBadge.setMode("ESTIMATED".equalsIgnoreCase(r.source)
                    ? DataSourceBadgeView.Mode.SIMULATED
                    : DataSourceBadgeView.Mode.LIVE_HARDWARE);
            liveHistory.add(0, r);
            if (liveHistory.size() > 50) liveHistory.remove(liveHistory.size() - 1);
            historyAdapter.submitList(liveHistory);

            ConsumerModels.RealtimePowerPoint pt = new ConsumerModels.RealtimePowerPoint();
            pt.time = new SimpleDateFormat("HH:mm:ss", Locale.US).format(new Date());
            pt.power = r.value / 1000.0;
            livePoints.add(pt);
            if (livePoints.size() > 30) livePoints.remove(0);
            renderPowerChart(livePoints);
            binding.tvLiveTimestamp.setText(getString(R.string.consumer_last_updated, pt.time));
        });

        loadData();
    }

    private void loadData() {
        if (meterId != null) {
            viewModel.loadLiveTelemetry(meterId, 7);
        } else {
            viewModel.loadOverviewBundle();
        }
    }

    private void renderPowerChart(@NonNull List<ConsumerModels.RealtimePowerPoint> points) {
        List<Entry> entries = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        for (int i = 0; i < points.size(); i++) {
            ConsumerModels.RealtimePowerPoint p = points.get(i);
            entries.add(new Entry(i, (float) p.power));
            labels.add(p.time != null ? p.time : "");
        }
        LineDataSet dataSet = new LineDataSet(entries, "Power (kW)");
        ChartStyleHelper.applyPrimaryEnergySeriesStyle(requireContext(), dataSet);
        binding.chartRealtimePower.getXAxis().setValueFormatter(new IndexAxisValueFormatter(labels));
        binding.chartRealtimePower.setData(new LineData(dataSet));
        binding.chartRealtimePower.animateX(350);
    }

    @Override
    public void onDestroyView() {
        if (meterId != null) {
            SocketManager.getInstance().unsubscribeMeter(meterId);
        }
        super.onDestroyView();
        binding = null;
    }
}
