package com.powerguard.app.data.models;

import com.google.gson.annotations.SerializedName;

import java.util.List;

/**
 * DTOs for Admin endpoints: /api/users, /api/devices, /api/audit-logs,
 * /api/system/settings, and /api/monitoring/*.
 */
public final class AdminModels {

    private AdminModels() {}

    public static class AuditLogItem {
        @SerializedName("id")
        public String id;

        @SerializedName("userId")
        public String userId;

        @SerializedName("action")
        public String action;

        @SerializedName("resource")
        public String resource;

        @SerializedName("resourceId")
        public String resourceId;

        @SerializedName("ipAddress")
        public String ipAddress;

        @SerializedName("timestamp")
        public String timestamp;

        @SerializedName("user")
        public User user;
    }

    public static class SystemSettingItem {
        @SerializedName("id")
        public String id;

        @SerializedName("key")
        public String key;

        @SerializedName("value")
        public String value;

        @SerializedName("scope")
        public String scope;
    }

    public static class DeviceActionResponse {
        @SerializedName("status")
        public String status;

        @SerializedName("message")
        public String message;
    }

    public static class DeviceLogEnvelope<T> {
        @SerializedName("status")
        public String status;

        @SerializedName("data")
        public T data;
    }

    public static class DeviceLogsData {
        @SerializedName("heartbeats")
        public List<HeartbeatEntry> heartbeats;

        @SerializedName("connections")
        public List<ConnectionEntry> connections;
    }

    public static class HeartbeatEntry {
        @SerializedName("status")
        public String status;

        @SerializedName("firmwareVersion")
        public String firmwareVersion;

        @SerializedName("timestamp")
        public String timestamp;
    }

    public static class ConnectionEntry {
        @SerializedName("event")
        public String event;

        @SerializedName("reason")
        public String reason;

        @SerializedName("timestamp")
        public String timestamp;
    }

    public static class UpdateMeterStatusRequest {
        @SerializedName("status")
        public final String status;

        public UpdateMeterStatusRequest(String status) {
            this.status = status;
        }
    }

    public static class HealthDashboard {
        @SerializedName("overall")
        public String overall;

        @SerializedName("score")
        public int score;

        @SerializedName("timestamp")
        public String timestamp;

        @SerializedName("services")
        public List<ServiceStatus> services;

        @SerializedName("system")
        public SystemMetrics system;

        @SerializedName("api")
        public ApiMetrics api;

        @SerializedName("devices")
        public DeviceMetrics devices;

        @SerializedName("ai")
        public AiMetrics ai;

        @SerializedName("mqtt")
        public MqttMetrics mqtt;

        @SerializedName("socket")
        public SocketMetrics socket;
    }

    public static class ServiceStatus {
        @SerializedName("name")
        public String name;

        @SerializedName("status")
        public String status;

        @SerializedName("latencyMs")
        public double latencyMs;

        @SerializedName("uptime")
        public String uptime;
    }

    public static class SystemMetrics {
        @SerializedName("cpu")
        public CpuMetrics cpu;

        @SerializedName("memory")
        public MemoryMetrics memory;
    }

    public static class CpuMetrics {
        @SerializedName("usagePercent")
        public double usagePercent;

        @SerializedName("cores")
        public int cores;
    }

    public static class MemoryMetrics {
        @SerializedName("usagePercent")
        public double usagePercent;
    }

    public static class ApiMetrics {
        @SerializedName("totalRequests")
        public int totalRequests;

        @SerializedName("requestsPerMinute")
        public double requestsPerMinute;

        @SerializedName("avgResponseTimeMs")
        public double avgResponseTimeMs;

        @SerializedName("errorRate")
        public double errorRate;
    }

    public static class DeviceMetrics {
        @SerializedName("totalMeters")
        public int totalMeters;

        @SerializedName("activeMeters")
        public int activeMeters;

        @SerializedName("offlineMeters")
        public int offlineMeters;

        @SerializedName("faultyMeters")
        public int faultyMeters;

        @SerializedName("tamperedMeters")
        public int tamperedMeters;
    }

    public static class AiMetrics {
        @SerializedName("status")
        public String status;

        @SerializedName("latencyMs")
        public double latencyMs;

        @SerializedName("modelsLoaded")
        public int modelsLoaded;

        @SerializedName("totalPredictions")
        public int totalPredictions;

        @SerializedName("avgInferenceTimeMs")
        public double avgInferenceTimeMs;

        @SerializedName("models")
        public List<AiModelInfo> models;
    }

    public static class AiModelInfo {
        @SerializedName("name")
        public String name;

        @SerializedName("version")
        public String version;

        @SerializedName("status")
        public String status;

        @SerializedName("accuracy")
        public Double accuracy;
    }

    public static class MqttMetrics {
        @SerializedName("connected")
        public boolean connected;

        @SerializedName("messagesReceived")
        public int messagesReceived;
    }

    public static class SocketMetrics {
        @SerializedName("connected")
        public boolean connected;

        @SerializedName("totalConnections")
        public int totalConnections;
    }
}
