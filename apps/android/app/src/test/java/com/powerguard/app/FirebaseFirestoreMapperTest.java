package com.powerguard.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;

import com.google.firebase.firestore.DocumentSnapshot;
import com.powerguard.app.data.firebase.FirestoreMapper;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.models.UserRole;
import com.powerguard.app.data.models.UtilityModels;
import com.powerguard.app.ui.consumer.RecommendationAdapter;

import org.junit.Test;
import org.mockito.Mockito;

import java.util.HashMap;
import java.util.Map;

public class FirebaseFirestoreMapperTest {

    @Test
    public void formatE164PhoneNormalizesLocalAndInternationalNumbers() {
        assertEquals("+919876543210", FirestoreMapper.formatE164Phone("9876543210"));
        assertEquals("+14155550199", FirestoreMapper.formatE164Phone("+1 (415) 555-0199"));
        assertEquals("+919876543210", FirestoreMapper.formatE164Phone("+91 98765-43210"));
    }

    @Test
    public void mapUserResolvesConsumerAndUtilityOfficerProfiles() {
        Map<String, Object> consumerDoc = new HashMap<>();
        consumerDoc.put("email", "alice@powerguard.io");
        consumerDoc.put("firstName", "Alice");
        consumerDoc.put("lastName", "Anderson");
        consumerDoc.put("role", "CONSUMER");
        consumerDoc.put("address", "12 Anna Nagar");
        consumerDoc.put("tariffRate", 8.25);

        User consumer = FirestoreMapper.mapUser("uid_consumer_1", consumerDoc, null);
        assertEquals("uid_consumer_1", consumer.getId());
        assertEquals(UserRole.CONSUMER, consumer.getUserRole());
        assertNotNull(consumer.getConsumerProfile());
        assertEquals(8.25, consumer.getConsumerProfile().getTariffRate(), 0.001);

        Map<String, Object> officerDoc = new HashMap<>();
        officerDoc.put("email", "officer@powerguard.io");
        officerDoc.put("firstName", "Rajesh");
        officerDoc.put("lastName", "Kumar");
        officerDoc.put("role", "UTILITY_OPERATOR");
        officerDoc.put("employeeId", "EMP-42");

        User officer = FirestoreMapper.mapUser("uid_officer_1", officerDoc, null);
        assertEquals(UserRole.UTILITY_OFFICER, officer.getUserRole());
        assertNotNull(officer.getUtilityOfficer());
        assertEquals("EMP-42", officer.getUtilityOfficer().getEmployeeId());
    }

    @Test
    public void mapMeterItemOmitsLiteralNullAddressWhenAbsent() {
        DocumentSnapshot doc = Mockito.mock(DocumentSnapshot.class);
        Map<String, Object> loc = new HashMap<>();
        loc.put("lat", 13.0827);
        loc.put("lng", 80.2707);
        Map<String, Object> data = new HashMap<>();
        data.put("id", "m-1");
        data.put("consumerId", "c-1");
        data.put("consumerName", "Aarav Sharma");
        data.put("location", loc);
        Mockito.when(doc.getId()).thenReturn("m-1");
        Mockito.when(doc.getData()).thenReturn(data);

        UtilityModels.MeterItem item = FirestoreMapper.mapMeterItem(doc);
        assertNotNull(item.consumer);
        assertEquals("", item.consumer.address);
    }

    @Test
    public void mapBillHonorsTotalPaiseCurrencyAndAvoidsFabricatedCosts() {
        DocumentSnapshot doc = Mockito.mock(DocumentSnapshot.class);
        Map<String, Object> data = new HashMap<>();
        data.put("id", "bill-1");
        data.put("totalUsageKwh", 540.0);
        data.put("totalPaise", 237600L);
        data.put("currency", "INR");
        Mockito.when(doc.getId()).thenReturn("bill-1");
        Mockito.when(doc.getData()).thenReturn(data);

        ConsumerModels.BillItem bill = FirestoreMapper.mapBill(doc);
        assertEquals(Long.valueOf(237600L), bill.totalPaise);
        assertEquals(2376.0, bill.totalAmount, 0.001);
        assertEquals("INR", bill.currency);
        assertEquals(0.0, bill.baseCost, 0.001);
        assertEquals(0.0, bill.peakCost, 0.001);
        assertEquals(0.0, bill.offPeakCost, 0.001);
    }

    @Test
    public void mapReadingMapsCumulativeKwhAndRecommendationFormatsInr() {
        DocumentSnapshot doc = Mockito.mock(DocumentSnapshot.class);
        Map<String, Object> data = new HashMap<>();
        data.put("id", "r-1");
        data.put("meterId", "m-1");
        data.put("power", 1200.0);
        data.put("cumulativeKwh", 345.678);
        Mockito.when(doc.getId()).thenReturn("r-1");
        Mockito.when(doc.getData()).thenReturn(data);

        ConsumerModels.MeterReading reading = FirestoreMapper.mapReading(doc);
        assertNotNull(reading.cumulativeEnergyKwh);
        assertEquals(345.678, reading.cumulativeEnergyKwh, 0.0001);
        assertEquals("₹180.00", RecommendationAdapter.formatSavingsValue(180.0));
    }
}
