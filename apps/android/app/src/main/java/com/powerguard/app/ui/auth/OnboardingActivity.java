package com.powerguard.app.ui.auth;

import android.os.Bundle;
import android.view.View;
import android.widget.LinearLayout;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.viewpager2.widget.ViewPager2;

import com.powerguard.app.PowerGuardApp;
import com.powerguard.app.R;
import com.powerguard.app.databinding.ActivityOnboardingBinding;
import com.powerguard.app.navigation.RoleNavigator;
import com.powerguard.app.utils.WindowInsetsUtils;

import java.util.Arrays;
import java.util.List;

/**
 * Three-step onboarding walkthrough introducing telemetry, AI theft detection, and role portals.
 */
public class OnboardingActivity extends AppCompatActivity {

    private ActivityOnboardingBinding binding;
    private List<OnboardingAdapter.Slide> slides;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        binding = ActivityOnboardingBinding.inflate(getLayoutInflater());
        setContentView(binding.getRoot());
        WindowInsetsUtils.applySystemBarPadding(binding.getRoot());

        slides = Arrays.asList(
                new OnboardingAdapter.Slide(
                        R.drawable.ic_bolt,
                        R.string.onboarding_1_title,
                        R.string.onboarding_1_desc
                ),
                new OnboardingAdapter.Slide(
                        R.drawable.ic_shield,
                        R.string.onboarding_2_title,
                        R.string.onboarding_2_desc
                ),
                new OnboardingAdapter.Slide(
                        R.drawable.ic_analytics,
                        R.string.onboarding_3_title,
                        R.string.onboarding_3_desc
                )
        );

        binding.onboardingPager.setAdapter(new OnboardingAdapter(slides));
        setupDots(0);

        binding.onboardingPager.registerOnPageChangeCallback(new ViewPager2.OnPageChangeCallback() {
            @Override
            public void onPageSelected(int position) {
                setupDots(position);
                boolean isLast = position == slides.size() - 1;
                binding.btnNext.setText(isLast ? R.string.onboarding_get_started : R.string.onboarding_next);
                binding.btnSkip.setVisibility(isLast ? View.INVISIBLE : View.VISIBLE);
            }
        });

        binding.btnSkip.setOnClickListener(v -> finishOnboarding());
        binding.btnNext.setOnClickListener(v -> {
            int current = binding.onboardingPager.getCurrentItem();
            if (current < slides.size() - 1) {
                binding.onboardingPager.setCurrentItem(current + 1, true);
            } else {
                finishOnboarding();
            }
        });
    }

    private void finishOnboarding() {
        PowerGuardApp.getInstance().getSessionManager().setOnboardingCompleted(true);
        RoleNavigator.openAuthCleared(this);
    }

    private void setupDots(int activeIndex) {
        binding.dotsIndicator.removeAllViews();
        int size = (int) (8 * getResources().getDisplayMetrics().density);
        int margin = (int) (6 * getResources().getDisplayMetrics().density);
        for (int i = 0; i < slides.size(); i++) {
            View dot = new View(this);
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                    i == activeIndex ? size * 3 : size,
                    size
            );
            params.setMargins(margin, 0, margin, 0);
            dot.setLayoutParams(params);
            dot.setBackgroundResource(R.drawable.bg_pill);
            dot.getBackground().setTint(ContextCompat.getColor(
                    this,
                    i == activeIndex ? R.color.pg_energy_primary : R.color.pg_border_strong
            ));
            binding.dotsIndicator.addView(dot);
        }
    }
}
