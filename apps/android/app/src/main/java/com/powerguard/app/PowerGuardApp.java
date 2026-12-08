package com.powerguard.app;

import android.app.Application;
import android.app.NotificationChannel;
import android.app.NotificationManager;

import androidx.appcompat.app.AppCompatDelegate;

import com.powerguard.app.data.api.RetrofitClient;
import com.powerguard.app.data.firebase.FirebaseClientProvider;
import com.powerguard.app.data.local.PowerGuardDatabase;
import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.workers.TelemetrySyncWorker;

/**
 * Application entry point initializing secure session storage, Room cache,
 * centralized Retrofit client, and notification channels.
 */
public class PowerGuardApp extends Application {

    public static final String CHANNEL_CRITICAL_ALERTS = "powerguard_critical_alerts";
    public static final String CHANNEL_TELEMETRY_UPDATES = "powerguard_telemetry_updates";

    private static PowerGuardApp instance;
    private SecureSessionManager sessionManager;
    private PowerGuardDatabase database;

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;

        sessionManager = new SecureSessionManager(this);
        database = PowerGuardDatabase.getInstance(this);
        FirebaseClientProvider.ensureInitialized(this);
        RetrofitClient.init(this, sessionManager);

        applyThemePreference(sessionManager.getThemeMode());
        createNotificationChannels();
        TelemetrySyncWorker.schedulePeriodic(this);
    }

    public static PowerGuardApp getInstance() {
        return instance;
    }

    public SecureSessionManager getSessionManager() {
        return sessionManager;
    }

    public PowerGuardDatabase getDatabase() {
        return database;
    }

    public static void applyThemePreference(int nightMode) {
        AppCompatDelegate.setDefaultNightMode(nightMode);
    }

    private void createNotificationChannels() {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) {
            return;
        }
        NotificationChannel critical = new NotificationChannel(
                CHANNEL_CRITICAL_ALERTS,
                "Anomaly & Grid Alerts",
                NotificationManager.IMPORTANCE_HIGH
        );
        critical.setDescription("High-priority consumption anomalies, voltage deviations, and overload alerts requiring inspection.");

        NotificationChannel telemetry = new NotificationChannel(
                CHANNEL_TELEMETRY_UPDATES,
                "Telemetry & Billing Updates",
                NotificationManager.IMPORTANCE_DEFAULT
        );
        telemetry.setDescription("General meter status, billing predictions, and incident updates.");

        manager.createNotificationChannel(critical);
        manager.createNotificationChannel(telemetry);
    }
}
