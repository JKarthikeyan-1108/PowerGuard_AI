package com.powerguard.app.ui.components;

import android.content.Context;
import android.content.res.ColorStateList;
import android.util.AttributeSet;
import android.view.LayoutInflater;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;

import com.powerguard.app.R;
import com.powerguard.app.databinding.ViewLiveStatusPillBinding;

/**
 * Displays real-time Socket.IO / network connectivity state in toolbars and monitoring headers.
 */
public class LiveStatusPill extends FrameLayout {

    public enum ConnectionState {
        CONNECTED,
        RECONNECTING,
        DISCONNECTED
    }

    private final ViewLiveStatusPillBinding binding;

    public LiveStatusPill(@NonNull Context context) {
        this(context, null);
    }

    public LiveStatusPill(@NonNull Context context, @Nullable AttributeSet attrs) {
        this(context, attrs, 0);
    }

    public LiveStatusPill(@NonNull Context context, @Nullable AttributeSet attrs, int defStyleAttr) {
        super(context, attrs, defStyleAttr);
        binding = ViewLiveStatusPillBinding.inflate(LayoutInflater.from(context), this, true);
        setConnectionState(ConnectionState.DISCONNECTED);
    }

    public void setConnectionState(@NonNull ConnectionState state) {
        Context ctx = getContext();
        switch (state) {
            case CONNECTED:
                binding.statusLabel.setText(R.string.socket_connected);
                int ok = ContextCompat.getColor(ctx, R.color.pg_energy_primary);
                int okBg = ContextCompat.getColor(ctx, R.color.pg_energy_tint);
                binding.statusDot.setBackgroundTintList(ColorStateList.valueOf(ok));
                binding.statusPillRoot.setBackgroundTintList(ColorStateList.valueOf(okBg));
                break;
            case RECONNECTING:
                binding.statusLabel.setText(R.string.socket_reconnecting);
                int warn = ContextCompat.getColor(ctx, R.color.pg_status_warning);
                int warnBg = ContextCompat.getColor(ctx, R.color.pg_status_warning_bg);
                binding.statusDot.setBackgroundTintList(ColorStateList.valueOf(warn));
                binding.statusPillRoot.setBackgroundTintList(ColorStateList.valueOf(warnBg));
                break;
            case DISCONNECTED:
            default:
                binding.statusLabel.setText(R.string.socket_disconnected);
                int err = ContextCompat.getColor(ctx, R.color.pg_text_muted);
                int errBg = ContextCompat.getColor(ctx, R.color.pg_surface_elevated);
                binding.statusDot.setBackgroundTintList(ColorStateList.valueOf(err));
                binding.statusPillRoot.setBackgroundTintList(ColorStateList.valueOf(errBg));
                break;
        }
    }
}
