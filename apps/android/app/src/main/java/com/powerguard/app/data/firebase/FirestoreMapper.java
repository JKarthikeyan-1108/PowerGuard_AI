package com.powerguard.app.data.firebase;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.google.firebase.Timestamp;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.firestore.DocumentSnapshot;
import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.powerguard.app.data.models.AdminModels;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.models.UtilityModels;

import java.text.SimpleDateFormat;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

/**
 * Maps Cloud Firestore documents across all PowerGuard collections to existing Android DTOs.
 */
public final class FirestoreMapper {

    private static final Gson GSON = new Gson();

    private FirestoreMapper() {}

    @NonNull
    public static String nowIso() {
        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
        fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
        return fmt.format(new Date());
    }

    @NonNull
    public static String formatE164Phone(@NonNull String rawPhone) {
        String trimmed = rawPhone.trim();
        if (trimmed.startsWith("+")) {
            return "+" + trimmed.substring(1).replaceAll("[^0-9]", "");
        }
        String digits = trimmed.replaceAll("[^0-9]", "");
        if (digits.length() == 10) {
            return "+91" + digits;
        }
        return digits.isEmpty() ? trimmed : "+" + digits;
    }

    @NonNull
    public static User mapUser(@NonNull String uid, @Nullable Map<String, Object> data, @Nullable FirebaseUser fbUser) {
        Map<String, Object> jsonMap = new HashMap<>();
        jsonMap.put("id", uid);
        String email = str(data, "email", fbUser != null ? fbUser.getEmail() : "");
        String firstName = str(data, "firstName", "");
        String lastName = str(data, "lastName", "");
        if (firstName.isEmpty() && fbUser != null && fbUser.getDisplayName() != null) {
            String[] parts = fbUser.getDisplayName().trim().split("\\s+", 2);
            firstName = parts[0];
            lastName = parts.length > 1 ? parts[1] : "";
        }
        if (firstName.isEmpty()) {
            firstName = "PowerGuard";
        }
        if (lastName.isEmpty()) {
            lastName = "User";
        }
        String phone = str(data, "phone", fbUser != null ? fbUser.getPhoneNumber() : "");
        String role = str(data, "role", "CONSUMER");
        String status = str(data, "status", "ACTIVE");
        String avatar = str(data, "avatar",
                (fbUser != null && fbUser.getPhotoUrl() != null) ? fbUser.getPhotoUrl().toString() : null);

        jsonMap.put("email", email);
        jsonMap.put("firstName", firstName);
        jsonMap.put("lastName", lastName);
        jsonMap.put("phone", phone);
        jsonMap.put("role", role);
        jsonMap.put("status", status);
        if (avatar != null) {
            jsonMap.put("avatar", avatar);
        }

        if (data != null) {
            Object cp = data.get("consumerProfile");
            if (cp instanceof Map) {
                jsonMap.put("consumerProfile", cp);
            } else if ("CONSUMER".equalsIgnoreCase(role) || data.containsKey("address") || data.containsKey("accountNumber")) {
                Map<String, Object> profileMap = new HashMap<>();
                profileMap.put("id", uid);
                profileMap.put("accountNumber", str(data, "accountNumber", "PG-" + uid.substring(0, Math.min(6, uid.length())).toUpperCase(Locale.ROOT)));
                profileMap.put("address", str(data, "address", ""));
                profileMap.put("city", str(data, "city", ""));
                profileMap.put("state", str(data, "state", ""));
                profileMap.put("zipCode", str(data, "zipCode", ""));
                profileMap.put("tariffRate", dbl(data, "tariffRate", 7.5));
                profileMap.put("connectionType", str(data, "connectionType", "RESIDENTIAL"));
                jsonMap.put("consumerProfile", profileMap);
            }
            Object uo = data.get("utilityOfficer");
            if (uo instanceof Map) {
                jsonMap.put("utilityOfficer", uo);
            } else if (role.toUpperCase(Locale.ROOT).contains("UTILITY")) {
                Map<String, Object> officerMap = new HashMap<>();
                officerMap.put("id", uid);
                officerMap.put("employeeId", str(data, "employeeId", "OFF-" + uid.substring(0, Math.min(5, uid.length())).toUpperCase(Locale.ROOT)));
                officerMap.put("department", str(data, "department", "Grid Operations"));
                officerMap.put("designation", str(data, "designation", "Field Utility Officer"));
                officerMap.put("jurisdiction", str(data, "jurisdiction", "Primary Feeder"));
                jsonMap.put("utilityOfficer", officerMap);
            }
        }

        return GSON.fromJson(GSON.toJsonTree(jsonMap), User.class);
    }

    @NonNull
    public static User attachMetersToConsumerUser(@NonNull User user, @NonNull List<User.MeterSummary> meters) {
        JsonObject tree = GSON.toJsonTree(user).getAsJsonObject();
        JsonObject cp = tree.has("consumerProfile") && tree.get("consumerProfile").isJsonObject()
                ? tree.getAsJsonObject("consumerProfile")
                : new JsonObject();
        cp.add("meters", GSON.toJsonTree(meters));
        tree.add("consumerProfile", cp);
        return GSON.fromJson(tree, User.class);
    }

    @NonNull
    public static User.MeterSummary mapMeterSummary(@NonNull DocumentSnapshot doc) {
        Map<String, Object> data = doc.getData();
        Map<String, Object> json = new HashMap<>();
        json.put("id", str(data, "id", doc.getId()));
        json.put("serialNumber", str(data, "serialNumber", doc.getId()));
        json.put("status", str(data, "status", "ACTIVE"));
        json.put("type", str(data, "tariffPlan", str(data, "type", "SINGLE_PHASE")));
        return GSON.fromJson(GSON.toJsonTree(json), User.MeterSummary.class);
    }

    @NonNull
    public static UtilityModels.MeterItem mapMeterItem(@NonNull DocumentSnapshot doc) {
        Map<String, Object> data = doc.getData();
        UtilityModels.MeterItem item = new UtilityModels.MeterItem();
        item.id = str(data, "id", doc.getId());
        item.serialNumber = str(data, "serialNumber", doc.getId());
        item.type = str(data, "tariffPlan", str(data, "type", "PZEM-004T"));
        item.status = str(data, "status", "ACTIVE");
        item.firmwareVersion = str(data, "firmwareVersion", "1.0.0");

        if (data != null && data.get("location") instanceof Map) {
            Map<?, ?> loc = (Map<?, ?>) data.get("location");
            item.latitude = toDouble(loc.get("lat"));
            item.longitude = toDouble(loc.get("lng"));
        } else {
            item.latitude = nullableDbl(data, "latitude");
            item.longitude = nullableDbl(data, "longitude");
        }

        String consumerName = str(data, "consumerName", "");
        String consumerId = str(data, "consumerId", "");
        if (!consumerName.isEmpty() || !consumerId.isEmpty()) {
            UtilityModels.ConsumerDirectoryItem dir = new UtilityModels.ConsumerDirectoryItem();
            dir.id = consumerId;
            dir.userId = consumerId;
            Object rawAddress = (data != null && data.get("location") instanceof Map)
                    ? ((Map<?, ?>) data.get("location")).get("address")
                    : null;
            dir.address = rawAddress != null ? String.valueOf(rawAddress) : "";
            Map<String, Object> userMap = new HashMap<>();
            userMap.put("id", consumerId);
            String[] parts = consumerName.split("\\s+", 2);
            userMap.put("firstName", parts.length > 0 && !parts[0].isEmpty() ? parts[0] : "Consumer");
            userMap.put("lastName", parts.length > 1 ? parts[1] : "");
            dir.user = GSON.fromJson(GSON.toJsonTree(userMap), User.class);
            item.consumer = dir;
        }
        return item;
    }

    @NonNull
    public static ConsumerModels.MeterReading mapReading(@NonNull DocumentSnapshot doc) {
        Map<String, Object> data = doc.getData();
        ConsumerModels.MeterReading reading = new ConsumerModels.MeterReading();
        reading.id = str(data, "id", doc.getId());
        reading.meterId = str(data, "meterId", "");
        reading.voltage = nullableDbl(data, "voltage");
        reading.current = nullableDbl(data, "current");
        reading.value = dbl(data, "power", dbl(data, "value", 0.0));
        reading.powerFactor = nullableDbl(data, "powerFactor");
        reading.frequency = nullableDbl(data, "frequency");
        reading.timestamp = timestampStr(data, "timestamp");
        String rawSource = str(data, "dataSource", str(data, "source", "ESP32_PZEM004T"));
        boolean simulated = bool(data, "isSimulated", rawSource.contains("SIMULATOR"));
        reading.source = simulated ? "ESTIMATED" : rawSource;
        String validation = str(data, "validationStatus", "VALID");
        reading.isAnomaly = bool(data, "isAnomaly", "ANOMALOUS".equalsIgnoreCase(validation) || "SUSPICIOUS".equalsIgnoreCase(validation));
        Double cumulativeKwh = nullableDbl(data, "cumulativeEnergyKwh");
        if (cumulativeKwh == null) {
            cumulativeKwh = nullableDbl(data, "cumulativeKwh");
        }
        reading.cumulativeEnergyKwh = cumulativeKwh;
        return reading;
    }

    @NonNull
    public static ConsumerModels.AlertItem mapAlert(@NonNull DocumentSnapshot doc) {
        Map<String, Object> data = doc.getData();
        ConsumerModels.AlertItem alert = new ConsumerModels.AlertItem();
        alert.id = str(data, "id", doc.getId());
        alert.type = str(data, "category", str(data, "type", "TAMPER_BYPASS"));
        alert.severity = str(data, "severity", "MODERATE");
        alert.status = str(data, "status", "OPEN");
        alert.title = str(data, "title", "Grid Anomaly Alert");
        alert.description = str(data, "description", "");
        alert.meterId = str(data, "meterId", "");
        alert.createdAt = timestampStr(data, "detectedAt", timestampStr(data, "createdAt"));

        Map<String, Object> meterMap = new HashMap<>();
        meterMap.put("id", alert.meterId);
        meterMap.put("serialNumber", str(data, "meterSerial", alert.meterId));
        meterMap.put("status", alert.status);
        alert.meter = GSON.fromJson(GSON.toJsonTree(meterMap), User.MeterSummary.class);
        return alert;
    }

    @NonNull
    public static ConsumerModels.BillItem mapBill(@NonNull DocumentSnapshot doc) {
        Map<String, Object> data = doc.getData();
        ConsumerModels.BillItem bill = new ConsumerModels.BillItem();
        bill.id = str(data, "id", doc.getId());
        bill.billingPeriod = str(data, "billingPeriod", "Current Cycle");
        bill.totalUsageKwh = dbl(data, "totalUsageKwh", 0.0);
        bill.peakUsageKwh = dbl(data, "peakUsageKwh", 0.0);
        bill.offPeakUsageKwh = dbl(data, "offPeakUsageKwh", 0.0);
        bill.baseCost = dbl(data, "baseCost", 0.0);
        bill.peakCost = dbl(data, "peakCost", 0.0);
        bill.offPeakCost = dbl(data, "offPeakCost", 0.0);

        Long parsedPaise = nullableLong(data, "totalPaise");
        double computedAmount = bill.baseCost + bill.peakCost + bill.offPeakCost;
        double fallbackAmount = parsedPaise != null ? (parsedPaise / 100.0) : computedAmount;
        bill.totalAmount = dbl(data, "totalAmount", fallbackAmount);
        bill.totalPaise = parsedPaise != null ? parsedPaise : Math.round(bill.totalAmount * 100.0);
        bill.currency = str(data, "currency", "INR");
        bill.dueDate = timestampStr(data, "dueDate", nowIso());
        bill.status = str(data, "status", "PENDING");
        return bill;
    }

    @NonNull
    public static ConsumerModels.TariffPlan mapTariffPlan(@NonNull DocumentSnapshot doc) {
        Map<String, Object> data = doc.getData();
        ConsumerModels.TariffPlan plan = new ConsumerModels.TariffPlan();
        plan.id = str(data, "id", doc.getId());
        plan.name = str(data, "name", "Domestic Smart Grid Tariff");
        plan.type = str(data, "type", "DOMESTIC_SLAB");
        plan.baseRate = dbl(data, "baseRate", 7.5);
        plan.peakRate = dbl(data, "peakRate", 9.0);
        plan.offPeakRate = dbl(data, "offPeakRate", 6.0);
        plan.peakStartHour = (int) dbl(data, "peakStartHour", 18);
        plan.peakEndHour = (int) dbl(data, "peakEndHour", 22);
        return plan;
    }

    @NonNull
    public static UtilityModels.TransformerItem mapTransformer(@NonNull DocumentSnapshot doc) {
        Map<String, Object> data = doc.getData();
        UtilityModels.TransformerItem item = new UtilityModels.TransformerItem();
        item.id = str(data, "id", doc.getId());
        item.name = str(data, "name", "Feeder Transformer");
        item.serialNumber = str(data, "serialNumber", doc.getId());
        item.capacity = dbl(data, "capacity", 500.0);
        item.currentLoad = dbl(data, "currentLoad", 210.0);
        item.loadPercent = dbl(data, "loadPercent", item.capacity > 0 ? (item.currentLoad / item.capacity) * 100.0 : 0.0);
        item.latitude = dbl(data, "latitude", 13.0827);
        item.longitude = dbl(data, "longitude", 80.2707);
        item.status = str(data, "status", "HEALTHY");
        return item;
    }

    @NonNull
    public static UtilityModels.IncidentItem mapIncident(@NonNull DocumentSnapshot doc) {
        Map<String, Object> data = doc.getData();
        UtilityModels.IncidentItem item = new UtilityModels.IncidentItem();
        item.id = str(data, "id", doc.getId());
        item.title = str(data, "title", "Field Inspection");
        item.description = str(data, "description", "");
        item.status = str(data, "status", "OPEN");
        item.priority = str(data, "priority", "MEDIUM");
        item.alertId = str(data, "alertId", null);
        item.createdAt = timestampStr(data, "createdAt");
        item.comments = Collections.emptyList();
        return item;
    }

    @NonNull
    public static AdminModels.AuditLogItem mapAuditLog(@NonNull DocumentSnapshot doc) {
        Map<String, Object> data = doc.getData();
        AdminModels.AuditLogItem item = new AdminModels.AuditLogItem();
        item.id = str(data, "id", doc.getId());
        item.userId = str(data, "userId", "");
        item.action = str(data, "action", "SYSTEM_EVENT");
        item.resource = str(data, "resource", "FIRESTORE");
        item.resourceId = str(data, "resourceId", "");
        item.ipAddress = str(data, "ipAddress", "firebase");
        item.timestamp = timestampStr(data, "timestamp");
        return item;
    }

    @NonNull
    public static AdminModels.SystemSettingItem mapSystemSetting(@NonNull DocumentSnapshot doc) {
        Map<String, Object> data = doc.getData();
        AdminModels.SystemSettingItem item = new AdminModels.SystemSettingItem();
        item.id = doc.getId();
        item.key = str(data, "key", doc.getId());
        item.value = data != null && data.get("value") != null ? String.valueOf(data.get("value")) : "";
        item.scope = str(data, "scope", "GLOBAL");
        return item;
    }

    public static String str(@Nullable Map<String, Object> data, @NonNull String key, @Nullable String fallback) {
        if (data == null || !data.containsKey(key) || data.get(key) == null) {
            return fallback;
        }
        String value = String.valueOf(data.get(key));
        return value.isEmpty() ? fallback : value;
    }

    public static double dbl(@Nullable Map<String, Object> data, @NonNull String key, double fallback) {
        Double parsed = nullableDbl(data, key);
        return parsed != null ? parsed : fallback;
    }

    @Nullable
    public static Double nullableDbl(@Nullable Map<String, Object> data, @NonNull String key) {
        if (data == null || !data.containsKey(key)) {
            return null;
        }
        return toDouble(data.get(key));
    }

    @Nullable
    public static Long nullableLong(@Nullable Map<String, Object> data, @NonNull String key) {
        if (data == null || !data.containsKey(key) || data.get(key) == null) {
            return null;
        }
        Object raw = data.get(key);
        if (raw instanceof Number) {
            return ((Number) raw).longValue();
        }
        if (raw instanceof String) {
            try {
                return Long.parseLong(((String) raw).trim());
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    @Nullable
    public static Double toDouble(@Nullable Object raw) {
        if (raw instanceof Number) {
            return ((Number) raw).doubleValue();
        }
        if (raw instanceof String) {
            try {
                return Double.parseDouble(((String) raw).trim());
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    public static boolean bool(@Nullable Map<String, Object> data, @NonNull String key, boolean fallback) {
        if (data == null || !data.containsKey(key) || data.get(key) == null) {
            return fallback;
        }
        Object v = data.get(key);
        if (v instanceof Boolean) {
            return (Boolean) v;
        }
        return Boolean.parseBoolean(String.valueOf(v));
    }

    @NonNull
    public static String timestampStr(@Nullable Map<String, Object> data, @NonNull String key) {
        return timestampStr(data, key, nowIso());
    }

    @NonNull
    public static String timestampStr(@Nullable Map<String, Object> data, @NonNull String key, @NonNull String fallback) {
        if (data == null || !data.containsKey(key) || data.get(key) == null) {
            return fallback;
        }
        Object raw = data.get(key);
        if (raw instanceof Timestamp) {
            SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
            fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
            return fmt.format(((Timestamp) raw).toDate());
        }
        String s = String.valueOf(raw).trim();
        return s.isEmpty() ? fallback : s;
    }
}
