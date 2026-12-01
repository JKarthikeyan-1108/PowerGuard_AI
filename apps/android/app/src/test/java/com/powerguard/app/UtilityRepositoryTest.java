package com.powerguard.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import androidx.arch.core.executor.testing.InstantTaskExecutorRule;
import androidx.lifecycle.LiveData;

import com.powerguard.app.data.api.PowerGuardApiService;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.UtilityModels;
import com.powerguard.app.data.repository.UtilityRepository;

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

public class UtilityRepositoryTest {

    @Rule
    public final InstantTaskExecutorRule instantRule = new InstantTaskExecutorRule();

    private MockWebServer mockWebServer;
    private UtilityRepository repository;

    @Before
    public void setUp() throws Exception {
        mockWebServer = new MockWebServer();
        mockWebServer.start();

        PowerGuardApiService apiService = new Retrofit.Builder()
                .baseUrl(mockWebServer.url("/api/"))
                .addConverterFactory(GsonConverterFactory.create())
                .build()
                .create(PowerGuardApiService.class);

        repository = new UtilityRepository(apiService);
    }

    @After
    public void tearDown() throws Exception {
        mockWebServer.shutdown();
    }

    @Test
    public void parsesTransformersAndTheftHeatmap() throws Exception {
        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"success\":true,\"data\":[{\"id\":\"tx1\",\"name\":\"Substation A\",\"serialNumber\":\"TX-001\",\"capacity\":500,\"currentLoad\":340,\"loadPercent\":68,\"latitude\":13.08,\"longitude\":80.27,\"status\":\"ACTIVE\"}]}"));

        Resource<List<UtilityModels.TransformerItem>> txs = awaitTerminal(repository.getTransformers());
        assertNotNull(txs);
        assertEquals(Resource.Status.SUCCESS, txs.status);
        assertEquals(1, txs.data.size());
        assertEquals(68.0, txs.data.get(0).loadPercent, 0.01);

        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"success\":true,\"data\":[{\"id\":\"m2\",\"lat\":13.04,\"lng\":80.23,\"riskLevel\":\"CRITICAL\",\"probability\":0.94}]}"));

        Resource<List<UtilityModels.TheftHeatmapPoint>> heatmap = awaitTerminal(repository.getTheftHeatmap());
        assertNotNull(heatmap);
        assertEquals(Resource.Status.SUCCESS, heatmap.status);
        assertEquals("CRITICAL", heatmap.data.get(0).riskLevel);
    }

    @Test
    public void parsesIncidentsEnvelopeAndUpdatesAlertStatus() throws Exception {
        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"status\":\"success\",\"data\":{\"data\":[{\"id\":\"inc1\",\"title\":\"Meter Bypass Check\",\"description\":\"Inspect seal\",\"status\":\"OPEN\",\"priority\":\"HIGH\"}],\"total\":1}}"));

        Resource<List<UtilityModels.IncidentItem>> incidents = awaitTerminal(repository.getIncidents(null));
        assertNotNull(incidents);
        assertEquals(Resource.Status.SUCCESS, incidents.status);
        assertEquals("Meter Bypass Check", incidents.data.get(0).title);

        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"success\":true,\"data\":{\"id\":\"alt1\",\"status\":\"INVESTIGATING\"}}"));

        Resource<ConsumerModels.AlertItem> updated = awaitTerminal(repository.updateAlertStatus("alt1", "INVESTIGATING"));
        assertNotNull(updated);
        assertEquals(Resource.Status.SUCCESS, updated.status);
        assertEquals("INVESTIGATING", updated.data.status);
    }

    @Test
    public void exportsAlertsCsvBody() throws Exception {
        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("id,meter,severity\nalt1,MTR-002,CRITICAL"));

        Resource<String> csv = awaitTerminal(repository.exportAlertsCsv());
        assertNotNull(csv);
        assertEquals(Resource.Status.SUCCESS, csv.status);
        assertTrue(csv.data.contains("MTR-002"));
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
