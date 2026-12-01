# PowerGuard — Google Play Console Submission & Post-Launch Runbook (Phases 12–15)

> **Status Notice**: Codebase hardening, unit/instrumentation tests, signed `.apk`/`.aab` generation, Privacy Policy web pages, graphic assets, and compliance documentation are complete. Manual Play Console account actions, developer identity verification, Google Play testing periods, and Google review approval must be completed in Google Play Console by the developer. PowerGuard is **not yet published** on the Google Play Store.

---

## 1. Pre-Upload Production Checklist (Before Building Final AAB)

1. Deploy production backend (`apps/server` + `apps/ai` + MySQL + MQTT) behind **HTTPS**.
2. Deploy web app (`apps/web`) so `/privacy` and `/account-deletion` resolve publicly over HTTPS with HTTP 200.
3. Update `apps/android/local.properties` (or CI secret env vars) with real values:
   - `POWERGUARD_PROD_API_URL=https://api.yourdomain.com/api/`
   - `POWERGUARD_PROD_WS_URL=https://api.yourdomain.com`
   - `GOOGLE_WEB_CLIENT_ID=<your-web-oauth-client-id>`
   - `MAPS_API_KEY=<restricted-android-maps-key>` (restricted by `com.powerguard.app` + Play App Signing SHA-1 + Upload Key SHA-1)
   - `VERSION_CODE=1`, `VERSION_NAME=1.0.0` (increment `VERSION_CODE` on every subsequent AAB upload)
   - Add Firebase Android config file at `apps/android/app/google-services.json`
4. Verify keystore backup per `docs/play-store/UPLOAD_KEY_AND_RELEASE_SIGNING.md`.
5. Build final release bundle:
   ```powershell
   cd apps/android
   .\gradlew.bat clean testDebugUnitTest lintDebug bundleRelease --no-daemon
   ```
   Confirm output at `apps/android/app/build/outputs/bundle/release/app-release.aab`.

---

## 2. Phase 12 — Google Play Console Setup, Internal & Closed Testing

1. **Create App in Play Console**:
   - App Name: `PowerGuard` | Default Language: `English` | App or Game: `App` | Free or Paid: `Free`.
   - Complete Google Play Developer Identity verification (DUNS/organization docs or personal ID).
2. **Enroll in Google Play App Signing**:
   - Let Google manage the app signing key and use `release-signing.jks` (`powerguard`) as your Upload Key.
3. **Complete All App Content Policy Forms** *(before submitting any release for review)*:
   - Privacy Policy URL (`https://<domain>/privacy`)
   - App Access (provide demo Consumer reviewer account credentials)
   - Ads Declaration (`No, my app does not contain ads`)
   - Content Rating questionnaire (Expected: `Everyone / PEGI 3`)
   - Target Audience (`18 and over`)
   - News Apps (`No`), COVID-19 / Financial / Government / Health Declarations (`No` / select Utilities accuracy)
   - Data Safety Form (follow `docs/play-store/DATA_SAFETY_AND_COMPLIANCE.md`)
4. **Internal Testing Track**:
   - Upload `app-release.aab`, add up to 100 internal QA emails (yourself + core team), share opt-in link.
   - Verify on physical Android devices:
     - Registration, Email/Password Login, Google Sign-In, Phone OTP, Password Reset
     - Session persistence across cold app kill & Keystore storage
     - Consumer (`Overview`, `Live`, `Analytics`, `Billing`, `Profile -> Delete Account`)
     - Utility Officer (`Overview`, `Alerts`, `Google Maps Risk Map`, `Incidents`, CSV export)
     - Admin (`Overview`, `Users`, `Devices`, `Health & AI`, `Audit Logs`)
     - Socket.IO live updates & airplane-mode reconnection + Room fallback badge (`CACHED`)
     - FCM push notification receipt while foregrounded & backgrounded
5. **Closed Testing Track (Personal Developer Accounts Policy)**:
   - Note: Google Play requires **new personal developer accounts** (created after Nov 13, 2023) to run a Closed Test with **at least 12 testers opted-in continuously for at least 14 days** before applying for Production access (confirm exact threshold shown in your Play Console Dashboard).
   - Recruit genuine testers (never purchase fake testers or bots), provide the opt-in URL and test checklist (`Consumer / Utility / Admin` scenarios), triage feedback, increment `VERSION_CODE`, and publish bug-fix builds to Closed Testing before applying for Production.

---

## 3. Phase 13 & 14 — Production Access Application, Google Review & Public Launch

1. Once Closed Testing eligibility completes in Play Console, click **Apply for Production** and answer Google's production readiness questionnaire honestly (describing closed testing duration, feedback collected, and fixes shipped).
2. Prepare the **Production Track**:
   - Upload verified store listing text & visual assets (`docs/play-store/STORE_LISTING_AND_ASSETS.md`).
   - Promote/upload the final verified signed `app-release.aab`.
   - Select target countries/regions and click **Send changes for review**.
3. Address any Play Review feedback (most commonly broken reviewer demo credentials, Privacy Policy unreachable, or missing location rationale) and re-submit.
4. After status becomes **Available on Google Play**:
   - Record public Play Store URL (`https://play.google.com/store/apps/details?id=com.powerguard.app`) and published `versionCode`/`versionName`.
   - Install from Google Play on a clean device and smoke-test registration, login, live telemetry, and notifications against production.

---

## 4. Phase 15 — Post-Launch Monitoring & Maintenance Strategy

1. **Android Vitals (Play Console)**: Monitor Crash Rate (keep well below Google's 1.09% bad-behavior threshold), ANR rate (below 0.47%), slow cold starts, and excessive wakeups.
2. **Pre-Launch Reports**: Review Firebase Test Lab / Play Pre-Launch crash & accessibility reports across devices on every release track.
3. **Update Cadence & Versioning**:
   - Increment `VERSION_CODE` sequentially (`-PVERSION_CODE=2 -PVERSION_NAME=1.0.1`) for every update.
   - Use **Staged Rollouts** (`10% -> 25% -> 50% -> 100%`) in Play Console Production for all major releases so regressions can be halted cleanly.
4. **Target API Maintenance**: Upgrade `targetSdk` annually in `apps/android/app/build.gradle` in line with Google Play's yearly August Android API deadline.
