package com.powerguard.app.viewmodel;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MediatorLiveData;
import androidx.lifecycle.ViewModel;

import com.powerguard.app.data.models.AdminModels;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.models.UtilityModels;
import com.powerguard.app.data.repository.AdminRepository;

import java.util.List;

/**
 * Shared ViewModel for Admin Overview, Users/Consumers/Officers, Devices, AI & Health, Audit Logs, and Settings.
 */
public class AdminViewModel extends ViewModel {

    private final AdminRepository repository;

    private final MediatorLiveData<Resource<ConsumerModels.DashboardOverview>> overviewState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<UtilityModels.UtilityChartsPayload>> chartsState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<User>>> usersState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<String>> userActionState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<UtilityModels.MeterItem>>> metersState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<String>> deviceActionState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<UtilityModels.MeterItem>> meterStatusActionState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<AdminModels.DeviceLogsData>> deviceLogsState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<AdminModels.AuditLogItem>>> auditLogsState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<AdminModels.SystemSettingItem>>> settingsState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<AdminModels.HealthDashboard>> healthDashboardState = new MediatorLiveData<>();

    public AdminViewModel() {
        this(new AdminRepository());
    }

    public AdminViewModel(@NonNull AdminRepository repository) {
        this.repository = repository;
    }

    public LiveData<Resource<ConsumerModels.DashboardOverview>> getOverviewState() { return overviewState; }
    public LiveData<Resource<UtilityModels.UtilityChartsPayload>> getChartsState() { return chartsState; }
    public LiveData<Resource<List<User>>> getUsersState() { return usersState; }
    public LiveData<Resource<String>> getUserActionState() { return userActionState; }
    public LiveData<Resource<List<UtilityModels.MeterItem>>> getMetersState() { return metersState; }
    public LiveData<Resource<String>> getDeviceActionState() { return deviceActionState; }
    public LiveData<Resource<UtilityModels.MeterItem>> getMeterStatusActionState() { return meterStatusActionState; }
    public LiveData<Resource<AdminModels.DeviceLogsData>> getDeviceLogsState() { return deviceLogsState; }
    public LiveData<Resource<List<AdminModels.AuditLogItem>>> getAuditLogsState() { return auditLogsState; }
    public LiveData<Resource<List<AdminModels.SystemSettingItem>>> getSettingsState() { return settingsState; }
    public LiveData<Resource<AdminModels.HealthDashboard>> getHealthDashboardState() { return healthDashboardState; }

    public void loadOverviewBundle() {
        rebind(overviewState, repository.getOverview());
        rebind(chartsState, repository.getCharts());
        rebind(healthDashboardState, repository.getMonitoringDashboard());
    }

    public void loadUsers(@Nullable String role, @Nullable String search) {
        rebind(usersState, repository.getUsers(role, search));
    }

    public void suspendUser(@NonNull String userId) {
        rebind(userActionState, repository.suspendUser(userId));
    }

    public void activateUser(@NonNull String userId) {
        rebind(userActionState, repository.activateUser(userId));
    }

    public void deleteUser(@NonNull String userId) {
        rebind(userActionState, repository.deleteUser(userId));
    }

    public void loadDevices() {
        rebind(metersState, repository.getMeters());
        rebind(healthDashboardState, repository.getMonitoringDashboard());
    }

    public void restartDevice(@NonNull String meterId) {
        rebind(deviceActionState, repository.restartDevice(meterId));
    }

    public void updateMeterStatus(@NonNull String meterId, @NonNull String status) {
        rebind(meterStatusActionState, repository.updateMeterStatus(meterId, status));
    }

    public void loadDeviceLogs(@NonNull String meterId) {
        rebind(deviceLogsState, repository.getDeviceLogs(meterId));
    }

    public void loadHealthAuditAndSettings() {
        rebind(healthDashboardState, repository.getMonitoringDashboard());
        rebind(auditLogsState, repository.getAuditLogs());
        rebind(settingsState, repository.getSystemSettings());
    }

    public void consumeUserAction() { userActionState.setValue(null); }
    public void consumeDeviceAction() { deviceActionState.setValue(null); }
    public void consumeMeterStatusAction() { meterStatusActionState.setValue(null); }
    public void consumeDeviceLogs() { deviceLogsState.setValue(null); }

    private <T> void rebind(@NonNull MediatorLiveData<T> target, @Nullable LiveData<T> source) {
        if (source == null) return;
        target.addSource(source, val -> {
            target.setValue(val);
            if (val instanceof Resource<?> && ((Resource<?>) val).status != Resource.Status.LOADING) {
                target.removeSource(source);
            }
        });
    }
}
