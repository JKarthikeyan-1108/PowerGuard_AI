package com.powerguard.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;

import com.powerguard.app.data.firebase.FirestoreMapper;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.models.UserRole;

import org.junit.Test;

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
}
