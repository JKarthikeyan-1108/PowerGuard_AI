package com.powerguard.app;

import static org.junit.Assert.assertEquals;

import com.powerguard.app.data.models.UserRole;

import org.junit.Test;

public class UserRoleTest {

    @Test
    public void mapsBackendAndFirestoreRoleNamesCorrectly() {
        assertEquals(UserRole.CONSUMER, UserRole.fromString("CONSUMER"));
        assertEquals(UserRole.UTILITY_OFFICER, UserRole.fromString("UTILITY_OFFICER"));
        assertEquals(UserRole.UTILITY_OFFICER, UserRole.fromString("UTILITY_OPERATOR"));
        assertEquals(UserRole.UTILITY_OFFICER, UserRole.fromString("UTILITY"));
        assertEquals(UserRole.ADMIN, UserRole.fromString("ADMIN"));
        assertEquals(UserRole.ADMIN, UserRole.fromString("SUPER_ADMIN"));
        assertEquals(UserRole.CONSUMER, UserRole.fromString(null));
    }
}
