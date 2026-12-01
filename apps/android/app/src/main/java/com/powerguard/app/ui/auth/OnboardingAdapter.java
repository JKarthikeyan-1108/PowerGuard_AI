package com.powerguard.app.ui.auth;

import android.view.LayoutInflater;
import android.view.ViewGroup;

import androidx.annotation.DrawableRes;
import androidx.annotation.NonNull;
import androidx.annotation.StringRes;
import androidx.recyclerview.widget.RecyclerView;

import com.powerguard.app.databinding.ItemOnboardingSlideBinding;

import java.util.List;

/**
 * ViewPager2 adapter for the PowerGuard onboarding walkthrough.
 */
public class OnboardingAdapter extends RecyclerView.Adapter<OnboardingAdapter.SlideViewHolder> {

    public static class Slide {
        @DrawableRes public final int iconRes;
        @StringRes public final int titleRes;
        @StringRes public final int descriptionRes;

        public Slide(@DrawableRes int iconRes, @StringRes int titleRes, @StringRes int descriptionRes) {
            this.iconRes = iconRes;
            this.titleRes = titleRes;
            this.descriptionRes = descriptionRes;
        }
    }

    private final List<Slide> slides;

    public OnboardingAdapter(@NonNull List<Slide> slides) {
        this.slides = slides;
    }

    @NonNull
    @Override
    public SlideViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        ItemOnboardingSlideBinding binding = ItemOnboardingSlideBinding.inflate(
                LayoutInflater.from(parent.getContext()),
                parent,
                false
        );
        return new SlideViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull SlideViewHolder holder, int position) {
        Slide slide = slides.get(position);
        holder.binding.slideIcon.setImageResource(slide.iconRes);
        holder.binding.slideTitle.setText(slide.titleRes);
        holder.binding.slideDescription.setText(slide.descriptionRes);
    }

    @Override
    public int getItemCount() {
        return slides.size();
    }

    static class SlideViewHolder extends RecyclerView.ViewHolder {
        final ItemOnboardingSlideBinding binding;

        SlideViewHolder(ItemOnboardingSlideBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }
}
