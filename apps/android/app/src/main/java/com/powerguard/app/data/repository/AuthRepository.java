package com.powerguard.app.data.repository;

import android.app.Activity;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MutableLiveData;

import com.powerguard.app.PowerGuardApp;
import com.powerguard.app.data.api.ApiErrorParser;
import com.powerguard.app.data.api.PowerGuardApiService;
import com.powerguard.app.data.api.RetrofitClient;
import com.powerguard.app.data.demo.DemoDataProvider;
import com.powerguard.app.data.firebase.FirebaseAuthDataSource;
import com.powerguard.app.data.firebase.FirebaseClientProvider;
import com.powerguard.app.data.local.PowerGuardDatabase;
import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.data.models.ApiResponse;
import com.powerguard.app.data.models.AuthModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.models.UserRole;
import com.powerguard.app.data.realtime.SocketManager;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/**
 * Handles authentication flows (Firebase Auth + Firestore by default when Firebase is configured,
 * with Retrofit REST fallback), Keystore-backed session persistence, and profile hydration.
 */
public class AuthRepository {

    private final PowerGuardApiService apiService;
    private final SecureSessionManager sessionManager;
    private final PowerGuardDatabase database;
    private final FirebaseAuthDataSource firebaseAuthDataSource;
    private final boolean useFirebase;
    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();

    public AuthRepository() {
        this(
                RetrofitClient.getApiService(),
                PowerGuardApp.getInstance().getSessionManager(),
                PowerGuardApp.getInstance().getDatabase(),
                FirebaseClientProvider.isAvailable()
        );
    }

    public AuthRepository(
            @NonNull PowerGuardApiService apiService,
            @NonNull SecureSessionManager sessionManager,
            @Nullable PowerGuardDatabase database
    ) {
        this(apiService, sessionManager, database, false);
    }

    public AuthRepository(
            @NonNull PowerGuardApiService apiService,
            @NonNull SecureSessionManager sessionManager,
            @Nullable PowerGuardDatabase database,
            boolean useFirebase
    ) {
        this.apiService = apiService;
        this.sessionManager = sessionManager;
        this.database = database;
        this.useFirebase = useFirebase;
        this.firebaseAuthDataSource = useFirebase ? new FirebaseAuthDataSource(sessionManager) : null;
    }

    public LiveData<Resource<User>> startDemoSession(@NonNull UserRole role) {
        User demoUser = DemoDataProvider.createDemoUser(role);
        sessionManager.setDemoMode(true);
        sessionManager.saveTokens("demo-preview-session", null);
        sessionManager.saveUserSummary(
                demoUser.getId() != null ? demoUser.getId() : "demo",
                demoUser.getEmail(),
                demoUser.getFullName(),
                demoUser.getUserRole()
        );
        return DemoDataProvider.liveSuccess(demoUser);
    }

    public LiveData<Resource<User>> login(@NonNull String email, @NonNull String password) {
        sessionManager.setDemoMode(false);
        if (useFirebase && firebaseAuthDataSource != null) {
            return firebaseAuthDataSource.loginWithEmail(email, password);
        }
        return executeAuthCall(apiService.login(new AuthModels.LoginRequest(email.trim(), password)));
    }

    public LiveData<Resource<User>> register(@NonNull AuthModels.RegisterRequest request) {
        sessionManager.setDemoMode(false);
        if (useFirebase && firebaseAuthDataSource != null) {
            return firebaseAuthDataSource.registerConsumer(request);
        }
        return executeAuthCall(apiService.register(request));
    }

    public LiveData<Resource<User>> loginWithGoogle(@NonNull String idToken) {
        sessionManager.setDemoMode(false);
        if (useFirebase && firebaseAuthDataSource != null) {
            return firebaseAuthDataSource.loginWithGoogle(idToken);
        }
        return executeAuthCall(apiService.googleLogin(new AuthModels.GoogleLoginRequest(idToken)));
    }

    public LiveData<Resource<String>> sendPhoneOtp(@NonNull String phone) {
        return sendPhoneOtp(null, phone, null);
    }

    public LiveData<Resource<String>> sendPhoneOtp(
            @Nullable Activity activity,
            @NonNull String phone,
            @Nullable MutableLiveData<Resource<User>> autoVerifiedTarget
    ) {
        return sendPhoneOtp(activity, phone, false, autoVerifiedTarget);
    }

    public LiveData<Resource<String>> sendPhoneOtp(
            @Nullable Activity activity,
            @NonNull String phone,
            boolean isResend,
            @Nullable MutableLiveData<Resource<User>> autoVerifiedTarget
    ) {
        if (useFirebase && firebaseAuthDataSource != null) {
            return firebaseAuthDataSource.sendPhoneOtp(activity, phone, isResend, autoVerifiedTarget);
        }
        return executeMessageCall(apiService.sendPhoneOtp(new AuthModels.SendOtpRequest(phone.trim())));
    }

    public LiveData<Resource<User>> verifyPhoneOtp(@NonNull String phone, @NonNull String code) {
        sessionManager.setDemoMode(false);
        if (useFirebase && firebaseAuthDataSource != null) {
            return firebaseAuthDataSource.verifyPhoneOtp(phone, code);
        }
        return executeAuthCall(apiService.verifyPhoneOtp(new AuthModels.VerifyOtpRequest(phone.trim(), code.trim())));
    }

    public LiveData<Resource<String>> forgotPassword(@NonNull String email) {
        if (useFirebase && firebaseAuthDataSource != null) {
            return firebaseAuthDataSource.sendPasswordReset(email);
        }
        return executeMessageCall(apiService.forgotPassword(new AuthModels.ForgotPasswordRequest(email.trim())));
    }

    public LiveData<Resource<String>> resetPassword(@NonNull String token, @NonNull String newPassword) {
        if (useFirebase) {
            MutableLiveData<Resource<String>> result = new MutableLiveData<>();
            result.setValue(Resource.error("Open the password reset link sent to your email to complete your Firebase password reset.", null));
            return result;
        }
        return executeMessageCall(apiService.resetPassword(new AuthModels.ResetPasswordRequest(token.trim(), newPassword)));
    }

    public LiveData<Resource<User>> refreshSessionProfile() {
        if (sessionManager.isDemoMode()) {
            return DemoDataProvider.liveSuccess(DemoDataProvider.createDemoUser(sessionManager.getUserRole()));
        }
        if (useFirebase && firebaseAuthDataSource != null) {
            return firebaseAuthDataSource.refreshSessionProfile();
        }
        MutableLiveData<Resource<User>> result = new MutableLiveData<>();
        if (!sessionManager.isLoggedIn()) {
            result.setValue(Resource.error("No active session", null));
            return result;
        }
        result.setValue(Resource.loading(null));

        apiService.getProfile().enqueue(new Callback<ApiResponse<User>>() {
            @Override
            public void onResponse(
                    @NonNull Call<ApiResponse<User>> call,
                    @NonNull Response<ApiResponse<User>> response
            ) {
                if (response.isSuccessful() && response.body() != null && response.body().getData() != null) {
                    User user = response.body().getData();
                    sessionManager.saveUserSummary(
                            user.getId() != null ? user.getId() : "",
                            user.getEmail(),
                            user.getFullName(),
                            user.getUserRole()
                    );
                    result.postValue(Resource.success(user));
                } else if (response.code() == 401 || response.code() == 403) {
                    sessionManager.clearSession();
                    result.postValue(Resource.error(ApiErrorParser.parse(response), null));
                } else {
                    result.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<ApiResponse<User>> call, @NonNull Throwable t) {
                result.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });

        return result;
    }

    public LiveData<Resource<String>> logout() {
        MutableLiveData<Resource<String>> result = new MutableLiveData<>();
        if (sessionManager.isDemoMode()) {
            clearLocalSessionAndCache();
            result.setValue(Resource.success("Exited simulated demo session"));
            return result;
        }
        if (useFirebase && firebaseAuthDataSource != null) {
            firebaseAuthDataSource.signOut();
            clearLocalSessionAndCache();
            result.setValue(Resource.success("Logged out"));
            return result;
        }
        result.setValue(Resource.loading(null));

        String refreshToken = sessionManager.getRefreshToken();
        apiService.logout(new AuthModels.LogoutRequest(refreshToken))
                .enqueue(new Callback<AuthModels.MessageResponse>() {
                    @Override
                    public void onResponse(
                            @NonNull Call<AuthModels.MessageResponse> call,
                            @NonNull Response<AuthModels.MessageResponse> response
                    ) {
                        clearLocalSessionAndCache();
                        result.postValue(Resource.success("Logged out"));
                    }

                    @Override
                    public void onFailure(@NonNull Call<AuthModels.MessageResponse> call, @NonNull Throwable t) {
                        clearLocalSessionAndCache();
                        result.postValue(Resource.success("Logged out locally"));
                    }
                });

        return result;
    }

    public LiveData<Resource<String>> deleteMyAccount() {
        MutableLiveData<Resource<String>> result = new MutableLiveData<>();
        result.setValue(Resource.loading(null));

        if (useFirebase && firebaseAuthDataSource != null) {
            firebaseAuthDataSource.deleteCurrentUserAndScrubProfile(this::clearLocalSessionAndCache, result);
            return result;
        }

        apiService.deleteMyAccount().enqueue(new Callback<AuthModels.MessageResponse>() {
            @Override
            public void onResponse(
                    @NonNull Call<AuthModels.MessageResponse> call,
                    @NonNull Response<AuthModels.MessageResponse> response
            ) {
                if (response.isSuccessful()) {
                    clearLocalSessionAndCache();
                    String msg = response.body() != null && response.body().getMessage() != null
                            ? response.body().getMessage()
                            : "Account deleted.";
                    result.postValue(Resource.success(msg));
                } else {
                    result.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<AuthModels.MessageResponse> call, @NonNull Throwable t) {
                result.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });

        return result;
    }

    public void clearLocalSessionAndCache() {
        SocketManager.getInstance().disconnect();
        sessionManager.clearSession();
        if (database != null) {
            ioExecutor.execute(() -> {
                database.meterCacheDao().clearAll();
                database.alertCacheDao().clearAll();
            });
        }
    }

    private LiveData<Resource<User>> executeAuthCall(@NonNull Call<ApiResponse<AuthModels.AuthPayload>> call) {
        MutableLiveData<Resource<User>> result = new MutableLiveData<>();
        result.setValue(Resource.loading(null));

        call.enqueue(new Callback<ApiResponse<AuthModels.AuthPayload>>() {
            @Override
            public void onResponse(
                    @NonNull Call<ApiResponse<AuthModels.AuthPayload>> call,
                    @NonNull Response<ApiResponse<AuthModels.AuthPayload>> response
            ) {
                if (response.isSuccessful() && response.body() != null && response.body().getData() != null) {
                    AuthModels.AuthPayload payload = response.body().getData();
                    if (payload.getAccessToken() == null || payload.getUser() == null) {
                        result.postValue(Resource.error("Server did not return mobile authentication tokens.", null));
                        return;
                    }
                    User user = payload.getUser();
                    sessionManager.saveTokens(payload.getAccessToken(), payload.getRefreshToken());
                    sessionManager.saveUserSummary(
                            user.getId() != null ? user.getId() : "",
                            user.getEmail(),
                            user.getFullName(),
                            user.getUserRole()
                    );
                    result.postValue(Resource.success(user));
                } else {
                    result.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<ApiResponse<AuthModels.AuthPayload>> call, @NonNull Throwable t) {
                result.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });

        return result;
    }

    private LiveData<Resource<String>> executeMessageCall(@NonNull Call<AuthModels.MessageResponse> call) {
        MutableLiveData<Resource<String>> result = new MutableLiveData<>();
        result.setValue(Resource.loading(null));

        call.enqueue(new Callback<AuthModels.MessageResponse>() {
            @Override
            public void onResponse(
                    @NonNull Call<AuthModels.MessageResponse> call,
                    @NonNull Response<AuthModels.MessageResponse> response
            ) {
                if (response.isSuccessful() && response.body() != null) {
                    String msg = response.body().getMessage();
                    result.postValue(Resource.success(msg != null ? msg : "Success"));
                } else {
                    result.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<AuthModels.MessageResponse> call, @NonNull Throwable t) {
                result.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });

        return result;
    }
}
