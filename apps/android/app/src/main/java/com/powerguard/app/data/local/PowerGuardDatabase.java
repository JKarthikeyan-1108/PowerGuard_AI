package com.powerguard.app.data.local;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.room.Database;
import androidx.room.Room;
import androidx.room.RoomDatabase;

/**
 * Local Room database for offline telemetry readings and alert caching.
 */
@Database(entities = {MeterCacheEntity.class, AlertCacheEntity.class}, version = 2, exportSchema = true)
public abstract class PowerGuardDatabase extends RoomDatabase {

    private static volatile PowerGuardDatabase instance;

    public abstract MeterCacheDao meterCacheDao();

    public abstract AlertCacheDao alertCacheDao();

    public static PowerGuardDatabase getInstance(@NonNull Context context) {
        if (instance == null) {
            synchronized (PowerGuardDatabase.class) {
                if (instance == null) {
                    instance = Room.databaseBuilder(
                                    context.getApplicationContext(),
                                    PowerGuardDatabase.class,
                                    "powerguard_local.db"
                            )
                            .fallbackToDestructiveMigration(true)
                            .build();
                }
            }
        }
        return instance;
    }
}
