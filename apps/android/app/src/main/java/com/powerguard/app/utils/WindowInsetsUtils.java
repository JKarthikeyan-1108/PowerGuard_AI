package com.powerguard.app.utils;

import android.view.View;

import androidx.annotation.NonNull;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

/**
 * Applies Android 15+ edge-to-edge system bar and display-cutout insets consistently
 * so toolbars, action buttons, and content never overlap status or gesture bars.
 */
public final class WindowInsetsUtils {

    private WindowInsetsUtils() {}

    public static void applyTopInsetPadding(@NonNull View target) {
        final int initialLeft = target.getPaddingLeft();
        final int initialTop = target.getPaddingTop();
        final int initialRight = target.getPaddingRight();
        final int initialBottom = target.getPaddingBottom();
        ViewCompat.setOnApplyWindowInsetsListener(target, (v, windowInsets) -> {
            Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            v.setPadding(initialLeft, initialTop + bars.top, initialRight, initialBottom);
            return windowInsets;
        });
        ViewCompat.requestApplyInsets(target);
    }

    public static void applySystemBarPadding(@NonNull View target) {
        final int initialLeft = target.getPaddingLeft();
        final int initialTop = target.getPaddingTop();
        final int initialRight = target.getPaddingRight();
        final int initialBottom = target.getPaddingBottom();
        ViewCompat.setOnApplyWindowInsetsListener(target, (v, windowInsets) -> {
            Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            v.setPadding(
                    initialLeft + bars.left,
                    initialTop + bars.top,
                    initialRight + bars.right,
                    initialBottom + bars.bottom
            );
            return windowInsets;
        });
        ViewCompat.requestApplyInsets(target);
    }
}
