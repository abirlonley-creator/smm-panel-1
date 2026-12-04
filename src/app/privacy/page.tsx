import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy | AuraSMM",
  description:
    "Privacy Policy explaining how AuraSMM collects, uses, and protects your account, Google OAuth, and order information.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#FAF9F5] text-[#111413] py-12 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-[#E4E0D3] p-6 sm:p-10 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-[#E4E0D3] pb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#5E8C1F]">
              AuraSMM Legal
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
              Privacy Policy
            </h1>
            <p className="text-xs text-[#5B625F] mt-1">
              Last updated: December 4, 2026 • Domain: aurasmm.tech
            </p>
          </div>
          <Link
            href="/"
            className="px-3.5 py-2 rounded-xl bg-[#111413] text-[#D4F04F] text-xs font-bold hover:opacity-90"
          >
            Back to Home
          </Link>
        </div>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">1. Information We Collect</h2>
          <p>
            When you create an account or sign in to AuraSMM (https://aurasmm.tech), including via
            Google OAuth 2.0, we collect only the basic profile information needed to operate your
            account:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Your name and email address (and profile picture if provided by Google).</li>
            <li>Account authentication metadata (session cookies, passkeys, and login timestamps).</li>
            <li>
              Order details, wallet deposit records, transaction IDs (such as Binance Pay Order IDs
              or crypto deposit TxIDs), and support/audit logs required to fulfill your orders.
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">2. How We Use Your Information</h2>
          <p>We use your information strictly to:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Authenticate your account securely and prevent unauthorized access or abuse.</li>
            <li>Process wallet deposits, verify payments, and deliver requested SMM campaigns.</li>
            <li>Provide customer support and notify you of important order or account updates.</li>
          </ul>
          <p>
            We do <strong>not</strong> sell, rent, or trade your personal information or Google
            user data to third parties.
          </p>
        </section>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">3. Google OAuth Data Usage</h2>
          <p>
            AuraSMM only requests basic Google identity scopes (<code>openid</code>,{" "}
            <code>email</code>, and <code>profile</code>) solely for signing you into your AuraSMM
            account. We do not access your Gmail, Drive, Contacts, or any other Google Workspace
            data.
          </p>
        </section>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">4. Cookies &amp; Security</h2>
          <p>
            We use essential HTTP-only session cookies to keep you logged in and Cloudflare
            Turnstile to protect login and signup endpoints against automated abuse. All traffic is
            encrypted over HTTPS/TLS.
          </p>
        </section>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">5. Data Retention &amp; Deletion</h2>
          <p>
            You may request deletion of your account and personal profile data at any time by
            contacting our support team at{" "}
            <a href="mailto:boycreap@gmail.com" className="font-semibold underline text-[#111413]">
              boycreap@gmail.com
            </a>
            . Transaction and audit records required for fraud prevention or accounting may be
            retained as required.
          </p>
        </section>

        <div className="pt-4 border-t border-[#E4E0D3] flex flex-wrap items-center justify-between gap-3 text-xs text-[#5B625F]">
          <span>Contact: boycreap@gmail.com</span>
          <Link href="/terms" className="font-semibold text-[#111413] underline">
            Read Terms of Service →
          </Link>
        </div>
      </div>
    </main>
  );
}
