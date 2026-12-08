package com.powerguard.app.viewmodel;

import android.app.Activity;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MediatorLiveData;
import androidx.lifecycle.MutableLiveData;
import androidx.lifecycle.ViewModel;

import com.powerguard.app.data.models.AuthModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.models.UserRole;
import com.powerguard.app.data.repository.AuthRepository;

/**
 * Shared authentication ViewModel backing Splash, Login, Register, Google, Phone OTP, and Password Reset.
 */
public class AuthViewModel extends ViewModel {

    private final AuthRepository repository;
    private final MediatorLiveData<Resource<User>> authState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<String>> actionMessageState = new MediatorLiveData<>();

    private LiveData<Resource<User>> currentAuthSource;
    private LiveData<Resource<String>> currentActionSource;

    public AuthViewModel() {
        this(new AuthRepository());
    }

    public AuthViewModel(@NonNull AuthRepository repository) {
        this.repository = repository;
    }

    public LiveData<Resource<User>> getAuthState() {
        return authState;
    }

    public LiveData<Resource<String>> getActionMessageState() {
        return actionMessageState;
    }

    public void startDemoSession(@NonNull UserRole role) {
        observeAuth(repository.startDemoSession(role));
    }

    public void login(@NonNull String email, @NonNull String password) {
        observeAuth(repository.login(email, password));
    }

    public void register(@NonNull AuthModels.RegisterRequest request) {
        observeAuth(repository.register(request));
    }

    public void loginWithGoogle(@NonNull String idToken) {
        observeAuth(repository.loginWithGoogle(idToken));
    }

    public void sendPhoneOtp(@NonNull String phone) {
        observeAction(repository.sendPhoneOtp(phone));
    }

    public void sendPhoneOtp(@Nullable Activity activity, @NonNull String phone) {
        sendPhoneOtp(activity, phone, false);
    }

    public void sendPhoneOtp(@Nullable Activity activity, @NonNull String phone, boolean isResend) {
        MutableLiveData<Resource<User>> autoVerified = new MutableLiveData<>();
        observeAuth(autoVerified);
        observeAction(repository.sendPhoneOtp(activity, phone, isResend, autoVerified));
    }

    public void clearAuthState() {
        if (currentAuthSource != null) {
            authState.removeSource(currentAuthSource);
            currentAuthSource = null;
        }
        authState.setValue(null);
    }

    public void clearActionMessageState() {
        if (currentActionSource != null) {
            actionMessageState.removeSource(currentActionSource);
            currentActionSource = null;
        }
        actionMessageState.setValue(null);
    }

    public void verifyPhoneOtp(@NonNull String phone, @NonNull String code) {
        observeAuth(repository.verifyPhoneOtp(phone, code));
    }

    public void forgotPassword(@NonNull String email) {
        observeAction(repository.forgotPassword(email));
    }

    public void resetPassword(@NonNull String token, @NonNull String newPassword) {
        observeAction(repository.resetPassword(token, newPassword));
    }

    public void refreshSessionProfile() {
        observeAuth(repository.refreshSessionProfile());
    }

    public void logout() {
        observeAction(repository.logout());
    }

    public void deleteAccount() {
        observeAction(repository.deleteMyAccount());
    }

    private void observeAuth(@NonNull LiveData<Resource<User>> source) {
        if (currentAuthSource != null) {
            authState.removeSource(currentAuthSource);
        }
        currentAuthSource = source;
        authState.addSource(source, authState::setValue);
    }

    private void observeAction(@NonNull LiveData<Resource<String>> source) {
        if (currentActionSource != null) {
            actionMessageState.removeSource(currentActionSource);
        }
        currentActionSource = source;
        actionMessageState.addSource(source, actionMessageState::setValue);
    }
}
