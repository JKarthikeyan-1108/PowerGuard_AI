package com.powerguard.app.ui.auth;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.AnimatorSet;
import android.animation.ObjectAnimator;
import android.annotation.SuppressLint;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.view.animation.OvershootInterpolator;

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
    private AnimatorSet logoAnimator;
    private boolean routed = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);

        binding = ActivitySplashBinding.inflate(getLayoutInflater());
        setContentView(binding.getRoot());
        WindowInsetsUtils.applySystemBarPadding(binding.getRoot());

        if (!MotionUtils.isReducedMotionEnabled(this)) {
            startLogoPulseSequence();
        } else {
            binding.splashLottie.cancelAnimation();
            binding.splashLottie.setProgress(0.35f);
        }

        SecureSessionManager session = PowerGuardApp.getInstance().getSessionManager();
        AuthViewModel authViewModel = new ViewModelProvider(this).get(AuthViewModel.class);

        if (!session.isOnboardingCompleted()) {
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                if (!routed && !isFinishing()) {
                    routed = true;
                    RoleNavigator.openOnboardingCleared(this);
                }
            }, 1250);
            return;
        }

        if (!session.isLoggedIn()) {
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                if (!routed && !isFinishing()) {
                    routed = true;
                    RoleNavigator.openAuthCleared(this);
                }
            }, 1150);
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

    private void startLogoPulseSequence() {
        // Fade-breath + spring pop-in choreography matching PowerGuard brand animation
        AnimatorSet fadeOut = new AnimatorSet();
        fadeOut.playTogether(
                ObjectAnimator.ofFloat(binding.splashBoltIcon, "alpha", 1f, 0.14f),
                ObjectAnimator.ofFloat(binding.splashBoltIcon, "scaleX", 1f, 0.90f),
                ObjectAnimator.ofFloat(binding.splashBoltIcon, "scaleY", 1f, 0.90f)
        );
        fadeOut.setDuration(550);
        fadeOut.setInterpolator(new AccelerateDecelerateInterpolator());

        AnimatorSet popIn = new AnimatorSet();
        popIn.playTogether(
                ObjectAnimator.ofFloat(binding.splashBoltIcon, "alpha", 0.14f, 1f),
                ObjectAnimator.ofFloat(binding.splashBoltIcon, "scaleX", 0.90f, 1f),
                ObjectAnimator.ofFloat(binding.splashBoltIcon, "scaleY", 0.90f, 1f)
        );
        popIn.setDuration(550);
        popIn.setInterpolator(new OvershootInterpolator(1.3f));

        logoAnimator = new AnimatorSet();
        logoAnimator.playSequentially(fadeOut, popIn);
        logoAnimator.setStartDelay(120);
        logoAnimator.addListener(new AnimatorListenerAdapter() {
            @Override
            public void onAnimationEnd(Animator animation) {
                if (!routed && !isFinishing() && !isDestroyed() && logoAnimator != null) {
                    logoAnimator.start();
                }
            }
        });
        logoAnimator.start();
    }

    @Override
    protected void onDestroy() {
        if (logoAnimator != null) {
            logoAnimator.cancel();
            logoAnimator = null;
        }
        super.onDestroy();
    }
}
