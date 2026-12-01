package com.powerguard.app.ui.admin;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;
import androidx.recyclerview.widget.LinearLayoutManager;

import com.powerguard.app.R;
import com.powerguard.app.data.models.AdminModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.databinding.FragmentAdminHealthBinding;
import com.powerguard.app.viewmodel.AdminViewModel;

import java.util.Locale;

/**
 * Admin Infrastructure Health, AI Model Monitoring, Security Audit Logs, and Global Settings.
 */
public class AdminHealthFragment extends Fragment {

    private FragmentAdminHealthBinding binding;
    private AdminViewModel viewModel;
    private AuditLogAdapter auditAdapter;
    private SystemSettingAdapter settingAdapter;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentAdminHealthBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(AdminViewModel.class);

        auditAdapter = new AuditLogAdapter();
        binding.rvAuditLogs.setLayoutManager(new LinearLayoutManager(requireContext()));
        binding.rvAuditLogs.setAdapter(auditAdapter);

        settingAdapter = new SystemSettingAdapter();
        binding.rvSystemSettings.setLayoutManager(new LinearLayoutManager(requireContext()));
        binding.rvSystemSettings.setAdapter(settingAdapter);

        binding.swipeRefreshAdminHealth.setOnRefreshListener(() -> viewModel.loadHealthAuditAndSettings());

        binding.chipGroupHealthTab.setOnCheckedStateChangeListener((group, checkedIds) -> {
            if (checkedIds.contains(R.id.chipTabAuditLogs)) {
                binding.layoutHealthAiSection.setVisibility(View.GONE);
                binding.rvAuditLogs.setVisibility(View.VISIBLE);
                binding.rvSystemSettings.setVisibility(View.GONE);
            } else if (checkedIds.contains(R.id.chipTabSettings)) {
                binding.layoutHealthAiSection.setVisibility(View.GONE);
                binding.rvAuditLogs.setVisibility(View.GONE);
                binding.rvSystemSettings.setVisibility(View.VISIBLE);
            } else {
                binding.layoutHealthAiSection.setVisibility(View.VISIBLE);
                binding.rvAuditLogs.setVisibility(View.GONE);
                binding.rvSystemSettings.setVisibility(View.GONE);
            }
        });

        observeViewModel();
        viewModel.loadHealthAuditAndSettings();
    }

    private void observeViewModel() {
        viewModel.getHealthDashboardState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            binding.swipeRefreshAdminHealth.setRefreshing(res.status == Resource.Status.LOADING);
            if (res.status == Resource.Status.LOADING) {
                binding.adminHealthStateView.showLoading();
            } else if (res.status == Resource.Status.ERROR) {
                binding.adminHealthStateView.showError(res.message, v -> viewModel.loadHealthAuditAndSettings());
            } else if (res.status == Resource.Status.SUCCESS && res.data != null) {
                binding.adminHealthStateView.showContent();
                AdminModels.HealthDashboard d = res.data;
                binding.tvHealthOverall.setText(String.format(Locale.US, "%s (%d/100)", d.overall, d.score));

                double cpu = d.system != null && d.system.cpu != null ? d.system.cpu.usagePercent : 0;
                double ram = d.system != null && d.system.memory != null ? d.system.memory.usagePercent : 0;
                double apiMs = d.api != null ? d.api.avgResponseTimeMs : 0;
                double rpm = d.api != null ? d.api.requestsPerMinute : 0;
                boolean mqttOk = d.mqtt != null && d.mqtt.connected;
                boolean socketOk = d.socket != null && d.socket.connected;

                binding.tvHealthInfraDetails.setText(String.format(
                        Locale.US,
                        "CPU: %.1f%% · RAM: %.1f%% · API Avg: %.1fms (%.1f rpm)\nMQTT: %s · Socket.IO: %s",
                        cpu, ram, apiMs, rpm,
                        mqttOk ? "Connected" : "Offline",
                        socketOk ? "Connected" : "Offline"
                ));

                if (d.ai != null) {
                    StringBuilder sb = new StringBuilder(String.format(
                            Locale.US,
                            "Status: %s · Latency: %.1fms · Predictions: %d\n",
                            d.ai.status, d.ai.latencyMs, d.ai.totalPredictions
                    ));
                    if (d.ai.models != null) {
                        for (AdminModels.AiModelInfo m : d.ai.models) {
                            sb.append("• ").append(m.name).append(" ").append(m.version)
                                    .append(" (").append(m.status).append(")\n");
                        }
                    }
                    binding.tvAiModelsDetail.setText(sb.toString().trim());
                }
            }
        });

        viewModel.getAuditLogsState().observe(getViewLifecycleOwner(), res -> {
            if (res != null && res.status == Resource.Status.SUCCESS && res.data != null) {
                auditAdapter.submitList(res.data);
            }
        });

        viewModel.getSettingsState().observe(getViewLifecycleOwner(), res -> {
            if (res != null && res.status == Resource.Status.SUCCESS && res.data != null) {
                settingAdapter.submitList(res.data);
            }
        });
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
