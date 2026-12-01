package com.powerguard.app.notifications;

import androidx.annotation.NonNull;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import com.powerguard.app.PowerGuardApp;
import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.workers.TelemetrySyncWorker;

import java.util.Map;

/**
 * Handles Firebase Cloud Messaging token refreshes and incoming push notifications
 * for theft detection, high consumption, device offline, and utility incident events.
 */
public class PowerGuardMessagingService extends FirebaseMessagingService {

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        SecureSessionManager session = PowerGuardApp.getInstance().getSessionManager();
        session.saveFcmToken(token);
        if (session.isLoggedIn()) {
            TelemetrySyncWorker.enqueueOneTime(getApplicationContext());
        }
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);

        String title = remoteMessage.getNotification() != null && remoteMessage.getNotification().getTitle() != null
                ? remoteMessage.getNotification().getTitle()
                : "PowerGuard Grid Alert";
        String body = remoteMessage.getNotification() != null && remoteMessage.getNotification().getBody() != null
                ? remoteMessage.getNotification().getBody()
                : "New telemetry or alert update available.";

        Map<String, String> data = remoteMessage.getData();
        String type = data.get("type");
        if (data.containsKey("title")) title = data.get("title");
        if (data.containsKey("body")) body = data.get("body");

        boolean isCritical = type != null && (
                type.contains("THEFT") || type.contains("TAMPER") || type.contains("OFFLINE") || type.contains("CRITICAL")
        );
        NotificationHelper.showAlertNotification(getApplicationContext(), title, body, isCritical);
    }
}
