package com.powerguard.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import androidx.arch.core.executor.testing.InstantTaskExecutorRule;
import androidx.lifecycle.MutableLiveData;

import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.repository.ConsumerRepository;
import com.powerguard.app.viewmodel.ConsumerViewModel;

import org.junit.Rule;
import org.junit.Test;

import java.util.Collections;

public class ConsumerViewModelTest {

    @Rule
    public final InstantTaskExecutorRule instantRule = new InstantTaskExecutorRule();

    @Test
    public void rebindDetachesPreviousInFlightSourceSoStaleResponseCannotClobberNewer() {
        ConsumerRepository repository = mock(ConsumerRepository.class);
        MutableLiveData<Resource<ConsumerModels.EBillPredictionPayload>> staleSource = new MutableLiveData<>();
        MutableLiveData<Resource<ConsumerModels.EBillPredictionPayload>> freshSource = new MutableLiveData<>();
        staleSource.setValue(Resource.loading(null));
        freshSource.setValue(Resource.loading(null));

        when(repository.predictMyEBill()).thenReturn(staleSource).thenReturn(freshSource);
        when(repository.getBillChartHistory()).thenReturn(new MutableLiveData<>());
        when(repository.getTariffPlans()).thenReturn(new MutableLiveData<>());

        ConsumerViewModel viewModel = new ConsumerViewModel(repository);
        viewModel.getEBillPredictionState().observeForever(res -> {});

        viewModel.loadBillChartOnly();
        viewModel.loadBillChartOnly();

        ConsumerModels.EBillPredictionPayload freshPayload = new ConsumerModels.EBillPredictionPayload();
        freshPayload.consumerId = "fresh-consumer";
        freshSource.setValue(Resource.success(freshPayload));

        // Emit stale error after fresh source was bound & resolved; must be ignored
        staleSource.setValue(Resource.error("stale timeout", null));

        Resource<ConsumerModels.EBillPredictionPayload> current = viewModel.getEBillPredictionState().getValue();
        assertNotNull(current);
        assertEquals(Resource.Status.SUCCESS, current.status);
        assertNotNull(current.data);
        assertEquals("fresh-consumer", current.data.consumerId);
    }

    @Test
    public void loadBillChartOnlyCallsPredictMyEBillInsteadOfMePath() {
        ConsumerRepository repository = mock(ConsumerRepository.class);
        when(repository.predictMyEBill()).thenReturn(new MutableLiveData<>(Resource.loading(null)));
        when(repository.getBillChartHistory()).thenReturn(new MutableLiveData<>(Resource.success(Collections.emptyList())));
        when(repository.getTariffPlans()).thenReturn(new MutableLiveData<>(Resource.success(Collections.emptyList())));

        ConsumerViewModel viewModel = new ConsumerViewModel(repository);
        viewModel.loadBillChartOnly();

        verify(repository).predictMyEBill();
    }
}
