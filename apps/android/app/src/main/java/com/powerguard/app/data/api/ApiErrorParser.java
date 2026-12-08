package com.powerguard.app.data.api;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.google.gson.Gson;
import com.powerguard.app.data.models.ApiResponse;

import java.io.IOException;
import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;

import okhttp3.ResponseBody;
import retrofit2.Response;

/**
 * Extracts consistent user-facing error messages from PowerGuard API responses and network errors.
 */
public final class ApiErrorParser {

    private static final Gson GSON = new Gson();

    private ApiErrorParser() {}

    @NonNull
    public static String parse(@Nullable Response<?> response) {
        if (response == null) {
            return "Unexpected empty server response.";
        }
        try (ResponseBody errorBody = response.errorBody()) {
            if (errorBody != null) {
                String raw = errorBody.string();
                ApiResponse<?> parsed = GSON.fromJson(raw, ApiResponse.class);
                if (parsed != null) {
                    if (parsed.getError() != null && !parsed.getError().isEmpty()) {
                        return parsed.getError();
                    }
                    if (parsed.getMessage() != null && !parsed.getMessage().isEmpty()) {
                        return parsed.getMessage();
                    }
                }
            }
        } catch (Exception ignored) {
            // Fall through to status code description
        }
        if (response.code() == 503) {
            return "PowerGuard backend database is currently unavailable. Please try again shortly.";
        }
        return "Request failed with HTTP " + response.code();
    }

    @NonNull
    public static String parseThrowable(@NonNull Throwable throwable) {
        if (throwable instanceof UnknownHostException || throwable instanceof ConnectException) {
            return "Cannot reach PowerGuard server. Check your connection.";
        }
        if (throwable instanceof SocketTimeoutException) {
            return "Server request timed out. Please try again.";
        }
        if (throwable instanceof IOException) {
            return "Network I/O error: " + throwable.getLocalizedMessage();
        }
        String msg = throwable.getLocalizedMessage();
        return msg != null && !msg.isEmpty() ? msg : "An unexpected error occurred.";
    }
}
