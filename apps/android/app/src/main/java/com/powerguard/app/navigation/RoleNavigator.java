package com.powerguard.app.navigation;

import android.app.Activity;
import android.content.Intent;

import androidx.annotation.MenuRes;
import androidx.annotation.NavigationRes;
import androidx.annotation.NonNull;

import com.powerguard.app.R;
import com.powerguard.app.data.models.UserRole;
import com.powerguard.app.ui.MainActivity;
import com.powerguard.app.ui.auth.AuthActivity;
import com.powerguard.app.ui.auth.OnboardingActivity;

/**
 * Centralized screen & role-based navigation helper.
 */
public final class RoleNavigator {

    private RoleNavigator() {}

    @MenuRes
    public static int getMenuForRole(@NonNull UserRole role) {
        switch (role) {
            case UTILITY_OFFICER:
                return R.menu.menu_utility;
            case ADMIN:
                return R.menu.menu_admin;
            case CONSUMER:
            default:
                return R.menu.menu_consumer;
        }
    }

    @NavigationRes
    public static int getNavGraphForRole(@NonNull UserRole role) {
        switch (role) {
            case UTILITY_OFFICER:
                return R.navigation.nav_utility;
            case ADMIN:
                return R.navigation.nav_admin;
            case CONSUMER:
            default:
                return R.navigation.nav_main;
        }
    }

    public static String getPortalTitle(@NonNull UserRole role) {
        switch (role) {
            case UTILITY_OFFICER:
                return "Utility Operations";
            case ADMIN:
                return "Admin Console";
            case CONSUMER:
            default:
                return "PowerGuard Energy";
        }
    }

    public static void openMainCleared(@NonNull Activity activity) {
        Intent intent = new Intent(activity, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        activity.startActivity(intent);
        activity.finish();
    }

    public static void openAuthCleared(@NonNull Activity activity) {
        Intent intent = new Intent(activity, AuthActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        activity.startActivity(intent);
        activity.finish();
    }

    public static void openOnboardingCleared(@NonNull Activity activity) {
        Intent intent = new Intent(activity, OnboardingActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        activity.startActivity(intent);
        activity.finish();
    }
}
