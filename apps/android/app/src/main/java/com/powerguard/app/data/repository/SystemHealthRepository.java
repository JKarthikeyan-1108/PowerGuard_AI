package com.powerguard.app.data.repository;

import androidx.annotation.NonNull;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MutableLiveData;

import com.powerguard.app.data.api.ApiErrorParser;
import com.powerguard.app.data.api.PowerGuardApiService;
import com.powerguard.app.data.api.RetrofitClient;
import com.powerguard.app.data.models.HealthStatus;
import com.powerguard.app.data.models.Resource;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/**
 * Foundation repository validating connectivity to GET /api/health.
 */
public class SystemHealthRepository {

    private final PowerGuardApiService apiService;

    public SystemHealthRepository() {
        this(RetrofitClient.getApiService());
    }

    public SystemHealthRepository(@NonNull PowerGuardApiService apiService) {
        this.apiService = apiService;
    }

    public LiveData<Resource<HealthStatus>> checkServerHealth() {
        MutableLiveData<Resource<HealthStatus>> liveData = new MutableLiveData<>();
        liveData.setValue(Resource.loading(null));

        apiService.getHealth().enqueue(new Callback<HealthStatus>() {
            @Override
            public void onResponse(@NonNull Call<HealthStatus> call, @NonNull Response<HealthStatus> response) {
                if (response.isSuccessful() && response.body() != null) {
                    liveData.postValue(Resource.success(response.body()));
                } else {
                    liveData.postValue(Resource.error(ApiErrorParser.parse(response), null));
                }
            }

            @Override
            public void onFailure(@NonNull Call<HealthStatus> call, @NonNull Throwable t) {
                liveData.postValue(Resource.error(ApiErrorParser.parseThrowable(t), null));
            }
        });

        return liveData;
    }
}
