package com.powerguard.app.ui.profile;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatDelegate;
import android.os.CancellationSignal;
import androidx.core.content.ContextCompat;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;

import com.google.android.material.dialog.MaterialAlertDialogBuilder;

import com.powerguard.app.PowerGuardApp;
import com.powerguard.app.R;
import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;
import com.powerguard.app.databinding.FragmentProfileBinding;
import com.powerguard.app.navigation.RoleNavigator;
import com.powerguard.app.utils.ValidationUtils;
import com.powerguard.app.viewmodel.AuthViewModel;
import com.powerguard.app.viewmodel.ProfileViewModel;

/**
 * Shared profile, appearance theme, notification preferences, password change, and logout screen.
 */
public class ProfileFragment extends Fragment {

    private FragmentProfileBinding binding;
    private ProfileViewModel profileViewModel;
    private AuthViewModel authViewModel;
    private boolean bindingSwitchesProgrammatically = false;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentProfileBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        profileViewModel = new ViewModelProvider(this).get(ProfileViewModel.class);
        authViewModel = new ViewModelProvider(requireActivity()).get(AuthViewModel.class);

        SecureSessionManager session = PowerGuardApp.getInstance().getSessionManager();
        binding.tvProfileName.setText(session.getUserName() != null ? session.getUserName() : "PowerGuard User");
        binding.tvProfileEmail.setText(session.getUserEmail() != null ? session.getUserEmail() : "");
        binding.tvProfileMeta.setText(session.getUserRole().name());
        if (session.isDemoMode()) {
            binding.cardSecurity.setVisibility(View.GONE);
            binding.btnDeleteAccount.setVisibility(View.GONE);
        }

        setupThemeSelector();
        setupPreferenceListeners();
        observeState();

        profileViewModel.loadProfileAndPreferences();
    }

    private void setupThemeSelector() {
        int current = profileViewModel.getThemeMode();
        if (current == AppCompatDelegate.MODE_NIGHT_YES) {
            binding.chipThemeDark.setChecked(true);
        } else if (current == AppCompatDelegate.MODE_NIGHT_NO) {
            binding.chipThemeLight.setChecked(true);
        } else {
            binding.chipThemeSystem.setChecked(true);
        }

        binding.chipGroupTheme.setOnCheckedStateChangeListener((group, checkedIds) -> {
            if (checkedIds.contains(R.id.chipThemeDark)) {
                profileViewModel.setThemeMode(AppCompatDelegate.MODE_NIGHT_YES);
            } else if (checkedIds.contains(R.id.chipThemeLight)) {
                profileViewModel.setThemeMode(AppCompatDelegate.MODE_NIGHT_NO);
            } else {
                profileViewModel.setThemeMode(AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM);
            }
        });
    }

    private void setupPreferenceListeners() {
        View.OnClickListener savePrefs = v -> {
            if (bindingSwitchesProgrammatically) return;
            ConsumerModels.NotificationPreference pref = new ConsumerModels.NotificationPreference();
            pref.inAppEnabled = binding.switchInApp.isChecked();
            pref.emailEnabled = binding.switchEmail.isChecked();
            pref.pushEnabled = binding.switchPush.isChecked();
            profileViewModel.updatePreferences(pref);
        };
        binding.switchInApp.setOnClickListener(savePrefs);
        binding.switchEmail.setOnClickListener(savePrefs);
        binding.switchPush.setOnClickListener(savePrefs);

        binding.btnUpdatePassword.setOnClickListener(v -> {
            String cur = binding.etCurrentPwd.getText() != null ? binding.etCurrentPwd.getText().toString() : "";
            String next = binding.etNewPwd.getText() != null ? binding.etNewPwd.getText().toString() : "";
            binding.tilCurrentPwd.setError(cur.isEmpty() ? getString(R.string.err_required) : null);
            binding.tilNewPwd.setError(ValidationUtils.isValidStrongPassword(next)
                    ? null : getString(R.string.err_strong_password));
            if (!cur.isEmpty() && ValidationUtils.isValidStrongPassword(next)) {
                profileViewModel.changePassword(cur, next);
            }
        });

        binding.btnSignOut.setOnClickListener(v -> {
            CredentialManager cm = CredentialManager.create(requireContext());
            cm.clearCredentialStateAsync(
                    new ClearCredentialStateRequest(),
                    new CancellationSignal(),
                    ContextCompat.getMainExecutor(requireContext()),
                    new CredentialManagerCallback<Void, ClearCredentialException>() {
                        @Override
                        public void onResult(Void unused) {}

                        @Override
                        public void onError(@NonNull ClearCredentialException e) {}
                    }
            );
            authViewModel.logout();
        });

        binding.btnDeleteAccount.setOnClickListener(v ->
                new MaterialAlertDialogBuilder(requireContext())
                        .setTitle(R.string.profile_delete_confirm_title)
                        .setMessage(R.string.profile_delete_confirm_message)
                        .setNegativeButton(R.string.action_cancel, null)
                        .setPositiveButton(R.string.profile_delete_confirm_action, (d, w) -> authViewModel.deleteAccount())
                        .show());
    }

    private void observeState() {
        profileViewModel.getProfileState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status != Resource.Status.SUCCESS || res.data == null) return;
            User u = res.data;
            binding.tvProfileName.setText(u.getFullName());
            binding.tvProfileEmail.setText(u.getEmail() != null ? u.getEmail() : "");
            StringBuilder meta = new StringBuilder(u.getRole());
            if (u.getConsumerProfile() != null && u.getConsumerProfile().getAccountNumber() != null) {
                meta.append(" · Account ").append(u.getConsumerProfile().getAccountNumber());
            } else if (u.getUtilityOfficer() != null && u.getUtilityOfficer().getEmployeeId() != null) {
                meta.append(" · ID ").append(u.getUtilityOfficer().getEmployeeId());
            }
            binding.tvProfileMeta.setText(meta.toString());
        });

        profileViewModel.getPrefsState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status != Resource.Status.SUCCESS || res.data == null) return;
            bindingSwitchesProgrammatically = true;
            binding.switchInApp.setChecked(res.data.inAppEnabled);
            binding.switchEmail.setChecked(res.data.emailEnabled);
            binding.switchPush.setChecked(res.data.pushEnabled);
            bindingSwitchesProgrammatically = false;
        });

        profileViewModel.getPasswordChangeState().observe(getViewLifecycleOwner(), res -> {
            if (res == null || res.status == Resource.Status.LOADING) return;
            binding.tvPwdChangeStatus.setVisibility(View.VISIBLE);
            boolean isErr = res.status == Resource.Status.ERROR;
            binding.tvPwdChangeStatus.setText(isErr ? res.message : res.data);
            binding.tvPwdChangeStatus.setTextColor(ContextCompat.getColor(
                    requireContext(),
                    isErr ? R.color.pg_status_critical : R.color.pg_status_success
            ));
        });

        authViewModel.getActionMessageState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            if (res.status == Resource.Status.SUCCESS) {
                RoleNavigator.openAuthCleared(requireActivity());
            } else if (res.status == Resource.Status.ERROR && res.message != null) {
                Toast.makeText(requireContext(), res.message, Toast.LENGTH_LONG).show();
            }
        });
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        binding = null;
    }
}
