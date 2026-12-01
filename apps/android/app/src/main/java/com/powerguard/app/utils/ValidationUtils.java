package com.powerguard.app.utils;

import androidx.annotation.Nullable;

import java.util.regex.Pattern;

/**
 * Client-side input validators aligned with apps/server auth.validator.ts rules.
 */
public final class ValidationUtils {

    private static final Pattern EMAIL_PATTERN = Pattern.compile(
            "^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$"
    );
    private static final Pattern UPPERCASE_PATTERN = Pattern.compile(".*[A-Z].*");
    private static final Pattern DIGIT_PATTERN = Pattern.compile(".*[0-9].*");
    private static final Pattern PHONE_PATTERN = Pattern.compile("^\\+?[1-9]\\d{6,14}$");

    private ValidationUtils() {}

    public static boolean isValidEmail(@Nullable String email) {
        return email != null && EMAIL_PATTERN.matcher(email.trim()).matches();
    }

    public static boolean isValidLoginPassword(@Nullable String password) {
        return password != null && password.length() >= 6;
    }

    public static boolean isValidStrongPassword(@Nullable String password) {
        return password != null
                && password.length() >= 8
                && UPPERCASE_PATTERN.matcher(password).matches()
                && DIGIT_PATTERN.matcher(password).matches();
    }

    public static boolean isValidPhone(@Nullable String phone) {
        if (phone == null) return false;
        String cleaned = phone.trim().replaceAll("[\\s-]", "");
        return PHONE_PATTERN.matcher(cleaned).matches();
    }
}
