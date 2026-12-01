package com.powerguard.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.content.Context;

import androidx.room.Room;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;

import com.powerguard.app.data.local.AlertCacheEntity;
import com.powerguard.app.data.local.MeterCacheEntity;
import com.powerguard.app.data.local.PowerGuardDatabase;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.util.Collections;
import java.util.List;

@RunWith(AndroidJUnit4.class)
public class PowerGuardDatabaseTest {

    private PowerGuardDatabase db;

    @Before
    public void createDb() {
        Context context = ApplicationProvider.getApplicationContext();
        db = Room.inMemoryDatabaseBuilder(context, PowerGuardDatabase.class)
                .allowMainThreadQueries()
                .build();
    }

    @After
    public void closeDb() {
        db.close();
    }

    @Test
    public void storesAndClearsMeterAndAlertCache() {
        MeterCacheEntity meter = new MeterCacheEntity("mtr-1");
        meter.serialNumber = "PG-ESP32-001";
        meter.voltage = 230.4;
        meter.current = 4.9;
        meter.powerWatts = 1128.0;
        meter.cachedAtEpochMs = System.currentTimeMillis();
        db.meterCacheDao().upsertAll(Collections.singletonList(meter));

        AlertCacheEntity alert = new AlertCacheEntity("alt-1");
        alert.title = "Shunt Bypass";
        alert.severity = "CRITICAL";
        alert.status = "NEW";
        alert.cachedAtEpochMs = System.currentTimeMillis();
        db.alertCacheDao().upsertAll(Collections.singletonList(alert));

        List<MeterCacheEntity> meters = db.meterCacheDao().getAllSync();
        List<AlertCacheEntity> alerts = db.alertCacheDao().getAllSync();
        assertEquals(1, meters.size());
        assertEquals(1, alerts.size());

        db.meterCacheDao().clearAll();
        db.alertCacheDao().clearAll();
        assertTrue(db.meterCacheDao().getAllSync().isEmpty());
        assertTrue(db.alertCacheDao().getAllSync().isEmpty());
    }
}
