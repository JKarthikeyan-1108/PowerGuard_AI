package com.powerguard.app.viewmodel;

import androidx.annotation.NonNull;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MediatorLiveData;
import androidx.lifecycle.MutableLiveData;
import androidx.lifecycle.ViewModel;

import com.powerguard.app.PowerGuardApp;
import com.powerguard.app.data.api.ApiErrorParser;
import com.powerguard.app.data.api.PowerGuardApiService;
import com.powerguard.app.data.api.RetrofitClient;
import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.data.models.ApiResponse;
import com.powerguard.app.data.models.AuthModels;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/**
 * Manages user profile, theme mode, notification preferences, and password changes.
 */
public class ProfileViewModel extends ViewModel {

    private final PowerGuardApiService apiService;
    private final SecureSessionManager sessionManager;
    private final MediatorLiveData<Resource<User>> profileState = new MediatorLiveData<>();
    private final MutableLiveData<Resource<ConsumerModels.NotificationPreference>> prefsState = new MutableLiveData<>();
    private final MutableLiveData<Resource<String>> passwordChangeState = new MutableLiveData<>();

    public ProfileViewModel() {
        this(RetrofitClient.getApiService(), PowerGuardApp.getInstance().getSessionManager());
    }

    public ProfileViewModel(@NonNull PowerGuardApiService apiService, @NonNull SecureSessionManager sessionManager) {
        this.apiService = apiService;
        this.sessionManager = sessionManager;
    }

    public LiveData<Resource<User>> getProfileState() { return profileState; }
    public LiveData<Resource<ConsumerModels.NotificationPreference>> getPrefsState() { return prefsState; }
    public LiveData<Resource<String>> getPasswordChangeState() { return passwordChangeState; }

    public int getThemeMode() { return sessionManager.getThemeMode(); }

    public void setThemeMode(int nightMode) {
        sessionManager.setThemeMode(nightMode);
        PowerGuardApp.applyThemePreference(nightMode);
    }

    public void loadProfileAndPreferences() {
        profileState.setValue(Resource.loading(null));
        apiService.getProfile().enqueue(new Callback<ApiResponse<User>>() {
            @Override
            public void onResponse(@NonNull Call<ApiResponse<User>> call, @NonNull Response<ApiResponse<User>> response) {
                if (response.isSuccessful() && response.body() != null && response.body().getData() != null) {
                    profileState.postValue(Resource.success(response.body().getData()));
                } else {
                    profileState.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<ApiResponse<User>> call, @NonNull Throwable t) {
                profileState.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });

        prefsState.setValue(Resource.loading(null));
        apiService.getNotificationPreferences().enqueue(new Callback<ApiResponse<ConsumerModels.NotificationPreference>>() {
            @Override
            public void onResponse(
                    @NonNull Call<ApiResponse<ConsumerModels.NotificationPreference>> call,
                    @NonNull Response<ApiResponse<ConsumerModels.NotificationPreference>> response
            ) {
                if (response.isSuccessful() && response.body() != null && response.body().getData() != null) {
                    prefsState.postValue(Resource.success(response.body().getData()));
                } else {
                    prefsState.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<ApiResponse<ConsumerModels.NotificationPreference>> call, @NonNull Throwable t) {
                prefsState.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });
    }

    public void updatePreferences(@NonNull ConsumerModels.NotificationPreference pref) {
        apiService.updateNotificationPreferences(pref).enqueue(new Callback<ApiResponse<ConsumerModels.NotificationPreference>>() {
            @Override
            public void onResponse(
                    @NonNull Call<ApiResponse<ConsumerModels.NotificationPreference>> call,
                    @NonNull Response<ApiResponse<ConsumerModels.NotificationPreference>> response
            ) {
                if (response.isSuccessful() && response.body() != null && response.body().getData() != null) {
                    prefsState.postValue(Resource.success(response.body().getData()));
                }
            }

            @Override
            public void onFailure(@NonNull Call<ApiResponse<ConsumerModels.NotificationPreference>> call, @NonNull Throwable t) {
                prefsState.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });
    }

    public void changePassword(@NonNull String currentPassword, @NonNull String newPassword) {
        passwordChangeState.setValue(Resource.loading(null));
        apiService.changePassword(new ConsumerModels.ChangePasswordRequest(currentPassword, newPassword))
                .enqueue(new Callback<AuthModels.MessageResponse>() {
                    @Override
                    public void onResponse(
                            @NonNull Call<AuthModels.MessageResponse> call,
                            @NonNull Response<AuthModels.MessageResponse> response
                    ) {
                        if (response.isSuccessful() && response.body() != null) {
                            passwordChangeState.postValue(Resource.success(response.body().getMessage()));
                        } else {
                            passwordChangeState.postValue(Resource.error(ApiErrorParser.parse(response), null));
                        }
                    }

                    @Override
                    public void onFailure(@NonNull Call<AuthModels.MessageResponse> call, @NonNull Throwable t) {
                        passwordChangeState.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
                    }
                });
    }
}
