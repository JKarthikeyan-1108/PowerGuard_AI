package com.powerguard.app.data.repository;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MutableLiveData;

import com.powerguard.app.data.api.ApiErrorParser;
import com.powerguard.app.data.api.PowerGuardApiService;
import com.powerguard.app.data.api.RetrofitClient;
import com.powerguard.app.data.models.ApiResponse;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.UtilityModels;

import java.util.List;

import okhttp3.ResponseBody;
import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/**
 * Coordinates Utility Officer operations: consumers, meters, theft alert triage,
 * transformers, geographic risk heatmap, incidents, analytics, and CSV exports.
 */
public class UtilityRepository {

    private final PowerGuardApiService apiService;

    public UtilityRepository() {
        this(RetrofitClient.getApiService());
    }

    public UtilityRepository(@NonNull PowerGuardApiService apiService) {
        this.apiService = apiService;
    }

    public LiveData<Resource<ConsumerModels.DashboardOverview>> getOverview() {
        return enqueueEnvelope(apiService.getAnalyticsOverview());
    }

    public LiveData<Resource<UtilityModels.UtilityChartsPayload>> getUtilityCharts() {
        return enqueueEnvelope(apiService.getUtilityCharts());
    }

    public LiveData<Resource<List<UtilityModels.ConsumerDirectoryItem>>> getConsumers(@Nullable String search) {
        String q = (search != null && !search.trim().isEmpty()) ? search.trim() : null;
        return enqueueList(apiService.getConsumers(q, 50));
    }

    public LiveData<Resource<UtilityModels.ConsumerDirectoryItem>> getConsumerById(@NonNull String id) {
        return enqueueEnvelope(apiService.getConsumerById(id));
    }

    public LiveData<Resource<List<UtilityModels.MeterItem>>> getMeters() {
        return enqueueList(apiService.getMeters(50));
    }

    public LiveData<Resource<List<ConsumerModels.MeterReading>>> getMeterReadings(@NonNull String meterId) {
        return enqueueList(apiService.getMeterReadings(meterId, 7));
    }

    public LiveData<Resource<List<ConsumerModels.AlertItem>>> getAlerts() {
        return enqueueList(apiService.getAlerts());
    }

    public LiveData<Resource<ConsumerModels.AlertItem>> updateAlertStatus(@NonNull String alertId, @NonNull String status) {
        return enqueueEnvelope(apiService.updateAlertStatus(alertId, new UtilityModels.UpdateAlertStatusRequest(status)));
    }

    public LiveData<Resource<List<UtilityModels.TransformerItem>>> getTransformers() {
        return enqueueList(apiService.getTransformers(50));
    }

    public LiveData<Resource<List<UtilityModels.TheftHeatmapPoint>>> getTheftHeatmap() {
        return enqueueList(apiService.getTheftHeatmap());
    }

    public LiveData<Resource<List<UtilityModels.IncidentItem>>> getIncidents(@Nullable String status) {
        MutableLiveData<Resource<List<UtilityModels.IncidentItem>>> liveData = new MutableLiveData<>();
        liveData.setValue(Resource.loading(null));
        apiService.getIncidents(status).enqueue(new Callback<UtilityModels.IncidentEnvelope<UtilityModels.IncidentPage>>() {
            @Override
            public void onResponse(
                    @NonNull Call<UtilityModels.IncidentEnvelope<UtilityModels.IncidentPage>> call,
                    @NonNull Response<UtilityModels.IncidentEnvelope<UtilityModels.IncidentPage>> response
            ) {
                if (response.isSuccessful() && response.body() != null && response.body().data != null) {
                    List<UtilityModels.IncidentItem> items = response.body().data.data;
                    if (items == null || items.isEmpty()) {
                        liveData.postValue(Resource.empty("No incidents found."));
                    } else {
                        liveData.postValue(Resource.success(items));
                    }
                } else {
                    liveData.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<UtilityModels.IncidentEnvelope<UtilityModels.IncidentPage>> call, @NonNull Throwable t) {
                liveData.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });
        return liveData;
    }

    public LiveData<Resource<UtilityModels.IncidentItem>> getIncidentById(@NonNull String id) {
        return enqueueIncidentEnvelope(apiService.getIncidentById(id));
    }

    public LiveData<Resource<UtilityModels.IncidentItem>> createIncident(
            @NonNull String title,
            @NonNull String description,
            @NonNull String priority,
            @Nullable String alertId
    ) {
        return enqueueIncidentEnvelope(apiService.createIncident(
                new UtilityModels.CreateIncidentRequest(title, description, priority, alertId)));
    }

    public LiveData<Resource<UtilityModels.IncidentItem>> updateIncidentStatus(@NonNull String id, @NonNull String status) {
        return enqueueIncidentEnvelope(apiService.updateIncident(id, new UtilityModels.UpdateIncidentRequest(status)));
    }

    public LiveData<Resource<UtilityModels.IncidentComment>> addIncidentComment(@NonNull String id, @NonNull String content) {
        return enqueueIncidentEnvelope(apiService.addIncidentComment(id, new UtilityModels.AddCommentRequest(content)));
    }

    public LiveData<Resource<String>> exportAlertsCsv() {
        MutableLiveData<Resource<String>> liveData = new MutableLiveData<>();
        liveData.setValue(Resource.loading(null));
        apiService.exportAlertsCsv().enqueue(new Callback<ResponseBody>() {
            @Override
            public void onResponse(@NonNull Call<ResponseBody> call, @NonNull Response<ResponseBody> response) {
                if (response.isSuccessful() && response.body() != null) {
                    try (ResponseBody body = response.body()) {
                        liveData.postValue(Resource.success(body.string()));
                    } catch (Exception e) {
                        liveData.postValue(Resource.error("Failed to read CSV report.", null));
                    }
                } else {
                    liveData.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<ResponseBody> call, @NonNull Throwable t) {
                liveData.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });
        return liveData;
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
                        liveData.postValue(Resource.empty("No records found."));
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

    private <T> LiveData<Resource<T>> enqueueIncidentEnvelope(@NonNull Call<UtilityModels.IncidentEnvelope<T>> call) {
        MutableLiveData<Resource<T>> liveData = new MutableLiveData<>();
        liveData.setValue(Resource.loading(null));
        call.enqueue(new Callback<UtilityModels.IncidentEnvelope<T>>() {
            @Override
            public void onResponse(
                    @NonNull Call<UtilityModels.IncidentEnvelope<T>> call,
                    @NonNull Response<UtilityModels.IncidentEnvelope<T>> response
            ) {
                if (response.isSuccessful() && response.body() != null && response.body().data != null) {
                    liveData.postValue(Resource.success(response.body().data));
                } else {
                    liveData.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<UtilityModels.IncidentEnvelope<T>> call, @NonNull Throwable t) {
                liveData.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });
        return liveData;
    }
}
