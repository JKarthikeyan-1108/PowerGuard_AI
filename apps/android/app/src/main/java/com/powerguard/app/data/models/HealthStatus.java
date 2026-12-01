package com.powerguard.app.data.models;

import com.google.gson.annotations.SerializedName;

/**
 * Response model for GET /api/health.
 */
public class HealthStatus {

    @SerializedName("status")
    private String status;

    @SerializedName("timestamp")
    private String timestamp;

    @SerializedName("service")
    private String service;

    public String getStatus() {
        return status;
    }

    public String getTimestamp() {
        return timestamp;
    }

    public String getService() {
        return service;
    }
}
