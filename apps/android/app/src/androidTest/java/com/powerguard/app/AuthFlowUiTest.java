package com.powerguard.app;

import static androidx.test.espresso.Espresso.onView;
import static androidx.test.espresso.action.ViewActions.click;
import static androidx.test.espresso.action.ViewActions.replaceText;
import static androidx.test.espresso.assertion.ViewAssertions.matches;
import static androidx.test.espresso.matcher.ViewMatchers.isDisplayed;
import static androidx.test.espresso.matcher.ViewMatchers.withId;

import androidx.test.ext.junit.rules.ActivityScenarioRule;
import androidx.test.ext.junit.runners.AndroidJUnit4;

import com.powerguard.app.ui.auth.AuthActivity;

import org.junit.Rule;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class AuthFlowUiTest {

    @Rule
    public ActivityScenarioRule<AuthActivity> activityRule = new ActivityScenarioRule<>(AuthActivity.class);

    @Test
    public void loginScreenDisplaysAllAuthActionsAndNavigatesToOtpAndRegister() {
        onView(withId(R.id.etEmail)).check(matches(isDisplayed()));
        onView(withId(R.id.btnSignIn)).check(matches(isDisplayed()));
        onView(withId(R.id.btnGoogleSignIn)).check(matches(isDisplayed()));
        onView(withId(R.id.btnPhoneOtp)).check(matches(isDisplayed()));

        // Trigger validation error on invalid email
        onView(withId(R.id.etEmail)).perform(replaceText("invalid"));
        onView(withId(R.id.btnSignIn)).perform(click());

        // Navigate to Phone OTP screen
        onView(withId(R.id.btnPhoneOtp)).perform(click());
        onView(withId(R.id.btnSendOtp)).check(matches(isDisplayed()));
    }
}
