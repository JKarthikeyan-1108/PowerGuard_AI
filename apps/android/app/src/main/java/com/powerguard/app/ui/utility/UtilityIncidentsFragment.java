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

import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.powerguard.app.R;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.UtilityModels;
import com.powerguard.app.databinding.DialogCreateIncidentBinding;
import com.powerguard.app.databinding.DialogIncidentDetailBinding;
import com.powerguard.app.databinding.FragmentUtilityIncidentsBinding;
import com.powerguard.app.viewmodel.UtilityViewModel;

/**
 * Field incident management: list, filter, create, status transitions, and investigation comments.
 */
public class UtilityIncidentsFragment extends Fragment {

    private FragmentUtilityIncidentsBinding binding;
    private UtilityViewModel viewModel;
    private IncidentAdapter adapter;
    @Nullable
    private String selectedStatus = null;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentUtilityIncidentsBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(UtilityViewModel.class);

        adapter = new IncidentAdapter(incident -> {
            viewModel.loadIncidentDetail(incident.id);
            showIncidentDetailDialog(incident);
        });
        binding.rvIncidents.setLayoutManager(new LinearLayoutManager(requireContext()));
        binding.rvIncidents.setAdapter(adapter);

        binding.swipeRefreshIncidents.setOnRefreshListener(() -> viewModel.loadIncidents(selectedStatus));
        binding.fabCreateIncident.setOnClickListener(v -> showCreateIncidentDialog());

        binding.chipGroupIncidentStatus.setOnCheckedStateChangeListener((group, checkedIds) -> {
            if (checkedIds.contains(R.id.chipIncOpen)) selectedStatus = "OPEN";
            else if (checkedIds.contains(R.id.chipIncInProgress)) selectedStatus = "IN_PROGRESS";
            else if (checkedIds.contains(R.id.chipIncResolved)) selectedStatus = "RESOLVED";
            else selectedStatus = null;
            viewModel.loadIncidents(selectedStatus);
        });

        observeViewModel();
        viewModel.loadIncidents(null);
    }

    private void observeViewModel() {
        viewModel.getIncidentsState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            binding.swipeRefreshIncidents.setRefreshing(res.status == Resource.Status.LOADING);
            if (res.status == Resource.Status.LOADING) {
                binding.incidentsStateView.showLoading();
            } else if (res.status == Resource.Status.ERROR) {
                binding.incidentsStateView.showError(res.message, v -> viewModel.loadIncidents(selectedStatus));
            } else if (res.status == Resource.Status.EMPTY) {
                binding.incidentsStateView.showEmpty("No incidents", "Create a new field incident using the button below.");
            } else if (res.status == Resource.Status.SUCCESS && res.data != null) {
                binding.incidentsStateView.showContent();
                adapter.submitList(res.data);
            }
        });

        viewModel.getIncidentActionState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status == Resource.Status.LOADING) return;
            if (res.status == Resource.Status.SUCCESS) {
                viewModel.loadIncidents(selectedStatus);
            } else if (res.status == Resource.Status.ERROR) {
                Toast.makeText(requireContext(), res.message, Toast.LENGTH_SHORT).show();
            }
            viewModel.consumeIncidentAction();
        });
    }

    private void showCreateIncidentDialog() {
        DialogCreateIncidentBinding dialogBinding = DialogCreateIncidentBinding.inflate(getLayoutInflater());
        new MaterialAlertDialogBuilder(requireContext())
                .setTitle("Create Field Incident")
                .setView(dialogBinding.getRoot())
                .setNegativeButton(android.R.string.cancel, null)
                .setPositiveButton("Create", (d, which) -> {
                    String title = dialogBinding.etIncidentTitle.getText() != null
                            ? dialogBinding.etIncidentTitle.getText().toString().trim() : "";
                    String desc = dialogBinding.etIncidentDesc.getText() != null
                            ? dialogBinding.etIncidentDesc.getText().toString().trim() : "";
                    String priority = "MEDIUM";
                    int checked = dialogBinding.chipGroupPriority.getCheckedChipId();
                    if (checked == R.id.chipPriorityHigh) priority = "HIGH";
                    else if (checked == R.id.chipPriorityCritical) priority = "CRITICAL";

                    if (!title.isEmpty() && !desc.isEmpty()) {
                        viewModel.createIncident(title, desc, priority, null);
                    } else {
                        Toast.makeText(requireContext(), "Title and description are required.", Toast.LENGTH_SHORT).show();
                    }
                })
                .show();
    }

    private void showIncidentDetailDialog(@NonNull UtilityModels.IncidentItem initial) {
        DialogIncidentDetailBinding dBinding = DialogIncidentDetailBinding.inflate(getLayoutInflater());
        dBinding.tvDetailTitle.setText(initial.title);
        dBinding.tvDetailMeta.setText(getString(
                R.string.utility_incident_meta_fmt,
                initial.priority != null ? initial.priority : "MEDIUM",
                initial.status != null ? initial.status : "OPEN"
        ));
        dBinding.tvDetailDesc.setText(initial.description);

        androidx.appcompat.app.AlertDialog dialog = new MaterialAlertDialogBuilder(requireContext())
                .setView(dBinding.getRoot())
                .setPositiveButton("Close", null)
                .create();

        dBinding.btnMarkInProgress.setOnClickListener(v -> {
            viewModel.updateIncidentStatus(initial.id, "IN_PROGRESS");
            dialog.dismiss();
        });
        dBinding.btnMarkResolved.setOnClickListener(v -> {
            viewModel.updateIncidentStatus(initial.id, "RESOLVED");
            dialog.dismiss();
        });
        dBinding.btnPostComment.setOnClickListener(v -> {
            String note = dBinding.etComment.getText() != null ? dBinding.etComment.getText().toString().trim() : "";
            if (!note.isEmpty()) {
                viewModel.addIncidentComment(initial.id, note);
                dBinding.etComment.setText("");
                Toast.makeText(requireContext(), "Note posted", Toast.LENGTH_SHORT).show();
            }
        });

        androidx.lifecycle.Observer<Resource<UtilityModels.IncidentItem>> detailObserver = res -> {
            if (res == null || res.status != Resource.Status.SUCCESS || res.data == null) return;
            UtilityModels.IncidentItem detail = res.data;
            if (initial.id == null || !initial.id.equals(detail.id)) return;
            if (detail.comments != null && !detail.comments.isEmpty()) {
                StringBuilder sb = new StringBuilder("Field Notes:\n");
                for (UtilityModels.IncidentComment c : detail.comments) {
                    String author = c.user != null ? c.user.getFullName() : "Officer";
                    sb.append("• ").append(author).append(": ").append(c.content).append("\n");
                }
                dBinding.tvCommentsLog.setText(sb.toString().trim());
            } else {
                dBinding.tvCommentsLog.setText(R.string.utility_no_field_notes);
            }
        };

        viewModel.getIncidentDetailState().observe(getViewLifecycleOwner(), detailObserver);
        dialog.setOnDismissListener(d -> viewModel.getIncidentDetailState().removeObserver(detailObserver));
        dialog.show();
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
