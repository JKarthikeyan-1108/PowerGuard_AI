package com.powerguard.app.data.api;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.google.android.gms.tasks.Tasks;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.auth.GetTokenResult;
import com.google.gson.Gson;
import com.powerguard.app.data.firebase.FirebaseClientProvider;
import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.utils.Constants;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import okhttp3.Authenticator;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import okhttp3.Route;

/**
 * Synchronized OkHttp Authenticator that attempts a single-flight refresh when receiving HTTP 401.
 */
public class TokenAuthenticator implements Authenticator {

    public interface SessionExpiredListener {
        void onSessionExpired();
    }

    private static final MediaType JSON = MediaType.get("application/json; charset=utf-8");

    private final SecureSessionManager sessionManager;
    private final String baseUrl;
    private final OkHttpClient refreshClient;
    private final Gson gson = new Gson();
    @Nullable
    private SessionExpiredListener sessionExpiredListener;

    public TokenAuthenticator(
            @NonNull SecureSessionManager sessionManager,
            @NonNull String baseUrl,
            @NonNull OkHttpClient refreshClient
    ) {
        this.sessionManager = sessionManager;
        this.baseUrl = baseUrl;
        this.refreshClient = refreshClient;
    }

    public void setSessionExpiredListener(@Nullable SessionExpiredListener listener) {
        this.sessionExpiredListener = listener;
    }

    @Nullable
    @Override
    public synchronized Request authenticate(@Nullable Route route, @NonNull Response response) throws IOException {
        // Avoid infinite retry loops on auth endpoints or repeated 401s
        String path = response.request().url().encodedPath();
        if (path.contains("/auth/login") || path.contains("/auth/refresh") || responseCount(response) >= 2) {
            return null;
        }

        String currentAccessToken = sessionManager.getAccessToken();
        String requestToken = extractBearerToken(response.request());

        // Another thread already refreshed the token
        if (currentAccessToken != null && !currentAccessToken.equals(requestToken)) {
            return response.request().newBuilder()
                    .header(Constants.HEADER_AUTHORIZATION, Constants.BEARER_PREFIX + currentAccessToken)
                    .build();
        }

        if (!sessionManager.isDemoMode() && FirebaseClientProvider.isAvailable()) {
            FirebaseAuth fbAuth = FirebaseClientProvider.getAuth();
            FirebaseUser fbUser = fbAuth != null ? fbAuth.getCurrentUser() : null;
            if (fbUser != null) {
                try {
                    GetTokenResult refreshed = Tasks.await(fbUser.getIdToken(true), 15, TimeUnit.SECONDS);
                    String newIdToken = refreshed != null ? refreshed.getToken() : null;
                    if (newIdToken != null && !newIdToken.isEmpty()) {
                        sessionManager.saveTokens(newIdToken, fbUser.getUid());
                        return response.request().newBuilder()
                                .header(Constants.HEADER_AUTHORIZATION, Constants.BEARER_PREFIX + newIdToken)
                                .build();
                    }
                } catch (Exception ignored) {
                    notifySessionExpired();
                    return null;
                }
            }
        }

        String refreshToken = sessionManager.getRefreshToken();
        if (refreshToken == null || refreshToken.isEmpty()) {
            notifySessionExpired();
            return null;
        }

        Map<String, String> payload = new HashMap<>();
        payload.put("refreshToken", refreshToken);
        Request refreshRequest = new Request.Builder()
                .url(baseUrl + "auth/refresh")
                .header(Constants.HEADER_CLIENT_PLATFORM, Constants.CLIENT_PLATFORM_ANDROID)
                .post(RequestBody.create(gson.toJson(payload), JSON))
                .build();

        try (Response refreshResponse = refreshClient.newCall(refreshRequest).execute()) {
            if (!refreshResponse.isSuccessful() || refreshResponse.body() == null) {
                notifySessionExpired();
                return null;
            }
            RefreshBody parsed = gson.fromJson(refreshResponse.body().string(), RefreshBody.class);
            if (parsed == null || parsed.data == null || parsed.data.accessToken == null) {
                notifySessionExpired();
                return null;
            }
            sessionManager.saveTokens(parsed.data.accessToken, parsed.data.refreshToken);
            return response.request().newBuilder()
                    .header(Constants.HEADER_AUTHORIZATION, Constants.BEARER_PREFIX + parsed.data.accessToken)
                    .build();
        } catch (Exception ex) {
            notifySessionExpired();
            return null;
        }
    }

    private void notifySessionExpired() {
        sessionManager.clearSession();
        if (sessionExpiredListener != null) {
            sessionExpiredListener.onSessionExpired();
        }
    }

    @Nullable
    private String extractBearerToken(Request request) {
        String header = request.header(Constants.HEADER_AUTHORIZATION);
        if (header != null && header.startsWith(Constants.BEARER_PREFIX)) {
            return header.substring(Constants.BEARER_PREFIX.length());
        }
        return null;
    }

    private int responseCount(Response response) {
        int count = 1;
        while ((response = response.priorResponse()) != null) {
            count++;
        }
        return count;
    }

    private static class RefreshBody {
        RefreshData data;
    }

    private static class RefreshData {
        String accessToken;
        String refreshToken;
    }
}
