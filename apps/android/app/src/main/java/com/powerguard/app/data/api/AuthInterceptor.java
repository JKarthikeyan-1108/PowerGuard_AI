package com.powerguard.app.data.api;

import androidx.annotation.NonNull;

import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.utils.Constants;

import java.io.IOException;

import okhttp3.Interceptor;
import okhttp3.Request;
import okhttp3.Response;

/**
 * Attaches mobile client headers and Bearer access token to outgoing API requests.
 */
public class AuthInterceptor implements Interceptor {

    private final SecureSessionManager sessionManager;

    public AuthInterceptor(@NonNull SecureSessionManager sessionManager) {
        this.sessionManager = sessionManager;
    }

    @NonNull
    @Override
    public Response intercept(@NonNull Chain chain) throws IOException {
        Request original = chain.request();
        Request.Builder builder = original.newBuilder()
                .header(Constants.HEADER_CLIENT_PLATFORM, Constants.CLIENT_PLATFORM_ANDROID);

        String token = sessionManager.getAccessToken();
        if (token != null && !token.isEmpty() && original.header(Constants.HEADER_AUTHORIZATION) == null) {
            builder.header(Constants.HEADER_AUTHORIZATION, Constants.BEARER_PREFIX + token);
        }

        return chain.proceed(builder.build());
    }
}
