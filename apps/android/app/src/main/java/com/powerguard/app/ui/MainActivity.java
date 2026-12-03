package com.powerguard.app.ui;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.navigation.NavController;
import androidx.navigation.fragment.NavHostFragment;
import androidx.navigation.ui.NavigationUI;

import com.google.android.material.navigation.NavigationBarView;
import com.powerguard.app.PowerGuardApp;
import com.powerguard.app.R;
import com.powerguard.app.data.api.RetrofitClient;
import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.data.models.UserRole;
import com.powerguard.app.data.realtime.SocketManager;
import com.powerguard.app.databinding.ActivityMainBinding;
import com.powerguard.app.navigation.RoleNavigator;
import com.powerguard.app.ui.components.LiveStatusPill;
import com.powerguard.app.utils.NetworkMonitor;
import com.powerguard.app.utils.WindowInsetsUtils;
import com.powerguard.app.workers.TelemetrySyncWorker;

/**
 * Primary host activity managing Navigation Component, role-based bottom navigation,
 * Socket.IO lifecycle, session expiry redirection, and live connectivity status.
 */
public class MainActivity extends AppCompatActivity {

    private ActivityMainBinding binding;
    private NetworkMonitor networkMonitor;
    private SecureSessionManager sessionManager;
    private final ActivityResultLauncher<String> notificationPermissionLauncher =
            registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {});

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        sessionManager = PowerGuardApp.getInstance().getSessionManager();
        if (!sessionManager.isLoggedIn()) {
            RoleNavigator.openAuthCleared(this);
            return;
        }

        RetrofitClient.getTokenAuthenticator().setSessionExpiredListener(() ->
                runOnUiThread(() -> {
                    SocketManager.getInstance().disconnect();
                    RoleNavigator.openAuthCleared(this);
                }));

        binding = ActivityMainBinding.inflate(getLayoutInflater());
        setContentView(binding.getRoot());
        WindowInsetsUtils.applyTopInsetPadding(binding.appBarLayout);
        setSupportActionBar(binding.topToolbar);

        UserRole currentRole = sessionManager.getUserRole();
        binding.topToolbar.setTitle(RoleNavigator.getPortalTitle(currentRole));
        if (sessionManager.isDemoMode()) {
            binding.topToolbar.setSubtitle(R.string.badge_simulated);
        }
        requestNotificationPermissionIfNeeded();

        NavigationBarView navBar = findViewById(R.id.bottomNavigation);
        if (navBar == null) {
            navBar = findViewById(R.id.navigationRail);
        }
        if (navBar != null) {
            navBar.getMenu().clear();
            navBar.inflateMenu(RoleNavigator.getMenuForRole(currentRole));
        }

        NavHostFragment navHostFragment = (NavHostFragment) getSupportFragmentManager()
                .findFragmentById(R.id.navHostFragment);
        if (navHostFragment != null) {
            NavController navController = navHostFragment.getNavController();
            navController.setGraph(RoleNavigator.getNavGraphForRole(currentRole));
            if (navBar != null) {
                NavigationUI.setupWithNavController(navBar, navController);
            }
        }

        networkMonitor = new NetworkMonitor(this);
        networkMonitor.getIsOnline().observe(this, online -> {
            if (Boolean.FALSE.equals(online)) {
                binding.toolbarLiveStatus.setConnectionState(LiveStatusPill.ConnectionState.DISCONNECTED);
            } else if (sessionManager.isLoggedIn()) {
                connectSocketAndSync();
            }
        });

        SocketManager.getInstance().getConnectionState().observe(this, state -> {
            if (state != null) {
                binding.toolbarLiveStatus.setConnectionState(state);
            }
        });
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (networkMonitor != null) {
            networkMonitor.register();
        }
        connectSocketAndSync();
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (networkMonitor != null) {
            networkMonitor.unregister();
        }
        SocketManager.getInstance().disconnect();
    }

    private void requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS);
        }
    }

    private void connectSocketAndSync() {
        if (sessionManager == null || !sessionManager.isLoggedIn() || sessionManager.isDemoMode()) return;
        String token = sessionManager.getAccessToken();
        if (token != null && !token.isEmpty()) {
            SocketManager.getInstance().connect(token, sessionManager.getUserRole());
        }
        if (sessionManager.getFcmToken() != null && !sessionManager.isFcmTokenSynced()) {
            TelemetrySyncWorker.enqueueOneTime(this);
        }
    }
}
