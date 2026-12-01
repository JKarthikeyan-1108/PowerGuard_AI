package com.powerguard.app.data.api;

import android.content.Context;

import androidx.annotation.NonNull;

import com.powerguard.app.BuildConfig;
import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.utils.Constants;

import java.util.concurrent.TimeUnit;

import okhttp3.OkHttpClient;
import okhttp3.logging.HttpLoggingInterceptor;
import retrofit2.Retrofit;
import retrofit2.converter.gson.GsonConverterFactory;

/**
 * Singleton Retrofit and OkHttp client configured with BuildConfig URLs,
 * bearer auth interceptor, and single-flight token refresh.
 */
public final class RetrofitClient {

    private static volatile Retrofit retrofit;
    private static volatile PowerGuardApiService apiService;
    private static volatile TokenAuthenticator tokenAuthenticator;

    private RetrofitClient() {}

    public static synchronized void init(
            @NonNull Context context,
            @NonNull SecureSessionManager sessionManager
    ) {
        if (retrofit != null) {
            return;
        }

        HttpLoggingInterceptor loggingInterceptor = new HttpLoggingInterceptor();
        loggingInterceptor.setLevel(BuildConfig.ENABLE_HTTP_LOGS
                ? HttpLoggingInterceptor.Level.BODY
                : HttpLoggingInterceptor.Level.NONE);

        OkHttpClient refreshClient = new OkHttpClient.Builder()
                .connectTimeout(Constants.NETWORK_TIMEOUT_SECONDS, TimeUnit.SECONDS)
                .readTimeout(Constants.NETWORK_TIMEOUT_SECONDS, TimeUnit.SECONDS)
                .addInterceptor(loggingInterceptor)
                .build();

        tokenAuthenticator = new TokenAuthenticator(
                sessionManager,
                BuildConfig.API_BASE_URL,
                refreshClient
        );

        OkHttpClient okHttpClient = new OkHttpClient.Builder()
                .connectTimeout(Constants.NETWORK_TIMEOUT_SECONDS, TimeUnit.SECONDS)
                .readTimeout(Constants.NETWORK_TIMEOUT_SECONDS, TimeUnit.SECONDS)
                .writeTimeout(Constants.NETWORK_TIMEOUT_SECONDS, TimeUnit.SECONDS)
                .addInterceptor(new AuthInterceptor(sessionManager))
                .addInterceptor(loggingInterceptor)
                .authenticator(tokenAuthenticator)
                .build();

        retrofit = new Retrofit.Builder()
                .baseUrl(BuildConfig.API_BASE_URL)
                .client(okHttpClient)
                .addConverterFactory(GsonConverterFactory.create())
                .build();

        apiService = retrofit.create(PowerGuardApiService.class);
    }

    @NonNull
    public static PowerGuardApiService getApiService() {
        if (apiService == null) {
            throw new IllegalStateException("RetrofitClient.init() must be called in Application.onCreate()");
        }
        return apiService;
    }

    @NonNull
    public static TokenAuthenticator getTokenAuthenticator() {
        if (tokenAuthenticator == null) {
            throw new IllegalStateException("RetrofitClient.init() must be called before accessing TokenAuthenticator");
        }
        return tokenAuthenticator;
    }
}
