package com.powerguard.app.ui.components;

import android.content.Context;
import android.content.res.TypedArray;
import android.util.AttributeSet;
import android.view.LayoutInflater;
import android.view.View;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.powerguard.app.R;
import com.powerguard.app.databinding.ViewStateContainerBinding;

/**
 * Unified Loading, Empty, Error, and Stale-Cache banner container for consistent UX across all screens.
 */
public class StateView extends FrameLayout {

    private final ViewStateContainerBinding binding;

    public StateView(@NonNull Context context) {
        this(context, null);
    }

    public StateView(@NonNull Context context, @Nullable AttributeSet attrs) {
        this(context, attrs, 0);
    }

    public StateView(@NonNull Context context, @Nullable AttributeSet attrs, int defStyleAttr) {
        super(context, attrs, defStyleAttr);
        binding = ViewStateContainerBinding.inflate(LayoutInflater.from(context), this, true);

        if (attrs != null) {
            TypedArray a = context.obtainStyledAttributes(attrs, R.styleable.StateView);
            try {
                String emptyTitle = a.getString(R.styleable.StateView_emptyTitle);
                String emptySub = a.getString(R.styleable.StateView_emptySubtitle);
                String retry = a.getString(R.styleable.StateView_retryText);
                if (emptyTitle != null) binding.stateEmptyTitle.setText(emptyTitle);
                if (emptySub != null) binding.stateEmptySubtitle.setText(emptySub);
                if (retry != null) binding.stateRetryButton.setText(retry);
            } finally {
                a.recycle();
            }
        }
    }

    public void showLoading() {
        setVisibility(View.VISIBLE);
        binding.stateLoading.setVisibility(View.VISIBLE);
        binding.stateEmpty.setVisibility(View.GONE);
        binding.stateError.setVisibility(View.GONE);
        binding.stateStaleBanner.setVisibility(View.GONE);
    }

    public void showEmpty(@Nullable String title, @Nullable String subtitle) {
        setVisibility(View.VISIBLE);
        binding.stateLoading.setVisibility(View.GONE);
        binding.stateEmpty.setVisibility(View.VISIBLE);
        binding.stateError.setVisibility(View.GONE);
        binding.stateStaleBanner.setVisibility(View.GONE);
        if (title != null) binding.stateEmptyTitle.setText(title);
        if (subtitle != null) binding.stateEmptySubtitle.setText(subtitle);
    }

    public void showError(@Nullable String message, @Nullable OnClickListener retryListener) {
        setVisibility(View.VISIBLE);
        binding.stateLoading.setVisibility(View.GONE);
        binding.stateEmpty.setVisibility(View.GONE);
        binding.stateError.setVisibility(View.VISIBLE);
        binding.stateStaleBanner.setVisibility(View.GONE);
        binding.stateErrorMessage.setText(message != null ? message : "");
        binding.stateRetryButton.setOnClickListener(retryListener);
    }

    public void showStaleBanner(@NonNull String timestampLabel) {
        setVisibility(View.VISIBLE);
        binding.stateLoading.setVisibility(View.GONE);
        binding.stateEmpty.setVisibility(View.GONE);
        binding.stateError.setVisibility(View.GONE);
        binding.stateStaleBanner.setVisibility(View.VISIBLE);
        binding.stateStaleBanner.setText(getContext().getString(R.string.state_stale_banner, timestampLabel));
    }

    public void showContent() {
        binding.stateLoading.setVisibility(View.GONE);
        binding.stateEmpty.setVisibility(View.GONE);
        binding.stateError.setVisibility(View.GONE);
        binding.stateStaleBanner.setVisibility(View.GONE);
        setVisibility(View.GONE);
    }
}
