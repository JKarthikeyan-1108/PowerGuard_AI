import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Privacy Policy | PowerGuard',
  description: 'Privacy Policy and User Data Practices for PowerGuard Mobile & Web Platform',
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#0B1120] text-slate-100 px-6 py-12">
      <div className="mx-auto max-w-3xl space-y-8 rounded-2xl border border-slate-800 bg-[#151E32] p-8 shadow-xl">
        <header className="space-y-2 border-b border-slate-800 pb-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            PowerGuard Smart Grid Security
          </p>
          <h1 className="text-3xl font-bold text-white">Privacy Policy</h1>
          <p className="text-sm text-slate-400">
            Applies to the PowerGuard Android application (<code>com.powerguard.app</code>) and web platform.
          </p>
        </header>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">1. Data We Collect</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>Account &amp; Profile Information:</strong> Name, email address, phone number (when using OTP
              verification), and role (Consumer, Utility Officer, or Admin) used for authentication and access control.
            </li>
            <li>
              <strong>Electricity &amp; Smart Meter Telemetry:</strong> Voltage, current, active power, energy (kWh),
              frequency, power factor, billing history, and AI consumption/anomaly insights linked to your meter.
            </li>
            <li>
              <strong>Approximate &amp; Precise Location (Utility Features):</strong> Used strictly for Utility Officer
              transformer inspection and geographic risk mapping where permitted by the user.
            </li>
            <li>
              <strong>Device Notification Tokens &amp; Security Logs:</strong> Firebase Cloud Messaging (FCM) device
              tokens for theft/overload alerts, plus server authentication/audit logs (timestamps and IP address).
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">2. How Data Is Used &amp; Shared</h2>
          <p>
            Collected data is used exclusively to operate real-time electricity monitoring, theft detection, billing
            estimates, AI energy recommendations, field incident tracking, and push/in-app alert delivery. We do not sell
            personal data or serve third-party advertising. Infrastructure providers (Google Sign-In, Google Maps SDK,
            Firebase Cloud Messaging, and SMS OTP delivery when enabled) process only the fields required for those
            specific platform services.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">3. Security &amp; Storage</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Release Android builds require encrypted TLS/HTTPS transport (cleartext HTTP is disabled).</li>
            <li>
              Authentication access and refresh tokens on Android are stored locally inside Android Keystore-backed
              EncryptedSharedPreferences.
            </li>
            <li>Cloud backups and device-to-device transfers of local preference/cache files are disabled.</li>
          </ul>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">4. Account &amp; Data Deletion</h2>
          <p>
            You can permanently delete your account inside the PowerGuard Android app via{' '}
            <strong>Profile &rarr; Delete Account</strong>, or follow the instructions on our{' '}
            <Link href="/account-deletion" className="text-emerald-400 underline hover:text-emerald-300">
              Account &amp; Data Deletion page
            </Link>
            .
          </p>
        </section>

        <footer className="border-t border-slate-800 pt-6 text-xs text-slate-400">
          <p>
            Contact support using the developer support email listed on the PowerGuard Google Play Store listing for
            privacy inquiries or manual data requests.
          </p>
        </footer>
      </div>
    </main>
  );
}
