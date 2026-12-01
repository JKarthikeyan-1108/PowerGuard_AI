package com.powerguard.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import androidx.arch.core.executor.testing.InstantTaskExecutorRule;
import androidx.lifecycle.LiveData;

import com.powerguard.app.data.api.PowerGuardApiService;
import com.powerguard.app.data.models.AdminModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.repository.AdminRepository;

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

public class AdminRepositoryTest {

    @Rule
    public final InstantTaskExecutorRule instantRule = new InstantTaskExecutorRule();

    private MockWebServer mockWebServer;
    private AdminRepository repository;

    @Before
    public void setUp() throws Exception {
        mockWebServer = new MockWebServer();
        mockWebServer.start();

        PowerGuardApiService apiService = new Retrofit.Builder()
                .baseUrl(mockWebServer.url("/api/"))
                .addConverterFactory(GsonConverterFactory.create())
                .build()
                .create(PowerGuardApiService.class);

        repository = new AdminRepository(apiService);
    }

    @After
    public void tearDown() throws Exception {
        mockWebServer.shutdown();
    }

    @Test
    public void parsesHealthDashboardAndAiModels() throws Exception {
        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"success\":true,\"data\":{\"overall\":\"HEALTHY\",\"score\":97,\"system\":{\"cpu\":{\"usagePercent\":24.5,\"cores\":4},\"memory\":{\"usagePercent\":52.1}},\"api\":{\"avgResponseTimeMs\":14.2,\"requestsPerMinute\":12.0},\"ai\":{\"status\":\"HEALTHY\",\"latencyMs\":19.0,\"modelsLoaded\":2,\"totalPredictions\":310,\"avgInferenceTimeMs\":11.5,\"models\":[{\"name\":\"IsolationForest\",\"version\":\"v1.0\",\"status\":\"ACTIVE\"}]},\"mqtt\":{\"connected\":true},\"socket\":{\"connected\":true}}}"));

        Resource<AdminModels.HealthDashboard> dash = awaitTerminal(repository.getMonitoringDashboard());
        assertNotNull(dash);
        assertEquals(Resource.Status.SUCCESS, dash.status);
        assertEquals("HEALTHY", dash.data.overall);
        assertEquals(97, dash.data.score);
        assertEquals(1, dash.data.ai.models.size());
        assertTrue(dash.data.mqtt.connected);
    }

    @Test
    public void managesUsersAndDeviceCommands() throws Exception {
        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"success\":true,\"data\":[{\"id\":\"u1\",\"email\":\"officer@pg.io\",\"firstName\":\"Rajesh\",\"lastName\":\"Kumar\",\"role\":\"UTILITY_OFFICER\",\"status\":\"ACTIVE\"}]}"));

        Resource<List<User>> users = awaitTerminal(repository.getUsers("UTILITY_OFFICER", null));
        assertNotNull(users);
        assertEquals(Resource.Status.SUCCESS, users.status);
        assertEquals("Rajesh Kumar", users.data.get(0).getFullName());

        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"success\":true,\"message\":\"User suspended\"}"));
        Resource<String> suspendRes = awaitTerminal(repository.suspendUser("u1"));
        assertEquals("User suspended", suspendRes.data);

        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"status\":\"success\",\"message\":\"Restart command sent\"}"));
        Resource<String> restartRes = awaitTerminal(repository.restartDevice("m1"));
        assertEquals("Restart command sent", restartRes.data);
    }

    @Test
    public void parsesAuditLogsAndSystemSettings() throws Exception {
        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"success\":true,\"data\":[{\"id\":\"a1\",\"action\":\"LOGIN\",\"resource\":\"auth\",\"timestamp\":\"2026-12-01T12:00:00Z\"}]}"));
        Resource<List<AdminModels.AuditLogItem>> logs = awaitTerminal(repository.getAuditLogs());
        assertEquals(Resource.Status.SUCCESS, logs.status);
        assertEquals("LOGIN", logs.data.get(0).action);

        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"success\":true,\"data\":[{\"id\":\"s1\",\"key\":\"THEFT_THRESHOLD\",\"value\":\"-0.015\",\"scope\":\"global\"}]}"));
        Resource<List<AdminModels.SystemSettingItem>> settings = awaitTerminal(repository.getSystemSettings());
        assertEquals(Resource.Status.SUCCESS, settings.status);
        assertEquals("THEFT_THRESHOLD", settings.data.get(0).key);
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
