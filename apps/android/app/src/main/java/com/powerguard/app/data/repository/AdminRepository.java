package com.powerguard.app.data.repository;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MutableLiveData;

import com.powerguard.app.PowerGuardApp;
import com.powerguard.app.data.api.ApiErrorParser;
import com.powerguard.app.data.api.PowerGuardApiService;
import com.powerguard.app.data.api.RetrofitClient;
import com.powerguard.app.data.demo.DemoDataProvider;
import com.powerguard.app.data.firebase.FirebaseClientProvider;
import com.powerguard.app.data.firebase.FirebaseFirestoreDataSource;
import com.powerguard.app.data.models.AdminModels;
import com.powerguard.app.data.models.ApiResponse;
import com.powerguard.app.data.models.AuthModels;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.models.UserRole;
import com.powerguard.app.data.models.UtilityModels;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/**
 * Coordinates Admin endpoints via Cloud Firestore (when Firebase is active) or Retrofit REST APIs:
 * user management, smart device control, AI monitoring, audit logs, system settings, and health.
 */
public class AdminRepository {

    private final PowerGuardApiService apiService;
    private final FirebaseFirestoreDataSource firestoreDataSource;
    private final boolean useFirebase;

    public AdminRepository() {
        this(
                RetrofitClient.getApiService(),
                FirebaseClientProvider.isAvailable()
                        ? new FirebaseFirestoreDataSource(PowerGuardApp.getInstance().getSessionManager())
                        : null
        );
    }

    public AdminRepository(@NonNull PowerGuardApiService apiService) {
        this(apiService, null);
    }

    public AdminRepository(@NonNull PowerGuardApiService apiService, @Nullable FirebaseFirestoreDataSource firestoreDataSource) {
        this.apiService = apiService;
        this.firestoreDataSource = firestoreDataSource;
        this.useFirebase = firestoreDataSource != null;
    }

    public LiveData<Resource<ConsumerModels.DashboardOverview>> getOverview() {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createOverview());
        if (useFirebase) return firestoreDataSource.getOverview();
        return enqueueEnvelope(apiService.getAnalyticsOverview());
    }

    public LiveData<Resource<UtilityModels.UtilityChartsPayload>> getCharts() {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createUtilityCharts());
        if (useFirebase) return firestoreDataSource.getUtilityCharts();
        return enqueueEnvelope(apiService.getUtilityCharts());
    }

    public LiveData<Resource<List<User>>> getUsers(@Nullable String role, @Nullable String search) {
        if (DemoDataProvider.isDemoMode()) {
            return DemoDataProvider.liveSuccess(Arrays.asList(
                    DemoDataProvider.createDemoUser(UserRole.CONSUMER),
                    DemoDataProvider.createDemoUser(UserRole.UTILITY_OFFICER),
                    DemoDataProvider.createDemoUser(UserRole.ADMIN)
            ));
        }
        if (useFirebase) return firestoreDataSource.getUsers(role, search);
        String r = (role != null && !role.isEmpty()) ? role : null;
        String s = (search != null && !search.trim().isEmpty()) ? search.trim() : null;
        return enqueueList(apiService.getUsers(r, s, 50));
    }

    public LiveData<Resource<String>> suspendUser(@NonNull String userId) {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess("Simulated user suspended");
        if (useFirebase) return firestoreDataSource.updateUserStatus(userId, "SUSPENDED");
        return enqueueMessage(apiService.suspendUser(userId));
    }

    public LiveData<Resource<String>> activateUser(@NonNull String userId) {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess("Simulated user activated");
        if (useFirebase) return firestoreDataSource.updateUserStatus(userId, "ACTIVE");
        return enqueueMessage(apiService.activateUser(userId));
    }

    public LiveData<Resource<String>> deleteUser(@NonNull String userId) {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess("Simulated user removed");
        if (useFirebase) return firestoreDataSource.deleteUser(userId);
        return enqueueMessage(apiService.deleteUser(userId));
    }

    public LiveData<Resource<List<UtilityModels.MeterItem>>> getMeters() {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createMeters());
        if (useFirebase) return firestoreDataSource.getMeters();
        return enqueueList(apiService.getMeters(50));
    }

    public LiveData<Resource<UtilityModels.MeterItem>> updateMeterStatus(@NonNull String meterId, @NonNull String status) {
        if (DemoDataProvider.isDemoMode()) {
            UtilityModels.MeterItem m = DemoDataProvider.createMeters().get(0);
            m.id = meterId;
            m.status = status;
            return DemoDataProvider.liveSuccess(m);
        }
        if (useFirebase) return firestoreDataSource.updateMeterStatus(meterId, status);
        return enqueueEnvelope(apiService.updateMeterStatus(meterId, new AdminModels.UpdateMeterStatusRequest(status)));
    }

    public LiveData<Resource<String>> restartDevice(@NonNull String meterId) {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess("Simulated restart command queued");
        if (useFirebase) return firestoreDataSource.restartDevice(meterId);
        MutableLiveData<Resource<String>> liveData = new MutableLiveData<>();
        liveData.setValue(Resource.loading(null));
        apiService.restartDevice(meterId).enqueue(new Callback<AdminModels.DeviceActionResponse>() {
            @Override
            public void onResponse(@NonNull Call<AdminModels.DeviceActionResponse> call, @NonNull Response<AdminModels.DeviceActionResponse> response) {
                if (response.isSuccessful() && response.body() != null) {
                    liveData.postValue(Resource.success(response.body().message != null ? response.body().message : "Command sent"));
                } else {
                    liveData.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<AdminModels.DeviceActionResponse> call, @NonNull Throwable t) {
                liveData.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });
        return liveData;
    }

    public LiveData<Resource<AdminModels.DeviceLogsData>> getDeviceLogs(@NonNull String meterId) {
        if (DemoDataProvider.isDemoMode()) {
            AdminModels.DeviceLogsData data = new AdminModels.DeviceLogsData();
            AdminModels.HeartbeatEntry hb = new AdminModels.HeartbeatEntry();
            hb.status = "ONLINE (SIM)";
            hb.firmwareVersion = "v2.4.0-sim";
            hb.timestamp = "2026-12-03T10:00:00";
            data.heartbeats = Collections.singletonList(hb);
            data.connections = Collections.emptyList();
            return DemoDataProvider.liveSuccess(data);
        }
        if (useFirebase) return firestoreDataSource.getDeviceLogs(meterId);
        MutableLiveData<Resource<AdminModels.DeviceLogsData>> liveData = new MutableLiveData<>();
        liveData.setValue(Resource.loading(null));
        apiService.getDeviceLogs(meterId).enqueue(new Callback<AdminModels.DeviceLogEnvelope<AdminModels.DeviceLogsData>>() {
            @Override
            public void onResponse(
                    @NonNull Call<AdminModels.DeviceLogEnvelope<AdminModels.DeviceLogsData>> call,
                    @NonNull Response<AdminModels.DeviceLogEnvelope<AdminModels.DeviceLogsData>> response
            ) {
                if (response.isSuccessful() && response.body() != null && response.body().data != null) {
                    liveData.postValue(Resource.success(response.body().data));
                } else {
                    liveData.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<AdminModels.DeviceLogEnvelope<AdminModels.DeviceLogsData>> call, @NonNull Throwable t) {
                liveData.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });
        return liveData;
    }

    public LiveData<Resource<List<AdminModels.AuditLogItem>>> getAuditLogs() {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createAuditLogs());
        if (useFirebase) return firestoreDataSource.getAuditLogs();
        return enqueueList(apiService.getAuditLogs(50));
    }

    public LiveData<Resource<List<AdminModels.SystemSettingItem>>> getSystemSettings() {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createSettings());
        if (useFirebase) return firestoreDataSource.getSystemSettings();
        return enqueueList(apiService.getSystemSettings());
    }

    public LiveData<Resource<AdminModels.HealthDashboard>> getMonitoringDashboard() {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createHealthDashboard());
        if (useFirebase) return firestoreDataSource.getMonitoringDashboard();
        return enqueueEnvelope(apiService.getMonitoringDashboard());
    }

    private <T> LiveData<Resource<T>> enqueueEnvelope(@NonNull Call<ApiResponse<T>> call) {
        MutableLiveData<Resource<T>> liveData = new MutableLiveData<>();
        liveData.setValue(Resource.loading(null));
        call.enqueue(new Callback<ApiResponse<T>>() {
            @Override
            public void onResponse(@NonNull Call<ApiResponse<T>> call, @NonNull Response<ApiResponse<T>> response) {
                if (response.isSuccessful() && response.body() != null && response.body().getData() != null) {
                    liveData.postValue(Resource.success(response.body().getData()));
                } else {
                    liveData.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<ApiResponse<T>> call, @NonNull Throwable t) {
                liveData.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });
        return liveData;
    }

    private <T> LiveData<Resource<List<T>>> enqueueList(@NonNull Call<ApiResponse<List<T>>> call) {
        MutableLiveData<Resource<List<T>>> liveData = new MutableLiveData<>();
        liveData.setValue(Resource.loading(null));
        call.enqueue(new Callback<ApiResponse<List<T>>>() {
            @Override
            public void onResponse(@NonNull Call<ApiResponse<List<T>>> call, @NonNull Response<ApiResponse<List<T>>> response) {
                if (response.isSuccessful() && response.body() != null && response.body().getData() != null) {
                    List<T> items = response.body().getData();
                    if (items.isEmpty()) {
                        liveData.postValue(Resource.empty("No records available."));
                    } else {
                        liveData.postValue(Resource.success(items));
                    }
                } else {
                    liveData.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<ApiResponse<List<T>>> call, @NonNull Throwable t) {
                liveData.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });
        return liveData;
    }

    private LiveData<Resource<String>> enqueueMessage(@NonNull Call<AuthModels.MessageResponse> call) {
        MutableLiveData<Resource<String>> liveData = new MutableLiveData<>();
        liveData.setValue(Resource.loading(null));
        call.enqueue(new Callback<AuthModels.MessageResponse>() {
            @Override
            public void onResponse(@NonNull Call<AuthModels.MessageResponse> call, @NonNull Response<AuthModels.MessageResponse> response) {
                if (response.isSuccessful() && response.body() != null) {
                    liveData.postValue(Resource.success(response.body().getMessage() != null ? response.body().getMessage() : "Updated"));
                } else {
                    liveData.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<AuthModels.MessageResponse> call, @NonNull Throwable t) {
                liveData.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });
        return liveData;
    }
}
