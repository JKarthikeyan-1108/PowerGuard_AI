package com.powerguard.app.workers;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import com.powerguard.app.PowerGuardApp;
import com.powerguard.app.data.api.PowerGuardApiService;
import com.powerguard.app.data.api.RetrofitClient;
import com.powerguard.app.data.firebase.FirebaseClientProvider;
import com.powerguard.app.data.firebase.FirebaseFirestoreDataSource;
import com.powerguard.app.data.local.AlertCacheEntity;
import com.powerguard.app.data.local.PowerGuardDatabase;
import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.data.models.ApiResponse;
import com.powerguard.app.data.models.AuthModels;
import com.powerguard.app.data.models.ConsumerModels;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.TimeUnit;

import retrofit2.Response;

/**
 * WorkManager background worker syncing pending FCM token registration and caching
 * latest alerts into Room when network connectivity is available.
 */
public class TelemetrySyncWorker extends Worker {

    private static final String PERIODIC_WORK_NAME = "powerguard_periodic_sync";
    private static final String ONETIME_WORK_NAME = "powerguard_immediate_sync";

    public TelemetrySyncWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        SecureSessionManager session = PowerGuardApp.getInstance().getSessionManager();
        if (!session.isLoggedIn()) {
            return Result.success();
        }

        PowerGuardApiService api = RetrofitClient.getApiService();
        PowerGuardDatabase db = PowerGuardApp.getInstance().getDatabase();

        try {
            if (FirebaseClientProvider.isAvailable()) {
                FirebaseFirestoreDataSource fs = new FirebaseFirestoreDataSource(session);
                String fcmToken = session.getFcmToken();
                if (fcmToken != null && !fcmToken.isEmpty() && !session.isFcmTokenSynced()) {
                    fs.syncFcmTokenSync(fcmToken);
                }
                cacheAlerts(db, fs.fetchAlertsSync());
                return Result.success();
            }

            // 1. Sync pending FCM token if present
            String fcmToken = session.getFcmToken();
            if (fcmToken != null && !fcmToken.isEmpty() && !session.isFcmTokenSynced()) {
                Response<AuthModels.MessageResponse> fcmRes = api.registerFcmToken(
                        Collections.singletonMap("fcmToken", fcmToken)
                ).execute();
                if (fcmRes.isSuccessful()) {
                    session.setFcmTokenSynced(true);
                }
            }

            // 2. Refresh local Room alert cache
            Response<ApiResponse<List<ConsumerModels.AlertItem>>> alertsRes = api.getAlerts().execute();
            if (alertsRes.isSuccessful() && alertsRes.body() != null && alertsRes.body().getData() != null) {
                cacheAlerts(db, alertsRes.body().getData());
            }
            return Result.success();
        } catch (Exception ex) {
            return Result.retry();
        }
    }

    private void cacheAlerts(@NonNull PowerGuardDatabase db, @NonNull List<ConsumerModels.AlertItem> items) {
        long now = System.currentTimeMillis();
        List<AlertCacheEntity> entities = new ArrayList<>();
        for (ConsumerModels.AlertItem item : items) {
            if (item.id == null) continue;
            AlertCacheEntity e = new AlertCacheEntity(item.id);
            e.title = item.title;
            e.description = item.description;
            e.severity = item.severity;
            e.status = item.status;
            e.meterSerial = item.meter != null ? item.meter.getSerialNumber() : item.meterId;
            e.createdAt = item.createdAt;
            e.cachedAtEpochMs = now;
            entities.add(e);
        }
        db.alertCacheDao().upsertAll(entities);
    }

    public static void schedulePeriodic(@NonNull Context context) {
        Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build();

        PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(
                TelemetrySyncWorker.class,
                15,
                TimeUnit.MINUTES
        )
                .setConstraints(constraints)
                .build();

        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                PERIODIC_WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request
        );
    }

    public static void enqueueOneTime(@NonNull Context context) {
        Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build();

        OneTimeWorkRequest request = new OneTimeWorkRequest.Builder(TelemetrySyncWorker.class)
                .setConstraints(constraints)
                .build();

        WorkManager.getInstance(context).enqueueUniqueWork(
                ONETIME_WORK_NAME,
                ExistingWorkPolicy.REPLACE,
                request
        );
    }
}
