package com.powerguard.app.ui.components;

import android.content.Context;
import android.content.res.ColorStateList;
import android.content.res.TypedArray;
import android.util.AttributeSet;
import android.view.LayoutInflater;
import android.view.View;
import android.widget.FrameLayout;

import androidx.annotation.ColorInt;
import androidx.annotation.DrawableRes;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;

import com.powerguard.app.R;
import com.powerguard.app.databinding.ViewKpiCardBinding;

/**
 * Reusable KPI metric card with tabular numeric readout, unit label, icon badge, and optional delta pill.
 */
public class KpiCardView extends FrameLayout {

    private final ViewKpiCardBinding binding;

    public KpiCardView(@NonNull Context context) {
        this(context, null);
    }

    public KpiCardView(@NonNull Context context, @Nullable AttributeSet attrs) {
        this(context, attrs, 0);
    }

    public KpiCardView(@NonNull Context context, @Nullable AttributeSet attrs, int defStyleAttr) {
        super(context, attrs, defStyleAttr);
        binding = ViewKpiCardBinding.inflate(LayoutInflater.from(context), this, true);

        if (attrs != null) {
            TypedArray a = context.obtainStyledAttributes(attrs, R.styleable.KpiCardView);
            try {
                setLabel(a.getString(R.styleable.KpiCardView_kpiLabel));
                setValue(a.getString(R.styleable.KpiCardView_kpiValue));
                setUnit(a.getString(R.styleable.KpiCardView_kpiUnit));
                setDelta(a.getString(R.styleable.KpiCardView_kpiDelta));
                int iconRes = a.getResourceId(R.styleable.KpiCardView_kpiIcon, R.drawable.ic_bolt);
                setIcon(iconRes);
                int defaultAccent = ContextCompat.getColor(context, R.color.pg_energy_primary);
                setAccentColor(a.getColor(R.styleable.KpiCardView_kpiAccentColor, defaultAccent));
            } finally {
                a.recycle();
            }
        }
    }

    public void setLabel(@Nullable String label) {
        binding.kpiLabel.setText(label != null ? label : "");
    }

    public void setValue(@Nullable String value) {
        binding.kpiValue.setText(value != null ? value : "—");
    }

    public void setUnit(@Nullable String unit) {
        if (unit == null || unit.isEmpty()) {
            binding.kpiUnit.setVisibility(View.GONE);
        } else {
            binding.kpiUnit.setVisibility(View.VISIBLE);
            binding.kpiUnit.setText(unit);
        }
    }

    public void setDelta(@Nullable String delta) {
        if (delta == null || delta.isEmpty()) {
            binding.kpiDelta.setVisibility(View.GONE);
        } else {
            binding.kpiDelta.setVisibility(View.VISIBLE);
            binding.kpiDelta.setText(delta);
        }
    }

    public void setIcon(@DrawableRes int iconRes) {
        binding.kpiIcon.setImageResource(iconRes);
    }

    public void setAccentColor(@ColorInt int color) {
        binding.kpiIcon.setImageTintList(ColorStateList.valueOf(color));
    }
}
