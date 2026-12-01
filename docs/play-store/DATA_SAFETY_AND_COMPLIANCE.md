# PowerGuard — Data Safety, Permissions & Policy Compliance

This document reflects the **exact** implemented behavior in `com.powerguard.app` and `apps/server/`. Do not select any claim in Google Play Console that exceeds what is listed here.

---

## 1. Google Play Data Safety Form Declarations

### Security Overview Questions
- **Does your app collect or share any of the required user data types?** -> **Yes**
- **Is all of the user data collected by your app encrypted in transit?** -> **Yes** *(Release builds enforce `cleartextTrafficPermitted="false"` in `app/src/main/res/xml/network_security_config.xml` and Gradle fails release builds if non-HTTPS URLs are configured.)*
- **Which method do you provide for users to request that their data is deleted?** -> **Both In-App & Web**:
  - **In-app deletion**: `Profile -> Delete Account` calls `DELETE /api/auth/me`.
  - **Web deletion info**: Deployed at `/account-deletion` (`apps/web/src/app/account-deletion/page.tsx`).
  - *Honest Retention Note*: Consumer account deletion removes user rows, tokens, push tokens (`Setting` key `fcm_token`), notifications, and detaches owned meters (`consumerId = null`). Utility/Admin accounts that created operational `Incident` or `IncidentComment` records have PII (`email`, `phone`, `name`, `passwordHash`, `avatar`, `googleId`) scrubbed and status set to `INACTIVE` while preserving audit/incident references.
- **Do you use independent security review (MASA)?** -> Select **No** unless independently audited.

### Data Types Collected Matrix

| Category / Type | Collected | Shared | Ephemeral | Required / Optional | Purposes | Code Source |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Personal info -> Name** | Yes | No | No | Required at registration | Account management, App functionality | `RegisterFragment`, `User.java` |
| **Personal info -> Email address** | Yes | No | No | Required (unless Phone-only OTP) | Account management, Authentication, Fraud prevention | `LoginFragment`, `RegisterFragment` |
| **Personal info -> Phone number** | Yes | With SMS provider (if OTP enabled) | No | Optional (Required only for Phone OTP) | Authentication, Fraud/Account security | `PhoneOtpFragment`, `auth.service.ts` |
| **Personal info -> User IDs** | Yes | No | No | Required | Account management, RBAC access control | `User.java`, JWT `id` claim |
| **Location -> Approximate & Precise location** | Accessed when Utility Officer opens Risk Map | Sent to Google Maps SDK tiles when map renders | Yes (not stored in user location history table) | Optional (Utility Officer map only; runtime prompt) | App functionality (utility feeder & transformer map) | `UtilityMapFragment`, `AndroidManifest.xml` |
| **App activity / Other user data -> Energy telemetry & billing** | Yes | No | No | Required for monitoring features | App functionality, Analytics | `ConsumerModels`, `MeterReading` |
| **App info and performance / Security audit logs (IP, timestamps)** | Yes (server-side) | No | No | Required | Fraud prevention, security, and compliance | `AuditLog`, `auth.service.ts` |
| **Device or other IDs -> FCM registration token** | Yes (when `google-services.json` present) | With Firebase Cloud Messaging for delivery | No | Optional (user can disable Push switch in Profile) | App functionality (Push theft & overload alerts) | `PowerGuardMessagingService`, `POST /api/notifications/fcm-token` |

*(No contacts, photos/videos, audio, health data, payment card PANs, or third-party advertising IDs are collected.)*

---

## 2. Local Storage Transparency

- **Authentication Secrets (`accessToken`, `refreshToken`, `userId`, `email`, `role`)**: Stored in Android Keystore-backed `EncryptedSharedPreferences` (`MasterKey.KeyScheme.AES256_GCM`) via `SecureSessionManager.java`.
- **Offline Telemetry & Alert Cache (`MeterCacheEntity`, `AlertCacheEntity`)**: Stored in app-private Room SQLite database (`PowerGuardDatabase.java`) cleared on logout and account deletion.
- **Cloud Backup / Device Transfer**: Disabled via `android:allowBackup="false"`, `res/xml/backup_rules.xml`, and `res/xml/data_extraction_rules.xml` excluding `sharedpref` and `database`.

---

## 3. Declared Manifest Permissions & Justifications

From `apps/android/app/src/main/AndroidManifest.xml`:

1. `android.permission.INTERNET` — Required for REST API (`Retrofit/OkHttp`), Socket.IO live streaming, Google Maps, and FCM.
2. `android.permission.ACCESS_NETWORK_STATE` — Allows WorkManager (`NetworkType.CONNECTED`) and UI state indicators to detect offline/online state gracefully.
3. `android.permission.ACCESS_FINE_LOCATION` & `android.permission.ACCESS_COARSE_LOCATION` — Runtime-requested strictly inside `UtilityMapFragment` so field officers can center/orient the transformer and theft risk map around nearby grid assets. Denied gracefully without blocking Consumer/Admin features.
4. `android.permission.POST_NOTIFICATIONS` — Runtime-requested on Android 13+ inside `MainActivity` to display real-time theft, high-load, and device-offline notifications via `NotificationHelper`.

---

## 4. Content Rating & Target Audience

- **Target Age Group**: **18 and over** (Residential electricity account holders, utility engineers, and grid administrators). Not directed at children under 13; **No** appeal-to-children declaration.
- **Content Rating Questionnaire Guidance**:
  - Category: **Utility, Productivity, Communication, or Other**
  - Violence / Sexual Content / Profanity / Controlled Substances / Gambling: **None / No**
  - User-generated public content / unrestricted social sharing: **No** (Copilot AI chat is private 1-on-1 utility assistance; field incident notes are restricted to authenticated Utility Officers).
  - Location sharing with other users: **No** (Map displays fixed grid meters and transformers).
  - Result: Expected **Everyone / PEGI 3**.

---

## 5. Third-Party SDK Inventory

All dependencies pinned cleanly in `apps/android/gradle/libs.versions.toml`:
- AndroidX (`AppCompat`, `Material 3`, `Lifecycle`, `Navigation`, `Room`, `Security-Crypto`, `WorkManager`, `Credentials`)
- Square (`Retrofit 2.11.0`, `OkHttp 4.12.0`, `Gson 2.11.0`)
- `io.socket:socket.io-client:2.1.2`
- `com.github.PhilJay:MPAndroidChart:v3.1.0`
- `com.airbnb.android:lottie:6.6.6`
- Google Play Services (`play-services-maps:19.1.0`, `play-services-location:21.3.0`, `googleid:1.1.1`)
- Firebase (`firebase-bom:33.10.0`, `firebase-messaging` — `com.google.gms.google-services` applied conditionally when `google-services.json` exists).
