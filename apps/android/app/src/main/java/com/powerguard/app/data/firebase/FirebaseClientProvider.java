package com.powerguard.app.data.firebase;

import android.annotation.SuppressLint;
import android.content.Context;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.google.firebase.FirebaseApp;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.firestore.FirebaseFirestore;
import com.powerguard.app.PowerGuardApp;

/**
 * Central access point for FirebaseAuth and FirebaseFirestore instances.
 * Returns null / false safely in JVM unit tests or builds without google-services.json.
 */
public final class FirebaseClientProvider {

    private FirebaseClientProvider() {}

    public static void ensureInitialized(@NonNull Context context) {
        try {
            if (FirebaseApp.getApps(context).isEmpty()) {
                FirebaseApp.initializeApp(context);
            }
        } catch (Throwable ignored) {
            // Safe when google-services.json is absent or in pure JVM unit tests
        }
    }

    public static boolean isAvailable() {
        PowerGuardApp app = PowerGuardApp.getInstance();
        return app != null && isAvailable(app);
    }

    public static boolean isAvailable(@NonNull Context context) {
        try {
            return !FirebaseApp.getApps(context).isEmpty();
        } catch (Throwable ignored) {
            return false;
        }
    }

    @Nullable
    public static FirebaseAuth getAuth() {
        if (!isAvailable()) {
            return null;
        }
        try {
            return FirebaseAuth.getInstance();
        } catch (Throwable ignored) {
            return null;
        }
    }

    @Nullable
    public static FirebaseFirestore getFirestore() {
        if (!isAvailable()) {
            return null;
        }
        try {
            return FirebaseFirestore.getInstance();
        } catch (Throwable ignored) {
            return null;
        }
    }

    /**
     * Resolves Web OAuth Client ID from BuildConfig first, falling back to google-services.json's
     * generated default_web_client_id string resource when present.
     */
    @SuppressLint("DiscouragedApi") // R.string.default_web_client_id only exists when google-services.json is configured
    @NonNull
    public static String resolveWebClientId(@NonNull Context context, @Nullable String buildConfigClientId) {
        if (buildConfigClientId != null && !buildConfigClientId.trim().isEmpty()) {
            return buildConfigClientId.trim();
        }
        int resId = context.getResources().getIdentifier(
                "default_web_client_id",
                "string",
                context.getPackageName()
        );
        if (resId != 0) {
            String value = context.getString(resId);
            if (!value.trim().isEmpty()) {
                return value.trim();
            }
        }
        return "";
    }
}
