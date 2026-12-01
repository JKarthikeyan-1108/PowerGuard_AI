package com.powerguard.app.data.local;

import androidx.annotation.NonNull;
import androidx.room.Entity;
import androidx.room.PrimaryKey;

/**
 * Cached latest telemetry snapshot per meter for offline and stale-state support.
 */
@Entity(tableName = "meter_cache")
public class MeterCacheEntity {

    @PrimaryKey
    @NonNull
    public String meterId;

    public String serialNumber;
    public String status;
    public double voltage;
    public double current;
    public double powerWatts;
    public double frequency;
    public double powerFactor;
    public boolean isSimulated;
    public long cachedAtEpochMs;

    public MeterCacheEntity(@NonNull String meterId) {
        this.meterId = meterId;
    }
}
