# PowerGuard AI — Cross-Platform Flutter Client (`apps/flutter`)

Unified Flutter (Dart) application targeting **Android**, **iOS**, and **Web** (Vercel static hosting), integrating **Firebase Authentication** (Email/Password, Google Sign-In, Phone OTP), **Cloud Firestore** real-time streams, authenticated **Node.js + Express** HTTPS REST orchestration, and **`fl_chart`** analytics.

## Modules Implemented
1. **Authentication & Login** (`lib/screens/auth/login_screen.dart`): Email/Password, Consumer Registration, Google Sign-In (`signInWithPopup` on Web / Credential flow on mobile), Phone OTP, and Password Reset.
2. **Energy Monitoring Dashboard** (`lib/screens/dashboard/overview_screen.dart`): Linked meter KPIs, cumulative consumption, estimated billing, and `LIVE HARDWARE` vs `SIMULATED` provenance badges.
3. **Live Telemetry** (`lib/screens/live/live_telemetry_screen.dart`): Real-time RMS Voltage, Current, Power, Energy, Frequency, and Power Factor from Firestore `readings`.
4. **Historical Analytics** (`lib/screens/analytics/analytics_screen.dart`): Voltage/power factor summary + daily kWh bars.
5. **ML Anomaly Alerts** (`lib/screens/alerts/alerts_screen.dart`): Tiered Isolation Forest alerts (`NORMAL`, `SUSPICIOUS`, `HIGH_RISK`) explicitly framed as investigation candidates rather than proof of theft.
6. **Device Management** (`lib/screens/devices/devices_screen.dart`): Smart meter registration (`meters`) & Node.js API health check.
7. **Alert History & Triage** (`lib/screens/alerts/alerts_screen.dart`): Status filter (`ALL`, `OPEN`, `INVESTIGATING`, `RESOLVED`) & Utility Operator workflow buttons.
8. **Interactive Charts (`fl_chart`)** (`lib/widgets/energy_charts.dart`): `LivePowerLineChart` (`LineChart`) and `ConsumptionBarChart` (`BarChart`).

## Running Locally & Deploying
```bash
# Install dependencies & verify
flutter pub get
flutter analyze
flutter test

# Configure Android/iOS Firebase native keys via FlutterFire CLI
flutterfire configure --project=powerguard-3ef68 --android-package-name=com.powerguard.app

# Build Flutter Web for Vercel static hosting (`apps/flutter/vercel.json`)
flutter build web --release
```
