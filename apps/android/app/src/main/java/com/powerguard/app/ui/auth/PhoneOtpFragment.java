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
import com.powerguard.app.databinding.FragmentPhoneOtpBinding;
import com.powerguard.app.navigation.RoleNavigator;
import com.powerguard.app.utils.ValidationUtils;
import com.powerguard.app.viewmodel.AuthViewModel;

/**
 * Two-step Phone OTP sign-in integrating /api/auth/phone/send-otp and /api/auth/phone/verify-otp.
 */
public class PhoneOtpFragment extends Fragment {

    private FragmentPhoneOtpBinding binding;
    private AuthViewModel viewModel;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentPhoneOtpBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(AuthViewModel.class);

        viewModel.getActionMessageState().observe(getViewLifecycleOwner(), resource -> {
            if (resource == null) return;
            if (resource.status == Resource.Status.LOADING) {
                setLoading(true);
            } else if (resource.status == Resource.Status.SUCCESS) {
                setLoading(false);
                showStatus(resource.data, false);
            } else if (resource.status == Resource.Status.ERROR) {
                setLoading(false);
                showStatus(resource.message, true);
            }
        });

        viewModel.getAuthState().observe(getViewLifecycleOwner(), resource -> {
            if (resource == null) return;
            if (resource.status == Resource.Status.LOADING) {
                setLoading(true);
            } else if (resource.status == Resource.Status.SUCCESS) {
                setLoading(false);
                RoleNavigator.openMainCleared(requireActivity());
            } else if (resource.status == Resource.Status.ERROR) {
                setLoading(false);
                showStatus(resource.message, true);
            }
        });

        binding.btnSendOtp.setOnClickListener(v -> {
            String phone = textOf(binding.etPhone);
            if (!ValidationUtils.isValidPhone(phone)) {
                binding.tilPhone.setError(getString(R.string.err_invalid_phone));
                return;
            }
            binding.tilPhone.setError(null);
            viewModel.sendPhoneOtp(requireActivity(), phone);
        });

        binding.btnVerifyOtp.setOnClickListener(v -> {
            String phone = textOf(binding.etPhone);
            String code = textOf(binding.etOtpCode);
            boolean valid = true;
            if (!ValidationUtils.isValidPhone(phone)) {
                binding.tilPhone.setError(getString(R.string.err_invalid_phone));
                valid = false;
            } else {
                binding.tilPhone.setError(null);
            }
            if (code.length() < 4) {
                binding.tilOtpCode.setError(getString(R.string.err_invalid_otp));
                valid = false;
            } else {
                binding.tilOtpCode.setError(null);
            }
            if (valid) {
                viewModel.verifyPhoneOtp(phone, code);
            }
        });

        binding.btnBackLogin.setOnClickListener(v -> Navigation.findNavController(v).navigateUp());
    }

    private void showStatus(@Nullable String message, boolean isError) {
        binding.tvOtpStatus.setVisibility(View.VISIBLE);
        binding.tvOtpStatus.setText(message != null ? message : "");
        binding.tvOtpStatus.setBackgroundColor(ContextCompat.getColor(
                requireContext(),
                isError ? R.color.pg_status_critical_bg : R.color.pg_status_success_bg
        ));
        binding.tvOtpStatus.setTextColor(ContextCompat.getColor(
                requireContext(),
                isError ? R.color.pg_status_critical : R.color.pg_status_success
        ));
    }

    private void setLoading(boolean loading) {
        binding.progressOtp.setVisibility(loading ? View.VISIBLE : View.GONE);
        binding.btnSendOtp.setEnabled(!loading);
        binding.btnVerifyOtp.setEnabled(!loading);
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
