package com.powerguard.app.data.firebase;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MutableLiveData;

import com.google.android.gms.tasks.Tasks;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.firestore.DocumentReference;
import com.google.firebase.firestore.DocumentSnapshot;
import com.google.firebase.firestore.FirebaseFirestore;
import com.google.firebase.firestore.Query;
import com.google.firebase.firestore.QuerySnapshot;
import com.google.firebase.firestore.SetOptions;
import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.data.models.AdminModels;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.models.UserRole;
import com.powerguard.app.data.models.UtilityModels;
import com.powerguard.app.utils.TnpdclTariffCalculator;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Cloud Firestore data source backing Consumer, Utility Officer, Admin, Profile, and SyncWorker flows.
 */
public class FirebaseFirestoreDataSource {

    private final SecureSessionManager sessionManager;

    public FirebaseFirestoreDataSource(@NonNull SecureSessionManager sessionManager) {
        this.sessionManager = sessionManager;
    }

    @Nullable
    private String currentUid() {
        FirebaseAuth auth = FirebaseClientProvider.getAuth();
        FirebaseUser fbUser = auth != null ? auth.getCurrentUser() : null;
        if (fbUser != null) {
            return fbUser.getUid();
        }
        return sessionManager.getUserId();
    }

    private boolean isUtilityOrAdmin() {
        UserRole role = sessionManager.getUserRole();
        return role == UserRole.UTILITY_OFFICER || role == UserRole.ADMIN;
    }

    // ── Profile & Notification Preferences ───────────────────────────────────

    public LiveData<Resource<User>> getProfile() {
        MutableLiveData<Resource<User>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        String uid = currentUid();
        if (db == null || uid == null || uid.isEmpty()) {
            liveData.setValue(Resource.error("No active Firebase session.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        FirebaseUser fbUser = FirebaseClientProvider.getAuth() != null
                ? FirebaseClientProvider.getAuth().getCurrentUser()
                : null;
        db.collection("users").document(uid).get()
                .addOnSuccessListener(doc -> {
                    User base = FirestoreMapper.mapUser(uid, doc.getData(), fbUser);
                    db.collection("meters").whereEqualTo("consumerId", uid).get()
                            .addOnSuccessListener(mSnap -> {
                                List<User.MeterSummary> meters = new ArrayList<>();
                                for (DocumentSnapshot mDoc : mSnap.getDocuments()) {
                                    meters.add(FirestoreMapper.mapMeterSummary(mDoc));
                                }
                                liveData.postValue(Resource.success(
                                        FirestoreMapper.attachMetersToConsumerUser(base, meters)));
                            })
                            .addOnFailureListener(e -> liveData.postValue(Resource.success(base)));
                })
                .addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<ConsumerModels.NotificationPreference>> getNotificationPreferences() {
        MutableLiveData<Resource<ConsumerModels.NotificationPreference>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        String uid = currentUid();
        if (db == null || uid == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        db.collection("users").document(uid).get()
                .addOnSuccessListener(doc -> liveData.postValue(Resource.success(extractPrefs(doc.getData()))))
                .addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<ConsumerModels.NotificationPreference>> updateNotificationPreferences(
            @NonNull ConsumerModels.NotificationPreference pref
    ) {
        MutableLiveData<Resource<ConsumerModels.NotificationPreference>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        String uid = currentUid();
        if (db == null || uid == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        Map<String, Object> nested = new HashMap<>();
        nested.put("inAppEnabled", pref.inAppEnabled);
        nested.put("emailEnabled", pref.emailEnabled);
        nested.put("pushEnabled", pref.pushEnabled);

        Map<String, Object> update = new HashMap<>();
        update.put("notificationPreferences", nested);
        update.put("updatedAt", FirestoreMapper.nowIso());

        db.collection("users").document(uid).set(update, SetOptions.merge())
                .addOnSuccessListener(unused -> liveData.postValue(Resource.success(pref)))
                .addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    @NonNull
    private ConsumerModels.NotificationPreference extractPrefs(@Nullable Map<String, Object> data) {
        ConsumerModels.NotificationPreference pref = new ConsumerModels.NotificationPreference();
        pref.inAppEnabled = true;
        pref.emailEnabled = true;
        pref.pushEnabled = true;
        if (data != null && data.get("notificationPreferences") instanceof Map) {
            Map<?, ?> raw = (Map<?, ?>) data.get("notificationPreferences");
            if (raw.get("inAppEnabled") instanceof Boolean) pref.inAppEnabled = (Boolean) raw.get("inAppEnabled");
            if (raw.get("emailEnabled") instanceof Boolean) pref.emailEnabled = (Boolean) raw.get("emailEnabled");
            if (raw.get("pushEnabled") instanceof Boolean) pref.pushEnabled = (Boolean) raw.get("pushEnabled");
        }
        return pref;
    }

    // ── Consumer Telemetry, Analytics & Billing ──────────────────────────────

    public LiveData<Resource<ConsumerModels.DashboardOverview>> getOverview() {
        MutableLiveData<Resource<ConsumerModels.DashboardOverview>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        String uid = currentUid();
        if (db == null || uid == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));

        boolean elevated = isUtilityOrAdmin();
        Query metersQuery = elevated
                ? db.collection("meters").limit(100)
                : db.collection("meters").whereEqualTo("consumerId", uid);
        Query alertsQuery = elevated
                ? db.collection("alerts").limit(100)
                : db.collection("alerts").whereEqualTo("consumerId", uid);

        metersQuery.get().addOnSuccessListener(meterSnap ->
                alertsQuery.get().addOnSuccessListener(alertSnap -> {
                    ConsumerModels.DashboardOverview overview = new ConsumerModels.DashboardOverview();
                    overview.totalMeters = meterSnap.size();

                    double cumulativeKwh = 0.0;
                    double tariff = 7.5;
                    for (DocumentSnapshot doc : meterSnap.getDocuments()) {
                        Map<String, Object> d = doc.getData();
                        cumulativeKwh += FirestoreMapper.dbl(d, "cumulativeEnergyKwh", 0.0);
                        tariff = FirestoreMapper.dbl(d, "baseTariffRate", tariff);
                    }

                    int activeAlerts = 0;
                    int highRisk = 0;
                    for (DocumentSnapshot doc : alertSnap.getDocuments()) {
                        String status = FirestoreMapper.str(doc.getData(), "status", "OPEN");
                        String severity = FirestoreMapper.str(doc.getData(), "severity", "LOW");
                        if ("OPEN".equalsIgnoreCase(status) || "INVESTIGATING".equalsIgnoreCase(status)) {
                            activeAlerts++;
                        }
                        if ("CRITICAL".equalsIgnoreCase(severity) || "HIGH".equalsIgnoreCase(severity)) {
                            highRisk++;
                        }
                    }

                    overview.activeAlerts = activeAlerts;
                    overview.highRiskTheftsLast30Days = highRisk;
                    overview.totalConsumptionLast30Days = cumulativeKwh;
                    overview.avgDailyUsage = cumulativeKwh > 0 ? cumulativeKwh / 30.0 : 0.0;
                    overview.predictedBill = TnpdclTariffCalculator.calculate(cumulativeKwh).totalInr;

                    if (elevated) {
                        db.collection("users").whereEqualTo("role", "CONSUMER").get()
                                .addOnSuccessListener(uSnap -> {
                                    overview.totalConsumers = uSnap.size();
                                    liveData.postValue(Resource.success(overview));
                                })
                                .addOnFailureListener(e -> liveData.postValue(Resource.success(overview)));
                    } else {
                        overview.totalConsumers = 1;
                        liveData.postValue(Resource.success(overview));
                    }
                }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)))
        ).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));

        return liveData;
    }

    public LiveData<Resource<List<ConsumerModels.MeterReading>>> getMeterReadings(
            @NonNull String meterId,
            @Nullable OnReadingsFetchedListener cacheCallback
    ) {
        MutableLiveData<Resource<List<ConsumerModels.MeterReading>>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        String uid = currentUid();
        if (db == null || uid == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));

        Query query = isUtilityOrAdmin()
                ? db.collection("readings").whereEqualTo("meterId", meterId).limit(40)
                : db.collection("readings").whereEqualTo("consumerId", uid).whereEqualTo("meterId", meterId).limit(40);

        query.get().addOnSuccessListener(snap -> {
            List<ConsumerModels.MeterReading> readings = mapAndSortReadings(snap);
            if (readings.isEmpty()) {
                liveData.postValue(Resource.empty("No hardware meter readings recorded yet in Firestore."));
            } else {
                if (cacheCallback != null) {
                    cacheCallback.onFetched(meterId, readings.get(0));
                }
                liveData.postValue(Resource.success(readings));
            }
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<List<ConsumerModels.RealtimePowerPoint>>> getRealtimePower() {
        MutableLiveData<Resource<List<ConsumerModels.RealtimePowerPoint>>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        String uid = currentUid();
        if (db == null || uid == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        Query q = isUtilityOrAdmin()
                ? db.collection("readings").limit(20)
                : db.collection("readings").whereEqualTo("consumerId", uid).limit(20);
        q.get().addOnSuccessListener(snap -> {
            List<ConsumerModels.MeterReading> readings = mapAndSortReadingsChronological(snap);
            if (readings.isEmpty()) {
                liveData.postValue(Resource.empty("No real-time readings recorded yet."));
                return;
            }
            List<ConsumerModels.RealtimePowerPoint> points = new ArrayList<>();
            for (ConsumerModels.MeterReading r : readings) {
                ConsumerModels.RealtimePowerPoint pt = new ConsumerModels.RealtimePowerPoint();
                pt.time = r.timestamp != null && r.timestamp.length() >= 16
                        ? r.timestamp.substring(11, 16)
                        : "Live";
                pt.power = r.value / 1000.0;
                pt.voltage = r.voltage != null ? r.voltage : 0.0;
                pt.current = r.current != null ? r.current : 0.0;
                points.add(pt);
            }
            liveData.postValue(Resource.success(points));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<List<ConsumerModels.ConsumptionPoint>>> getConsumptionHistory() {
        MutableLiveData<Resource<List<ConsumerModels.ConsumptionPoint>>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        String uid = currentUid();
        if (db == null || uid == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        Query q = isUtilityOrAdmin()
                ? db.collection("readings").limit(60)
                : db.collection("readings").whereEqualTo("consumerId", uid).limit(60);
        q.get().addOnSuccessListener(snap -> {
            List<ConsumerModels.MeterReading> readings = mapAndSortReadingsChronological(snap);
            if (readings.isEmpty()) {
                liveData.postValue(Resource.empty("No consumption history available."));
                return;
            }
            List<ConsumerModels.ConsumptionPoint> out = aggregateDailyConsumptionChronological(readings);
            liveData.postValue(out.isEmpty()
                    ? Resource.empty("No consumption history available.")
                    : Resource.success(out));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<List<ConsumerModels.BillChartPoint>>> getBillChartHistory() {
        MutableLiveData<Resource<List<ConsumerModels.BillChartPoint>>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        String uid = currentUid();
        if (db == null || uid == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        Query q = isUtilityOrAdmin()
                ? db.collection("bills").limit(12)
                : db.collection("bills").whereEqualTo("consumerId", uid).limit(12);
        q.get().addOnSuccessListener(snap -> {
            List<ConsumerModels.BillChartPoint> pts = new ArrayList<>();
            for (DocumentSnapshot doc : snap.getDocuments()) {
                ConsumerModels.BillItem bill = FirestoreMapper.mapBill(doc);
                ConsumerModels.BillChartPoint pt = new ConsumerModels.BillChartPoint();
                pt.month = bill.billingPeriod != null ? bill.billingPeriod : "Cycle";
                pt.previous = bill.totalAmount;
                pt.predicted = bill.totalAmount * 1.05;
                pts.add(pt);
            }
            if (pts.isEmpty()) {
                db.collection("meters").whereEqualTo("consumerId", uid).get()
                        .addOnSuccessListener(mSnap -> {
                            double kwh = 0;
                            double rate = 7.5;
                            for (DocumentSnapshot d : mSnap.getDocuments()) {
                                kwh += FirestoreMapper.dbl(d.getData(), "cumulativeEnergyKwh", 0.0);
                                rate = FirestoreMapper.dbl(d.getData(), "baseTariffRate", rate);
                            }
                            if (kwh <= 0) {
                                liveData.postValue(Resource.empty("No billing history yet."));
                            } else {
                                ConsumerModels.BillChartPoint cur = new ConsumerModels.BillChartPoint();
                                cur.month = "Current";
                                cur.previous = TnpdclTariffCalculator.calculate(kwh).totalInr;
                                cur.predicted = TnpdclTariffCalculator.calculate(kwh * 1.15).totalInr;
                                liveData.postValue(Resource.success(Collections.singletonList(cur)));
                            }
                        })
                        .addOnFailureListener(e -> liveData.postValue(Resource.empty("No billing history yet.")));
            } else {
                liveData.postValue(Resource.success(pts));
            }
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<List<ConsumerModels.BillItem>>> getConsumerBills() {
        MutableLiveData<Resource<List<ConsumerModels.BillItem>>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        String uid = currentUid();
        if (db == null || uid == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        Query q = isUtilityOrAdmin()
                ? db.collection("bills").limit(24)
                : db.collection("bills").whereEqualTo("consumerId", uid).limit(24);
        q.get().addOnSuccessListener(snap -> {
            List<ConsumerModels.BillItem> items = new ArrayList<>();
            for (DocumentSnapshot doc : snap.getDocuments()) {
                items.add(FirestoreMapper.mapBill(doc));
            }
            if (items.isEmpty()) {
                liveData.postValue(Resource.empty("No generated bills found in Firestore."));
            } else {
                liveData.postValue(Resource.success(items));
            }
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<ConsumerModels.EBillPredictionPayload>> predictConsumerEBill() {
        MutableLiveData<Resource<ConsumerModels.EBillPredictionPayload>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        String uid = currentUid();
        if (db == null || uid == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));

        db.collection("meters").whereEqualTo("consumerId", uid).get().addOnSuccessListener(meterSnap -> {
            double cumulativeKwh = 0.0;
            for (DocumentSnapshot d : meterSnap.getDocuments()) {
                cumulativeKwh += FirestoreMapper.dbl(d.getData(), "cumulativeEnergyKwh", 0.0);
            }
            java.util.Calendar cal = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC"));
            ConsumerModels.CycleWindow cycle = computeBiMonthlyCycleWindow(cal);
            double dailyAvg = cumulativeKwh / cycle.elapsedDays;
            double predRemaining = Math.round(dailyAvg * cycle.remainingDays * 100.0) / 100.0;
            double predTotal = Math.round((cumulativeKwh + predRemaining) * 100.0) / 100.0;

            ConsumerModels.EBillPredictionPayload payload = new ConsumerModels.EBillPredictionPayload();
            payload.consumerId = uid;
            payload.tariffCategory = "LT-IA Domestic";
            payload.cycle = cycle;

            ConsumerModels.TelemetrySummary tel = new ConsumerModels.TelemetrySummary();
            tel.authoritativeProvenance = "LIVE";
            tel.consumedKwh = cumulativeKwh;
            tel.dailyAverageKwh = Math.round(dailyAvg * 100.0) / 100.0;
            payload.telemetry = tel;

            payload.currentEstimate = TnpdclTariffCalculator.calculate(cumulativeKwh);

            ConsumerModels.CyclePredictionDetails pred = new ConsumerModels.CyclePredictionDetails();
            pred.predictedRemainingKwh = predRemaining;
            pred.predictedTotalKwh = predTotal;
            pred.dailyAverageKwh = tel.dailyAverageKwh;
            pred.likelyToExceed500 = predTotal > 500.0;
            pred.modelUsed = "FirestoreCyclePace+TnpdclEngine-v1.0";
            pred.predictedBill = TnpdclTariffCalculator.calculate(predTotal);
            payload.prediction = pred;

            List<ConsumerModels.BillingAlert> alerts = new ArrayList<>();
            if (cumulativeKwh >= 425.0 || predTotal > 500.0) {
                ConsumerModels.BillingAlert a = new ConsumerModels.BillingAlert();
                a.type = predTotal > 500.0 ? "THRESHOLD_EXCEEDED" : "THRESHOLD_APPROACHING";
                a.severity = cumulativeKwh > 500.0 ? "CRITICAL" : "HIGH";
                a.title = predTotal > 500.0
                        ? String.format(Locale.US, "Projected to Exceed 500 Units (%.1f kWh)", predTotal)
                        : String.format(Locale.US, "Approaching 500-Unit Subsidy Cliff (%.1f kWh)", cumulativeKwh);
                a.description = "Crossing 500 units shifts subsidy from 200 to 100 free units (+₹478.40 jump from 500u to 501u).";
                alerts.add(a);
            }
            payload.alerts = alerts;
            liveData.postValue(Resource.success(payload));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));

        return liveData;
    }

    public LiveData<Resource<List<ConsumerModels.TariffPlan>>> getTariffPlans() {
        MutableLiveData<Resource<List<ConsumerModels.TariffPlan>>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        db.collection("tariffs").limit(10).get().addOnSuccessListener(snap -> {
            List<ConsumerModels.TariffPlan> plans = new ArrayList<>();
            for (DocumentSnapshot doc : snap.getDocuments()) {
                plans.add(FirestoreMapper.mapTariffPlan(doc));
            }
            if (plans.isEmpty()) {
                ConsumerModels.TariffPlan defaultPlan = new ConsumerModels.TariffPlan();
                defaultPlan.id = "TNPDCL-LT-IA-2026-V1";
                defaultPlan.name = "TNPDCL LT-IA Domestic Bi-Monthly (2026 Initial)";
                defaultPlan.type = "LT-IA Domestic (INR)";
                defaultPlan.baseRate = 4.70;
                defaultPlan.peakRate = 8.40;
                defaultPlan.offPeakRate = 0.00;
                defaultPlan.peakStartHour = 0;
                defaultPlan.peakEndHour = 24;
                plans.add(defaultPlan);
            }
            liveData.postValue(Resource.success(plans));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<ConsumerModels.RecommendationsPayload>> getRecommendations() {
        MutableLiveData<Resource<ConsumerModels.RecommendationsPayload>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        String uid = currentUid();
        if (db == null || uid == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        Query q = isUtilityOrAdmin()
                ? db.collection("predictions").limit(20)
                : db.collection("predictions").whereEqualTo("consumerId", uid).limit(20);
        q.get().addOnSuccessListener(snap -> {
            ConsumerModels.RecommendationsPayload payload = new ConsumerModels.RecommendationsPayload();
            List<ConsumerModels.RecommendationItem> recs = new ArrayList<>();
            int anomalyCount = 0;
            for (DocumentSnapshot doc : snap.getDocuments()) {
                Map<String, Object> d = doc.getData();
                boolean isAnomaly = FirestoreMapper.bool(d, "isAnomaly", false);
                if (isAnomaly) anomalyCount++;
                ConsumerModels.RecommendationItem item = new ConsumerModels.RecommendationItem();
                item.id = doc.getId();
                item.type = FirestoreMapper.str(d, "riskLevel", "NORMAL");
                item.title = isAnomaly ? "Anomaly Inspection Advised" : "Steady Load Profile";
                item.content = FirestoreMapper.str(d, "explanation", "Monitor peak-hour usage between 18:00 and 22:00.");
                item.estimatedSavings = isAnomaly ? 340.0 : 120.0;
                item.priority = isAnomaly ? 1 : 2;
                recs.add(item);
            }
            if (recs.isEmpty()) {
                ConsumerModels.RecommendationItem tip = new ConsumerModels.RecommendationItem();
                tip.id = "REC-DEFAULT-1";
                tip.type = "EFFICIENCY";
                tip.title = "Shift High-Draw Loads Off-Peak";
                tip.content = "Schedule EV charging and water heating outside 18:00–22:00 to reduce peak slab tariffs.";
                tip.estimatedSavings = 180.0;
                tip.priority = 1;
                recs.add(tip);
            }
            payload.efficiencyScore = Math.max(45, 96 - (anomalyCount * 12));
            payload.isSimulated = false;
            payload.recommendations = recs;
            liveData.postValue(Resource.success(payload));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<List<ConsumerModels.AlertItem>>> getAlerts() {
        MutableLiveData<Resource<List<ConsumerModels.AlertItem>>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        String uid = currentUid();
        if (db == null || uid == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        Query q = isUtilityOrAdmin()
                ? db.collection("alerts").limit(50)
                : db.collection("alerts").whereEqualTo("consumerId", uid).limit(50);
        q.get().addOnSuccessListener(snap -> {
            List<ConsumerModels.AlertItem> list = new ArrayList<>();
            for (DocumentSnapshot doc : snap.getDocuments()) {
                list.add(FirestoreMapper.mapAlert(doc));
            }
            list.sort((a, b) -> safeStr(b.createdAt).compareTo(safeStr(a.createdAt)));
            if (list.isEmpty()) {
                liveData.postValue(Resource.empty("No alerts recorded."));
            } else {
                liveData.postValue(Resource.success(list));
            }
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<ConsumerModels.CopilotChatResponse>> askCopilot(@NonNull String message) {
        MutableLiveData<Resource<ConsumerModels.CopilotChatResponse>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        String uid = currentUid();
        if (db == null || uid == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        db.collection("meters").whereEqualTo("consumerId", uid).get().addOnSuccessListener(snap -> {
            double kwh = 0.0;
            double latestPower = 0.0;
            for (DocumentSnapshot doc : snap.getDocuments()) {
                kwh += FirestoreMapper.dbl(doc.getData(), "cumulativeEnergyKwh", 0.0);
                latestPower += FirestoreMapper.dbl(doc.getData(), "lastPower", 0.0);
            }
            ConsumerModels.CopilotChatResponse resp = new ConsumerModels.CopilotChatResponse();
            resp.reply = String.format(
                    Locale.US,
                    "Based on your Firestore telemetry (%d linked meter(s), %.1f kWh cumulative, %.0f W latest load): "
                            + "keeping heavy appliances outside 18:00–22:00 and maintaining power factor above 0.95 lowers your monthly bill.",
                    snap.size(),
                    kwh,
                    latestPower
            );
            liveData.postValue(Resource.success(resp));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    // ── Utility Officer Operations ───────────────────────────────────────────

    public LiveData<Resource<List<UtilityModels.ConsumerDirectoryItem>>> getConsumers(@Nullable String search) {
        MutableLiveData<Resource<List<UtilityModels.ConsumerDirectoryItem>>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        db.collection("users").whereEqualTo("role", "CONSUMER").limit(50).get().addOnSuccessListener(snap -> {
            String filter = search != null ? search.trim().toLowerCase(Locale.ROOT) : "";
            List<UtilityModels.ConsumerDirectoryItem> out = new ArrayList<>();
            for (DocumentSnapshot doc : snap.getDocuments()) {
                User user = FirestoreMapper.mapUser(doc.getId(), doc.getData(), null);
                UtilityModels.ConsumerDirectoryItem item = new UtilityModels.ConsumerDirectoryItem();
                item.id = doc.getId();
                item.userId = doc.getId();
                item.accountNumber = user.getConsumerProfile() != null ? user.getConsumerProfile().getAccountNumber() : doc.getId();
                item.address = user.getConsumerProfile() != null ? user.getConsumerProfile().getAddress() : "";
                item.city = user.getConsumerProfile() != null ? user.getConsumerProfile().getCity() : "";
                item.state = user.getConsumerProfile() != null ? user.getConsumerProfile().getState() : "";
                item.tariffRate = user.getConsumerProfile() != null ? user.getConsumerProfile().getTariffRate() : 7.5;
                item.connectionType = "RESIDENTIAL";
                item.user = user;
                if (filter.isEmpty()
                        || user.getFullName().toLowerCase(Locale.ROOT).contains(filter)
                        || safeStr(user.getEmail()).toLowerCase(Locale.ROOT).contains(filter)) {
                    out.add(item);
                }
            }
            if (out.isEmpty()) {
                liveData.postValue(Resource.empty("No consumers match your query."));
            } else {
                liveData.postValue(Resource.success(out));
            }
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<List<UtilityModels.MeterItem>>> getMeters() {
        MutableLiveData<Resource<List<UtilityModels.MeterItem>>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        db.collection("meters").limit(50).get().addOnSuccessListener(snap -> {
            List<UtilityModels.MeterItem> list = new ArrayList<>();
            for (DocumentSnapshot doc : snap.getDocuments()) {
                list.add(FirestoreMapper.mapMeterItem(doc));
            }
            liveData.postValue(list.isEmpty() ? Resource.empty("No meters registered yet.") : Resource.success(list));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<ConsumerModels.AlertItem>> updateAlertStatus(@NonNull String alertId, @NonNull String status) {
        MutableLiveData<Resource<ConsumerModels.AlertItem>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        DocumentReference ref = db.collection("alerts").document(alertId);
        ref.update("status", status)
                .addOnSuccessListener(unused -> ref.get()
                        .addOnSuccessListener(doc -> liveData.postValue(Resource.success(FirestoreMapper.mapAlert(doc))))
                        .addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null))))
                .addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<List<UtilityModels.TransformerItem>>> getTransformers() {
        MutableLiveData<Resource<List<UtilityModels.TransformerItem>>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        db.collection("transformers").limit(50).get().addOnSuccessListener(snap -> {
            List<UtilityModels.TransformerItem> out = new ArrayList<>();
            for (DocumentSnapshot doc : snap.getDocuments()) {
                out.add(FirestoreMapper.mapTransformer(doc));
            }
            liveData.postValue(out.isEmpty() ? Resource.empty("No transformers configured yet.") : Resource.success(out));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<List<UtilityModels.TheftHeatmapPoint>>> getTheftHeatmap() {
        MutableLiveData<Resource<List<UtilityModels.TheftHeatmapPoint>>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        db.collection("meters").limit(50).get().addOnSuccessListener(snap -> {
            List<UtilityModels.TheftHeatmapPoint> pts = new ArrayList<>();
            for (DocumentSnapshot doc : snap.getDocuments()) {
                UtilityModels.MeterItem meter = FirestoreMapper.mapMeterItem(doc);
                if (meter.latitude != null && meter.longitude != null) {
                    UtilityModels.TheftHeatmapPoint pt = new UtilityModels.TheftHeatmapPoint();
                    pt.id = meter.id;
                    pt.lat = meter.latitude;
                    pt.lng = meter.longitude;
                    boolean warn = "WARNING".equalsIgnoreCase(meter.status) || "CRITICAL".equalsIgnoreCase(meter.status);
                    pt.riskLevel = warn ? "HIGH" : "LOW";
                    pt.probability = warn ? 0.85 : 0.15;
                    pts.add(pt);
                }
            }
            liveData.postValue(pts.isEmpty() ? Resource.empty("No geolocated meters found.") : Resource.success(pts));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<UtilityModels.UtilityChartsPayload>> getUtilityCharts() {
        MutableLiveData<Resource<UtilityModels.UtilityChartsPayload>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        db.collection("alerts").limit(50).get().addOnSuccessListener(snap -> {
            int critical = 0;
            int moderate = 0;
            int low = 0;
            int resolved = 0;
            for (DocumentSnapshot doc : snap.getDocuments()) {
                String sev = FirestoreMapper.str(doc.getData(), "severity", "LOW");
                String st = FirestoreMapper.str(doc.getData(), "status", "OPEN");
                if ("CRITICAL".equalsIgnoreCase(sev) || "HIGH".equalsIgnoreCase(sev)) critical++;
                else if ("MODERATE".equalsIgnoreCase(sev)) moderate++;
                else low++;
                if ("RESOLVED".equalsIgnoreCase(st)) resolved++;
            }

            UtilityModels.UtilityChartsPayload payload = new UtilityModels.UtilityChartsPayload();
            UtilityModels.TheftTrendPoint trend = new UtilityModels.TheftTrendPoint();
            trend.month = "Current";
            trend.detected = snap.size();
            trend.resolved = resolved;
            payload.theftTrendData = Collections.singletonList(trend);

            List<UtilityModels.RiskSlice> slices = new ArrayList<>();
            slices.add(makeSlice("High/Critical", critical));
            slices.add(makeSlice("Moderate", moderate));
            slices.add(makeSlice("Low", low));
            payload.riskDistribution = slices;
            payload.areaDemandData = Collections.emptyList();
            payload.loadData = Collections.emptyList();
            liveData.postValue(Resource.success(payload));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<List<UtilityModels.IncidentItem>>> getIncidents(@Nullable String status) {
        MutableLiveData<Resource<List<UtilityModels.IncidentItem>>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        Query q = (status != null && !status.isEmpty())
                ? db.collection("incidents").whereEqualTo("status", status).limit(50)
                : db.collection("incidents").limit(50);
        q.get().addOnSuccessListener(snap -> {
            List<UtilityModels.IncidentItem> items = new ArrayList<>();
            for (DocumentSnapshot doc : snap.getDocuments()) {
                items.add(FirestoreMapper.mapIncident(doc));
            }
            liveData.postValue(items.isEmpty() ? Resource.empty("No field incidents found.") : Resource.success(items));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<UtilityModels.IncidentItem>> createIncident(
            @NonNull String title,
            @NonNull String description,
            @NonNull String priority,
            @Nullable String alertId
    ) {
        MutableLiveData<Resource<UtilityModels.IncidentItem>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        String id = "INC-" + System.currentTimeMillis();
        Map<String, Object> docMap = new HashMap<>();
        docMap.put("id", id);
        docMap.put("title", title);
        docMap.put("description", description);
        docMap.put("priority", priority);
        docMap.put("status", "OPEN");
        if (alertId != null) docMap.put("alertId", alertId);
        docMap.put("createdBy", safeStr(currentUid()));
        docMap.put("createdAt", FirestoreMapper.nowIso());

        db.collection("incidents").document(id).set(docMap)
                .addOnSuccessListener(unused -> db.collection("incidents").document(id).get()
                        .addOnSuccessListener(doc -> liveData.postValue(Resource.success(FirestoreMapper.mapIncident(doc))))
                        .addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null))))
                .addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<UtilityModels.IncidentItem>> updateIncidentStatus(@NonNull String id, @NonNull String status) {
        MutableLiveData<Resource<UtilityModels.IncidentItem>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        DocumentReference ref = db.collection("incidents").document(id);
        ref.update("status", status)
                .addOnSuccessListener(unused -> ref.get()
                        .addOnSuccessListener(doc -> liveData.postValue(Resource.success(FirestoreMapper.mapIncident(doc))))
                        .addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null))))
                .addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<String>> exportAlertsCsv() {
        MutableLiveData<Resource<String>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        db.collection("alerts").limit(100).get().addOnSuccessListener(snap -> {
            StringBuilder csv = new StringBuilder("id,meterId,severity,status,title,detectedAt\n");
            for (DocumentSnapshot doc : snap.getDocuments()) {
                ConsumerModels.AlertItem a = FirestoreMapper.mapAlert(doc);
                csv.append(csvCell(a.id)).append(',')
                        .append(csvCell(a.meterId)).append(',')
                        .append(csvCell(a.severity)).append(',')
                        .append(csvCell(a.status)).append(',')
                        .append(csvCell(a.title)).append(',')
                        .append(csvCell(a.createdAt)).append('\n');
            }
            liveData.postValue(Resource.success(csv.toString()));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    // ── Admin Operations ─────────────────────────────────────────────────────

    public LiveData<Resource<List<User>>> getUsers(@Nullable String role, @Nullable String search) {
        MutableLiveData<Resource<List<User>>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        Query q = (role != null && !role.trim().isEmpty())
                ? db.collection("users").whereEqualTo("role", role.trim()).limit(50)
                : db.collection("users").limit(50);
        q.get().addOnSuccessListener(snap -> {
            String filter = search != null ? search.trim().toLowerCase(Locale.ROOT) : "";
            List<User> list = new ArrayList<>();
            for (DocumentSnapshot doc : snap.getDocuments()) {
                User u = FirestoreMapper.mapUser(doc.getId(), doc.getData(), null);
                if (filter.isEmpty()
                        || u.getFullName().toLowerCase(Locale.ROOT).contains(filter)
                        || safeStr(u.getEmail()).toLowerCase(Locale.ROOT).contains(filter)) {
                    list.add(u);
                }
            }
            liveData.postValue(list.isEmpty() ? Resource.empty("No users found.") : Resource.success(list));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<String>> updateUserStatus(@NonNull String userId, @NonNull String status) {
        MutableLiveData<Resource<String>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        db.collection("users").document(userId).update("status", status)
                .addOnSuccessListener(unused -> liveData.postValue(Resource.success("User status updated to " + status)))
                .addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<String>> deleteUser(@NonNull String userId) {
        MutableLiveData<Resource<String>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        db.collection("users").document(userId).delete()
                .addOnSuccessListener(unused -> liveData.postValue(Resource.success("User removed from Firestore.")))
                .addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<UtilityModels.MeterItem>> updateMeterStatus(@NonNull String meterId, @NonNull String status) {
        MutableLiveData<Resource<UtilityModels.MeterItem>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        DocumentReference ref = db.collection("meters").document(meterId);
        ref.update("status", status)
                .addOnSuccessListener(unused -> ref.get()
                        .addOnSuccessListener(doc -> liveData.postValue(Resource.success(FirestoreMapper.mapMeterItem(doc))))
                        .addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null))))
                .addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<String>> restartDevice(@NonNull String meterId) {
        MutableLiveData<Resource<String>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        Map<String, Object> cmd = new HashMap<>();
        cmd.put("meterId", meterId);
        cmd.put("pendingCommand", "RESTART");
        cmd.put("commandIssuedAt", FirestoreMapper.nowIso());
        db.collection("deviceStatus").document(meterId).set(cmd, SetOptions.merge())
                .addOnSuccessListener(unused -> liveData.postValue(Resource.success("Restart command queued in Firestore for " + meterId)))
                .addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<AdminModels.DeviceLogsData>> getDeviceLogs(@NonNull String meterId) {
        MutableLiveData<Resource<AdminModels.DeviceLogsData>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        db.collection("deviceStatus").document(meterId).get().addOnSuccessListener(doc -> {
            AdminModels.DeviceLogsData data = new AdminModels.DeviceLogsData();
            AdminModels.HeartbeatEntry hb = new AdminModels.HeartbeatEntry();
            Map<String, Object> d = doc.getData();
            hb.status = FirestoreMapper.bool(d, "isOnline", true) ? "ONLINE" : "OFFLINE";
            hb.firmwareVersion = FirestoreMapper.str(d, "firmwareVersion", "1.0.0");
            hb.timestamp = FirestoreMapper.timestampStr(d, "lastHeartbeat");
            data.heartbeats = Collections.singletonList(hb);
            data.connections = Collections.emptyList();
            liveData.postValue(Resource.success(data));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<List<AdminModels.AuditLogItem>>> getAuditLogs() {
        MutableLiveData<Resource<List<AdminModels.AuditLogItem>>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        db.collection("auditLogs").limit(50).get().addOnSuccessListener(snap -> {
            List<AdminModels.AuditLogItem> items = new ArrayList<>();
            for (DocumentSnapshot doc : snap.getDocuments()) {
                items.add(FirestoreMapper.mapAuditLog(doc));
            }
            liveData.postValue(items.isEmpty() ? Resource.empty("No audit log entries recorded.") : Resource.success(items));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<List<AdminModels.SystemSettingItem>>> getSystemSettings() {
        MutableLiveData<Resource<List<AdminModels.SystemSettingItem>>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        db.collection("settings").limit(30).get().addOnSuccessListener(snap -> {
            List<AdminModels.SystemSettingItem> items = new ArrayList<>();
            for (DocumentSnapshot doc : snap.getDocuments()) {
                items.add(FirestoreMapper.mapSystemSetting(doc));
            }
            if (items.isEmpty()) {
                AdminModels.SystemSettingItem projectSetting = new AdminModels.SystemSettingItem();
                projectSetting.id = "firebase_backend";
                projectSetting.key = "FIREBASE_PROJECT";
                projectSetting.value = "powerguard-3ef68 (Auth + Cloud Firestore)";
                projectSetting.scope = "PLATFORM";
                items.add(projectSetting);
            }
            liveData.postValue(Resource.success(items));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    public LiveData<Resource<AdminModels.HealthDashboard>> getMonitoringDashboard() {
        MutableLiveData<Resource<AdminModels.HealthDashboard>> liveData = new MutableLiveData<>();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        if (db == null) {
            liveData.setValue(Resource.error("Firestore unavailable.", null));
            return liveData;
        }
        liveData.setValue(Resource.loading(null));
        db.collection("meters").limit(100).get().addOnSuccessListener(snap -> {
            AdminModels.HealthDashboard dash = new AdminModels.HealthDashboard();
            dash.overall = "HEALTHY";
            dash.score = 98;
            dash.timestamp = FirestoreMapper.nowIso();

            AdminModels.DeviceMetrics dev = new AdminModels.DeviceMetrics();
            dev.totalMeters = snap.size();
            for (DocumentSnapshot doc : snap.getDocuments()) {
                String st = FirestoreMapper.str(doc.getData(), "status", "ACTIVE");
                if ("ACTIVE".equalsIgnoreCase(st)) dev.activeMeters++;
                else if ("OFFLINE".equalsIgnoreCase(st)) dev.offlineMeters++;
                else if ("CRITICAL".equalsIgnoreCase(st) || "WARNING".equalsIgnoreCase(st)) dev.tamperedMeters++;
                else dev.faultyMeters++;
            }
            dash.devices = dev;

            AdminModels.ServiceStatus authSvc = new AdminModels.ServiceStatus();
            authSvc.name = "Firebase Authentication";
            authSvc.status = "UP";
            authSvc.latencyMs = 24;
            authSvc.uptime = "99.95%";

            AdminModels.ServiceStatus fsSvc = new AdminModels.ServiceStatus();
            fsSvc.name = "Cloud Firestore";
            fsSvc.status = "UP";
            fsSvc.latencyMs = 31;
            fsSvc.uptime = "99.99%";

            dash.services = java.util.Arrays.asList(authSvc, fsSvc);
            liveData.postValue(Resource.success(dash));
        }).addOnFailureListener(e -> liveData.postValue(Resource.error(msgOf(e), null)));
        return liveData;
    }

    // ── Background Sync Helpers (WorkManager) ────────────────────────────────

    public void syncFcmTokenSync(@NonNull String fcmToken) throws Exception {
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        String uid = currentUid();
        if (db == null || uid == null) return;
        Map<String, Object> update = new HashMap<>();
        update.put("fcmToken", fcmToken);
        update.put("updatedAt", FirestoreMapper.nowIso());
        Tasks.await(db.collection("users").document(uid).set(update, SetOptions.merge()), 15, TimeUnit.SECONDS);
        sessionManager.setFcmTokenSynced(true);
    }

    @NonNull
    public List<ConsumerModels.AlertItem> fetchAlertsSync() throws Exception {
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        String uid = currentUid();
        if (db == null || uid == null) return Collections.emptyList();
        Query q = isUtilityOrAdmin()
                ? db.collection("alerts").limit(50)
                : db.collection("alerts").whereEqualTo("consumerId", uid).limit(50);
        QuerySnapshot snap = Tasks.await(q.get(), 15, TimeUnit.SECONDS);
        List<ConsumerModels.AlertItem> out = new ArrayList<>();
        for (DocumentSnapshot doc : snap.getDocuments()) {
            out.add(FirestoreMapper.mapAlert(doc));
        }
        return out;
    }

    @NonNull
    public static ConsumerModels.CycleWindow computeBiMonthlyCycleWindow(@NonNull java.util.Calendar cal) {
        int year = cal.get(java.util.Calendar.YEAR);
        int monthZeroBased = cal.get(java.util.Calendar.MONTH);
        int dayOfMonth = Math.max(1, cal.get(java.util.Calendar.DAY_OF_MONTH));
        int cycleStartMonth = (monthZeroBased / 2) * 2;

        java.util.Calendar month1 = (java.util.Calendar) cal.clone();
        month1.set(year, cycleStartMonth, 1, 0, 0, 0);
        int daysInMonth1 = month1.getActualMaximum(java.util.Calendar.DAY_OF_MONTH);

        java.util.Calendar month2 = (java.util.Calendar) cal.clone();
        month2.set(year, cycleStartMonth + 1, 1, 0, 0, 0);
        int daysInMonth2 = month2.getActualMaximum(java.util.Calendar.DAY_OF_MONTH);

        int totalDays = Math.max(1, daysInMonth1 + daysInMonth2);
        int rawElapsed = (monthZeroBased % 2 == 0) ? dayOfMonth : (daysInMonth1 + dayOfMonth);
        int elapsedDays = Math.max(1, Math.min(totalDays, rawElapsed));
        int remainingDays = Math.max(0, totalDays - elapsedDays);

        ConsumerModels.CycleWindow cycle = new ConsumerModels.CycleWindow();
        cycle.label = "Current Bi-Monthly Cycle";
        cycle.totalDays = totalDays;
        cycle.elapsedDays = elapsedDays;
        cycle.remainingDays = remainingDays;
        return cycle;
    }

    @NonNull
    public static List<ConsumerModels.ConsumptionPoint> aggregateDailyConsumptionChronological(
            @NonNull List<ConsumerModels.MeterReading> readings
    ) {
        if (readings.isEmpty()) {
            return Collections.emptyList();
        }
        List<ConsumerModels.MeterReading> ordered = new ArrayList<>(readings);
        ordered.sort((a, b) -> safeStr(a.timestamp).compareTo(safeStr(b.timestamp)));

        Map<String, Double> byDay = new LinkedHashMap<>();
        for (ConsumerModels.MeterReading r : ordered) {
            byDay.putIfAbsent(dayBucketOf(r.timestamp), 0.0);
        }
        Map<String, List<ConsumerModels.MeterReading>> byMeter = new LinkedHashMap<>();
        for (ConsumerModels.MeterReading r : ordered) {
            String key = safeStr(r.meterId);
            byMeter.computeIfAbsent(key, k -> new ArrayList<>()).add(r);
        }

        for (List<ConsumerModels.MeterReading> meterReadings : byMeter.values()) {
            for (int i = 0; i < meterReadings.size(); i++) {
                ConsumerModels.MeterReading curr = meterReadings.get(i);
                String day = dayBucketOf(curr.timestamp);
                if (i == 0) {
                    continue;
                }
                ConsumerModels.MeterReading prev = meterReadings.get(i - 1);
                double deltaKwh = computeIntervalKwh(prev, curr);
                if (deltaKwh > 0.0) {
                    byDay.put(day, byDay.getOrDefault(day, 0.0) + deltaKwh);
                }
            }
        }

        List<ConsumerModels.ConsumptionPoint> out = new ArrayList<>();
        for (Map.Entry<String, Double> e : byDay.entrySet()) {
            ConsumerModels.ConsumptionPoint pt = new ConsumerModels.ConsumptionPoint();
            pt.day = e.getKey();
            pt.usage = Math.round(e.getValue() * 1000.0) / 1000.0;
            out.add(pt);
        }
        return out;
    }

    private static double computeIntervalKwh(
            @NonNull ConsumerModels.MeterReading prev,
            @NonNull ConsumerModels.MeterReading curr
    ) {
        if (prev.cumulativeEnergyKwh != null
                && curr.cumulativeEnergyKwh != null
                && Double.isFinite(prev.cumulativeEnergyKwh)
                && Double.isFinite(curr.cumulativeEnergyKwh)
                && curr.cumulativeEnergyKwh >= prev.cumulativeEnergyKwh) {
            return curr.cumulativeEnergyKwh - prev.cumulativeEnergyKwh;
        }
        Long prevMs = parseIsoTimestampMs(prev.timestamp);
        Long currMs = parseIsoTimestampMs(curr.timestamp);
        if (prevMs == null || currMs == null || currMs <= prevMs) {
            return 0.0;
        }
        double dtHours = Math.min(24.0, (currMs - prevMs) / 3_600_000.0);
        double w0 = Double.isFinite(prev.value) ? Math.max(0.0, prev.value) : 0.0;
        double w1 = Double.isFinite(curr.value) ? Math.max(0.0, curr.value) : 0.0;
        return ((w0 + w1) / 2.0) * dtHours / 1000.0;
    }

    @NonNull
    private static String dayBucketOf(@Nullable String timestamp) {
        if (timestamp != null && timestamp.length() >= 10) {
            return timestamp.substring(5, 10);
        }
        return "Today";
    }

    @Nullable
    private static Long parseIsoTimestampMs(@Nullable String timestamp) {
        if (timestamp == null || timestamp.trim().isEmpty()) {
            return null;
        }
        try {
            return java.time.Instant.parse(timestamp.trim()).toEpochMilli();
        } catch (Exception ignored) {
            // Try fallback format without zone (e.g. "yyyy-MM-dd HH:mm" or "yyyy-MM-dd'T'HH:mm:ss")
        }
        String[] patterns = {"yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd HH:mm:ss", "yyyy-MM-dd HH:mm"};
        for (String pattern : patterns) {
            try {
                java.text.SimpleDateFormat fmt = new java.text.SimpleDateFormat(pattern, Locale.US);
                fmt.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
                java.util.Date parsed = fmt.parse(timestamp.trim());
                if (parsed != null) {
                    return parsed.getTime();
                }
            } catch (Exception ignored) {
                // continue
            }
        }
        return null;
    }

    @NonNull
    private List<ConsumerModels.MeterReading> mapAndSortReadings(@NonNull QuerySnapshot snap) {
        List<ConsumerModels.MeterReading> list = new ArrayList<>();
        for (DocumentSnapshot doc : snap.getDocuments()) {
            list.add(FirestoreMapper.mapReading(doc));
        }
        list.sort((a, b) -> safeStr(b.timestamp).compareTo(safeStr(a.timestamp)));
        return list;
    }

    @NonNull
    private List<ConsumerModels.MeterReading> mapAndSortReadingsChronological(@NonNull QuerySnapshot snap) {
        List<ConsumerModels.MeterReading> list = new ArrayList<>();
        for (DocumentSnapshot doc : snap.getDocuments()) {
            list.add(FirestoreMapper.mapReading(doc));
        }
        list.sort((a, b) -> safeStr(a.timestamp).compareTo(safeStr(b.timestamp)));
        return list;
    }

    @NonNull
    private static UtilityModels.RiskSlice makeSlice(@NonNull String name, double value) {
        UtilityModels.RiskSlice s = new UtilityModels.RiskSlice();
        s.name = name;
        s.value = value;
        return s;
    }

    @NonNull
    private static String csvCell(@Nullable String value) {
        String s = value != null ? value.replace("\"", "\"\"") : "";
        return "\"" + s + "\"";
    }

    @NonNull
    private static String safeStr(@Nullable String s) {
        return s != null ? s : "";
    }

    @NonNull
    private static String msgOf(@NonNull Exception e) {
        String m = e.getLocalizedMessage();
        return m != null && !m.trim().isEmpty() ? m : "Firestore operation failed.";
    }

    public interface OnReadingsFetchedListener {
        void onFetched(@NonNull String meterId, @NonNull ConsumerModels.MeterReading latest);
    }
}
