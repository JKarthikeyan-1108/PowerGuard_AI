import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Account & Data Deletion | PowerGuard',
  description: 'How to delete your PowerGuard account and personal data',
};

export default function AccountDeletionPage() {
  return (
    <main className="min-h-screen bg-[#0B1120] text-slate-100 px-6 py-12">
      <div className="mx-auto max-w-3xl space-y-8 rounded-2xl border border-slate-800 bg-[#151E32] p-8 shadow-xl">
        <header className="space-y-2 border-b border-slate-800 pb-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            PowerGuard Account Controls
          </p>
          <h1 className="text-3xl font-bold text-white">Account &amp; Data Deletion</h1>
          <p className="text-sm text-slate-400">
            Self-service deletion instructions for <code>com.powerguard.app</code>.
          </p>
        </header>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">Option 1: Delete Directly In-App (Recommended)</h2>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Open the PowerGuard Android app and sign in to your account.</li>
            <li>Navigate to the <strong>Profile</strong> tab in bottom/rail navigation.</li>
            <li>Scroll to the bottom and tap <strong>Delete Account</strong>.</li>
            <li>Confirm the permanent deletion prompt (<code>DELETE /api/auth/me</code>).</li>
          </ol>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">What Is Deleted vs. Retained</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>Deleted Immediately:</strong> Your profile details (name, email, phone, password hash, Google link),
              active refresh/reset tokens, notification preferences, FCM push tokens, personal notifications, and local
              Android Keystore / Room cache data.
            </li>
            <li>
              <strong>Detached / Operational Records:</strong> Assigned smart meter hardware remains registered to the
              utility grid with your consumer link detached. For Utility Officer/Admin accounts that authored field
              incident reports, personal identifiers are permanently scrubbed while non-personal incident audit logs are
              preserved for grid integrity.
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">Option 2: Request Support Assistance</h2>
          <p>
            If you no longer have access to your device, send a deletion request from your registered email address to
            the support contact published on the PowerGuard Google Play Store listing. See also our{' '}
            <Link href="/privacy" className="text-emerald-400 underline hover:text-emerald-300">
              Privacy Policy
            </Link>
            .
          </p>
        </section>
      </div>
    </main>
  );
}
