package com.powerguard.app.data.repository;

import androidx.annotation.NonNull;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MutableLiveData;

import com.powerguard.app.PowerGuardApp;
import com.powerguard.app.data.api.ApiErrorParser;
import com.powerguard.app.data.api.PowerGuardApiService;
import com.powerguard.app.data.api.RetrofitClient;
import com.powerguard.app.data.demo.DemoDataProvider;
import com.powerguard.app.data.firebase.FirebaseClientProvider;
import com.powerguard.app.data.firebase.FirebaseFirestoreDataSource;
import com.powerguard.app.data.local.MeterCacheDao;
import com.powerguard.app.data.local.MeterCacheEntity;
import com.powerguard.app.data.models.ApiResponse;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.models.UserRole;

import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/**
 * Coordinates Consumer Cloud Firestore queries (when Firebase is active) and Retrofit REST APIs
 * with Room offline caching for telemetry, analytics, billing, recommendations, and theft alerts.
 */
public class ConsumerRepository {

    private final PowerGuardApiService apiService;
    private final MeterCacheDao meterCacheDao;
    private final FirebaseFirestoreDataSource firestoreDataSource;
    private final boolean useFirebase;
    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();

    public ConsumerRepository() {
        this(
                RetrofitClient.getApiService(),
                PowerGuardApp.getInstance().getDatabase().meterCacheDao(),
                FirebaseClientProvider.isAvailable()
                        ? new FirebaseFirestoreDataSource(PowerGuardApp.getInstance().getSessionManager())
                        : null
        );
    }

    public ConsumerRepository(@NonNull PowerGuardApiService apiService, @NonNull MeterCacheDao meterCacheDao) {
        this(apiService, meterCacheDao, null);
    }

    public ConsumerRepository(
            @NonNull PowerGuardApiService apiService,
            @NonNull MeterCacheDao meterCacheDao,
            FirebaseFirestoreDataSource firestoreDataSource
    ) {
        this.apiService = apiService;
        this.meterCacheDao = meterCacheDao;
        this.firestoreDataSource = firestoreDataSource;
        this.useFirebase = firestoreDataSource != null;
    }

    public LiveData<Resource<User>> getProfile() {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createDemoUser(UserRole.CONSUMER));
        if (useFirebase) return firestoreDataSource.getProfile();
        return enqueueEnvelope(apiService.getProfile());
    }

    public LiveData<Resource<ConsumerModels.DashboardOverview>> getOverview() {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createOverview());
        if (useFirebase) return firestoreDataSource.getOverview();
        return enqueueEnvelope(apiService.getAnalyticsOverview());
    }

    public LiveData<Resource<List<ConsumerModels.RealtimePowerPoint>>> getRealtimePower() {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createRealtimePower());
        if (useFirebase) return firestoreDataSource.getRealtimePower();
        return enqueueList(apiService.getConsumerRealtimePower());
    }

    public LiveData<Resource<List<ConsumerModels.ConsumptionPoint>>> getConsumptionHistory() {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createConsumptionHistory());
        if (useFirebase) return firestoreDataSource.getConsumptionHistory();
        return enqueueList(apiService.getConsumerConsumption());
    }

    public LiveData<Resource<List<ConsumerModels.BillChartPoint>>> getBillChartHistory() {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createBillChart());
        if (useFirebase) return firestoreDataSource.getBillChartHistory();
        return enqueueList(apiService.getConsumerBillHistoryChart());
    }

    public LiveData<Resource<ConsumerModels.RecommendationsPayload>> getRecommendations() {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createRecommendations());
        if (useFirebase) return firestoreDataSource.getRecommendations();
        return enqueueEnvelope(apiService.getConsumerRecommendations());
    }

    public LiveData<Resource<List<ConsumerModels.MeterReading>>> getMeterReadings(@NonNull String meterId, int days) {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createMeterReadings(meterId));
        if (useFirebase) {
            return firestoreDataSource.getMeterReadings(meterId, (id, latest) -> cacheLatestReading(id, latest));
        }
        MutableLiveData<Resource<List<ConsumerModels.MeterReading>>> liveData = new MutableLiveData<>();
        liveData.setValue(Resource.loading(null));

        apiService.getMeterReadings(meterId, days).enqueue(new Callback<ApiResponse<List<ConsumerModels.MeterReading>>>() {
            @Override
            public void onResponse(
                    @NonNull Call<ApiResponse<List<ConsumerModels.MeterReading>>> call,
                    @NonNull Response<ApiResponse<List<ConsumerModels.MeterReading>>> response
            ) {
                if (response.isSuccessful() && response.body() != null && response.body().getData() != null) {
                    List<ConsumerModels.MeterReading> readings = response.body().getData();
                    if (!readings.isEmpty()) {
                        cacheLatestReading(meterId, readings.get(0));
                        liveData.postValue(Resource.success(readings));
                    } else {
                        liveData.postValue(Resource.empty("No hardware meter readings recorded yet."));
                    }
                } else {
                    liveData.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<ApiResponse<List<ConsumerModels.MeterReading>>> call, @NonNull Throwable t) {
                liveData.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });

        return liveData;
    }

    public LiveData<List<MeterCacheEntity>> observeCachedMeters() {
        return meterCacheDao.observeAll();
    }

    public LiveData<Resource<List<ConsumerModels.AlertItem>>> getAlerts() {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createAlerts());
        if (useFirebase) return firestoreDataSource.getAlerts();
        return enqueueList(apiService.getAlerts());
    }

    public LiveData<Resource<List<ConsumerModels.BillItem>>> getConsumerBills(@NonNull String consumerId) {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createBills());
        if (useFirebase) return firestoreDataSource.getConsumerBills();
        return enqueueList(apiService.getConsumerBills(consumerId));
    }

    public LiveData<Resource<ConsumerModels.EBillPredictionPayload>> predictConsumerEBill(@NonNull String consumerId) {
        if (DemoDataProvider.isDemoMode()) {
            return DemoDataProvider.liveSuccess(DemoDataProvider.createEBillPrediction());
        }
        if (useFirebase) {
            return firestoreDataSource.predictConsumerEBill();
        }
        return enqueueEnvelope(apiService.predictConsumerEBill(consumerId));
    }

    public LiveData<Resource<ConsumerModels.EBillPredictionPayload>> predictMyEBill() {
        if (DemoDataProvider.isDemoMode()) {
            return DemoDataProvider.liveSuccess(DemoDataProvider.createEBillPrediction());
        }
        if (useFirebase) {
            return firestoreDataSource.predictConsumerEBill();
        }
        return enqueueEnvelope(apiService.predictMyEBill());
    }

    public LiveData<Resource<List<ConsumerModels.TariffPlan>>> getTariffPlans() {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createTariffs());
        if (useFirebase) return firestoreDataSource.getTariffPlans();
        return enqueueList(apiService.getTariffPlans());
    }

    public LiveData<Resource<ConsumerModels.CopilotChatResponse>> askCopilot(@NonNull String message) {
        if (DemoDataProvider.isDemoMode()) return DemoDataProvider.liveSuccess(DemoDataProvider.createCopilotReply(message));
        if (useFirebase) return firestoreDataSource.askCopilot(message);
        return enqueueEnvelope(apiService.chatWithCopilot(new ConsumerModels.CopilotChatRequest(message)));
    }

    private void cacheLatestReading(@NonNull String meterId, @NonNull ConsumerModels.MeterReading latest) {
        ioExecutor.execute(() -> {
            MeterCacheEntity entity = new MeterCacheEntity(meterId);
            entity.serialNumber = meterId;
            entity.status = latest.isAnomaly ? "TAMPERED" : "ACTIVE";
            entity.voltage = latest.voltage != null ? latest.voltage : 0.0;
            entity.current = latest.current != null ? latest.current : 0.0;
            entity.powerWatts = latest.value;
            entity.frequency = latest.frequency != null ? latest.frequency : 50.0;
            entity.powerFactor = latest.powerFactor != null ? latest.powerFactor : 0.0;
            entity.isSimulated = "ESTIMATED".equalsIgnoreCase(latest.source);
            entity.cachedAtEpochMs = System.currentTimeMillis();
            meterCacheDao.upsertAll(Collections.singletonList(entity));
        });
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
            public void onResponse(
                    @NonNull Call<ApiResponse<List<T>>> call,
                    @NonNull Response<ApiResponse<List<T>>> response
            ) {
                if (response.isSuccessful() && response.body() != null && response.body().getData() != null) {
                    List<T> list = response.body().getData();
                    if (list.isEmpty()) {
                        liveData.postValue(Resource.empty("No items available."));
                    } else {
                        liveData.postValue(Resource.success(list));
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
}
