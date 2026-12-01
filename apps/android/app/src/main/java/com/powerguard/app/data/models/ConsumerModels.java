package com.powerguard.app.data.models;

import com.google.gson.annotations.SerializedName;

import java.util.List;

/**
 * Consumer domain DTOs matching Express /api/analytics, /api/meters, /api/alerts,
 * /api/billing, /api/notifications, and /api/copilot endpoints.
 */
public final class ConsumerModels {

    private ConsumerModels() {}

    public static class DashboardOverview {
        @SerializedName("totalMeters")
        public int totalMeters;

        @SerializedName("totalConsumers")
        public int totalConsumers;

        @SerializedName("activeAlerts")
        public int activeAlerts;

        @SerializedName("highRiskTheftsLast30Days")
        public int highRiskTheftsLast30Days;

        @SerializedName("totalConsumptionLast30Days")
        public double totalConsumptionLast30Days;

        @SerializedName("predictedBill")
        public double predictedBill;

        @SerializedName("avgDailyUsage")
        public double avgDailyUsage;
    }

    public static class RealtimePowerPoint {
        @SerializedName("time")
        public String time;

        @SerializedName("power")
        public double power;

        @SerializedName("voltage")
        public double voltage;

        @SerializedName("current")
        public double current;
    }

    public static class ConsumptionPoint {
        @SerializedName("day")
        public String day;

        @SerializedName("usage")
        public double usage;
    }

    public static class BillChartPoint {
        @SerializedName("month")
        public String month;

        @SerializedName("previous")
        public double previous;

        @SerializedName("predicted")
        public Double predicted;
    }

    public static class MeterReading {
        @SerializedName("id")
        public String id;

        @SerializedName("meterId")
        public String meterId;

        @SerializedName("value")
        public double value;

        @SerializedName("voltage")
        public Double voltage;

        @SerializedName("current")
        public Double current;

        @SerializedName("powerFactor")
        public Double powerFactor;

        @SerializedName("frequency")
        public Double frequency;

        @SerializedName("timestamp")
        public String timestamp;

        @SerializedName("source")
        public String source;

        @SerializedName("isAnomaly")
        public boolean isAnomaly;
    }

    public static class AlertItem {
        @SerializedName("id")
        public String id;

        @SerializedName("type")
        public String type;

        @SerializedName("severity")
        public String severity;

        @SerializedName("status")
        public String status;

        @SerializedName("title")
        public String title;

        @SerializedName("description")
        public String description;

        @SerializedName("meterId")
        public String meterId;

        @SerializedName("createdAt")
        public String createdAt;

        @SerializedName("meter")
        public User.MeterSummary meter;
    }

    public static class BillItem {
        @SerializedName("id")
        public String id;

        @SerializedName("billingPeriod")
        public String billingPeriod;

        @SerializedName("totalUsageKwh")
        public double totalUsageKwh;

        @SerializedName("peakUsageKwh")
        public double peakUsageKwh;

        @SerializedName("offPeakUsageKwh")
        public double offPeakUsageKwh;

        @SerializedName("baseCost")
        public double baseCost;

        @SerializedName("peakCost")
        public double peakCost;

        @SerializedName("offPeakCost")
        public double offPeakCost;

        @SerializedName("totalAmount")
        public double totalAmount;

        @SerializedName("dueDate")
        public String dueDate;

        @SerializedName("status")
        public String status;
    }

    public static class TariffPlan {
        @SerializedName("id")
        public String id;

        @SerializedName("name")
        public String name;

        @SerializedName("type")
        public String type;

        @SerializedName("baseRate")
        public double baseRate;

        @SerializedName("peakRate")
        public double peakRate;

        @SerializedName("offPeakRate")
        public double offPeakRate;

        @SerializedName("peakStartHour")
        public int peakStartHour;

        @SerializedName("peakEndHour")
        public int peakEndHour;
    }

    public static class RecommendationItem {
        @SerializedName("id")
        public String id;

        @SerializedName("type")
        public String type;

        @SerializedName("title")
        public String title;

        @SerializedName("content")
        public String content;

        @SerializedName("estimatedSavings")
        public Double estimatedSavings;

        @SerializedName("priority")
        public int priority;

        @SerializedName("applied")
        public boolean applied;
    }

    public static class RecommendationsPayload {
        @SerializedName("efficiencyScore")
        public Integer efficiencyScore;

        @SerializedName("isSimulated")
        public boolean isSimulated;

        @SerializedName("recommendations")
        public List<RecommendationItem> recommendations;
    }

    public static class NotificationPreference {
        @SerializedName("emailEnabled")
        public boolean emailEnabled;

        @SerializedName("pushEnabled")
        public boolean pushEnabled;

        @SerializedName("inAppEnabled")
        public boolean inAppEnabled;
    }

    public static class ChangePasswordRequest {
        @SerializedName("currentPassword")
        public final String currentPassword;

        @SerializedName("newPassword")
        public final String newPassword;

        public ChangePasswordRequest(String currentPassword, String newPassword) {
            this.currentPassword = currentPassword;
            this.newPassword = newPassword;
        }
    }

    public static class CopilotChatRequest {
        @SerializedName("message")
        public final String message;

        public CopilotChatRequest(String message) {
            this.message = message;
        }
    }

    public static class CopilotChatResponse {
        @SerializedName("reply")
        public String reply;

        @SerializedName("response")
        public String response;

        public String getDisplayReply() {
            if (reply != null && !reply.isEmpty()) return reply;
            return response != null ? response : "";
        }
    }
}
