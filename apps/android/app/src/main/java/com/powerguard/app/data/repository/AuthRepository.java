package com.powerguard.app.data.repository;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MutableLiveData;

import com.powerguard.app.PowerGuardApp;
import com.powerguard.app.data.api.ApiErrorParser;
import com.powerguard.app.data.api.PowerGuardApiService;
import com.powerguard.app.data.api.RetrofitClient;
import com.powerguard.app.data.local.PowerGuardDatabase;
import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.data.models.ApiResponse;
import com.powerguard.app.data.models.AuthModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.realtime.SocketManager;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/**
 * Handles authentication flows, Keystore-backed session persistence, and profile hydration.
 */
public class AuthRepository {

    private final PowerGuardApiService apiService;
    private final SecureSessionManager sessionManager;
    private final PowerGuardDatabase database;
    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();

    public AuthRepository() {
        this(
                RetrofitClient.getApiService(),
                PowerGuardApp.getInstance().getSessionManager(),
                PowerGuardApp.getInstance().getDatabase()
        );
    }

    public AuthRepository(
            @NonNull PowerGuardApiService apiService,
            @NonNull SecureSessionManager sessionManager,
            @Nullable PowerGuardDatabase database
    ) {
        this.apiService = apiService;
        this.sessionManager = sessionManager;
        this.database = database;
    }

    public LiveData<Resource<User>> login(@NonNull String email, @NonNull String password) {
        return executeAuthCall(apiService.login(new AuthModels.LoginRequest(email.trim(), password)));
    }

    public LiveData<Resource<User>> register(@NonNull AuthModels.RegisterRequest request) {
        return executeAuthCall(apiService.register(request));
    }

    public LiveData<Resource<User>> loginWithGoogle(@NonNull String idToken) {
        return executeAuthCall(apiService.googleLogin(new AuthModels.GoogleLoginRequest(idToken)));
    }

    public LiveData<Resource<String>> sendPhoneOtp(@NonNull String phone) {
        return executeMessageCall(apiService.sendPhoneOtp(new AuthModels.SendOtpRequest(phone.trim())));
    }

    public LiveData<Resource<User>> verifyPhoneOtp(@NonNull String phone, @NonNull String code) {
        return executeAuthCall(apiService.verifyPhoneOtp(new AuthModels.VerifyOtpRequest(phone.trim(), code.trim())));
    }

    public LiveData<Resource<String>> forgotPassword(@NonNull String email) {
        return executeMessageCall(apiService.forgotPassword(new AuthModels.ForgotPasswordRequest(email.trim())));
    }

    public LiveData<Resource<String>> resetPassword(@NonNull String token, @NonNull String newPassword) {
        return executeMessageCall(apiService.resetPassword(new AuthModels.ResetPasswordRequest(token.trim(), newPassword)));
    }

    public LiveData<Resource<User>> refreshSessionProfile() {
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
