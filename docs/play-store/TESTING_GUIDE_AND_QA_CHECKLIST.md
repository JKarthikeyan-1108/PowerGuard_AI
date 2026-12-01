# PowerGuard Android — Internal & Closed Testing Guide (Phase 12)

This guide supports **Internal Testing** and **Closed Testing (12+ testers / 14 continuous days for personal developer accounts)** on Google Play Console, as well as Google Play App Review verification for `com.powerguard.app`.

---

## 1. Automated Verification Summary (Pre-Release Baseline)

Before uploading a release candidate `.aab` to Internal or Closed Testing:

```powershell
cd apps/android
.\gradlew.bat clean testDebugUnitTest lintDebug assembleRelease bundleRelease --no-daemon
```

- **Local Unit Tests & Lint**: Runs repository/unit tests (`testDebugUnitTest`) and Android Lint (`lintDebug`).
- **Continuous Integration**: `.github/workflows/ci.yml` (`Android (Java/XML Tests, Lint & Debug APK)`) runs `./gradlew testDebugUnitTest lintDebug assembleDebug compileDebugAndroidTestJavaWithJavac --no-daemon` on every push/PR to `main`.
- **Signed Artifacts Verified**:
  - Release App Bundle: `apps/android/app/build/outputs/bundle/release/app-release.aab`
  - Signed Release APK: `apps/android/app/build/outputs/apk/release/app-release.apk`
- **Production Guardrail**: Confirm `POWERGUARD_PROD_API_URL` and `POWERGUARD_PROD_WS_URL` point to the live HTTPS backend (not `api.powerguard.example.com`), `google-services.json` is placed under `apps/android/app/` if FCM/Firebase auth are enabled, and `VERSION_CODE` is incremented on every upload.

---

## 2. Tester Onboarding & Installation Instructions

Share these steps with Internal and Closed Testing participants alongside your Play Console opt-in link:

1. Open the **Google Play Testing Opt-In URL** from the same Google account email added to the tester list.
2. Tap **Become a tester**.
3. Open the Google Play Store listing link shown on the confirmation screen (it may take up to 15–30 minutes after opt-in for the beta build to appear).
4. Install **PowerGuard** (`com.powerguard.app`).
5. **For Closed Testing (14-Day Policy)**: Keep the app installed and remain opted in continuously for the full period shown on your Google Play Console Dashboard, opening the app across multiple days to test updates and report any issues.
6. Sign in using the dedicated QA credentials supplied securely out-of-band (or register a new Consumer test account if open registration is enabled on your staging/production backend).

---

## 3. Manual QA Verification Matrix (All 3 Roles)

Every Internal and Closed Testing cycle should validate the following flows on **physical Android devices** (testing both Light and Deep Navy Dark themes, and both gesture navigation and 3-button navigation):

### A. Onboarding, Authentication & Session Security
- [ ] **Splash & Launch**: App launches cleanly (`SplashActivity`), animates the PowerGuard plug-and-leaf mark, and routes authenticated users directly to their role dashboard or new users to Onboarding/Login.
- [ ] **Registration & Email/Password Login**: Register a new Consumer account, verify validation errors on malformed emails/short passwords, and log in cleanly.
- [ ] **Google Sign-In / Phone OTP / Password Reset** *(when configured)*: Verify OAuth (`GOOGLE_WEB_CLIENT_ID`), OTP verification, and reset flow.
- [ ] **Cold Restart Session Persistence**: Force-close the app from Android Recents and reopen; verify session remains active via Android Keystore-backed `EncryptedSharedPreferences` (`SecureSessionManager`) without forcing re-login.
- [ ] **Edge-to-Edge Insets**: Confirm headers, bottom navigation bars, and modals never overlap the Android status bar, camera cutout, or navigation bar.

### B. Consumer Portal (`CONSUMER`)
- [ ] **Overview**: Voltage (`V`), Current (`A`), Power (`kW`), Energy (`kWh`), Frequency (`Hz`), Power Factor, Efficiency Score, and provenance badges render clearly.
- [ ] **Live Telemetry**: Socket.IO updates arrive in real time; toggling **Airplane Mode** falls back gracefully to Room cached data and reconnects automatically when connectivity returns.
- [ ] **Analytics & Billing**: Daily/weekly/monthly charts render without overlap; tariff breakdown, AI bill forecast, and AI Copilot chat respond accurately.
- [ ] **Notifications**: Foreground and background theft/overload push notifications arrive when `POST_NOTIFICATIONS` permission is granted and FCM (`google-services.json`) is configured.
- [ ] **Account Deletion (`Profile -> Delete Account`)**: Test on a disposable test account; confirm `DELETE /api/auth/me` clears local session/Room cache and prevents subsequent login with deleted credentials.

### C. Utility Officer Portal (`UTILITY_OFFICER`)
- [ ] **Overview & Theft Trends**: Feeder KPIs, trend graphs, and consumer directory load cleanly.
- [ ] **Alert Triage**: Inspect an active alert and test `Investigate`, `Resolve`, and escalating to a **Field Incident**.
- [ ] **CSV Export**: Trigger one-tap CSV export and confirm the generated file opens/shares cleanly.
- [ ] **Google Maps Risk Map (`UtilityMapFragment`)**:
  - Verify runtime location rationale and Android location permission prompt (`ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION`).
  - Confirm map loads without crashing when permission is **granted** AND degrades gracefully when permission is **denied**.
- [ ] **Field Incidents**: Filter by priority and add investigation notes.

### D. Admin Control Center (`ADMIN`)
- [ ] **System Overview & Health**: System-wide KPIs, risk distribution, and backend/AI health indicators render properly.
- [ ] **User Management**: Search users, filter by role, and verify suspend/activate controls on test accounts.
- [ ] **Device Fleet**: Inspect meter heartbeat/connection logs, maintenance state, and remote restart trigger.
- [ ] **Audit Logs & Settings**: Verify security audit entries record recent logins, account actions, and configuration state.

---

## 4. Reviewer Credentials Packet Template (Play Console -> App Access)

Before submitting for Google Play review, paste live, non-expired credentials into **Play Console -> App content -> App access** (never commit live passwords to Git):

```text
App Name: PowerGuard (com.powerguard.app)
Access Type: All or some functionality is restricted (Login required)

1. Primary Reviewer Account (Consumer Role)
   - Email: <reviewer-consumer@yourdomain.com>
   - Password: <set in production DB; never commit to Git>
   - Steps to verify: Open app -> Skip/complete onboarding -> Enter Consumer credentials -> Tap Sign In -> Inspect Overview, Live, Analytics, Billing, and Profile (including Delete Account on disposable accounts only).

2. Secondary Reviewer Account (Utility Officer Role - Optional)
   - Email: <reviewer-officer@yourdomain.com>
   - Password: <set in production DB; never commit to Git>
   - Steps to verify: Sign in -> Inspect Overview, Alerts triage, Risk Map (location runtime permission), and Incidents.
```

---

## 5. Closed Testing Feedback & Bug Fix Log

Use this template to record tester feedback during the Closed Testing cycle (useful when answering Google's **Apply for Production** readiness questionnaire):

| Date | Build (`versionCode` / `versionName`) | Device / Android Version | Tester Role | Issue / Feedback Summary | Resolution & Verification |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `YYYY-MM-DD` | `1` / `1.0.0` | `Example: Pixel 7 / Android 15` | `Consumer` | `Describe UI, crash, network, or UX feedback` | `Fixed in versionCode 2; re-verified on device` |
