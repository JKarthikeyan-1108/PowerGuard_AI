package com.powerguard.app.data.demo;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MutableLiveData;

import com.google.gson.Gson;
import com.powerguard.app.PowerGuardApp;
import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.data.models.AdminModels;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.models.UserRole;
import com.powerguard.app.data.models.UtilityModels;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Provides clearly labeled SIMULATED / DEMO datasets for offline Android Studio & emulator previews.
 * All telemetry readings carry source="ESTIMATED" so DataSourceBadgeView visibly indicates SIMULATED/DEMO.
 */
public final class DemoDataProvider {

    private static final Gson GSON = new Gson();
    private static final String SIMULATED_SOURCE = "ESTIMATED";

    private DemoDataProvider() {}

    public static boolean isDemoMode() {
        PowerGuardApp app = PowerGuardApp.getInstance();
        SecureSessionManager sm = app != null ? app.getSessionManager() : null;
        return sm != null && sm.isDemoMode();
    }

    @NonNull
    public static <T> LiveData<Resource<T>> liveSuccess(@NonNull T data) {
        MutableLiveData<Resource<T>> ld = new MutableLiveData<>();
        ld.setValue(Resource.success(data));
        return ld;
    }

    @NonNull
    public static <T> LiveData<Resource<T>> liveError(@NonNull String message) {
        MutableLiveData<Resource<T>> ld = new MutableLiveData<>();
        ld.setValue(Resource.error(message, null));
        return ld;
    }

    @NonNull
    public static User createDemoUser(@NonNull UserRole role) {
        String roleStr = role.name();
        String first = role == UserRole.ADMIN ? "Grid" : (role == UserRole.UTILITY_OFFICER ? "Priya" : "Aarav");
        String last = role == UserRole.ADMIN ? "Admin" : (role == UserRole.UTILITY_OFFICER ? "Nair" : "Sharma");
        String email = role == UserRole.ADMIN
                ? "admin@powerguard.io"
                : (role == UserRole.UTILITY_OFFICER ? "utility@powerguard.io" : "consumer@powerguard.io");
        String json = "{"
                + "\"id\":\"demo-" + roleStr.toLowerCase(Locale.ROOT) + "\","
                + "\"email\":\"" + email + "\","
                + "\"firstName\":\"" + first + "\","
                + "\"lastName\":\"" + last + "\","
                + "\"phone\":\"+919800000001\","
                + "\"role\":\"" + roleStr + "\","
                + "\"status\":\"ACTIVE\","
                + "\"consumerProfile\":{"
                + "\"id\":\"demo-consumer-profile\","
                + "\"accountNumber\":\"PG-DEMO-1042\","
                + "\"address\":\"42 Smart Grid Ave\","
                + "\"city\":\"Bengaluru\","
                + "\"state\":\"KA\","
                + "\"zipCode\":\"560001\","
                + "\"tariffRate\":0.14,"
                + "\"connectionType\":\"SINGLE_PHASE\","
                + "\"meters\":[{\"id\":\"demo-meter-001\",\"serialNumber\":\"PG-SIM-ESP32-01\",\"status\":\"ACTIVE\",\"type\":\"SMART\"}]"
                + "}"
                + "}";
        return GSON.fromJson(json, User.class);
    }

    @NonNull
    public static ConsumerModels.DashboardOverview createOverview() {
        ConsumerModels.DashboardOverview o = new ConsumerModels.DashboardOverview();
        o.totalMeters = 24;
        o.totalConsumers = 18;
        o.activeAlerts = 2;
        o.highRiskTheftsLast30Days = 3;
        o.totalConsumptionLast30Days = 365.0;
        o.predictedBill = 2376.00; // TNPDCL LT-IA predicted bi-monthly bill for 540 kWh
        o.avgDailyUsage = 9.13;
        return o;
    }

    @NonNull
    public static List<ConsumerModels.RealtimePowerPoint> createRealtimePower() {
        List<ConsumerModels.RealtimePowerPoint> points = new ArrayList<>();
        String[] hours = {"08:00", "10:00", "12:00", "14:00", "16:00", "18:00", "20:00", "22:00"};
        double[] kws = {1.15, 1.48, 2.05, 1.82, 2.34, 3.12, 2.86, 1.64};
        double[] volts = {231.2, 230.5, 229.8, 230.1, 228.9, 227.6, 228.4, 231.0};
        for (int i = 0; i < hours.length; i++) {
            ConsumerModels.RealtimePowerPoint p = new ConsumerModels.RealtimePowerPoint();
            p.time = hours[i];
            p.power = kws[i];
            p.voltage = volts[i];
            p.current = Math.round((kws[i] * 1000.0 / volts[i]) * 100.0) / 100.0;
            points.add(p);
        }
        return points;
    }

    @NonNull
    public static List<ConsumerModels.ConsumptionPoint> createConsumptionHistory() {
        List<ConsumerModels.ConsumptionPoint> list = new ArrayList<>();
        double[] usages = {11.4, 12.1, 13.5, 11.8, 14.2, 15.6, 13.0, 12.4, 11.9, 13.8, 14.5, 12.7, 13.1, 12.9};
        for (int i = 0; i < usages.length; i++) {
            ConsumerModels.ConsumptionPoint c = new ConsumerModels.ConsumptionPoint();
            c.day = "D-" + (usages.length - i);
            c.usage = usages[i];
            list.add(c);
        }
        return list;
    }

    @NonNull
    public static List<ConsumerModels.MeterReading> createMeterReadings(@NonNull String meterId) {
        List<ConsumerModels.MeterReading> list = new ArrayList<>();
        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US);
        long now = System.currentTimeMillis();
        double[] volts = {230.4, 229.9, 231.1, 228.7, 230.8};
        double[] amps = {6.82, 7.15, 6.40, 8.95, 5.90};
        double[] pfs = {0.96, 0.95, 0.97, 0.91, 0.96};
        for (int i = 0; i < volts.length; i++) {
            ConsumerModels.MeterReading r = new ConsumerModels.MeterReading();
            r.id = "sim-reading-" + i;
            r.meterId = meterId;
            r.voltage = volts[i];
            r.current = amps[i];
            r.powerFactor = pfs[i];
            r.frequency = 50.02 - (i * 0.01);
            r.value = volts[i] * amps[i] * pfs[i];
            r.timestamp = fmt.format(new Date(now - (i * 300_000L)));
            r.source = SIMULATED_SOURCE;
            r.isAnomaly = (i == 3);
            list.add(r);
        }
        return list;
    }

    @NonNull
    public static List<ConsumerModels.AlertItem> createAlerts() {
        ConsumerModels.AlertItem a1 = new ConsumerModels.AlertItem();
        a1.id = "sim-alert-1";
        a1.type = "CONSUMPTION_ANOMALY";
        a1.severity = "HIGH";
        a1.status = "NEW";
        a1.title = "Potential Off-Hours Baseline Drop";
        a1.description = "Simulated Isolation Forest score (-0.084) indicates an unusual demand dip between 01:30 and 04:00 requiring field inspection.";
        a1.meterId = "PG-SIM-ESP32-01";
        a1.createdAt = "2026-12-03T04:12:00";

        ConsumerModels.AlertItem a2 = new ConsumerModels.AlertItem();
        a2.id = "sim-alert-2";
        a2.type = "POWER_FACTOR_DRIFT";
        a2.severity = "MEDIUM";
        a2.status = "INVESTIGATING";
        a2.title = "Reactive Load Factor Deviation";
        a2.description = "Simulated power factor dipped to 0.86 during evening peak window; capacitor compensation check advised.";
        a2.meterId = "PG-SIM-ESP32-02";
        a2.createdAt = "2026-12-02T19:40:00";

        return new ArrayList<>(Arrays.asList(a1, a2));
    }

    @NonNull
    public static ConsumerModels.RecommendationsPayload createRecommendations() {
        ConsumerModels.RecommendationsPayload payload = new ConsumerModels.RecommendationsPayload();
        payload.efficiencyScore = 88;
        payload.isSimulated = true;

        ConsumerModels.RecommendationItem r1 = new ConsumerModels.RecommendationItem();
        r1.id = "sim-rec-1";
        r1.title = "Shift heavy appliances out of 18:00–22:00 peak";
        r1.content = "Moving water-heating or EV charging off-peak cuts estimated monthly charges by ~11% under dual-rate TOU billing.";
        r1.estimatedSavings = 7.40;
        r1.priority = 1;

        ConsumerModels.RecommendationItem r2 = new ConsumerModels.RecommendationItem();
        r2.id = "sim-rec-2";
        r2.title = "Inspect standby overnight circuit draw";
        r2.content = "Overnight baseline load stayed near 420W; audit HVAC standby timers to tighten efficiency.";
        r2.estimatedSavings = 4.10;
        r2.priority = 2;

        payload.recommendations = Arrays.asList(r1, r2);
        return payload;
    }

    @NonNull
    public static List<ConsumerModels.BillItem> createBills() {
        ConsumerModels.BillItem b = new ConsumerModels.BillItem();
        b.id = "sim-bill-1";
        b.billingPeriod = "2026-09-01";
        b.totalUsageKwh = 470.0;
        b.peakUsageKwh = 0.0;
        b.offPeakUsageKwh = 470.0;
        b.baseCost = 0.00;
        b.peakCost = 0.00;
        b.offPeakCost = 1381.00;
        b.totalAmount = 1381.00;
        b.totalPaise = 138100L;
        b.currency = "INR";
        b.dueDate = "2026-11-15";
        b.status = "PAID";
        return Collections.singletonList(b);
    }

    @NonNull
    public static List<ConsumerModels.BillChartPoint> createBillChart() {
        String[] months = {"Jan-Feb", "Mar-Apr", "May-Jun", "Jul-Aug", "Sep-Oct", "Nov-Dec*"};
        double[] prev = {940.0, 1255.0, 1570.0, 1381.0, 1444.0, 775.5};
        Double[] pred = {null, null, null, null, 1420.0, 2376.0};
        List<ConsumerModels.BillChartPoint> list = new ArrayList<>();
        for (int i = 0; i < months.length; i++) {
            ConsumerModels.BillChartPoint p = new ConsumerModels.BillChartPoint();
            p.month = months[i];
            p.previous = prev[i];
            p.predicted = pred[i];
            list.add(p);
        }
        return list;
    }

    @NonNull
    public static List<ConsumerModels.TariffPlan> createTariffs() {
        ConsumerModels.TariffPlan t = new ConsumerModels.TariffPlan();
        t.id = "default-tnpdcl-lt-ia-2026-v1";
        t.name = "TNPDCL LT-IA Domestic Bi-Monthly (2026 Schedule)";
        t.type = "LT-IA Domestic (INR)";
        t.baseRate = 4.70;
        t.peakRate = 8.40;
        t.offPeakRate = 0.00;
        t.peakStartHour = 0;
        t.peakEndHour = 24;
        return Collections.singletonList(t);
    }

    @NonNull
    public static ConsumerModels.EBillPredictionPayload createEBillPrediction() {
        ConsumerModels.EBillPredictionPayload payload = new ConsumerModels.EBillPredictionPayload();
        payload.consumerId = "demo-consumer-tn";
        payload.tariffCategory = "LT-IA Domestic";

        ConsumerModels.CycleWindow cycle = new ConsumerModels.CycleWindow();
        cycle.label = "Bi-Monthly Cycle (Demo)";
        cycle.totalDays = 60;
        cycle.elapsedDays = 40;
        cycle.remainingDays = 20;
        payload.cycle = cycle;

        ConsumerModels.TelemetrySummary telemetry = new ConsumerModels.TelemetrySummary();
        telemetry.authoritativeProvenance = "SIMULATED";
        telemetry.consumedKwh = 365.0;
        telemetry.dailyAverageKwh = 9.13;
        payload.telemetry = telemetry;

        ConsumerModels.TariffVersionSummary ver = new ConsumerModels.TariffVersionSummary();
        ver.id = "default-tnpdcl-lt-ia-2026-v1";
        ver.code = "TNPDCL-LT-IA-2026-V1";
        ver.name = "TNPDCL LT-IA Domestic (Initial 2026)";
        ver.verificationStatus = "PENDING_REGULATORY_VERIFICATION";

        ConsumerModels.CliffImpact cliff = new ConsumerModels.CliffImpact();
        cliff.thresholdUnits = 500;
        cliff.cliffJumpPaise = 47840L;
        cliff.cliffJumpInr = 478.40;
        cliff.explanation = "Crossing 500 units drops free subsidy from 200 to 100 units (+₹478.40 cliff jump).";

        ConsumerModels.TariffCalculationResult current = new ConsumerModels.TariffCalculationResult();
        current.currency = "INR";
        current.billedUnitsKwh = 365.0;
        current.eligibilityBranch = "LOW_UPTO_500";
        current.eligibilityLabel = "<= 500 units (200 free units)";
        current.freeUnitsConsumed = 200.0;
        current.totalPaise = 77550L; // 165 * 4.70
        current.totalInr = 775.50;
        current.tariffVersion = ver;
        current.cliffImpact = cliff;
        payload.currentEstimate = current;

        ConsumerModels.SlabLine s1 = new ConsumerModels.SlabLine();
        s1.label = "0–100"; s1.consumedUnits = 100; s1.ratePaise = 0; s1.chargePaise = 0; s1.chargeInr = 0; s1.isFreeSlab = true;
        ConsumerModels.SlabLine s2 = new ConsumerModels.SlabLine();
        s2.label = "101–400"; s2.consumedUnits = 300; s2.ratePaise = 470; s2.chargePaise = 141000; s2.chargeInr = 1410; s2.isFreeSlab = false;
        ConsumerModels.SlabLine s3 = new ConsumerModels.SlabLine();
        s3.label = "401–500"; s3.consumedUnits = 100; s3.ratePaise = 630; s3.chargePaise = 63000; s3.chargeInr = 630; s3.isFreeSlab = false;
        ConsumerModels.SlabLine s4 = new ConsumerModels.SlabLine();
        s4.label = "501–600"; s4.consumedUnits = 40; s4.ratePaise = 840; s4.chargePaise = 33600; s4.chargeInr = 336; s4.isFreeSlab = false;

        ConsumerModels.TariffCalculationResult predBill = new ConsumerModels.TariffCalculationResult();
        predBill.currency = "INR";
        predBill.billedUnitsKwh = 540.0;
        predBill.eligibilityBranch = "HIGH_ABOVE_500";
        predBill.eligibilityLabel = "> 500 units (100 free units)";
        predBill.freeUnitsConsumed = 100.0;
        predBill.totalPaise = 237600L; // 1410 + 630 + 336
        predBill.totalInr = 2376.00;
        predBill.slabs = Arrays.asList(s1, s2, s3, s4);
        predBill.tariffVersion = ver;
        predBill.cliffImpact = cliff;

        ConsumerModels.CyclePredictionDetails pred = new ConsumerModels.CyclePredictionDetails();
        pred.predictedRemainingKwh = 175.0;
        pred.predictedTotalKwh = 540.0;
        pred.dailyAverageKwh = 9.13;
        pred.likelyToExceed500 = true;
        pred.modelUsed = "DemoSimulatedPreview-v1.0";
        pred.predictedBill = predBill;
        payload.prediction = pred;

        ConsumerModels.PreviousCycleSummary prev = new ConsumerModels.PreviousCycleSummary();
        prev.usageKwh = 470.0;
        prev.totalInr = 1381.00;
        prev.amountDeltaInr = 995.00;
        payload.previousCycle = prev;

        ConsumerModels.BillingAlert alert = new ConsumerModels.BillingAlert();
        alert.type = "THRESHOLD_EXCEEDED";
        alert.severity = "HIGH";
        alert.title = "Projected to Exceed 500 Units (540.0 kWh)";
        alert.description = "Crossing 500 units reduces free units from 200 to 100 (+₹478.40 jump at unit 501).";
        payload.alerts = Collections.singletonList(alert);
        return payload;
    }

    @NonNull
    public static ConsumerModels.CopilotChatResponse createCopilotReply(@NonNull String prompt) {
        ConsumerModels.CopilotChatResponse resp = new ConsumerModels.CopilotChatResponse();
        resp.reply = "[SIMULATED DEMO COPILOT] Based on your TNPDCL LT-IA preview (~9.13 kWh/day, predicted bi-monthly e-bill ₹2,376.00 at 540 kWh), "
                + "keeping total cycle consumption at or below 500 units preserves 200 free units and avoids the +₹478.40 subsidy cliff. Regarding \""
                + prompt + "\", reducing daily heavy appliance runtime by ~2 kWh keeps your cycle in the lower slab branch.";
        return resp;
    }

    @NonNull
    public static ConsumerModels.NotificationPreference createPreferences() {
        ConsumerModels.NotificationPreference pref = new ConsumerModels.NotificationPreference();
        pref.inAppEnabled = true;
        pref.emailEnabled = true;
        pref.pushEnabled = true;
        return pref;
    }

    @NonNull
    public static UtilityModels.UtilityChartsPayload createUtilityCharts() {
        UtilityModels.UtilityChartsPayload p = new UtilityModels.UtilityChartsPayload();

        String[] months = {"Jul", "Aug", "Sep", "Oct", "Nov", "Dec"};
        int[] det = {4, 6, 5, 7, 3, 2};
        int[] res = {4, 5, 5, 6, 3, 1};
        p.theftTrendData = new ArrayList<>();
        for (int i = 0; i < months.length; i++) {
            UtilityModels.TheftTrendPoint tp = new UtilityModels.TheftTrendPoint();
            tp.month = months[i];
            tp.detected = det[i];
            tp.resolved = res[i];
            p.theftTrendData.add(tp);
        }

        String[] areas = {"Sector A", "Sector B", "Sector C", "Sector D"};
        double[] demands = {142.0, 198.5, 116.4, 164.2};
        p.areaDemandData = new ArrayList<>();
        for (int i = 0; i < areas.length; i++) {
            UtilityModels.AreaDemandPoint ad = new UtilityModels.AreaDemandPoint();
            ad.area = areas[i];
            ad.demand = demands[i];
            p.areaDemandData.add(ad);
        }

        String[] risks = {"Low", "Moderate", "High"};
        double[] counts = {18, 4, 2};
        p.riskDistribution = new ArrayList<>();
        for (int i = 0; i < risks.length; i++) {
            UtilityModels.RiskSlice rs = new UtilityModels.RiskSlice();
            rs.name = risks[i];
            rs.value = counts[i];
            p.riskDistribution.add(rs);
        }

        p.loadData = Collections.emptyList();
        return p;
    }

    @NonNull
    public static List<UtilityModels.ConsumerDirectoryItem> createConsumers(@Nullable String query) {
        UtilityModels.ConsumerDirectoryItem c1 = new UtilityModels.ConsumerDirectoryItem();
        c1.id = "sim-c1";
        c1.accountNumber = "PG-DEMO-1042";
        c1.city = "Bengaluru";
        c1.state = "KA";
        c1.connectionType = "SINGLE_PHASE";
        c1.user = createDemoUser(UserRole.CONSUMER);
        c1.area = new UtilityModels.AreaSummary();
        c1.area.name = "Sector B Feeder";
        c1.area.riskLevel = "MODERATE";

        if (query != null && !query.trim().isEmpty()
                && !c1.accountNumber.toLowerCase(Locale.ROOT).contains(query.trim().toLowerCase(Locale.ROOT))
                && !c1.user.getFullName().toLowerCase(Locale.ROOT).contains(query.trim().toLowerCase(Locale.ROOT))) {
            return Collections.emptyList();
        }
        return Collections.singletonList(c1);
    }

    @NonNull
    public static List<UtilityModels.MeterItem> createMeters() {
        UtilityModels.MeterItem m1 = new UtilityModels.MeterItem();
        m1.id = "demo-meter-001";
        m1.serialNumber = "PG-SIM-ESP32-01";
        m1.type = "ESP32 + PZEM-004T (SIM)";
        m1.status = "ACTIVE";
        m1.firmwareVersion = "v2.4.0-sim";
        m1.latitude = 12.9716;
        m1.longitude = 77.5946;
        return Collections.singletonList(m1);
    }

    @NonNull
    public static List<UtilityModels.TransformerItem> createTransformers() {
        UtilityModels.TransformerItem t1 = new UtilityModels.TransformerItem();
        t1.id = "sim-tr-1";
        t1.name = "Feeder TX-204 (Sim)";
        t1.serialNumber = "TX-204-BLR";
        t1.capacity = 250.0;
        t1.currentLoad = 172.0;
        t1.loadPercent = 68.8;
        t1.latitude = 12.9750;
        t1.longitude = 77.5980;
        t1.status = "HEALTHY";
        return Collections.singletonList(t1);
    }

    @NonNull
    public static List<UtilityModels.TheftHeatmapPoint> createHeatmapPoints() {
        UtilityModels.TheftHeatmapPoint pt = new UtilityModels.TheftHeatmapPoint();
        pt.id = "sim-hm-1";
        pt.lat = 12.9716;
        pt.lng = 77.5946;
        pt.riskLevel = "HIGH";
        pt.probability = 0.78;
        return Collections.singletonList(pt);
    }

    @NonNull
    public static List<UtilityModels.IncidentItem> createIncidents() {
        UtilityModels.IncidentItem inc = new UtilityModels.IncidentItem();
        inc.id = "sim-inc-1";
        inc.title = "Inspect Feeder B Evening Voltage Sag";
        inc.description = "Simulated inspection ticket generated from Isolation Forest alert.";
        inc.status = "OPEN";
        inc.priority = "HIGH";
        inc.createdAt = "2026-12-03T08:15:00";
        inc.comments = Collections.emptyList();
        return Collections.singletonList(inc);
    }

    @NonNull
    public static List<AdminModels.AuditLogItem> createAuditLogs() {
        AdminModels.AuditLogItem log = new AdminModels.AuditLogItem();
        log.id = "sim-audit-1";
        log.action = "DEMO_PREVIEW_STARTED";
        log.resource = "SimulationSession";
        log.ipAddress = "127.0.0.1";
        log.timestamp = "2026-12-03T10:00:00";
        return Collections.singletonList(log);
    }

    @NonNull
    public static List<AdminModels.SystemSettingItem> createSettings() {
        AdminModels.SystemSettingItem s = new AdminModels.SystemSettingItem();
        s.id = "sim-set-1";
        s.key = "ANOMALY_SCORE_THRESHOLD";
        s.value = "-0.025 (Simulated)";
        s.scope = "ai-inference";
        return Collections.singletonList(s);
    }

    @NonNull
    public static AdminModels.HealthDashboard createHealthDashboard() {
        AdminModels.HealthDashboard h = new AdminModels.HealthDashboard();
        h.overall = "SIMULATED_HEALTHY";
        h.score = 98;
        h.devices = new AdminModels.DeviceMetrics();
        h.devices.totalMeters = 24;
        h.devices.activeMeters = 22;
        h.devices.offlineMeters = 2;
        h.devices.tamperedMeters = 1;
        h.ai = new AdminModels.AiMetrics();
        h.ai.status = "READY (SIMULATED)";
        h.ai.latencyMs = 18.4;
        h.ai.avgInferenceTimeMs = 18.4;
        h.ai.modelsLoaded = 1;
        h.ai.totalPredictions = 1280;
        AdminModels.AiModelInfo m = new AdminModels.AiModelInfo();
        m.name = "IsolationForest-v1 (UCI Baseline)";
        m.version = "1.0.0";
        m.status = "ACTIVE";
        h.ai.models = Collections.singletonList(m);
        return h;
    }
}
