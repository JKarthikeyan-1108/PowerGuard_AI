package com.powerguard.app.ui.auth;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;
import androidx.navigation.Navigation;

import com.google.android.material.textfield.TextInputEditText;
import com.google.android.material.textfield.TextInputLayout;
import com.powerguard.app.R;
import com.powerguard.app.data.models.AuthModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.databinding.FragmentRegisterBinding;
import com.powerguard.app.navigation.RoleNavigator;
import com.powerguard.app.utils.ValidationUtils;
import com.powerguard.app.viewmodel.AuthViewModel;

/**
 * Consumer registration screen aligned with /api/auth/register validation rules.
 */
public class RegisterFragment extends Fragment {

    private FragmentRegisterBinding binding;
    private AuthViewModel viewModel;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentRegisterBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(AuthViewModel.class);
        viewModel.clearAuthState();

        viewModel.getAuthState().observe(getViewLifecycleOwner(), resource -> {
            if (resource == null) return;
            if (resource.status == Resource.Status.LOADING) {
                setLoading(true);
                binding.tvRegisterError.setVisibility(View.GONE);
            } else if (resource.status == Resource.Status.SUCCESS) {
                setLoading(false);
                RoleNavigator.openMainCleared(requireActivity());
            } else if (resource.status == Resource.Status.ERROR) {
                setLoading(false);
                binding.tvRegisterError.setText(resource.message);
                binding.tvRegisterError.setVisibility(View.VISIBLE);
            }
        });

        binding.btnRegister.setOnClickListener(v -> submitRegistration());
        binding.btnBackToLogin.setOnClickListener(v -> Navigation.findNavController(v).navigateUp());
    }

    private void submitRegistration() {
        String firstName = requireNonEmpty(binding.tilFirstName, binding.etFirstName);
        String lastName = requireNonEmpty(binding.tilLastName, binding.etLastName);
        String email = textOf(binding.etEmail);
        String password = textOf(binding.etPassword);
        String phone = textOf(binding.etPhone);
        String address = requireNonEmpty(binding.tilAddress, binding.etAddress);
        String city = requireNonEmpty(binding.tilCity, binding.etCity);
        String state = requireNonEmpty(binding.tilState, binding.etState);
        String zip = requireNonEmpty(binding.tilZip, binding.etZip);

        boolean valid = firstName != null && lastName != null && address != null && city != null && state != null && zip != null;

        binding.tilEmail.setError(null);
        binding.tilPassword.setError(null);
        binding.tilPhone.setError(null);

        if (!ValidationUtils.isValidEmail(email)) {
            binding.tilEmail.setError(getString(R.string.err_invalid_email));
            valid = false;
        }
        if (!ValidationUtils.isValidStrongPassword(password)) {
            binding.tilPassword.setError(getString(R.string.err_strong_password));
            valid = false;
        }
        if (!phone.isEmpty()) {
            if (ValidationUtils.isValidIndianMobile(phone)) {
                phone = ValidationUtils.formatE164("+91", phone);
            } else if (!ValidationUtils.isValidPhone(phone)) {
                binding.tilPhone.setError(getString(R.string.err_invalid_phone));
                valid = false;
            }
        }

        if (!valid) return;

        viewModel.register(new AuthModels.RegisterRequest(
                email,
                password,
                firstName,
                lastName,
                phone.isEmpty() ? null : phone,
                address,
                city,
                state,
                zip
        ));
    }

    @Nullable
    private String requireNonEmpty(TextInputLayout til, TextInputEditText et) {
        String value = textOf(et);
        if (value.isEmpty()) {
            til.setError(getString(R.string.err_required));
            return null;
        }
        til.setError(null);
        return value;
    }

    private String textOf(TextInputEditText et) {
        return et.getText() != null ? et.getText().toString().trim() : "";
    }

    private void setLoading(boolean loading) {
        binding.progressRegister.setVisibility(loading ? View.VISIBLE : View.GONE);
        binding.btnRegister.setEnabled(!loading);
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
