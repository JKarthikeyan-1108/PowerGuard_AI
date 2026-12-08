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
    private static final Pattern INDIAN_MOBILE_PATTERN = Pattern.compile("^[6-9]\\d{9}$");
    private static final Pattern OTP_SIX_DIGITS_PATTERN = Pattern.compile("^\\d{6}$");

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

    public static boolean isValidIndianMobile(@Nullable String phone) {
        if (phone == null) return false;
        String cleaned = phone.trim().replaceAll("[\\s-]", "");
        if (cleaned.startsWith("+91")) {
            cleaned = cleaned.substring(3);
        }
        return INDIAN_MOBILE_PATTERN.matcher(cleaned).matches();
    }

    public static boolean isValidPhoneForCountryCode(@Nullable String countryCode, @Nullable String localPhone) {
        if (countryCode == null || localPhone == null) return false;
        String code = countryCode.trim();
        String digits = localPhone.trim().replaceAll("[\\s-()]", "");
        if ("+91".equals(code)) {
            if (digits.startsWith("+91")) {
                digits = digits.substring(3);
            }
            return INDIAN_MOBILE_PATTERN.matcher(digits).matches();
        }
        String combined = digits.startsWith("+") ? digits : (code + digits);
        return PHONE_PATTERN.matcher(combined).matches();
    }

    public static String formatE164(@Nullable String countryCode, @Nullable String localPhone) {
        String code = countryCode != null ? countryCode.trim() : "+91";
        if (!code.startsWith("+")) {
            code = "+" + code.replaceAll("[^0-9]", "");
        }
        String raw = localPhone != null ? localPhone.trim() : "";
        if (raw.startsWith("+")) {
            return "+" + raw.substring(1).replaceAll("[^0-9]", "");
        }
        String digits = raw.replaceAll("[^0-9]", "");
        if ("+91".equals(code) && digits.startsWith("91") && digits.length() == 12) {
            digits = digits.substring(2);
        }
        return code + digits;
    }

    public static boolean isValidOtpCode(@Nullable String code) {
        return code != null && OTP_SIX_DIGITS_PATTERN.matcher(code.trim()).matches();
    }
}
