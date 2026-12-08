package com.powerguard.app.ui.auth;

import android.os.Bundle;
import android.os.CountDownTimer;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;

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
 * Two-step Phone OTP sign-in with country code selection (default +91),
 * Indian mobile number validation, resend cooldown, and Firebase/backend OTP verification.
 */
public class PhoneOtpFragment extends Fragment {

    private static final long RESEND_COOLDOWN_MS = 60_000L;
    private static final String[] COUNTRY_CODES = {
            "+91 (IN)",
            "+1 (US)",
            "+44 (UK)",
            "+61 (AU)",
            "+971 (AE)",
            "+65 (SG)"
    };

    private FragmentPhoneOtpBinding binding;
    private AuthViewModel viewModel;
    @Nullable
    private CountDownTimer resendTimer;
    private boolean cooldownActive = false;
    private boolean loadingActive = false;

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
        viewModel.clearAuthState();
        viewModel.clearActionMessageState();

        ArrayAdapter<String> adapter = new ArrayAdapter<>(
                requireContext(),
                android.R.layout.simple_dropdown_item_1line,
                COUNTRY_CODES
        );
        binding.actvCountryCode.setAdapter(adapter);
        binding.actvCountryCode.setText(COUNTRY_CODES[0], false);

        viewModel.getActionMessageState().observe(getViewLifecycleOwner(), resource -> {
            if (resource == null) return;
            if (resource.status == Resource.Status.LOADING) {
                setLoading(true);
            } else if (resource.status == Resource.Status.SUCCESS) {
                setLoading(false);
                showStatus(resource.data, false);
                startResendCooldown();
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

        binding.btnSendOtp.setOnClickListener(v -> sendOtp(false));
        binding.btnResendOtp.setOnClickListener(v -> sendOtp(true));

        binding.btnVerifyOtp.setOnClickListener(v -> {
            String e164Phone = validateAndFormatPhone();
            String code = textOf(binding.etOtpCode);
            boolean valid = e164Phone != null;
            if (!ValidationUtils.isValidOtpCode(code)) {
                binding.tilOtpCode.setError(getString(R.string.err_invalid_otp));
                valid = false;
            } else {
                binding.tilOtpCode.setError(null);
            }
            if (valid) {
                viewModel.verifyPhoneOtp(e164Phone, code);
            }
        });

        binding.btnBackLogin.setOnClickListener(v -> Navigation.findNavController(v).navigateUp());
    }

    private void sendOtp(boolean isResend) {
        if (cooldownActive) {
            return;
        }
        String e164Phone = validateAndFormatPhone();
        if (e164Phone == null) {
            return;
        }
        viewModel.sendPhoneOtp(requireActivity(), e164Phone, isResend);
    }

    @Nullable
    private String validateAndFormatPhone() {
        String countryCode = extractCountryCode();
        String localPhone = textOf(binding.etPhone);
        if (!ValidationUtils.isValidPhoneForCountryCode(countryCode, localPhone)) {
            binding.tilPhone.setError("+91".equals(countryCode)
                    ? getString(R.string.err_invalid_indian_mobile)
                    : getString(R.string.err_invalid_phone));
            return null;
        }
        binding.tilPhone.setError(null);
        return ValidationUtils.formatE164(countryCode, localPhone);
    }

    @NonNull
    private String extractCountryCode() {
        String selected = binding.actvCountryCode.getText() != null
                ? binding.actvCountryCode.getText().toString().trim()
                : "+91";
        if (selected.isEmpty()) {
            return "+91";
        }
        String[] parts = selected.split("\\s+");
        return parts[0];
    }

    private void startResendCooldown() {
        if (resendTimer != null) {
            resendTimer.cancel();
        }
        cooldownActive = true;
        binding.btnResendOtp.setVisibility(View.VISIBLE);
        updateSendButtonsEnabled();

        resendTimer = new CountDownTimer(RESEND_COOLDOWN_MS, 1000L) {
            @Override
            public void onTick(long millisUntilFinished) {
                if (binding == null || !isAdded()) return;
                int seconds = (int) Math.ceil(millisUntilFinished / 1000.0);
                binding.btnResendOtp.setText(getString(R.string.auth_resend_otp_cooldown, seconds));
            }

            @Override
            public void onFinish() {
                cooldownActive = false;
                if (binding == null || !isAdded()) return;
                binding.btnResendOtp.setText(R.string.auth_resend_otp);
                updateSendButtonsEnabled();
            }
        }.start();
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
        loadingActive = loading;
        binding.progressOtp.setVisibility(loading ? View.VISIBLE : View.GONE);
        binding.btnVerifyOtp.setEnabled(!loading);
        updateSendButtonsEnabled();
    }

    private void updateSendButtonsEnabled() {
        boolean canSend = !loadingActive && !cooldownActive;
        binding.btnSendOtp.setEnabled(canSend);
        binding.btnResendOtp.setEnabled(canSend);
    }

    private String textOf(com.google.android.material.textfield.TextInputEditText et) {
        return et.getText() != null ? et.getText().toString().trim() : "";
    }

    @Override
    public void onDestroyView() {
        if (resendTimer != null) {
            resendTimer.cancel();
            resendTimer = null;
        }
        super.onDestroyView();
        binding = null;
    }
}
