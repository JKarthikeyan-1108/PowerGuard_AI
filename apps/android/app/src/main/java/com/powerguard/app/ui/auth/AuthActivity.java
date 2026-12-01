package com.powerguard.app.ui.auth;

import android.os.Bundle;

import androidx.appcompat.app.AppCompatActivity;

import com.powerguard.app.databinding.ActivityAuthBinding;
import com.powerguard.app.utils.WindowInsetsUtils;

/**
 * Host activity for login, registration, phone OTP, and password recovery flows.
 */
public class AuthActivity extends AppCompatActivity {

    private ActivityAuthBinding binding;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        binding = ActivityAuthBinding.inflate(getLayoutInflater());
        setContentView(binding.getRoot());
        WindowInsetsUtils.applySystemBarPadding(binding.getRoot());
    }
}
