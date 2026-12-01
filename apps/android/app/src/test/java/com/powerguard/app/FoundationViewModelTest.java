package com.powerguard.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import androidx.arch.core.executor.testing.InstantTaskExecutorRule;
import androidx.lifecycle.MutableLiveData;

import com.powerguard.app.data.models.HealthStatus;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.repository.SystemHealthRepository;
import com.powerguard.app.viewmodel.FoundationViewModel;

import org.junit.Rule;
import org.junit.Test;

public class FoundationViewModelTest {

    @Rule
    public final InstantTaskExecutorRule instantRule = new InstantTaskExecutorRule();

    @Test
    public void exposesRepositoryHealthState() {
        SystemHealthRepository repository = mock(SystemHealthRepository.class);
        MutableLiveData<Resource<HealthStatus>> fakeSource = new MutableLiveData<>();
        HealthStatus ok = new HealthStatus();
        fakeSource.setValue(Resource.success(ok));
        when(repository.checkServerHealth()).thenReturn(fakeSource);

        FoundationViewModel viewModel = new FoundationViewModel(repository);
        viewModel.getHealthState().observeForever(res -> {});
        viewModel.checkHealth();

        Resource<HealthStatus> value = viewModel.getHealthState().getValue();
        assertNotNull(value);
        assertEquals(Resource.Status.SUCCESS, value.status);
    }
}
