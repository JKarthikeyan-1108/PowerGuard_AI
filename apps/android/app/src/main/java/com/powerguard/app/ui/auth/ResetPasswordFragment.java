package com.powerguard.app.ui.auth;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;
import androidx.navigation.Navigation;

import com.powerguard.app.R;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.databinding.FragmentResetPasswordBinding;
import com.powerguard.app.utils.ValidationUtils;
import com.powerguard.app.viewmodel.AuthViewModel;

/**
 * Completes password reset via /api/auth/reset-password.
 */
public class ResetPasswordFragment extends Fragment {

    private FragmentResetPasswordBinding binding;
    private AuthViewModel viewModel;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentResetPasswordBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(AuthViewModel.class);

        viewModel.getActionMessageState().observe(getViewLifecycleOwner(), resource -> {
            if (resource == null) return;
            if (resource.status == Resource.Status.LOADING) {
                binding.progressReset.setVisibility(View.VISIBLE);
                binding.btnResetSubmit.setEnabled(false);
            } else if (resource.status == Resource.Status.SUCCESS) {
                binding.progressReset.setVisibility(View.GONE);
                binding.btnResetSubmit.setEnabled(true);
                showStatus(resource.data, false);
                Navigation.findNavController(requireView()).popBackStack(R.id.loginFragment, false);
            } else if (resource.status == Resource.Status.ERROR) {
                binding.progressReset.setVisibility(View.GONE);
                binding.btnResetSubmit.setEnabled(true);
                showStatus(resource.message, true);
            }
        });

        binding.btnResetSubmit.setOnClickListener(v -> submitReset());
    }

    private void submitReset() {
        String token = textOf(binding.etToken);
        String newPassword = textOf(binding.etNewPassword);
        String confirm = textOf(binding.etConfirmPassword);

        boolean valid = true;
        if (token.isEmpty()) {
            binding.tilToken.setError(getString(R.string.err_required));
            valid = false;
        } else {
            binding.tilToken.setError(null);
        }

        if (!ValidationUtils.isValidStrongPassword(newPassword)) {
            binding.tilNewPassword.setError(getString(R.string.err_strong_password));
            valid = false;
        } else {
            binding.tilNewPassword.setError(null);
        }

        if (!newPassword.equals(confirm)) {
            binding.tilConfirmPassword.setError(getString(R.string.err_password_mismatch));
            valid = false;
        } else {
            binding.tilConfirmPassword.setError(null);
        }

        if (valid) {
            viewModel.resetPassword(token, newPassword);
        }
    }

    private void showStatus(@Nullable String message, boolean isError) {
        binding.tvResetStatus.setVisibility(View.VISIBLE);
        binding.tvResetStatus.setText(message != null ? message : "");
        binding.tvResetStatus.setBackgroundColor(ContextCompat.getColor(
                requireContext(),
                isError ? R.color.pg_status_critical_bg : R.color.pg_status_success_bg
        ));
        binding.tvResetStatus.setTextColor(ContextCompat.getColor(
                requireContext(),
                isError ? R.color.pg_status_critical : R.color.pg_status_success
        ));
    }

    private String textOf(com.google.android.material.textfield.TextInputEditText et) {
        return et.getText() != null ? et.getText().toString().trim() : "";
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
