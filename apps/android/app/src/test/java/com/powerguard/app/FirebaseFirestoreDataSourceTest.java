package com.powerguard.app;

import static org.junit.Assert.assertEquals;

import com.powerguard.app.data.firebase.FirebaseFirestoreDataSource;
import com.powerguard.app.data.models.ConsumerModels;

import org.junit.Test;

import java.util.Arrays;
import java.util.Calendar;
import java.util.List;
import java.util.TimeZone;

public class FirebaseFirestoreDataSourceTest {

    @Test
    public void computeBiMonthlyCycleWindowContinuesAcrossMonthTwoWithoutResettingToDayOne() {
        // Month 1 of Jan-Feb (non-leap 2026: 31 + 28 = 59 days)
        Calendar jan15 = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        jan15.set(2026, Calendar.JANUARY, 15, 12, 0, 0);
        ConsumerModels.CycleWindow w1 = FirebaseFirestoreDataSource.computeBiMonthlyCycleWindow(jan15);
        assertEquals(59, w1.totalDays);
        assertEquals(15, w1.elapsedDays);
        assertEquals(44, w1.remainingDays);

        // Month 2 day 1 (Feb 1, 2026 -> elapsed must be 32, NOT 1)
        Calendar feb1 = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        feb1.set(2026, Calendar.FEBRUARY, 1, 12, 0, 0);
        ConsumerModels.CycleWindow w2 = FirebaseFirestoreDataSource.computeBiMonthlyCycleWindow(feb1);
        assertEquals(59, w2.totalDays);
        assertEquals(32, w2.elapsedDays);
        assertEquals(27, w2.remainingDays);

        // Leap year Feb 29, 2024 (31 + 29 = 60 days)
        Calendar feb29 = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        feb29.set(2024, Calendar.FEBRUARY, 29, 12, 0, 0);
        ConsumerModels.CycleWindow wLeap = FirebaseFirestoreDataSource.computeBiMonthlyCycleWindow(feb29);
        assertEquals(60, wLeap.totalDays);
        assertEquals(60, wLeap.elapsedDays);
        assertEquals(0, wLeap.remainingDays);

        // Jul-Aug (31 + 31 = 62 days), Aug 1 -> elapsed 32
        Calendar aug1 = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        aug1.set(2026, Calendar.AUGUST, 1, 0, 0, 0);
        ConsumerModels.CycleWindow wAug = FirebaseFirestoreDataSource.computeBiMonthlyCycleWindow(aug1);
        assertEquals(62, wAug.totalDays);
        assertEquals(32, wAug.elapsedDays);
        assertEquals(30, wAug.remainingDays);
    }

    @Test
    public void aggregateDailyConsumptionIntegratesPowerAndSortsChronologically() {
        ConsumerModels.MeterReading r3 = new ConsumerModels.MeterReading();
        r3.meterId = "m1";
        r3.timestamp = "2026-12-02T02:00:00Z";
        r3.value = 1000.0; // 2h from 12-01T22:00 (avg 1500W * 2h = 3.0 kWh? wait: let's check)

        ConsumerModels.MeterReading r2 = new ConsumerModels.MeterReading();
        r2.meterId = "m1";
        r2.timestamp = "2026-12-01T12:00:00Z";
        r2.value = 2000.0; // 2h from 10:00 (avg 1500W * 2h = 3.0 kWh)

        ConsumerModels.MeterReading r1 = new ConsumerModels.MeterReading();
        r1.meterId = "m1";
        r1.timestamp = "2026-12-01T10:00:00Z";
        r1.value = 1000.0;

        // Pass in reverse chronological order
        List<ConsumerModels.ConsumptionPoint> points =
                FirebaseFirestoreDataSource.aggregateDailyConsumptionChronological(Arrays.asList(r3, r2, r1));

        assertEquals(2, points.size());
        assertEquals("12-01", points.get(0).day);
        assertEquals(3.0, points.get(0).usage, 0.001);
        assertEquals("12-02", points.get(1).day);
        // 12-01T12:00 (2000W) -> 12-02T02:00 (1000W) = 14h * avg 1500W = 21.0 kWh
        assertEquals(21.0, points.get(1).usage, 0.001);
    }

    @Test
    public void aggregateDailyConsumptionPrefersCumulativeKwhDeltasAcrossMultipleMeters() {
        ConsumerModels.MeterReading m1a = new ConsumerModels.MeterReading();
        m1a.meterId = "m1";
        m1a.timestamp = "2026-12-01T08:00:00Z";
        m1a.cumulativeEnergyKwh = 100.0;

        ConsumerModels.MeterReading m1b = new ConsumerModels.MeterReading();
        m1b.meterId = "m1";
        m1b.timestamp = "2026-12-01T18:00:00Z";
        m1b.cumulativeEnergyKwh = 104.5;

        ConsumerModels.MeterReading m2a = new ConsumerModels.MeterReading();
        m2a.meterId = "m2";
        m2a.timestamp = "2026-12-02T08:00:00Z";
        m2a.cumulativeEnergyKwh = 50.0;

        ConsumerModels.MeterReading m2b = new ConsumerModels.MeterReading();
        m2b.meterId = "m2";
        m2b.timestamp = "2026-12-03T08:00:00Z";
        m2b.cumulativeEnergyKwh = 56.25;

        List<ConsumerModels.ConsumptionPoint> points =
                FirebaseFirestoreDataSource.aggregateDailyConsumptionChronological(Arrays.asList(m2b, m1b, m2a, m1a));

        assertEquals(3, points.size());
        assertEquals("12-01", points.get(0).day);
        assertEquals(4.5, points.get(0).usage, 0.001);
        assertEquals("12-02", points.get(1).day);
        assertEquals(0.0, points.get(1).usage, 0.001);
        assertEquals("12-03", points.get(2).day);
        assertEquals(6.25, points.get(2).usage, 0.001);
    }
}
