import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy | AuraSmm",
  description:
    "Official Privacy Policy for AuraSmm (https://aurasmm.tech), detailing personal and Google OAuth user data collection, Limited Use compliance, security, retention, sharing, and deletion rights.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#FAF9F5] text-[#111413] py-12 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto bg-white rounded-3xl border border-[#E4E0D3] p-6 sm:p-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E4E0D3] pb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#5E8C1F]">
              AuraSmm Official Legal &amp; Privacy Disclosure
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
              Privacy Policy for AuraSmm
            </h1>
            <p className="text-xs text-[#5B625F] mt-1">
              Effective Date: December 4, 2026 • Last Updated: December 4, 2026 • Website:{" "}
              <a href="https://aurasmm.tech" className="underline text-[#111413]">
                https://aurasmm.tech
              </a>
            </p>
          </div>
          <Link
            href="/"
            className="px-4 py-2 rounded-xl bg-[#111413] text-[#D4F04F] text-xs font-bold hover:opacity-90 shrink-0 self-start sm:self-auto"
          >
            Back to AuraSmm Home
          </Link>
        </div>

        <section className="space-y-2.5 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">1. Identity &amp; Scope</h2>
          <p>
            This Privacy Policy explains how <strong>AuraSmm</strong> (&ldquo;AuraSmm&rdquo;,
            &ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;us&rdquo;), the operator of{" "}
            <a href="https://aurasmm.tech" className="underline font-medium text-[#111413]">
              https://aurasmm.tech
            </a>
            , accesses, collects, uses, stores, protects, shares, retains, and deletes personal
            information and Google user data when you use our web application, authentication
            services, wallet deposit system, and API.
          </p>
          <p>
            By creating an account, signing in with Google, or using AuraSmm, you acknowledge the
            practices described in this Privacy Policy.
          </p>
        </section>

        <section className="space-y-3 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">
            2. Google User Data Accessed &amp; Purpose
          </h2>
          <p>
            When you choose &ldquo;Continue with Google&rdquo; on AuraSmm, we use Google OAuth 2.0
            with PKCE (Proof Key for Code Exchange) and request only the minimum non-sensitive
            identity scopes required for authentication:
          </p>

          <div className="overflow-x-auto rounded-2xl border border-[#E4E0D3]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#FAF9F5] text-[#111413] font-bold">
                <tr>
                  <th className="p-3 border-b border-[#E4E0D3]">Google Scope / Data</th>
                  <th className="p-3 border-b border-[#E4E0D3]">Exact Data Accessed</th>
                  <th className="p-3 border-b border-[#E4E0D3]">Purpose &amp; Usage</th>
                  <th className="p-3 border-b border-[#E4E0D3]">Retention</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E0D3]">
                <tr>
                  <td className="p-3 font-mono text-[11px]">openid</td>
                  <td className="p-3">Unique Google Account Subject ID</td>
                  <td className="p-3">
                    Uniquely links your Google login to your AuraSmm account without creating
                    duplicate profiles.
                  </td>
                  <td className="p-3">Until account deletion</td>
                </tr>
                <tr>
                  <td className="p-3 font-mono text-[11px]">email</td>
                  <td className="p-3">Primary verified email address</td>
                  <td className="p-3">
                    Account identification, login verification, security alerts, and customer
                    support correspondence.
                  </td>
                  <td className="p-3">Until account deletion</td>
                </tr>
                <tr>
                  <td className="p-3 font-mono text-[11px]">profile</td>
                  <td className="p-3">Display name &amp; profile picture URL</td>
                  <td className="p-3">
                    Displays your name/avatar in your AuraSmm dashboard header and profile
                    settings.
                  </td>
                  <td className="p-3">Until account deletion</td>
                </tr>
              </tbody>
            </table>
          </div>

          <p>
            We do <strong>not</strong> request or access Gmail, Google Drive, Google Contacts,
            Google Calendar, YouTube private data, or any sensitive or restricted Google API scopes.
          </p>
        </section>

        <section className="space-y-2.5 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">
            3. Other Information We Collect Directly
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Standard Account Registration Data:</strong> If you register without Google,
              we collect your chosen username, email address, and a cryptographically hashed
              password (never stored in plain text).
            </li>
            <li>
              <strong>Authentication, Device &amp; Security Logs:</strong> Session identifiers,
              optional WebAuthn passkey public keys, IP addresses, browser user-agent strings, and
              login timestamps used strictly for session management, rate limiting, and fraud
              prevention.
            </li>
            <li>
              <strong>Wallet, Deposit &amp; Billing Metadata:</strong> Selected deposit method
              (Binance Pay or supported USDT/USDC networks), invoice amounts, deposit addresses,
              submitted transaction IDs (TxIDs / Binance Pay Order IDs), and wallet credit ledger
              history. We do not collect or store credit card numbers or private wallet keys.
            </li>
            <li>
              <strong>Order &amp; API Usage Data:</strong> Public target URLs, requested quantities,
              delivery schedules, and API keys generated by you inside your AuraSmm account.
            </li>
          </ul>
        </section>

        <section className="space-y-2.5 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">
            4. Google API Services User Data Policy &amp; Limited Use Compliance
          </h2>
          <p>
            AuraSmm&apos;s use and transfer to any other app of information received from Google
            APIs will adhere to the{" "}
            <a
              href="https://developers.google.com/terms/api-services-user-data-policy"
              target="_blank"
              rel="noreferrer"
              className="underline font-medium text-[#111413]"
            >
              Google API Services User Data Policy
            </a>
            , including the Limited Use requirements. Specifically:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              Google user data is used solely to provide and improve AuraSmm&apos;s user-facing
              authentication and account management functionality.
            </li>
            <li>
              We never transfer or sell Google user data to third-party data brokers, advertisers,
              or analytics networks.
            </li>
            <li>
              We never use Google user data to serve personalized advertisements or train
              generalized AI/machine-learning models.
            </li>
            <li>
              Human access to Google user data is strictly prohibited except with your explicit
              consent for a support request, for security/abuse investigation, or to comply with
              applicable law.
            </li>
          </ul>
        </section>

        <section className="space-y-2.5 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">
            5. Third-Party Sharing &amp; Service Providers
          </h2>
          <p>
            We do <strong>not</strong> sell, rent, or trade your personal data. Information is
            shared only with essential technical processors strictly needed to run AuraSmm:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Hosting &amp; Database Infrastructure:</strong> Our dedicated Linux VPS and
              PostgreSQL database store your account and order records under strict firewall and
              access controls.
            </li>
            <li>
              <strong>Bot &amp; Rate-Limit Protection:</strong> Cloudflare Turnstile (form
              verification) and Upstash Redis (rate-limiting counters) process IP/challenge tokens
              to block automated abuse.
            </li>
            <li>
              <strong>Payment Verification:</strong> Binance APIs (read-only deposit history and
              Binance Pay history lookups) are queried only with your submitted TxID / Order ID to
              verify and credit your deposit.
            </li>
            <li>
              <strong>Order Fulfillment Providers:</strong> Downstream SMM API providers receive
              only the public target link and service quantity you submit—never your Google email,
              name, or personal credentials.
            </li>
            <li>
              <strong>Legal Requirements:</strong> We may disclose information if required by law,
              subpoena, or valid governmental request.
            </li>
          </ul>
        </section>

        <section className="space-y-2.5 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">
            6. Data Protection &amp; Security Mechanisms
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Encryption in Transit:</strong> All traffic to https://aurasmm.tech is
              encrypted via HTTPS/TLS with HTTP Strict Transport Security (HSTS) enabled.
            </li>
            <li>
              <strong>Secure Authentication:</strong> Google OAuth uses PKCE + cryptographic state
              validation; session tokens are stored in HTTP-only, Secure, SameSite cookies;
              passwords are stored using strong one-way hashing.
            </li>
            <li>
              <strong>Access Control &amp; Isolation:</strong> Database access is restricted to
              localhost on our private server behind a UFW firewall, and admin endpoints enforce
              role-based access control.
            </li>
          </ul>
        </section>

        <section className="space-y-2.5 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">
            7. Data Retention, Deletion &amp; User Rights
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Retention Schedule:</strong> Account profile data (including Google email,
              name, and avatar) is retained while your account is active. Temporary authentication
              sessions expire automatically (within 7–30 days), and rate-limit logs expire within
              hours.
            </li>
            <li>
              <strong>Revoking Google OAuth Access:</strong> You can disconnect AuraSmm from your
              Google account at any time via{" "}
              <a
                href="https://myaccount.google.com/permissions"
                target="_blank"
                rel="noreferrer"
                className="underline font-medium text-[#111413]"
              >
                https://myaccount.google.com/permissions
              </a>
              .
            </li>
            <li>
              <strong>Access, Correction &amp; Deletion Requests:</strong> You may request access
              to, correction of, or permanent deletion of your account and all associated Google
              user data by emailing{" "}
              <a href="mailto:boycreap@gmail.com" className="font-semibold underline text-[#111413]">
                boycreap@gmail.com
              </a>{" "}
              from your registered email address. Verified deletion requests are completed within
              7 business days (except minimal financial/anti-fraud audit logs where legally
              required).
            </li>
          </ul>
        </section>

        <section className="space-y-2.5 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">
            8. Children&apos;s Privacy &amp; Policy Updates
          </h2>
          <p>
            AuraSmm is not intended for children under the age of 18, and we do not knowingly
            collect personal information from minors. If we change how we collect or use Google
            user data, we will update this Privacy Policy with a new effective date and notify
            users via our website notice before the changes take effect.
          </p>
        </section>

        <div className="pt-5 border-t border-[#E4E0D3] flex flex-wrap items-center justify-between gap-3 text-xs text-[#5B625F]">
          <span>
            Privacy Contact:{" "}
            <a href="mailto:boycreap@gmail.com" className="font-semibold text-[#111413] underline">
              boycreap@gmail.com
            </a>{" "}
            • AuraSmm (aurasmm.tech)
          </span>
          <Link href="/terms" className="font-semibold text-[#111413] underline">
            Terms of Service →
          </Link>
        </div>
      </div>
    </main>
  );
}
