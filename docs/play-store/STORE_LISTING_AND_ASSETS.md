# PowerGuard — Google Play Store Listing & Visual Assets

## 1. Core Store Listing Metadata

- **Application Name**: `PowerGuard`
- **Package Name (`applicationId`)**: `com.powerguard.app`
- **App Category**: `Tools` *(Secondary / alternative: `Productivity`)*
- **Suggested Tags**: `Electricity Monitor`, `Smart Grid`, `Energy Analytics`, `Utility`, `Power Meter`
- **Contains Ads**: `No`
- **In-App Purchases**: `No`

### Short Description (73 / 80 characters)
```text
Smart grid energy monitor with live telemetry, AI billing & theft alerts.
```

### Full Description (Accurate to Implemented Features Only)
```text
PowerGuard brings real-time electricity monitoring, theft anomaly alerts, and role-based grid operations to Android.

Built natively for speed and security, PowerGuard supports three distinct operational portals depending on your account role:

• Consumer Portal
  - Live electrical telemetry: Voltage (V), Current (A), Power (kW), Energy (kWh), Frequency (Hz), and Power Factor.
  - Clear data provenance badges distinguishing live hardware readings (PZEM-004T), estimated analytics, and offline Room-cached snapshots.
  - Daily, weekly, and monthly consumption charts powered by native interactive graphs.
  - Monthly bill summaries, AI-predicted next bill comparison charts, tariff breakdown, and an energy efficiency score.
  - AI energy recommendations and interactive AI Copilot chat for billing and peak-load insights.
  - Instant theft and grid anomaly alerts with Light and Deep Navy Dark themes.

• Utility Officer Portal
  - Grid operations KPIs, feeder theft trend analytics, and one-tap CSV alert export.
  - Searchable consumer directory and smart meter telemetry inspector.
  - Real-time theft and anomaly alert triage (Investigate, Resolve, or escalate to a Field Incident).
  - Transformer load health monitoring and geographic risk map powered by Google Maps.
  - Field incident workflow with priority filtering and investigation notes.

• Admin Control Center
  - System-wide analytics, risk distribution breakdown, and application/infrastructure health telemetry.
  - User, consumer, and officer account management (search, role filter, suspend/activate).
  - Smart meter device fleet controls (remote restart trigger, heartbeat/connection logs, maintenance status).
  - Security audit logs and global system configuration viewer.

Security & Account Controls
- Release builds enforce HTTPS transport via Android Network Security Config.
- Authentication tokens are stored locally using Android Keystore-backed EncryptedSharedPreferences.
- Supports email/password, Google Sign-In (when configured), Phone OTP verification, password reset, and self-service in-app account deletion under Profile -> Delete Account.

Requires an active PowerGuard backend deployment and authorized account credentials.
```

---

## 2. Graphic & Screenshot Assets (`docs/play-store/assets/`)

- **App Icon (512 × 512 px PNG)**: `docs/play-store/assets/app_icon_512.png`
- **Feature Graphic (1024 × 500 px PNG)**: `docs/play-store/assets/feature_graphic_1024x500.png`
- **Phone Screenshots (1080 × 2400 px PNGs captured on Pixel 7 API 36 emulator)**:
  1. `docs/play-store/assets/screenshots/01_onboarding.png` — Branded MotionLayout onboarding walkthrough
  2. `docs/play-store/assets/screenshots/02_login.png` — Deep Navy Material 3 authentication screen (Email, Google Sign-In, Phone OTP)
  3. `docs/play-store/assets/screenshots/03_consumer_overview.png` — Consumer Energy Overview KPIs, Efficiency Score & Alerts
  4. `docs/play-store/assets/screenshots/04_consumer_analytics.png` — Consumer Consumption Trends & AI Recommendations
  5. `docs/play-store/assets/screenshots/05_consumer_live.png` — Real-Time Power Curve & Telemetry History
  6. `docs/play-store/assets/screenshots/06_utility_overview.png` — Utility Officer Grid Operations & Theft Trend Analytics
  7. `docs/play-store/assets/screenshots/07_utility_alerts.png` — Theft & Grid Alert Triage Console
  8. `docs/play-store/assets/screenshots/08_admin_overview.png` — Admin Platform Command Center & Risk Distribution

---

## 3. Developer Contact & URLs (Fill Before Play Console Submission)

Replace the bracketed fields with your live deployed domain and developer contact details:

- **Developer / Organization Name**: `[OWNER_OR_COMPANY_NAME]`
- **Developer Support Email**: `[SUPPORT_EMAIL@DOMAIN]` *(Required by Google Play)*
- **Developer Website / Support URL**: `[https://YOUR_VERCEL_OR_CUSTOM_DOMAIN]`
- **Privacy Policy URL**: `[https://YOUR_VERCEL_OR_CUSTOM_DOMAIN/privacy]` *(Implemented at `apps/web/src/app/privacy/page.tsx`)*
- **Account Deletion URL**: `[https://YOUR_VERCEL_OR_CUSTOM_DOMAIN/account-deletion]` *(Implemented at `apps/web/src/app/account-deletion/page.tsx`)*

---

## 4. Play Console App Access Instructions (For Google Reviewers)

Because PowerGuard requires login before showing operational dashboards:

1. In **Play Console -> App content -> App access**, select **"All or some functionality in my app is restricted"**.
2. Provide non-expired reviewer demo credentials backed by your live production database (never commit real production passwords to Git):
   - **Consumer Reviewer Account**: Role `CONSUMER` — demonstrates Overview, Live Telemetry, Analytics, Billing, Profile & Account Deletion.
   - **Utility Officer Reviewer Account** *(optional secondary test instructions)*: Role `UTILITY_OFFICER` — demonstrates Grid Operations, Theft Alert Triage, Risk Map & Field Incidents.
3. Explain clearly that **Google Sign-In** and **Phone OTP** can also be tested once `GOOGLE_WEB_CLIENT_ID` and Twilio credentials are active on your production deployment.
