package com.powerguard.app.ui.auth;

import android.annotation.SuppressLint;
import android.graphics.drawable.Animatable;
import android.graphics.drawable.Drawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.splashscreen.SplashScreen;
import androidx.lifecycle.ViewModelProvider;

import com.powerguard.app.PowerGuardApp;
import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.databinding.ActivitySplashBinding;
import com.powerguard.app.navigation.RoleNavigator;
import com.powerguard.app.utils.MotionUtils;
import com.powerguard.app.utils.WindowInsetsUtils;
import com.powerguard.app.viewmodel.AuthViewModel;

/**
 * Branded Splash screen that checks onboarding state and Keystore-persisted session.
 */
@SuppressLint("CustomSplashScreen") // Uses AndroidX installSplashScreen() plus post-launch Keystore session routing
public class SplashActivity extends AppCompatActivity {

    private ActivitySplashBinding binding;
    private boolean routed = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);

        binding = ActivitySplashBinding.inflate(getLayoutInflater());
        setContentView(binding.getRoot());
        WindowInsetsUtils.applySystemBarPadding(binding.getRoot());

        if (!MotionUtils.isReducedMotionEnabled(this)) {
            Drawable d = binding.splashBoltIcon.getDrawable();
            if (d instanceof Animatable) {
                ((Animatable) d).start();
            }
        }

        SecureSessionManager session = PowerGuardApp.getInstance().getSessionManager();
        AuthViewModel authViewModel = new ViewModelProvider(this).get(AuthViewModel.class);

        if (!session.isOnboardingCompleted()) {
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                if (!routed && !isFinishing()) {
                    routed = true;
                    RoleNavigator.openOnboardingCleared(this);
                }
            }, 900);
            return;
        }

        if (!session.isLoggedIn()) {
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                if (!routed && !isFinishing()) {
                    routed = true;
                    RoleNavigator.openAuthCleared(this);
                }
            }, 800);
            return;
        }

        // Validate persisted session with backend; allow offline cached entry if unreachable
        authViewModel.getAuthState().observe(this, resource -> {
            if (routed || resource == null || resource.status == Resource.Status.LOADING) {
                return;
            }
            routed = true;
            if (resource.status == Resource.Status.SUCCESS || session.isLoggedIn()) {
                RoleNavigator.openMainCleared(this);
            } else {
                RoleNavigator.openAuthCleared(this);
            }
        });
        authViewModel.refreshSessionProfile();
    }
}
