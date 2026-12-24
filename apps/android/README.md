# PowerGuard Native Android App (`com.powerguard.app`)

Native Java + XML Android application for **PowerGuard AI** built with Material Design 3, ViewBinding, MVVM (`ViewModel` + `LiveData`), Navigation Component, Retrofit/OkHttp, Room, MPAndroidChart, Socket.IO, Firebase Cloud Messaging, Google Maps SDK, WorkManager, Android Keystore (`EncryptedSharedPreferences`), and Lottie.

---

## 1. Prerequisites

- **Android Studio**: Ladybug / Meerkat or newer
- **JDK**: Java 17+ (verified locally with Java 21.0.5)
- **Android SDK**: `compileSdk 36`, `targetSdk 35`, `minSdk 26`

---

## 2. Environment Configuration (`apps/android/local.properties`)

Create or update `apps/android/local.properties` (gitignored). Never commit release keystores, passwords, or API keys.

| Key | Example / Dev Default | Purpose |
| :--- | :--- | :--- |
| `sdk.dir` | `C\:\\Users\\<user>\\AppData\\Local\\Android\\Sdk` | Local Android SDK path |
| `POWERGUARD_DEV_API_URL` | `http://10.0.2.2:4000/api/` | Debug REST API base URL (`10.0.2.2` reaches host localhost from Android Emulator) |
| `POWERGUARD_DEV_WS_URL` | `http://10.0.2.2:4000` | Debug Socket.IO base URL |
| `POWERGUARD_PROD_API_URL` | `https://api.yourdomain.com/api/` | Release HTTPS API base URL (never `localhost`) |
| `POWERGUARD_PROD_WS_URL` | `https://api.yourdomain.com` | Release HTTPS Socket.IO URL |
| `GOOGLE_WEB_CLIENT_ID` | `123456-abc.apps.googleusercontent.com` | Web OAuth Client ID for Credential Manager Google Sign-In (`POST /api/auth/google`) |
| `MAPS_API_KEY` | `<your-google-maps-api-key>` | Google Maps Android SDK API key for Utility Risk Map |
| `RELEASE_STORE_FILE` | `release-signing.jks` | Path to release keystore (relative to `apps/android/`) |
| `RELEASE_STORE_PASSWORD` | `***` | Release keystore password |
| `RELEASE_KEY_ALIAS` | `powerguard` | Signing key alias |
| `RELEASE_KEY_PASSWORD` | `***` | Signing key password |

### Firebase Cloud Messaging (FCM)
Place your Firebase Android config file at `apps/android/app/google-services.json` (gitignored). `app/build.gradle` applies `com.google.gms.google-services` automatically when `google-services.json` is present.

---

## 3. Running & Building via Gradle

From `apps/android/`:

### Run Unit Tests & Android Lint
```bash
./gradlew testDebugUnitTest lintDebug
```

### Run Instrumentation Tests (requires connected emulator/device)
```bash
./gradlew connectedDebugAndroidTest
```

### Build Debug APK
```bash
./gradlew assembleDebug
# Output: app/build/outputs/apk/debug/app-debug.apk
```

### Build Signed Release APK
```bash
./gradlew assembleRelease
# Output: app/build/outputs/apk/release/app-release.apk
```

### Build Signed Android App Bundle (AAB)
```bash
./gradlew bundleRelease
# Output: app/build/outputs/bundle/release/app-release.aab
```

---

## 4. Role Portals Included

- **Consumer (`CONSUMER`)**: Live V/A/W/kWh/Hz/PF telemetry, MPAndroidChart power & consumption curves, efficiency score, billing & AI bill predictions, AI recommendations & Copilot, theft alerts, and profile/settings.
- **Utility Officer (`UTILITY_OFFICER`)**: Grid KPIs, searchable consumer directory, smart meter live inspection, theft alert triage, Google Maps geographic risk & transformer monitor, incident workflow + comments, and CSV alert export.
- **Admin (`ADMIN`)**: System analytics & theft distribution charts, user/consumer/officer management, device fleet restart/logs/maintenance, AI model monitoring, security audit logs, system settings, and infrastructure health metrics.
