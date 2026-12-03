package com.powerguard.app.ui.utility;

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

import com.powerguard.app.R;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.realtime.SocketManager;
import com.powerguard.app.databinding.FragmentUtilityAlertsBinding;
import com.powerguard.app.utils.MotionUtils;
import com.powerguard.app.viewmodel.UtilityViewModel;

import java.util.ArrayList;
import java.util.List;

/**
 * Utility Officer theft & anomaly alert triage screen with status transitions and incident escalation.
 */
public class UtilityAlertsFragment extends Fragment {

    private FragmentUtilityAlertsBinding binding;
    private UtilityViewModel viewModel;
    private UtilityAlertAdapter adapter;
    private final List<ConsumerModels.AlertItem> allAlerts = new ArrayList<>();
    private String selectedFilter = "ALL";

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentUtilityAlertsBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        if (MotionUtils.isReducedMotionEnabled(requireContext())) {
            binding.lottieAlertRadar.cancelAnimation();
            binding.lottieAlertRadar.setProgress(0.5f);
        }
        viewModel = new ViewModelProvider(requireActivity()).get(UtilityViewModel.class);

        adapter = new UtilityAlertAdapter(new UtilityAlertAdapter.AlertActionListener() {
            @Override
            public void onUpdateStatus(@NonNull ConsumerModels.AlertItem alert, @NonNull String newStatus) {
                viewModel.updateAlertStatus(alert.id, newStatus);
            }

            @Override
            public void onCreateIncident(@NonNull ConsumerModels.AlertItem alert) {
                viewModel.createIncident(
                        "Alert: " + (alert.title != null ? alert.title : "Grid Anomaly"),
                        alert.description != null ? alert.description : "Escalated from alert " + alert.id,
                        "HIGH",
                        alert.id
                );
            }
        });

        binding.rvUtilityAlerts.setLayoutManager(new LinearLayoutManager(requireContext()));
        binding.rvUtilityAlerts.setAdapter(adapter);
        binding.swipeRefreshUtilityAlerts.setOnRefreshListener(() -> viewModel.loadAlerts());

        binding.chipGroupAlertFilter.setOnCheckedStateChangeListener((group, checkedIds) -> {
            if (checkedIds.contains(R.id.chipAlertsNew)) selectedFilter = "NEW";
            else if (checkedIds.contains(R.id.chipAlertsInvestigating)) selectedFilter = "INVESTIGATING";
            else if (checkedIds.contains(R.id.chipAlertsResolved)) selectedFilter = "RESOLVED";
            else selectedFilter = "ALL";
            applyFilter();
        });

        observeViewModel();
        viewModel.loadAlerts();
    }

    private void observeViewModel() {
        viewModel.getAlertsState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            binding.swipeRefreshUtilityAlerts.setRefreshing(res.status == Resource.Status.LOADING);
            if (res.status == Resource.Status.LOADING) {
                binding.utilityAlertsStateView.showLoading();
            } else if (res.status == Resource.Status.ERROR) {
                binding.utilityAlertsStateView.showError(res.message, v -> viewModel.loadAlerts());
            } else if (res.status == Resource.Status.EMPTY) {
                allAlerts.clear();
                adapter.submitList(allAlerts);
                binding.utilityAlertsStateView.showEmpty("No alerts found", "No active grid or consumption anomaly alerts.");
            } else if (res.status == Resource.Status.SUCCESS && res.data != null) {
                binding.utilityAlertsStateView.showContent();
                allAlerts.clear();
                allAlerts.addAll(res.data);
                applyFilter();
            }
        });

        viewModel.getAlertActionState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status == Resource.Status.LOADING) return;
            if (res.status == Resource.Status.SUCCESS) {
                Toast.makeText(requireContext(), "Alert status updated", Toast.LENGTH_SHORT).show();
                viewModel.loadAlerts();
            } else if (res.status == Resource.Status.ERROR) {
                Toast.makeText(requireContext(), res.message, Toast.LENGTH_SHORT).show();
            }
            viewModel.consumeAlertAction();
        });

        viewModel.getIncidentActionState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status == Resource.Status.LOADING) return;
            if (res.status == Resource.Status.SUCCESS) {
                Toast.makeText(requireContext(), "Field incident created", Toast.LENGTH_SHORT).show();
            } else if (res.status == Resource.Status.ERROR) {
                Toast.makeText(requireContext(), res.message, Toast.LENGTH_SHORT).show();
            }
            viewModel.consumeIncidentAction();
        });

        SocketManager.getInstance().getLiveAlert().observe(getViewLifecycleOwner(), incoming -> {
            if (incoming == null) return;
            for (ConsumerModels.AlertItem existing : allAlerts) {
                if (incoming.id != null && incoming.id.equals(existing.id)) return;
            }
            allAlerts.add(0, incoming);
            binding.utilityAlertsStateView.showContent();
            applyFilter();
        });
    }

    private void applyFilter() {
        if ("ALL".equals(selectedFilter)) {
            adapter.submitList(allAlerts);
            return;
        }
        List<ConsumerModels.AlertItem> filtered = new ArrayList<>();
        for (ConsumerModels.AlertItem a : allAlerts) {
            if (selectedFilter.equalsIgnoreCase(a.status)) {
                filtered.add(a);
            }
        }
        adapter.submitList(filtered);
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
