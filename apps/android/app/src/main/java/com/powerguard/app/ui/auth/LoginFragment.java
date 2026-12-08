package com.powerguard.app.ui.auth;

import android.content.Context;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException;
import androidx.credentials.exceptions.GetCredentialUnsupportedException;
import androidx.credentials.exceptions.NoCredentialException;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;
import androidx.navigation.Navigation;

import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.powerguard.app.BuildConfig;
import com.powerguard.app.R;
import com.powerguard.app.data.firebase.FirebaseClientProvider;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.UserRole;
import com.powerguard.app.databinding.FragmentLoginBinding;
import com.powerguard.app.navigation.RoleNavigator;
import com.powerguard.app.utils.ValidationUtils;
import com.powerguard.app.viewmodel.AuthViewModel;

/**
 * Email/Password login, Google Credential Manager sign-in, and navigation to OTP / Register / Reset.
 */
public class LoginFragment extends Fragment {

    private FragmentLoginBinding binding;
    private AuthViewModel viewModel;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentLoginBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(AuthViewModel.class);
        if (savedInstanceState == null) {
            viewModel.clearAuthState();
        }

        viewModel.getAuthState().observe(getViewLifecycleOwner(), resource -> {
            if (resource == null) return;
            switch (resource.status) {
                case LOADING:
                    setLoading(true);
                    binding.tvAuthError.setVisibility(View.GONE);
                    break;
                case SUCCESS:
                    setLoading(false);
                    RoleNavigator.openMainCleared(requireActivity());
                    break;
                case ERROR:
                    setLoading(false);
                    showError(resource.message);
                    break;
                default:
                    setLoading(false);
                    break;
            }
        });

        binding.btnSignIn.setOnClickListener(v -> attemptEmailLogin());
        binding.etPassword.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_DONE) {
                attemptEmailLogin();
                return true;
            }
            return false;
        });
        binding.btnGoogleSignIn.setOnClickListener(v -> launchGoogleSignIn());
        binding.btnPhoneOtp.setOnClickListener(v -> {
            viewModel.clearAuthState();
            Navigation.findNavController(v).navigate(R.id.action_login_to_phoneOtp);
        });
        binding.btnDemoPreview.setOnClickListener(v -> showDemoRolePicker());
        binding.btnForgotPassword.setOnClickListener(v -> {
            viewModel.clearActionMessageState();
            Navigation.findNavController(v).navigate(R.id.action_login_to_forgotPassword);
        });
        binding.btnGoRegister.setOnClickListener(v -> {
            viewModel.clearAuthState();
            Navigation.findNavController(v).navigate(R.id.action_login_to_register);
        });
    }

    private void attemptEmailLogin() {
        String email = textOf(binding.etEmail);
        String password = textOf(binding.etPassword);

        binding.tilEmail.setError(null);
        binding.tilPassword.setError(null);

        boolean valid = true;
        if (!ValidationUtils.isValidEmail(email)) {
            binding.tilEmail.setError(getString(R.string.err_invalid_email));
            valid = false;
        }
        if (!ValidationUtils.isValidLoginPassword(password)) {
            binding.tilPassword.setError(getString(R.string.err_login_password));
            valid = false;
        }
        if (valid) {
            hideKeyboard();
            viewModel.login(email, password);
        }
    }

    private void hideKeyboard() {
        if (!isAdded() || binding == null) return;
        InputMethodManager imm = (InputMethodManager) requireContext().getSystemService(Context.INPUT_METHOD_SERVICE);
        if (imm != null) {
            imm.hideSoftInputFromWindow(binding.getRoot().getWindowToken(), 0);
        }
    }

    private void launchGoogleSignIn() {
        String webClientId = FirebaseClientProvider.resolveWebClientId(
                requireContext(),
                BuildConfig.GOOGLE_WEB_CLIENT_ID
        );
        if (webClientId.isEmpty()) {
            showError(getString(R.string.auth_google_not_configured));
            return;
        }
        setLoading(true);
        CredentialManager credentialManager = CredentialManager.create(requireContext());
        GetGoogleIdOption googleIdOption = new GetGoogleIdOption.Builder()
                .setFilterByAuthorizedAccounts(false)
                .setServerClientId(webClientId)
                .setAutoSelectEnabled(false)
                .build();

        GetCredentialRequest request = new GetCredentialRequest.Builder()
                .addCredentialOption(googleIdOption)
                .build();

        credentialManager.getCredentialAsync(
                requireActivity(),
                request,
                new CancellationSignal(),
                ContextCompat.getMainExecutor(requireContext()),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse result) {
                        if (!isAdded() || binding == null) return;
                        Credential credential = result.getCredential();
                        if (credential instanceof CustomCredential
                                && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                            GoogleIdTokenCredential googleCred = GoogleIdTokenCredential.createFrom(credential.getData());
                            viewModel.loginWithGoogle(googleCred.getIdToken());
                        } else {
                            setLoading(false);
                            showError("Unsupported Google credential returned.");
                        }
                    }

                    @Override
                    public void onError(@NonNull GetCredentialException e) {
                        if (!isAdded() || binding == null) return;
                        setLoading(false);
                        if (e instanceof NoCredentialException) {
                            showError(getString(R.string.auth_google_no_credential));
                        } else if (e instanceof GetCredentialCancellationException) {
                            showError(getString(R.string.auth_google_cancelled));
                        } else if (e instanceof GetCredentialUnsupportedException
                                || e instanceof GetCredentialProviderConfigurationException) {
                            showError(getString(R.string.auth_google_provider_error));
                        } else {
                            showError(e.getLocalizedMessage() != null
                                    ? e.getLocalizedMessage()
                                    : getString(R.string.auth_google_cancelled));
                        }
                    }
                }
        );
    }

    private void showDemoRolePicker() {
        String[] labels = {
                getString(R.string.auth_demo_role_consumer),
                getString(R.string.auth_demo_role_officer),
                getString(R.string.auth_demo_role_admin)
        };
        UserRole[] roles = {
                UserRole.CONSUMER,
                UserRole.UTILITY_OFFICER,
                UserRole.ADMIN
        };
        new MaterialAlertDialogBuilder(requireContext())
                .setTitle(R.string.auth_demo_picker_title)
                .setItems(labels, (dialog, which) -> viewModel.startDemoSession(roles[which]))
                .setNegativeButton(R.string.action_cancel, null)
                .show();
    }

    private void setLoading(boolean loading) {
        binding.progressAuth.setVisibility(loading ? View.VISIBLE : View.GONE);
        binding.btnSignIn.setEnabled(!loading);
        binding.btnGoogleSignIn.setEnabled(!loading);
        binding.btnPhoneOtp.setEnabled(!loading);
        binding.btnDemoPreview.setEnabled(!loading);
        binding.btnForgotPassword.setEnabled(!loading);
        binding.btnGoRegister.setEnabled(!loading);
    }

    private void showError(@Nullable String message) {
        binding.tvAuthError.setText(message != null ? message : getString(R.string.state_error_title));
        binding.tvAuthError.setVisibility(View.VISIBLE);
    }

    private String textOf(com.google.android.material.textfield.TextInputEditText input) {
        return input.getText() != null ? input.getText().toString().trim() : "";
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
