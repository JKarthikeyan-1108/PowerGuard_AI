package com.powerguard.app.data.local;

import androidx.annotation.NonNull;
import androidx.room.Entity;
import androidx.room.PrimaryKey;

/**
 * Cached grid/theft alerts for offline visibility and stale-state resilience.
 */
@Entity(tableName = "alert_cache")
public class AlertCacheEntity {

    @PrimaryKey
    @NonNull
    public String alertId;

    public String title;
    public String description;
    public String severity;
    public String status;
    public String meterSerial;
    public String createdAt;
    public long cachedAtEpochMs;

    public AlertCacheEntity(@NonNull String alertId) {
        this.alertId = alertId;
    }
}
