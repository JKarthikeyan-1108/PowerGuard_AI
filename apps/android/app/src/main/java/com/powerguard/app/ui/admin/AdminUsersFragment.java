package com.powerguard.app.ui.admin;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;
import androidx.recyclerview.widget.LinearLayoutManager;

import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.powerguard.app.R;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;
import com.powerguard.app.databinding.FragmentAdminUsersBinding;
import com.powerguard.app.viewmodel.AdminViewModel;

/**
 * Admin user, consumer, and utility officer directory with search, role filtering,
 * activate/suspend toggles, and soft deletion.
 */
public class AdminUsersFragment extends Fragment {

    private FragmentAdminUsersBinding binding;
    private AdminViewModel viewModel;
    private AdminUserAdapter adapter;
    @Nullable
    private String selectedRole = null;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentAdminUsersBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(AdminViewModel.class);

        adapter = new AdminUserAdapter(new AdminUserAdapter.UserActionListener() {
            @Override
            public void onToggleStatus(@NonNull User user, boolean currentlyActive) {
                if (currentlyActive) {
                    viewModel.suspendUser(user.getId());
                } else {
                    viewModel.activateUser(user.getId());
                }
            }

            @Override
            public void onDeleteUser(@NonNull User user) {
                new MaterialAlertDialogBuilder(requireContext())
                        .setTitle("Deactivate User")
                        .setMessage("Deactivate " + user.getFullName() + "?")
                        .setNegativeButton(android.R.string.cancel, null)
                        .setPositiveButton("Deactivate", (d, w) -> viewModel.deleteUser(user.getId()))
                        .show();
            }
        });

        binding.rvAdminUsers.setLayoutManager(new LinearLayoutManager(requireContext()));
        binding.rvAdminUsers.setAdapter(adapter);

        binding.swipeRefreshAdminUsers.setOnRefreshListener(() -> viewModel.loadUsers(selectedRole, currentSearch()));
        binding.etSearchUsers.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_SEARCH) {
                viewModel.loadUsers(selectedRole, currentSearch());
                return true;
            }
            return false;
        });

        binding.chipGroupUserRole.setOnCheckedStateChangeListener((group, checkedIds) -> {
            if (checkedIds.contains(R.id.chipRoleConsumer)) selectedRole = "CONSUMER";
            else if (checkedIds.contains(R.id.chipRoleOfficer)) selectedRole = "UTILITY_OFFICER";
            else if (checkedIds.contains(R.id.chipRoleAdmin)) selectedRole = "ADMIN";
            else selectedRole = null;
            viewModel.loadUsers(selectedRole, currentSearch());
        });

        observeViewModel();
        viewModel.loadUsers(null, null);
    }

    private String currentSearch() {
        return binding.etSearchUsers.getText() != null
                ? binding.etSearchUsers.getText().toString().trim() : null;
    }

    private void observeViewModel() {
        viewModel.getUsersState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            binding.swipeRefreshAdminUsers.setRefreshing(res.status == Resource.Status.LOADING);
            if (res.status == Resource.Status.LOADING) {
                binding.adminUsersStateView.showLoading();
            } else if (res.status == Resource.Status.ERROR) {
                binding.adminUsersStateView.showError(res.message, v -> viewModel.loadUsers(selectedRole, currentSearch()));
            } else if (res.status == Resource.Status.EMPTY) {
                binding.adminUsersStateView.showEmpty("No matching users", "Adjust the role filter or search query.");
            } else if (res.status == Resource.Status.SUCCESS && res.data != null) {
                binding.adminUsersStateView.showContent();
                adapter.submitList(res.data);
            }
        });

        viewModel.getUserActionState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status == Resource.Status.LOADING) return;
            if (res.status == Resource.Status.SUCCESS) {
                Toast.makeText(requireContext(), res.data, Toast.LENGTH_SHORT).show();
                viewModel.loadUsers(selectedRole, currentSearch());
            } else if (res.status == Resource.Status.ERROR) {
                Toast.makeText(requireContext(), res.message, Toast.LENGTH_SHORT).show();
            }
            viewModel.consumeUserAction();
        });
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
