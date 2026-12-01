package com.powerguard.app.utils;

import android.animation.AnimatorSet;
import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.content.Context;
import android.provider.Settings;
import android.view.View;
import android.view.animation.DecelerateInterpolator;
import android.widget.TextView;

import androidx.annotation.NonNull;

import java.util.Locale;

/**
 * Lightweight native animation helpers respecting system reduced-motion preferences.
 */
public final class MotionUtils {

    private MotionUtils() {}

    public static boolean isReducedMotionEnabled(@NonNull Context context) {
        try {
            float scale = Settings.Global.getFloat(
                    context.getContentResolver(),
                    Settings.Global.ANIMATOR_DURATION_SCALE,
                    1.0f
            );
            return scale == 0f;
        } catch (Exception ignored) {
            return false;
        }
    }

    public static void animateCardEntrance(@NonNull View view, int index) {
        if (isReducedMotionEnabled(view.getContext())) {
            view.setAlpha(1f);
            view.setTranslationY(0f);
            return;
        }
        view.setAlpha(0f);
        view.setTranslationY(24f);
        view.animate()
                .alpha(1f)
                .translationY(0f)
                .setStartDelay(Math.min(index, 6) * 45L)
                .setDuration(260L)
                .setInterpolator(new DecelerateInterpolator())
                .start();
    }

    public static void pulseAttention(@NonNull View view) {
        if (isReducedMotionEnabled(view.getContext())) {
            return;
        }
        ObjectAnimator scaleX = ObjectAnimator.ofFloat(view, View.SCALE_X, 1f, 1.06f, 1f);
        ObjectAnimator scaleY = ObjectAnimator.ofFloat(view, View.SCALE_Y, 1f, 1.06f, 1f);
        AnimatorSet set = new AnimatorSet();
        set.playTogether(scaleX, scaleY);
        set.setDuration(420L);
        set.start();
    }

    public static void animateNumericText(
            @NonNull TextView target,
            double from,
            double to,
            @NonNull String formatPattern
    ) {
        if (isReducedMotionEnabled(target.getContext()) || Math.abs(to - from) < 0.001) {
            target.setText(String.format(Locale.US, formatPattern, to));
            return;
        }
        ValueAnimator animator = ValueAnimator.ofFloat((float) from, (float) to);
        animator.setDuration(300L);
        animator.setInterpolator(new DecelerateInterpolator());
        animator.addUpdateListener(a -> {
            float value = (float) a.getAnimatedValue();
            target.setText(String.format(Locale.US, formatPattern, value));
        });
        animator.start();
    }
}
