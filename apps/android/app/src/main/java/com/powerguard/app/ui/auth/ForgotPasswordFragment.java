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
import com.powerguard.app.data.firebase.FirebaseClientProvider;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.databinding.FragmentForgotPasswordBinding;
import com.powerguard.app.utils.ValidationUtils;
import com.powerguard.app.viewmodel.AuthViewModel;

/**
 * Initiates /api/auth/forgot-password and allows transitioning to token-based password reset.
 */
public class ForgotPasswordFragment extends Fragment {

    private FragmentForgotPasswordBinding binding;
    private AuthViewModel viewModel;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentForgotPasswordBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(AuthViewModel.class);
        viewModel.clearActionMessageState();

        if (FirebaseClientProvider.isAvailable()) {
            binding.tvForgotSubtitle.setText(R.string.auth_forgot_subtitle_firebase);
            binding.btnHaveResetToken.setVisibility(View.GONE);
        }

        viewModel.getActionMessageState().observe(getViewLifecycleOwner(), resource -> {
            if (resource == null) return;
            if (resource.status == Resource.Status.LOADING) {
                binding.progressForgot.setVisibility(View.VISIBLE);
                binding.btnRequestReset.setEnabled(false);
            } else if (resource.status == Resource.Status.SUCCESS) {
                binding.progressForgot.setVisibility(View.GONE);
                binding.btnRequestReset.setEnabled(true);
                showStatus(resource.data, false);
            } else if (resource.status == Resource.Status.ERROR) {
                binding.progressForgot.setVisibility(View.GONE);
                binding.btnRequestReset.setEnabled(true);
                showStatus(resource.message, true);
            }
        });

        binding.btnRequestReset.setOnClickListener(v -> {
            String email = binding.etEmail.getText() != null ? binding.etEmail.getText().toString().trim() : "";
            if (!ValidationUtils.isValidEmail(email)) {
                binding.tilEmail.setError(getString(R.string.err_invalid_email));
                return;
            }
            binding.tilEmail.setError(null);
            viewModel.forgotPassword(email);
        });

        binding.btnHaveResetToken.setOnClickListener(v ->
                Navigation.findNavController(v).navigate(R.id.action_forgot_to_reset));
    }

    private void showStatus(@Nullable String message, boolean isError) {
        binding.tvForgotStatus.setVisibility(View.VISIBLE);
        binding.tvForgotStatus.setText(message != null ? message : "");
        binding.tvForgotStatus.setBackgroundColor(ContextCompat.getColor(
                requireContext(),
                isError ? R.color.pg_status_critical_bg : R.color.pg_status_success_bg
        ));
        binding.tvForgotStatus.setTextColor(ContextCompat.getColor(
                requireContext(),
                isError ? R.color.pg_status_critical : R.color.pg_status_success
        ));
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
