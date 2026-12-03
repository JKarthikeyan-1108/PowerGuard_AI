package com.powerguard.app.ui.admin;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;
import androidx.recyclerview.widget.LinearLayoutManager;

import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.powerguard.app.data.models.AdminModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.UtilityModels;
import com.powerguard.app.databinding.FragmentAdminDevicesBinding;
import com.powerguard.app.viewmodel.AdminViewModel;

import java.util.Locale;

/**
 * Admin smart meter & device fleet control: remote restart, heartbeat/connection logs, and status updates.
 */
public class AdminDevicesFragment extends Fragment {

    private FragmentAdminDevicesBinding binding;
    private AdminViewModel viewModel;
    private AdminDeviceAdapter adapter;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentAdminDevicesBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(AdminViewModel.class);

        adapter = new AdminDeviceAdapter(new AdminDeviceAdapter.DeviceActionListener() {
            @Override
            public void onRestart(@NonNull UtilityModels.MeterItem meter) {
                viewModel.restartDevice(meter.id);
            }

            @Override
            public void onViewLogs(@NonNull UtilityModels.MeterItem meter) {
                viewModel.loadDeviceLogs(meter.id);
            }

            @Override
            public void onToggleMaintenance(@NonNull UtilityModels.MeterItem meter, @NonNull String targetStatus) {
                viewModel.updateMeterStatus(meter.id, targetStatus);
            }
        });

        binding.rvAdminDevices.setLayoutManager(new LinearLayoutManager(requireContext()));
        binding.rvAdminDevices.setAdapter(adapter);
        binding.swipeRefreshAdminDevices.setOnRefreshListener(() -> viewModel.loadDevices());

        observeViewModel();
        viewModel.loadDevices();
    }

    private void observeViewModel() {
        viewModel.getMetersState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            binding.swipeRefreshAdminDevices.setRefreshing(res.status == Resource.Status.LOADING);
            if (res.status == Resource.Status.LOADING) {
                binding.adminDevicesStateView.showLoading();
            } else if (res.status == Resource.Status.ERROR) {
                binding.adminDevicesStateView.showError(res.message, v -> viewModel.loadDevices());
            } else if (res.status == Resource.Status.EMPTY) {
                binding.adminDevicesStateView.showEmpty("No devices", "No smart meters are registered.");
            } else if (res.status == Resource.Status.SUCCESS && res.data != null) {
                binding.adminDevicesStateView.showContent();
                adapter.submitList(res.data);
            }
        });

        viewModel.getHealthDashboardState().observe(getViewLifecycleOwner(), res -> {
            if (res != null && res.status == Resource.Status.SUCCESS && res.data != null && res.data.devices != null) {
                AdminModels.DeviceMetrics d = res.data.devices;
                binding.tvDeviceFleetSummary.setText(String.format(
                        Locale.US,
                        "Active: %d · Offline: %d · Faulty: %d · Tampered: %d",
                        d.activeMeters, d.offlineMeters, d.faultyMeters, d.tamperedMeters
                ));
            }
        });

        viewModel.getDeviceActionState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status == Resource.Status.LOADING) return;
            if (res.status == Resource.Status.SUCCESS) {
                Toast.makeText(requireContext(), res.data, Toast.LENGTH_SHORT).show();
            } else if (res.status == Resource.Status.ERROR) {
                Toast.makeText(requireContext(), res.message, Toast.LENGTH_SHORT).show();
            }
            viewModel.consumeDeviceAction();
        });

        viewModel.getMeterStatusActionState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status == Resource.Status.LOADING) return;
            if (res.status == Resource.Status.SUCCESS) {
                Toast.makeText(requireContext(), "Meter status updated", Toast.LENGTH_SHORT).show();
                viewModel.loadDevices();
            } else if (res.status == Resource.Status.ERROR) {
                Toast.makeText(requireContext(), res.message, Toast.LENGTH_SHORT).show();
            }
            viewModel.consumeMeterStatusAction();
        });

        viewModel.getDeviceLogsState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status == Resource.Status.LOADING) return;
            String body;
            if (res.status == Resource.Status.SUCCESS && res.data != null) {
                StringBuilder sb = new StringBuilder();
                if (res.data.heartbeats != null && !res.data.heartbeats.isEmpty()) {
                    sb.append("Recent Heartbeats:\n");
                    for (int i = 0; i < Math.min(5, res.data.heartbeats.size()); i++) {
                        AdminModels.HeartbeatEntry h = res.data.heartbeats.get(i);
                        sb.append("• ").append(h.status).append(" (").append(h.timestamp).append(")\n");
                    }
                }
                if (res.data.connections != null && !res.data.connections.isEmpty()) {
                    sb.append("\nConnection Events:\n");
                    for (int i = 0; i < Math.min(5, res.data.connections.size()); i++) {
                        AdminModels.ConnectionEntry c = res.data.connections.get(i);
                        sb.append("• ").append(c.event).append(" (").append(c.timestamp).append(")\n");
                    }
                }
                body = sb.length() > 0 ? sb.toString().trim() : "No logs recorded for this device.";
            } else {
                body = res.message != null ? res.message : "Failed to load device logs.";
            }
            new MaterialAlertDialogBuilder(requireContext())
                    .setTitle("Device Telemetry Logs")
                    .setMessage(body)
                    .setPositiveButton(android.R.string.ok, null)
                    .show();
            viewModel.consumeDeviceLogs();
        });
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
