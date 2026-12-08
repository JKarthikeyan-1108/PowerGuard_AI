package com.powerguard.app.data.models;

import java.util.Locale;

/**
 * Backend RBAC roles supported across PowerGuard.
 */
public enum UserRole {
    CONSUMER,
    UTILITY_OFFICER,
    ADMIN;

    public static UserRole fromString(String value) {
        if (value == null) {
            return CONSUMER;
        }
        String normalized = value.trim().toUpperCase(Locale.ROOT);
        if ("UTILITY_OPERATOR".equals(normalized)
                || "UTILITY_OFFICER".equals(normalized)
                || "UTILITY".equals(normalized)) {
            return UTILITY_OFFICER;
        }
        if ("ADMIN".equals(normalized) || "SUPER_ADMIN".equals(normalized)) {
            return ADMIN;
        }
        return CONSUMER;
    }
}
