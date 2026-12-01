package com.powerguard.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;

import androidx.arch.core.executor.testing.InstantTaskExecutorRule;
import androidx.lifecycle.LiveData;

import com.powerguard.app.data.api.PowerGuardApiService;
import com.powerguard.app.data.local.MeterCacheDao;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.repository.ConsumerRepository;

import org.junit.After;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;

import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import retrofit2.Retrofit;
import retrofit2.converter.gson.GsonConverterFactory;

public class ConsumerRepositoryTest {

    @Rule
    public final InstantTaskExecutorRule instantRule = new InstantTaskExecutorRule();

    private MockWebServer mockWebServer;
    private MeterCacheDao meterCacheDao;
    private ConsumerRepository repository;

    @Before
    public void setUp() throws Exception {
        mockWebServer = new MockWebServer();
        mockWebServer.start();

        PowerGuardApiService apiService = new Retrofit.Builder()
                .baseUrl(mockWebServer.url("/api/"))
                .addConverterFactory(GsonConverterFactory.create())
                .build()
                .create(PowerGuardApiService.class);

        meterCacheDao = mock(MeterCacheDao.class);
        repository = new ConsumerRepository(apiService, meterCacheDao);
    }

    @After
    public void tearDown() throws Exception {
        mockWebServer.shutdown();
    }

    @Test
    public void fetchesOverviewAndRecommendations() throws Exception {
        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"success\":true,\"data\":{\"activeAlerts\":1,\"totalConsumptionLast30Days\":340.2,\"predictedBill\":68.4,\"avgDailyUsage\":11.3}}"));

        Resource<ConsumerModels.DashboardOverview> overview = awaitTerminal(repository.getOverview());
        assertNotNull(overview);
        assertEquals(Resource.Status.SUCCESS, overview.status);
        assertNotNull(overview.data);
        assertEquals(68.4, overview.data.predictedBill, 0.01);

        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"success\":true,\"data\":{\"efficiencyScore\":91,\"isSimulated\":false,\"recommendations\":[{\"id\":\"r1\",\"type\":\"TARIFF\",\"title\":\"Shift peak load\",\"content\":\"Run AC after 9 PM\",\"estimatedSavings\":12.5}]}}"));

        Resource<ConsumerModels.RecommendationsPayload> recs = awaitTerminal(repository.getRecommendations());
        assertNotNull(recs);
        assertEquals(Resource.Status.SUCCESS, recs.status);
        assertNotNull(recs.data);
        assertEquals(Integer.valueOf(91), recs.data.efficiencyScore);
        assertEquals(1, recs.data.recommendations.size());
    }

    @Test
    public void cachesLatestMeterReadingIntoRoomDao() throws Exception {
        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"success\":true,\"data\":[{\"id\":\"rdg1\",\"meterId\":\"m1\",\"value\":1250.0,\"voltage\":231.2,\"current\":5.4,\"powerFactor\":0.97,\"frequency\":50.0,\"timestamp\":\"2026-12-01T10:00:00Z\",\"source\":\"SMART_METER\",\"isAnomaly\":false}]}"));

        Resource<List<ConsumerModels.MeterReading>> readings = awaitTerminal(repository.getMeterReadings("m1", 1));
        assertNotNull(readings);
        assertEquals(Resource.Status.SUCCESS, readings.status);
        verify(meterCacheDao, timeout(1000)).upsertAll(anyList());
    }

    private <T> Resource<T> awaitTerminal(LiveData<Resource<T>> liveData) throws InterruptedException {
        final Resource<T>[] holder = new Resource[1];
        CountDownLatch latch = new CountDownLatch(1);
        liveData.observeForever(res -> {
            if (res != null && res.status != Resource.Status.LOADING) {
                holder[0] = res;
                latch.countDown();
            }
        });
        latch.await(3, TimeUnit.SECONDS);
        return holder[0];
    }
}
