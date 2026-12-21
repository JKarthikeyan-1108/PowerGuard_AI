package com.powerguard.app.ui.consumer;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;
import androidx.navigation.Navigation;

import com.powerguard.app.PowerGuardApp;
import com.powerguard.app.R;
import com.powerguard.app.data.demo.DemoDataProvider;
import com.powerguard.app.data.local.MeterCacheEntity;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.realtime.SocketManager;
import com.powerguard.app.databinding.FragmentConsumerOverviewBinding;
import com.powerguard.app.ui.components.DataSourceBadgeView;
import com.powerguard.app.utils.EnergyFormatter;
import com.powerguard.app.utils.MotionUtils;
import com.powerguard.app.viewmodel.ConsumerViewModel;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Consumer primary dashboard displaying live electrical metrics, efficiency score,
 * bill prediction, theft alert summary, and AI recommendation preview.
 */
public class ConsumerOverviewFragment extends Fragment {

    private FragmentConsumerOverviewBinding binding;
    private ConsumerViewModel viewModel;
    private String primaryMeterId;
    private boolean hasDirectMeterReading;
    @Nullable
    private List<MeterCacheEntity> latestCachedMeters;
    @Nullable
    private List<ConsumerModels.RealtimePowerPoint> latestRealtimePoints;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentConsumerOverviewBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(ConsumerViewModel.class);

        String cachedName = PowerGuardApp.getInstance().getSessionManager().getUserName();
        binding.tvGreeting.setText(getString(
                R.string.consumer_greeting,
                cachedName != null && !cachedName.isEmpty() ? cachedName : "Consumer"
        ));

        binding.swipeRefresh.setOnRefreshListener(() -> refreshAll());
        binding.cardBillPrediction.setOnClickListener(v ->
                Navigation.findNavController(v).navigate(R.id.nav_billing));
        binding.cardActiveAlerts.setOnClickListener(v ->
                Navigation.findNavController(v).navigate(R.id.nav_analytics));
        binding.cardTopRecommendation.setOnClickListener(v ->
                Navigation.findNavController(v).navigate(R.id.nav_analytics));

        observeViewModel();
        animateDashboardCards();
        refreshAll();
    }

    private void animateDashboardCards() {
        MotionUtils.animateCardEntrance(binding.kpiVoltage, 0);
        MotionUtils.animateCardEntrance(binding.kpiCurrent, 1);
        MotionUtils.animateCardEntrance(binding.kpiPower, 2);
        MotionUtils.animateCardEntrance(binding.kpiEnergy, 3);
        MotionUtils.animateCardEntrance(binding.kpiFrequency, 4);
        MotionUtils.animateCardEntrance(binding.kpiPowerFactor, 5);
    }

    private void refreshAll() {
        viewModel.loadOverviewBundle();
        if (primaryMeterId != null) {
            viewModel.loadLiveTelemetry(primaryMeterId, 1);
        }
    }

    private void observeViewModel() {
        viewModel.getProfileState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status != Resource.Status.SUCCESS || res.data == null) return;
            User user = res.data;
            binding.tvGreeting.setText(getString(R.string.consumer_greeting, user.getFirstName() != null ? user.getFirstName() : user.getFullName()));
            if (user.getConsumerProfile() != null && user.getConsumerProfile().getMeters() != null
                    && !user.getConsumerProfile().getMeters().isEmpty()) {
                User.MeterSummary meter = user.getConsumerProfile().getMeters().get(0);
                primaryMeterId = meter.getId();
                binding.tvMeterSerial.setText(getString(R.string.consumer_meter_label,
                        meter.getSerialNumber() != null ? meter.getSerialNumber() : meter.getId()));
                viewModel.loadLiveTelemetry(primaryMeterId, 1);
            } else {
                binding.tvMeterSerial.setText(getString(R.string.consumer_meter_label, "Unassigned"));
            }
        });

        viewModel.getOverviewState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            binding.swipeRefresh.setRefreshing(res.status == Resource.Status.LOADING);
            if (res.status == Resource.Status.LOADING) {
                binding.overviewStateView.showLoading();
            } else if (res.status == Resource.Status.ERROR) {
                binding.overviewStateView.showError(res.message, v -> refreshAll());
                applyCachedMetersIfOverviewErrored();
            } else if (res.status == Resource.Status.SUCCESS && res.data != null) {
                binding.overviewStateView.showContent();
                ConsumerModels.DashboardOverview o = res.data;
                binding.kpiEnergy.setValue(EnergyFormatter.formatEnergyKwh(o.totalConsumptionLast30Days));
                binding.tvPredictedBill.setText(EnergyFormatter.formatInr(o.predictedBill));
                binding.tvAvgDailyUsage.setText(getString(
                        R.string.consumer_avg_daily_fmt,
                        EnergyFormatter.formatEnergyKwh(o.avgDailyUsage)
                ));
                binding.tvActiveAlertsCount.setText(String.valueOf(o.activeAlerts));
                if (o.activeAlerts > 0) {
                    MotionUtils.pulseAttention(binding.cardActiveAlerts);
                }
                binding.tvAlertSummaryNote.setText(o.activeAlerts > 0
                        ? getResources().getQuantityString(R.plurals.consumer_alerts_active, o.activeAlerts, o.activeAlerts)
                        : getString(R.string.consumer_alerts_none));
                updateTimestamp();
            }
        });

        viewModel.getMeterReadingsState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            if (res.status == Resource.Status.SUCCESS && res.data != null && !res.data.isEmpty()) {
                hasDirectMeterReading = true;
                ConsumerModels.MeterReading r = res.data.get(0);
                boolean simulated = "ESTIMATED".equalsIgnoreCase(r.source);
                binding.overviewSourceBadge.setMode(simulated
                        ? DataSourceBadgeView.Mode.SIMULATED
                        : DataSourceBadgeView.Mode.LIVE_HARDWARE);

                double v = r.voltage != null ? r.voltage : 0.0;
                double c = r.current != null ? r.current : 0.0;
                double pf = r.powerFactor != null ? r.powerFactor : 0.0;
                double f = r.frequency != null ? r.frequency : 50.0;
                double watts = (v > 0 && c > 0) ? (v * c * (pf > 0 ? pf : 1.0)) : r.value;

                binding.kpiVoltage.setValue(EnergyFormatter.formatVoltage(v));
                binding.kpiCurrent.setValue(EnergyFormatter.formatCurrent(c));
                binding.kpiPower.setValue(EnergyFormatter.formatPowerKw(watts));
                binding.kpiFrequency.setValue(EnergyFormatter.formatFrequency(f));
                binding.kpiPowerFactor.setValue(EnergyFormatter.formatPowerFactor(pf));
                updateTimestamp();
            } else if (res.status == Resource.Status.EMPTY || res.status == Resource.Status.ERROR) {
                hasDirectMeterReading = false;
                applyRealtimePowerFallbackIfNeeded();
            }
        });

        viewModel.getRealtimePowerState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status != Resource.Status.SUCCESS || res.data == null || res.data.isEmpty()) {
                return;
            }
            latestRealtimePoints = res.data;
            applyRealtimePowerFallbackIfNeeded();
        });

        viewModel.getRecommendationsState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status != Resource.Status.SUCCESS || res.data == null) return;
            ConsumerModels.RecommendationsPayload payload = res.data;
            if (payload.efficiencyScore != null) {
                binding.tvEfficiencyScore.setText(getString(
                        R.string.consumer_efficiency_score_fmt,
                        payload.efficiencyScore
                ));
                binding.progressEfficiency.setProgressCompat(payload.efficiencyScore, true);
                binding.tvEfficiencyHint.setText(
                        (payload.isSimulated || DemoDataProvider.isDemoMode())
                                ? R.string.consumer_efficiency_hint_simulated
                                : R.string.consumer_efficiency_hint_active
                );
            } else {
                binding.tvEfficiencyScore.setText(R.string.dash_placeholder);
                binding.progressEfficiency.setProgressCompat(0, false);
                binding.tvEfficiencyHint.setText(R.string.consumer_efficiency_hint_awaiting);
            }

            if (payload.recommendations != null && !payload.recommendations.isEmpty()) {
                ConsumerModels.RecommendationItem top = payload.recommendations.get(0);
                binding.tvTopRecTitle.setText(top.title);
                binding.tvTopRecBody.setText(top.content);
            }
        });

        viewModel.observeCachedMeters().observe(getViewLifecycleOwner(), cached -> {
            latestCachedMeters = cached;
            applyCachedMetersIfOverviewErrored();
        });

        SocketManager.getInstance().getLiveReading().observe(getViewLifecycleOwner(), r -> {
            if (r == null) return;
            if (primaryMeterId != null && r.meterId != null && !primaryMeterId.equals(r.meterId)) return;
            hasDirectMeterReading = true;
            binding.overviewSourceBadge.setMode("ESTIMATED".equalsIgnoreCase(r.source)
                    ? DataSourceBadgeView.Mode.SIMULATED
                    : DataSourceBadgeView.Mode.LIVE_HARDWARE);
            double v = r.voltage != null ? r.voltage : 0.0;
            double c = r.current != null ? r.current : 0.0;
            double pf = r.powerFactor != null ? r.powerFactor : 0.0;
            double f = r.frequency != null ? r.frequency : 50.0;
            double watts = (v > 0 && c > 0) ? (v * c * (pf > 0 ? pf : 1.0)) : r.value;
            binding.kpiVoltage.setValue(EnergyFormatter.formatVoltage(v));
            binding.kpiCurrent.setValue(EnergyFormatter.formatCurrent(c));
            binding.kpiPower.setValue(EnergyFormatter.formatPowerKw(watts));
            binding.kpiFrequency.setValue(EnergyFormatter.formatFrequency(f));
            binding.kpiPowerFactor.setValue(EnergyFormatter.formatPowerFactor(pf));
            updateTimestamp();
        });
    }

    private void applyRealtimePowerFallbackIfNeeded() {
        if (binding == null || hasDirectMeterReading
                || latestRealtimePoints == null || latestRealtimePoints.isEmpty()) {
            return;
        }
        ConsumerModels.RealtimePowerPoint latest = latestRealtimePoints.get(latestRealtimePoints.size() - 1);
        binding.overviewSourceBadge.setMode(DemoDataProvider.isDemoMode()
                ? DataSourceBadgeView.Mode.SIMULATED
                : DataSourceBadgeView.Mode.LIVE_HARDWARE);
        binding.kpiVoltage.setValue(EnergyFormatter.formatVoltage(latest.voltage));
        binding.kpiCurrent.setValue(EnergyFormatter.formatCurrent(latest.current));
        binding.kpiPower.setValue(String.format(Locale.US, "%.2f", Double.isFinite(latest.power) ? latest.power : 0.0));
        binding.kpiFrequency.setValue(getString(R.string.dash_placeholder));
        binding.kpiPowerFactor.setValue(getString(R.string.dash_placeholder));
    }

    private void applyCachedMetersIfOverviewErrored() {
        if (binding == null || latestCachedMeters == null || latestCachedMeters.isEmpty()) {
            return;
        }
        Resource<ConsumerModels.DashboardOverview> current = viewModel.getOverviewState().getValue();
        if (current != null && current.status == Resource.Status.ERROR) {
            MeterCacheEntity c = latestCachedMeters.get(0);
            binding.overviewSourceBadge.setMode(DataSourceBadgeView.Mode.CACHED);
            binding.kpiVoltage.setValue(EnergyFormatter.formatVoltage(c.voltage));
            binding.kpiCurrent.setValue(EnergyFormatter.formatCurrent(c.current));
            binding.kpiPower.setValue(EnergyFormatter.formatPowerKw(c.powerWatts));
            binding.kpiFrequency.setValue(EnergyFormatter.formatFrequency(c.frequency));
            binding.kpiPowerFactor.setValue(EnergyFormatter.formatPowerFactor(c.powerFactor));
            binding.overviewStateView.showStaleBanner(
                    new SimpleDateFormat("HH:mm", Locale.US).format(new Date(c.cachedAtEpochMs))
            );
        }
    }

    private void updateTimestamp() {
        String now = new SimpleDateFormat("HH:mm:ss", Locale.US).format(new Date());
        binding.tvOverviewLastUpdated.setText(getString(R.string.consumer_last_updated, now));
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
