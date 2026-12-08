package com.powerguard.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import androidx.arch.core.executor.testing.InstantTaskExecutorRule;
import androidx.lifecycle.LiveData;

import com.powerguard.app.data.api.PowerGuardApiService;
import com.powerguard.app.data.demo.DemoDataProvider;
import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.models.UserRole;
import com.powerguard.app.data.repository.AuthRepository;

import java.util.List;

import org.junit.After;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import retrofit2.Retrofit;
import retrofit2.converter.gson.GsonConverterFactory;

public class AuthRepositoryTest {

    @Rule
    public final InstantTaskExecutorRule instantRule = new InstantTaskExecutorRule();

    private MockWebServer mockWebServer;
    private SecureSessionManager sessionManager;
    private AuthRepository authRepository;

    @Before
    public void setUp() throws Exception {
        mockWebServer = new MockWebServer();
        mockWebServer.start();

        PowerGuardApiService apiService = new Retrofit.Builder()
                .baseUrl(mockWebServer.url("/api/"))
                .addConverterFactory(GsonConverterFactory.create())
                .build()
                .create(PowerGuardApiService.class);

        sessionManager = mock(SecureSessionManager.class);
        authRepository = new AuthRepository(apiService, sessionManager, null);
    }

    @After
    public void tearDown() throws Exception {
        mockWebServer.shutdown();
    }

    @Test
    public void loginSavesTokensAndRoleOnSuccess() throws Exception {
        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"success\":true,\"data\":{\"accessToken\":\"jwt-access\",\"refreshToken\":\"jwt-refresh\",\"user\":{\"id\":\"u1\",\"email\":\"officer@powerguard.io\",\"firstName\":\"Rajesh\",\"lastName\":\"Kumar\",\"role\":\"UTILITY_OFFICER\"}}}"));

        Resource<User> result = awaitTerminal(authRepository.login("officer@powerguard.io", "Pass1234"));
        assertNotNull(result);
        assertEquals(Resource.Status.SUCCESS, result.status);
        assertNotNull(result.data);
        assertEquals(UserRole.UTILITY_OFFICER, result.data.getUserRole());

        verify(sessionManager).saveTokens("jwt-access", "jwt-refresh");
        verify(sessionManager).saveUserSummary("u1", "officer@powerguard.io", "Rajesh Kumar", UserRole.UTILITY_OFFICER);
    }

    @Test
    public void loginReturnsErrorOn401() throws Exception {
        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(401)
                .setBody("{\"success\":false,\"error\":\"Invalid email or password\"}"));

        Resource<User> result = awaitTerminal(authRepository.login("bad@powerguard.io", "wrongpass"));
        assertNotNull(result);
        assertEquals(Resource.Status.ERROR, result.status);
        assertEquals("Invalid email or password", result.message);
    }

    @Test
    public void logoutClearsSession() throws Exception {
        when(sessionManager.getRefreshToken()).thenReturn("jwt-refresh");
        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"success\":true,\"message\":\"Logged out successfully\"}"));

        Resource<String> result = awaitTerminal(authRepository.logout());
        assertNotNull(result);
        assertEquals(Resource.Status.SUCCESS, result.status);
        verify(sessionManager).clearSession();
    }

    @Test
    public void deleteMyAccountCallsDeleteMeAndClearsSession() throws Exception {
        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"success\":true,\"deleted\":true,\"message\":\"Account and personal data permanently deleted.\"}"));

        Resource<String> result = awaitTerminal(authRepository.deleteMyAccount());
        assertNotNull(result);
        assertEquals(Resource.Status.SUCCESS, result.status);
        assertEquals("DELETE", mockWebServer.takeRequest().getMethod());
        verify(sessionManager).clearSession();
    }

    @Test
    public void startDemoSessionPersistsRoleAndUsesSimulatedSource() throws Exception {
        Resource<User> result = awaitTerminal(authRepository.startDemoSession(UserRole.UTILITY_OFFICER));
        assertNotNull(result);
        assertEquals(Resource.Status.SUCCESS, result.status);
        assertNotNull(result.data);
        assertEquals(UserRole.UTILITY_OFFICER, result.data.getUserRole());
        assertEquals("utility@powerguard.io", result.data.getEmail());
        verify(sessionManager).setDemoMode(true);
        verify(sessionManager).saveTokens("demo-preview-session", null);

        List<ConsumerModels.MeterReading> simReadings = DemoDataProvider.createMeterReadings("demo-meter-001");
        assertEquals("ESTIMATED", simReadings.get(0).source);
    }

    @Test
    public void demoLogoutClearsSessionWithoutNetworkCall() throws Exception {
        when(sessionManager.isDemoMode()).thenReturn(true);
        Resource<String> result = awaitTerminal(authRepository.logout());
        assertNotNull(result);
        assertEquals(Resource.Status.SUCCESS, result.status);
        assertEquals(0, mockWebServer.getRequestCount());
        verify(sessionManager).clearSession();
    }

    private <T> Resource<T> awaitTerminal(LiveData<Resource<T>> liveData) throws InterruptedException {
        AtomicReference<Resource<T>> holder = new AtomicReference<>();
        CountDownLatch latch = new CountDownLatch(1);
        liveData.observeForever(res -> {
            if (res != null && res.status != Resource.Status.LOADING) {
                holder.set(res);
                latch.countDown();
            }
        });
        latch.await(3, TimeUnit.SECONDS);
        return holder.get();
    }
}
