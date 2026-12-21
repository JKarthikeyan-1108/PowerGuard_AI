package com.powerguard.app.viewmodel;

import androidx.annotation.NonNull;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MediatorLiveData;
import androidx.lifecycle.ViewModel;

import com.powerguard.app.data.local.MeterCacheEntity;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.repository.ConsumerRepository;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Shared Consumer ViewModel serving Overview, Live Telemetry, Analytics, Billing, Alerts, and History.
 */
public class ConsumerViewModel extends ViewModel {

    private final ConsumerRepository repository;

    private final MediatorLiveData<Resource<User>> profileState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<ConsumerModels.DashboardOverview>> overviewState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<ConsumerModels.RealtimePowerPoint>>> realtimePowerState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<ConsumerModels.ConsumptionPoint>>> consumptionState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<ConsumerModels.BillChartPoint>>> billChartState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<ConsumerModels.RecommendationsPayload>> recommendationsState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<ConsumerModels.MeterReading>>> meterReadingsState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<ConsumerModels.AlertItem>>> alertsState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<ConsumerModels.BillItem>>> billsState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<ConsumerModels.EBillPredictionPayload>> ebillPredictionState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<ConsumerModels.TariffPlan>>> tariffsState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<ConsumerModels.CopilotChatResponse>> copilotState = new MediatorLiveData<>();
    private final Map<LiveData<?>, LiveData<?>> activeSources = new HashMap<>();

    public ConsumerViewModel() {
        this(new ConsumerRepository());
    }

    public ConsumerViewModel(@NonNull ConsumerRepository repository) {
        this.repository = repository;
    }

    public LiveData<Resource<User>> getProfileState() { return profileState; }
    public LiveData<Resource<ConsumerModels.DashboardOverview>> getOverviewState() { return overviewState; }
    public LiveData<Resource<List<ConsumerModels.RealtimePowerPoint>>> getRealtimePowerState() { return realtimePowerState; }
    public LiveData<Resource<List<ConsumerModels.ConsumptionPoint>>> getConsumptionState() { return consumptionState; }
    public LiveData<Resource<List<ConsumerModels.BillChartPoint>>> getBillChartState() { return billChartState; }
    public LiveData<Resource<ConsumerModels.RecommendationsPayload>> getRecommendationsState() { return recommendationsState; }
    public LiveData<Resource<List<ConsumerModels.MeterReading>>> getMeterReadingsState() { return meterReadingsState; }
    public LiveData<Resource<List<ConsumerModels.AlertItem>>> getAlertsState() { return alertsState; }
    public LiveData<Resource<List<ConsumerModels.BillItem>>> getBillsState() { return billsState; }
    public LiveData<Resource<ConsumerModels.EBillPredictionPayload>> getEBillPredictionState() { return ebillPredictionState; }
    public LiveData<Resource<List<ConsumerModels.TariffPlan>>> getTariffsState() { return tariffsState; }
    public LiveData<Resource<ConsumerModels.CopilotChatResponse>> getCopilotState() { return copilotState; }
    public LiveData<List<MeterCacheEntity>> observeCachedMeters() { return repository.observeCachedMeters(); }

    public void loadOverviewBundle() {
        rebind(profileState, repository.getProfile());
        rebind(overviewState, repository.getOverview());
        rebind(realtimePowerState, repository.getRealtimePower());
        rebind(recommendationsState, repository.getRecommendations());
        rebind(alertsState, repository.getAlerts());
    }

    public void loadLiveTelemetry(@NonNull String meterId, int days) {
        rebind(realtimePowerState, repository.getRealtimePower());
        rebind(meterReadingsState, repository.getMeterReadings(meterId, days));
    }

    public void loadAnalyticsBundle() {
        rebind(consumptionState, repository.getConsumptionHistory());
        rebind(recommendationsState, repository.getRecommendations());
        rebind(alertsState, repository.getAlerts());
    }

    public void loadBillingBundle(@NonNull String consumerId) {
        rebind(billsState, repository.getConsumerBills(consumerId));
        rebind(ebillPredictionState, repository.predictConsumerEBill(consumerId));
        rebind(billChartState, repository.getBillChartHistory());
        rebind(tariffsState, repository.getTariffPlans());
    }

    public void loadBillChartOnly() {
        rebind(ebillPredictionState, repository.predictMyEBill());
        rebind(billChartState, repository.getBillChartHistory());
        rebind(tariffsState, repository.getTariffPlans());
    }

    public void predictMyEBill() {
        rebind(ebillPredictionState, repository.predictMyEBill());
    }

    public void askCopilot(@NonNull String prompt) {
        rebind(copilotState, repository.askCopilot(prompt));
    }

    private <T> void rebind(@NonNull MediatorLiveData<T> target, @NonNull LiveData<T> source) {
        LiveData<?> previous = activeSources.put(target, source);
        if (previous != null) {
            target.removeSource(previous);
        }
        target.addSource(source, val -> {
            target.setValue(val);
            if (val instanceof Resource<?> && ((Resource<?>) val).status != Resource.Status.LOADING) {
                target.removeSource(source);
                if (activeSources.get(target) == source) {
                    activeSources.remove(target);
                }
            }
        });
    }
}
