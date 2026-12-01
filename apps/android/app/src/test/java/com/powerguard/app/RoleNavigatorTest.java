package com.powerguard.app;

import static org.junit.Assert.assertEquals;

import com.powerguard.app.data.models.UserRole;
import com.powerguard.app.navigation.RoleNavigator;

import org.junit.Test;

public class RoleNavigatorTest {

    @Test
    public void mapsEachRoleToDistinctMenuGraphAndTitle() {
        assertEquals(R.menu.menu_consumer, RoleNavigator.getMenuForRole(UserRole.CONSUMER));
        assertEquals(R.navigation.nav_main, RoleNavigator.getNavGraphForRole(UserRole.CONSUMER));
        assertEquals("PowerGuard Energy", RoleNavigator.getPortalTitle(UserRole.CONSUMER));

        assertEquals(R.menu.menu_utility, RoleNavigator.getMenuForRole(UserRole.UTILITY_OFFICER));
        assertEquals(R.navigation.nav_utility, RoleNavigator.getNavGraphForRole(UserRole.UTILITY_OFFICER));
        assertEquals("Utility Operations", RoleNavigator.getPortalTitle(UserRole.UTILITY_OFFICER));

        assertEquals(R.menu.menu_admin, RoleNavigator.getMenuForRole(UserRole.ADMIN));
        assertEquals(R.navigation.nav_admin, RoleNavigator.getNavGraphForRole(UserRole.ADMIN));
        assertEquals("Admin Console", RoleNavigator.getPortalTitle(UserRole.ADMIN));
    }
}
