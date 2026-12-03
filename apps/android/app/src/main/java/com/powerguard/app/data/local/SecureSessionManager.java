package com.powerguard.app.data.local;

import android.content.Context;
import android.content.SharedPreferences;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatDelegate;
import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;

import com.powerguard.app.data.models.UserRole;

import java.io.IOException;
import java.security.GeneralSecurityException;

/**
 * Stores authentication tokens and session metadata using Android Keystore-backed
 * EncryptedSharedPreferences. Tokens are never persisted in plaintext SharedPreferences.
 */
public class SecureSessionManager {

    private static final String PREFS_FILE = "powerguard_secure_session";
    private static final String KEY_ACCESS_TOKEN = "access_token";
    private static final String KEY_REFRESH_TOKEN = "refresh_token";
    private static final String KEY_USER_ID = "user_id";
    private static final String KEY_USER_EMAIL = "user_email";
    private static final String KEY_USER_NAME = "user_name";
    private static final String KEY_USER_ROLE = "user_role";
    private static final String KEY_THEME_MODE = "theme_mode";
    private static final String KEY_ONBOARDING_DONE = "onboarding_done";
    private static final String KEY_FCM_TOKEN = "fcm_token";
    private static final String KEY_FCM_SYNCED = "fcm_synced";
    private static final String KEY_DEMO_MODE = "demo_mode";

    private final SharedPreferences encryptedPrefs;

    public SecureSessionManager(@NonNull Context context) {
        try {
            MasterKey masterKey = new MasterKey.Builder(context)
                    .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                    .build();

            this.encryptedPrefs = EncryptedSharedPreferences.create(
                    context,
                    PREFS_FILE,
                    masterKey,
                    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            );
        } catch (GeneralSecurityException | IOException e) {
            throw new IllegalStateException("Failed to initialize Keystore-backed session storage", e);
        }
    }

    public void saveTokens(@NonNull String accessToken, @Nullable String refreshToken) {
        SharedPreferences.Editor editor = encryptedPrefs.edit()
                .putString(KEY_ACCESS_TOKEN, accessToken);
        if (refreshToken != null) {
            editor.putString(KEY_REFRESH_TOKEN, refreshToken);
        }
        editor.apply();
    }

    public void saveUserSummary(
            @NonNull String userId,
            @Nullable String email,
            @Nullable String fullName,
            @NonNull UserRole role
    ) {
        encryptedPrefs.edit()
                .putString(KEY_USER_ID, userId)
                .putString(KEY_USER_EMAIL, email)
                .putString(KEY_USER_NAME, fullName)
                .putString(KEY_USER_ROLE, role.name())
                .apply();
    }

    @Nullable
    public String getAccessToken() {
        return encryptedPrefs.getString(KEY_ACCESS_TOKEN, null);
    }

    @Nullable
    public String getRefreshToken() {
        return encryptedPrefs.getString(KEY_REFRESH_TOKEN, null);
    }

    @Nullable
    public String getUserId() {
        return encryptedPrefs.getString(KEY_USER_ID, null);
    }

    @Nullable
    public String getUserEmail() {
        return encryptedPrefs.getString(KEY_USER_EMAIL, null);
    }

    @Nullable
    public String getUserName() {
        return encryptedPrefs.getString(KEY_USER_NAME, null);
    }

    @NonNull
    public UserRole getUserRole() {
        return UserRole.fromString(encryptedPrefs.getString(KEY_USER_ROLE, UserRole.CONSUMER.name()));
    }

    public boolean isLoggedIn() {
        String token = getAccessToken();
        return token != null && !token.isEmpty();
    }

    public void setThemeMode(int nightMode) {
        encryptedPrefs.edit().putInt(KEY_THEME_MODE, nightMode).apply();
    }

    public int getThemeMode() {
        return encryptedPrefs.getInt(KEY_THEME_MODE, AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM);
    }

    public void setOnboardingCompleted(boolean completed) {
        encryptedPrefs.edit().putBoolean(KEY_ONBOARDING_DONE, completed).apply();
    }

    public boolean isOnboardingCompleted() {
        return encryptedPrefs.getBoolean(KEY_ONBOARDING_DONE, false);
    }

    public void saveFcmToken(@NonNull String fcmToken) {
        encryptedPrefs.edit()
                .putString(KEY_FCM_TOKEN, fcmToken)
                .putBoolean(KEY_FCM_SYNCED, false)
                .apply();
    }

    @Nullable
    public String getFcmToken() {
        return encryptedPrefs.getString(KEY_FCM_TOKEN, null);
    }

    public void setFcmTokenSynced(boolean synced) {
        encryptedPrefs.edit().putBoolean(KEY_FCM_SYNCED, synced).apply();
    }

    public boolean isFcmTokenSynced() {
        return encryptedPrefs.getBoolean(KEY_FCM_SYNCED, false);
    }

    public void setDemoMode(boolean demoMode) {
        encryptedPrefs.edit().putBoolean(KEY_DEMO_MODE, demoMode).apply();
    }

    public boolean isDemoMode() {
        return encryptedPrefs.getBoolean(KEY_DEMO_MODE, false);
    }

    public void clearSession() {
        int themeMode = getThemeMode();
        boolean onboarding = isOnboardingCompleted();
        encryptedPrefs.edit()
                .clear()
                .putInt(KEY_THEME_MODE, themeMode)
                .putBoolean(KEY_ONBOARDING_DONE, onboarding)
                .apply();
    }
}
