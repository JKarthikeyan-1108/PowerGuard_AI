package com.powerguard.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.powerguard.app.data.api.TokenAuthenticator;
import com.powerguard.app.data.local.SecureSessionManager;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;

import okhttp3.OkHttpClient;
import okhttp3.Protocol;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;

public class TokenAuthenticatorTest {

    private MockWebServer mockWebServer;
    private SecureSessionManager sessionManager;
    private TokenAuthenticator authenticator;

    @Before
    public void setUp() throws Exception {
        mockWebServer = new MockWebServer();
        mockWebServer.start();
        sessionManager = mock(SecureSessionManager.class);
        authenticator = new TokenAuthenticator(
                sessionManager,
                mockWebServer.url("/api/").toString(),
                new OkHttpClient()
        );
    }

    @After
    public void tearDown() throws Exception {
        mockWebServer.shutdown();
    }

    @Test
    public void refreshesAccessTokenOn401AndRetriesRequest() throws Exception {
        when(sessionManager.getAccessToken()).thenReturn("expired-access");
        when(sessionManager.getRefreshToken()).thenReturn("valid-refresh");

        mockWebServer.enqueue(new MockResponse()
                .setResponseCode(200)
                .setBody("{\"success\":true,\"data\":{\"accessToken\":\"new-access\",\"refreshToken\":\"new-refresh\"}}"));

        Request originalRequest = new Request.Builder()
                .url(mockWebServer.url("/api/meters"))
                .header("Authorization", "Bearer expired-access")
                .build();

        Response unauthorized = new Response.Builder()
                .request(originalRequest)
                .protocol(Protocol.HTTP_1_1)
                .code(401)
                .message("Unauthorized")
                .build();

        Request retried = authenticator.authenticate(null, unauthorized);

        assertNotNull(retried);
        assertEquals("Bearer new-access", retried.header("Authorization"));
        verify(sessionManager).saveTokens("new-access", "new-refresh");
    }

    @Test
    public void clearsSessionWhenRefreshFails() throws Exception {
        when(sessionManager.getAccessToken()).thenReturn("expired-access");
        when(sessionManager.getRefreshToken()).thenReturn("bad-refresh");

        mockWebServer.enqueue(new MockResponse().setResponseCode(401));

        Request originalRequest = new Request.Builder()
                .url(mockWebServer.url("/api/meters"))
                .header("Authorization", "Bearer expired-access")
                .build();

        Response unauthorized = new Response.Builder()
                .request(originalRequest)
                .protocol(Protocol.HTTP_1_1)
                .code(401)
                .message("Unauthorized")
                .build();

        Request retried = authenticator.authenticate(null, unauthorized);

        assertNull(retried);
        verify(sessionManager).clearSession();
    }
}
