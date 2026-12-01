package com.powerguard.app.ui.components;

import android.content.Context;
import android.content.res.ColorStateList;
import android.content.res.TypedArray;
import android.util.AttributeSet;
import android.view.LayoutInflater;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;

import com.powerguard.app.R;
import com.powerguard.app.databinding.ViewDataSourceBadgeBinding;

/**
 * Explicit badge distinguishing real PZEM-004T hardware telemetry from simulated/demo or cached readings.
 */
public class DataSourceBadgeView extends FrameLayout {

    public enum Mode {
        LIVE_HARDWARE,
        SIMULATED,
        CACHED
    }

    private final ViewDataSourceBadgeBinding binding;

    public DataSourceBadgeView(@NonNull Context context) {
        this(context, null);
    }

    public DataSourceBadgeView(@NonNull Context context, @Nullable AttributeSet attrs) {
        this(context, attrs, 0);
    }

    public DataSourceBadgeView(@NonNull Context context, @Nullable AttributeSet attrs, int defStyleAttr) {
        super(context, attrs, defStyleAttr);
        binding = ViewDataSourceBadgeBinding.inflate(LayoutInflater.from(context), this, true);

        int modeOrdinal = 0;
        if (attrs != null) {
            TypedArray a = context.obtainStyledAttributes(attrs, R.styleable.DataSourceBadgeView);
            try {
                modeOrdinal = a.getInt(R.styleable.DataSourceBadgeView_sourceMode, 0);
            } finally {
                a.recycle();
            }
        }
        setMode(Mode.values()[Math.max(0, Math.min(modeOrdinal, Mode.values().length - 1))]);
    }

    public void setMode(@NonNull Mode mode) {
        Context ctx = getContext();
        switch (mode) {
            case SIMULATED:
                binding.badgeText.setText(R.string.badge_simulated);
                int simColor = ContextCompat.getColor(ctx, R.color.pg_status_simulated);
                int simBg = ContextCompat.getColor(ctx, R.color.pg_status_simulated_bg);
                binding.badgeText.setTextColor(simColor);
                binding.badgeDot.setBackgroundTintList(ColorStateList.valueOf(simColor));
                binding.badgeRoot.setBackgroundTintList(ColorStateList.valueOf(simBg));
                break;
            case CACHED:
                binding.badgeText.setText(R.string.badge_cached);
                int warnColor = ContextCompat.getColor(ctx, R.color.pg_status_warning);
                int warnBg = ContextCompat.getColor(ctx, R.color.pg_status_warning_bg);
                binding.badgeText.setTextColor(warnColor);
                binding.badgeDot.setBackgroundTintList(ColorStateList.valueOf(warnColor));
                binding.badgeRoot.setBackgroundTintList(ColorStateList.valueOf(warnBg));
                break;
            case LIVE_HARDWARE:
            default:
                binding.badgeText.setText(R.string.badge_live_hardware);
                int liveColor = ContextCompat.getColor(ctx, R.color.pg_energy_primary);
                int liveBg = ContextCompat.getColor(ctx, R.color.pg_energy_tint);
                binding.badgeText.setTextColor(liveColor);
                binding.badgeDot.setBackgroundTintList(ColorStateList.valueOf(liveColor));
                binding.badgeRoot.setBackgroundTintList(ColorStateList.valueOf(liveBg));
                break;
        }
    }
}
