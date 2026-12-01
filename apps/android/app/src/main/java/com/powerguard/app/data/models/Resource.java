package com.powerguard.app.data.models;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

/**
 * UI state wrapper representing Loading, Success, Empty, Error, and Stale-Cache states.
 */
public final class Resource<T> {

    public enum Status {
        LOADING,
        SUCCESS,
        EMPTY,
        ERROR,
        STALE
    }

    @NonNull
    public final Status status;

    @Nullable
    public final T data;

    @Nullable
    public final String message;

    @Nullable
    public final String staleTimestamp;

    private Resource(
            @NonNull Status status,
            @Nullable T data,
            @Nullable String message,
            @Nullable String staleTimestamp
    ) {
        this.status = status;
        this.data = data;
        this.message = message;
        this.staleTimestamp = staleTimestamp;
    }

    public static <T> Resource<T> loading(@Nullable T cachedData) {
        return new Resource<>(Status.LOADING, cachedData, null, null);
    }

    public static <T> Resource<T> success(@NonNull T data) {
        return new Resource<>(Status.SUCCESS, data, null, null);
    }

    public static <T> Resource<T> empty(@Nullable String message) {
        return new Resource<>(Status.EMPTY, null, message, null);
    }

    public static <T> Resource<T> error(@NonNull String message, @Nullable T cachedData) {
        return new Resource<>(Status.ERROR, cachedData, message, null);
    }

    public static <T> Resource<T> stale(@NonNull T cachedData, @NonNull String staleTimestamp) {
        return new Resource<>(Status.STALE, cachedData, null, staleTimestamp);
    }
}
