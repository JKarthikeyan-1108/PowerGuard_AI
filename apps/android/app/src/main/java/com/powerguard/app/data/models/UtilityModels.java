package com.powerguard.app.data.models;

import com.google.gson.annotations.SerializedName;

import java.util.List;

/**
 * DTOs for Utility Officer endpoints: /api/consumers, /api/meters, /api/transformers,
 * /api/incidents, /api/analytics/theft-heatmap, /api/analytics/utility/charts, /api/alerts/:id/status.
 */
public final class UtilityModels {

    private UtilityModels() {}

    public static class ConsumerDirectoryItem {
        @SerializedName("id")
        public String id;

        @SerializedName("userId")
        public String userId;

        @SerializedName("accountNumber")
        public String accountNumber;

        @SerializedName("address")
        public String address;

        @SerializedName("city")
        public String city;

        @SerializedName("state")
        public String state;

        @SerializedName("tariffRate")
        public double tariffRate;

        @SerializedName("connectionType")
        public String connectionType;

        @SerializedName("user")
        public User user;

        @SerializedName("meters")
        public List<User.MeterSummary> meters;

        @SerializedName("area")
        public AreaSummary area;
    }

    public static class AreaSummary {
        @SerializedName("id")
        public String id;

        @SerializedName("name")
        public String name;

        @SerializedName("riskLevel")
        public String riskLevel;
    }

    public static class MeterItem {
        @SerializedName("id")
        public String id;

        @SerializedName("serialNumber")
        public String serialNumber;

        @SerializedName("type")
        public String type;

        @SerializedName("status")
        public String status;

        @SerializedName("latitude")
        public Double latitude;

        @SerializedName("longitude")
        public Double longitude;

        @SerializedName("firmwareVersion")
        public String firmwareVersion;

        @SerializedName("consumer")
        public ConsumerDirectoryItem consumer;

        @SerializedName("transformer")
        public TransformerSummary transformer;
    }

    public static class TransformerSummary {
        @SerializedName("id")
        public String id;

        @SerializedName("name")
        public String name;

        @SerializedName("serialNumber")
        public String serialNumber;
    }

    public static class TransformerItem {
        @SerializedName("id")
        public String id;

        @SerializedName("name")
        public String name;

        @SerializedName("serialNumber")
        public String serialNumber;

        @SerializedName("capacity")
        public double capacity;

        @SerializedName("currentLoad")
        public double currentLoad;

        @SerializedName("loadPercent")
        public double loadPercent;

        @SerializedName("latitude")
        public double latitude;

        @SerializedName("longitude")
        public double longitude;

        @SerializedName("status")
        public String status;

        @SerializedName("area")
        public AreaSummary area;
    }

    public static class TheftHeatmapPoint {
        @SerializedName("id")
        public String id;

        @SerializedName("lat")
        public Double lat;

        @SerializedName("lng")
        public Double lng;

        @SerializedName("riskLevel")
        public String riskLevel;

        @SerializedName("probability")
        public Double probability;
    }

    public static class UtilityChartsPayload {
        @SerializedName("theftTrendData")
        public List<TheftTrendPoint> theftTrendData;

        @SerializedName("areaDemandData")
        public List<AreaDemandPoint> areaDemandData;

        @SerializedName("riskDistribution")
        public List<RiskSlice> riskDistribution;

        @SerializedName("loadData")
        public List<LoadPoint> loadData;
    }

    public static class TheftTrendPoint {
        @SerializedName("month")
        public String month;

        @SerializedName("detected")
        public int detected;

        @SerializedName("resolved")
        public int resolved;
    }

    public static class AreaDemandPoint {
        @SerializedName("area")
        public String area;

        @SerializedName("demand")
        public double demand;
    }

    public static class RiskSlice {
        @SerializedName("name")
        public String name;

        @SerializedName("value")
        public double value;
    }

    public static class LoadPoint {
        @SerializedName("hour")
        public String hour;

        @SerializedName("load")
        public double load;

        @SerializedName("capacity")
        public double capacity;
    }

    public static class UpdateAlertStatusRequest {
        @SerializedName("status")
        public final String status;

        public UpdateAlertStatusRequest(String status) {
            this.status = status;
        }
    }

    public static class IncidentEnvelope<T> {
        @SerializedName("status")
        public String status;

        @SerializedName("data")
        public T data;
    }

    public static class IncidentPage {
        @SerializedName("data")
        public List<IncidentItem> data;

        @SerializedName("total")
        public int total;
    }

    public static class IncidentItem {
        @SerializedName("id")
        public String id;

        @SerializedName("title")
        public String title;

        @SerializedName("description")
        public String description;

        @SerializedName("status")
        public String status;

        @SerializedName("priority")
        public String priority;

        @SerializedName("alertId")
        public String alertId;

        @SerializedName("createdAt")
        public String createdAt;

        @SerializedName("assignee")
        public User assignee;

        @SerializedName("creator")
        public User creator;

        @SerializedName("comments")
        public List<IncidentComment> comments;
    }

    public static class IncidentComment {
        @SerializedName("id")
        public String id;

        @SerializedName("content")
        public String content;

        @SerializedName("createdAt")
        public String createdAt;

        @SerializedName("user")
        public User user;
    }

    public static class CreateIncidentRequest {
        @SerializedName("title")
        public final String title;

        @SerializedName("description")
        public final String description;

        @SerializedName("priority")
        public final String priority;

        @SerializedName("alertId")
        public final String alertId;

        public CreateIncidentRequest(String title, String description, String priority, String alertId) {
            this.title = title;
            this.description = description;
            this.priority = priority;
            this.alertId = alertId;
        }
    }

    public static class UpdateIncidentRequest {
        @SerializedName("status")
        public final String status;

        public UpdateIncidentRequest(String status) {
            this.status = status;
        }
    }

    public static class AddCommentRequest {
        @SerializedName("content")
        public final String content;

        public AddCommentRequest(String content) {
            this.content = content;
        }
    }
}
