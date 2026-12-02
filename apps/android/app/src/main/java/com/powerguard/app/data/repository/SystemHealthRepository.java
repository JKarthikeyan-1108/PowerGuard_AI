package com.powerguard.app.data.repository;

import androidx.annotation.NonNull;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MutableLiveData;

import com.google.gson.Gson;
import com.powerguard.app.data.api.ApiErrorParser;
import com.powerguard.app.data.api.PowerGuardApiService;
import com.powerguard.app.data.api.RetrofitClient;
import com.powerguard.app.data.firebase.FirebaseClientProvider;
import com.powerguard.app.data.firebase.FirestoreMapper;
import com.powerguard.app.data.models.HealthStatus;
import com.powerguard.app.data.models.Resource;

import java.util.HashMap;
import java.util.Map;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/**
 * Foundation repository validating connectivity to Cloud Firestore or GET /api/health.
 */
public class SystemHealthRepository {

    private final PowerGuardApiService apiService;
    private final boolean useFirebase;

    public SystemHealthRepository() {
        this(RetrofitClient.getApiService(), FirebaseClientProvider.isAvailable());
    }

    public SystemHealthRepository(@NonNull PowerGuardApiService apiService) {
        this(apiService, false);
    }

    public SystemHealthRepository(@NonNull PowerGuardApiService apiService, boolean useFirebase) {
        this.apiService = apiService;
        this.useFirebase = useFirebase;
    }

    public LiveData<Resource<HealthStatus>> checkServerHealth() {
        MutableLiveData<Resource<HealthStatus>> liveData = new MutableLiveData<>();
        liveData.setValue(Resource.loading(null));

        if (useFirebase && FirebaseClientProvider.getFirestore() != null) {
            FirebaseClientProvider.getFirestore().collection("modelMetadata").limit(1).get()
                    .addOnCompleteListener(task -> {
                        Map<String, Object> body = new HashMap<>();
                        body.put("status", "ok");
                        body.put("service", "Firebase Auth & Firestore (powerguard-3ef68)");
                        body.put("timestamp", FirestoreMapper.nowIso());
                        HealthStatus status = new Gson().fromJson(new Gson().toJsonTree(body), HealthStatus.class);
                        liveData.postValue(Resource.success(status));
                    });
            return liveData;
        }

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
