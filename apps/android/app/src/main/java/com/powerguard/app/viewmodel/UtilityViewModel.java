package com.powerguard.app.viewmodel;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MediatorLiveData;
import androidx.lifecycle.ViewModel;

import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.UtilityModels;
import com.powerguard.app.data.repository.UtilityRepository;

import java.util.List;

/**
 * Shared ViewModel for Utility Officer overview, consumer directory, live meters,
 * theft alert triage, transformers, geographic risk map, incidents, and CSV reports.
 */
public class UtilityViewModel extends ViewModel {

    private final UtilityRepository repository;

    private final MediatorLiveData<Resource<ConsumerModels.DashboardOverview>> overviewState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<UtilityModels.UtilityChartsPayload>> chartsState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<UtilityModels.ConsumerDirectoryItem>>> consumersState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<UtilityModels.ConsumerDirectoryItem>> consumerDetailState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<UtilityModels.MeterItem>>> metersState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<ConsumerModels.MeterReading>>> selectedMeterReadingsState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<ConsumerModels.AlertItem>>> alertsState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<ConsumerModels.AlertItem>> alertActionState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<UtilityModels.TransformerItem>>> transformersState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<UtilityModels.TheftHeatmapPoint>>> heatmapState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<List<UtilityModels.IncidentItem>>> incidentsState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<UtilityModels.IncidentItem>> incidentDetailState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<UtilityModels.IncidentItem>> incidentActionState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<UtilityModels.IncidentComment>> commentActionState = new MediatorLiveData<>();
    private final MediatorLiveData<Resource<String>> csvExportState = new MediatorLiveData<>();

    public UtilityViewModel() {
        this(new UtilityRepository());
    }

    public UtilityViewModel(@NonNull UtilityRepository repository) {
        this.repository = repository;
    }

    public LiveData<Resource<ConsumerModels.DashboardOverview>> getOverviewState() { return overviewState; }
    public LiveData<Resource<UtilityModels.UtilityChartsPayload>> getChartsState() { return chartsState; }
    public LiveData<Resource<List<UtilityModels.ConsumerDirectoryItem>>> getConsumersState() { return consumersState; }
    public LiveData<Resource<UtilityModels.ConsumerDirectoryItem>> getConsumerDetailState() { return consumerDetailState; }
    public LiveData<Resource<List<UtilityModels.MeterItem>>> getMetersState() { return metersState; }
    public LiveData<Resource<List<ConsumerModels.MeterReading>>> getSelectedMeterReadingsState() { return selectedMeterReadingsState; }
    public LiveData<Resource<List<ConsumerModels.AlertItem>>> getAlertsState() { return alertsState; }
    public LiveData<Resource<ConsumerModels.AlertItem>> getAlertActionState() { return alertActionState; }
    public LiveData<Resource<List<UtilityModels.TransformerItem>>> getTransformersState() { return transformersState; }
    public LiveData<Resource<List<UtilityModels.TheftHeatmapPoint>>> getHeatmapState() { return heatmapState; }
    public LiveData<Resource<List<UtilityModels.IncidentItem>>> getIncidentsState() { return incidentsState; }
    public LiveData<Resource<UtilityModels.IncidentItem>> getIncidentDetailState() { return incidentDetailState; }
    public LiveData<Resource<UtilityModels.IncidentItem>> getIncidentActionState() { return incidentActionState; }
    public LiveData<Resource<UtilityModels.IncidentComment>> getCommentActionState() { return commentActionState; }
    public LiveData<Resource<String>> getCsvExportState() { return csvExportState; }

    public void loadOverviewBundle(@Nullable String consumerSearch) {
        rebind(overviewState, repository.getOverview());
        rebind(chartsState, repository.getUtilityCharts());
        rebind(consumersState, repository.getConsumers(consumerSearch));
        rebind(metersState, repository.getMeters());
    }

    public void searchConsumers(@Nullable String query) {
        rebind(consumersState, repository.getConsumers(query));
    }

    public void loadConsumerDetail(@NonNull String consumerId) {
        rebind(consumerDetailState, repository.getConsumerById(consumerId));
    }

    public void loadMeterReadings(@NonNull String meterId) {
        rebind(selectedMeterReadingsState, repository.getMeterReadings(meterId));
    }

    public void loadAlerts() {
        rebind(alertsState, repository.getAlerts());
    }

    public void updateAlertStatus(@NonNull String alertId, @NonNull String status) {
        rebind(alertActionState, repository.updateAlertStatus(alertId, status));
    }

    public void loadMapAndTransformers() {
        rebind(heatmapState, repository.getTheftHeatmap());
        rebind(transformersState, repository.getTransformers());
    }

    public void loadIncidents(@Nullable String status) {
        rebind(incidentsState, repository.getIncidents(status));
    }

    public void loadIncidentDetail(@NonNull String id) {
        rebind(incidentDetailState, repository.getIncidentById(id));
    }

    public void createIncident(@NonNull String title, @NonNull String description, @NonNull String priority, @Nullable String alertId) {
        rebind(incidentActionState, repository.createIncident(title, description, priority, alertId));
    }

    public void updateIncidentStatus(@NonNull String id, @NonNull String status) {
        rebind(incidentActionState, repository.updateIncidentStatus(id, status));
    }

    public void addIncidentComment(@NonNull String id, @NonNull String content) {
        rebind(commentActionState, repository.addIncidentComment(id, content));
    }

    public void exportAlertsCsv() {
        rebind(csvExportState, repository.exportAlertsCsv());
    }

    public void consumeConsumerDetail() { consumerDetailState.setValue(null); }
    public void consumeMeterReadings() { selectedMeterReadingsState.setValue(null); }
    public void consumeAlertAction() { alertActionState.setValue(null); }
    public void consumeIncidentAction() { incidentActionState.setValue(null); }
    public void consumeCsvExport() { csvExportState.setValue(null); }

    private <T> void rebind(@NonNull MediatorLiveData<T> target, @NonNull LiveData<T> source) {
        target.addSource(source, val -> {
            target.setValue(val);
            if (val instanceof Resource<?> && ((Resource<?>) val).status != Resource.Status.LOADING) {
                target.removeSource(source);
            }
        });
    }
}
