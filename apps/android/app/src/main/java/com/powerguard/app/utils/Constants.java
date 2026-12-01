package com.powerguard.app.utils;

/**
 * Shared protocol and UI constants for PowerGuard Android.
 */
public final class Constants {

    private Constants() {}

    public static final String HEADER_CLIENT_PLATFORM = "X-Client-Platform";
    public static final String CLIENT_PLATFORM_ANDROID = "android";
    public static final String HEADER_AUTHORIZATION = "Authorization";
    public static final String BEARER_PREFIX = "Bearer ";

    public static final int NETWORK_TIMEOUT_SECONDS = 25;
    public static final int ANIMATION_DURATION_MS = 350;
}
