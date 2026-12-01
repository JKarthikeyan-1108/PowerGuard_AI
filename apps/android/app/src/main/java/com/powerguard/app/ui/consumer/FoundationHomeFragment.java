package com.powerguard.app.ui.consumer;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;

import com.powerguard.app.data.models.HealthStatus;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.databinding.FragmentFoundationHomeBinding;
import com.powerguard.app.navigation.RoleNavigator;
import com.powerguard.app.viewmodel.AuthViewModel;
import com.powerguard.app.viewmodel.FoundationViewModel;

import java.util.Locale;

/**
 * Phase 2/3 home placeholder demonstrating ViewBinding, MVVM LiveData,
 * reusable KPI cards, DataSourceBadgeView, StateView states, and authenticated logout.
 */
public class FoundationHomeFragment extends Fragment {

    private FragmentFoundationHomeBinding binding;
    private FoundationViewModel viewModel;
    private AuthViewModel authViewModel;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentFoundationHomeBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(this).get(FoundationViewModel.class);
        authViewModel = new ViewModelProvider(this).get(AuthViewModel.class);

        viewModel.getHealthState().observe(getViewLifecycleOwner(), this::renderHealthState);
        viewModel.checkHealth();

        authViewModel.getActionMessageState().observe(getViewLifecycleOwner(), res -> {
            if (res != null && res.status == Resource.Status.SUCCESS) {
                RoleNavigator.openAuthCleared(requireActivity());
            }
        });
        binding.btnLogout.setOnClickListener(v -> authViewModel.logout());
    }

    private void renderHealthState(@NonNull Resource<HealthStatus> resource) {
        switch (resource.status) {
            case LOADING:
                binding.foundationStateView.showLoading();
                break;
            case SUCCESS:
                binding.foundationStateView.showContent();
                if (resource.data != null) {
                    binding.kpiFrequency.setValue(resource.data.getStatus() != null
                            ? resource.data.getStatus().toUpperCase(Locale.ROOT)
                            : "OK");
                }
                break;
            case ERROR:
                binding.kpiFrequency.setValue("OFFLINE");
                binding.foundationStateView.showError(resource.message, v -> viewModel.checkHealth());
                break;
            case EMPTY:
                binding.foundationStateView.showEmpty(null, null);
                break;
            case STALE:
                if (resource.staleTimestamp != null) {
                    binding.foundationStateView.showStaleBanner(resource.staleTimestamp);
                }
                break;
        }
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
