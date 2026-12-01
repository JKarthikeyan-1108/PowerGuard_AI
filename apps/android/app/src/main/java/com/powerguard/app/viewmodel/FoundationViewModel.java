package com.powerguard.app.viewmodel;

import androidx.annotation.NonNull;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MediatorLiveData;
import androidx.lifecycle.ViewModel;

import com.powerguard.app.data.models.HealthStatus;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.repository.SystemHealthRepository;

/**
 * Foundation ViewModel verifying live MVVM + Retrofit data flow.
 */
public class FoundationViewModel extends ViewModel {

    private final SystemHealthRepository repository;
    private final MediatorLiveData<Resource<HealthStatus>> healthState = new MediatorLiveData<>();
    private LiveData<Resource<HealthStatus>> currentSource;

    public FoundationViewModel() {
        this(new SystemHealthRepository());
    }

    public FoundationViewModel(@NonNull SystemHealthRepository repository) {
        this.repository = repository;
    }

    public LiveData<Resource<HealthStatus>> getHealthState() {
        return healthState;
    }

    public void checkHealth() {
        if (currentSource != null) {
            healthState.removeSource(currentSource);
        }
        currentSource = repository.checkServerHealth();
        healthState.addSource(currentSource, healthState::setValue);
    }
}
