import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy | AuraSmm",
  description:
    "Comprehensive Privacy Policy for AuraSmm (https://aurasmm.tech), detailing personal data collection, Google OAuth user data usage, Limited Use compliance, storage, security, and deletion rights.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#FAF9F5] text-[#111413] py-12 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-[#E4E0D3] p-6 sm:p-10 space-y-7">
        <div className="flex items-center justify-between gap-4 border-b border-[#E4E0D3] pb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#5E8C1F]">
              AuraSmm Legal &amp; Compliance
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
              Privacy Policy
            </h1>
            <p className="text-xs text-[#5B625F] mt-1">
              Effective Date: December 4, 2026 • Application: AuraSmm (https://aurasmm.tech)
            </p>
          </div>
          <Link
            href="/"
            className="px-3.5 py-2 rounded-xl bg-[#111413] text-[#D4F04F] text-xs font-bold hover:opacity-90 shrink-0"
          >
            Back to Home
          </Link>
        </div>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">1. Overview &amp; Scope</h2>
          <p>
            This Privacy Policy describes how <strong>AuraSmm</strong> (&ldquo;we&rdquo;,
            &ldquo;us&rdquo;, or &ldquo;our&rdquo;), operating at{" "}
            <a href="https://aurasmm.tech" className="underline font-medium text-[#111413]">
              https://aurasmm.tech
            </a>
            , collects, accesses, uses, stores, protects, and shares information when you visit our
            website, sign in with Google OAuth 2.0 or email/password, fund your wallet, or place
            orders through our platform and API.
          </p>
        </section>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">2. Information We Collect</h2>
          <p>We collect only the minimum information required to provide and secure our service:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Account &amp; Google Sign-In Information:</strong> When you authenticate using
              Google OAuth 2.0, we receive your Google account&apos;s primary email address, display
              name, and profile avatar URL via the standard <code>openid</code>,{" "}
              <code>email</code>, and <code>profile</code> scopes. If you register with a username
              and password, we store your username, email address, and a securely hashed password.
            </li>
            <li>
              <strong>Authentication &amp; Security Data:</strong> HTTP-only session tokens, WebAuthn
              passkey public keys (if enabled by you), IP addresses, user-agent strings, and login
              timestamps used to prevent brute-force attacks and unauthorized account access.
            </li>
            <li>
              <strong>Wallet, Payment &amp; Transaction Data:</strong> Deposit amounts, selected
              cryptocurrency networks or Binance Pay references, transaction IDs (TxIDs / Order
              IDs), invoice timestamps, and wallet ledger entries needed to verify and credit
              deposits accurately. We do not collect or store raw credit card numbers or private
              cryptocurrency keys.
            </li>
            <li>
              <strong>Order &amp; Campaign Data:</strong> Public social media links, target
              quantities, delivery schedules, and API request logs associated with orders you
              submit.
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">
            3. How We Use Collected Information
          </h2>
          <p>We use your information strictly for the following operational purposes:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Creating, authenticating, and maintaining your AuraSmm user account.</li>
            <li>
              Verifying wallet deposits (via Binance Pay or on-chain/Binance deposit records) and
              preventing duplicate or fraudulent transaction claims.
            </li>
            <li>Executing, scheduling, monitoring, and reporting on your submitted orders.</li>
            <li>
              Protecting the platform against spam, bots, and abuse (including Cloudflare Turnstile
              verification and rate limiting).
            </li>
            <li>Providing technical support and responding to inquiries sent to our support email.</li>
          </ul>
        </section>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">
            4. Google API Services User Data Policy &amp; Limited Use
          </h2>
          <p>
            AuraSmm&apos;s use and transfer of information received from Google APIs strictly adhere
            to the{" "}
            <a
              href="https://developers.google.com/terms/api-services-user-data-policy"
              target="_blank"
              rel="noreferrer"
              className="underline font-medium text-[#111413]"
            >
              Google API Services User Data Policy
            </a>
            , including the Limited Use requirements:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              We only request basic identity scopes (<code>openid</code>, <code>email</code>, and{" "}
              <code>profile</code>) solely to identify and sign you into your AuraSmm account.
            </li>
            <li>
              We do <strong>not</strong> access Gmail, Google Drive, Contacts, Calendar, or any
              sensitive or restricted Google scopes.
            </li>
            <li>
              We do <strong>not</strong> use Google user data for advertising, marketing profiling,
              data brokering, or training generalized AI/ML models.
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">
            5. Data Sharing &amp; Third-Party Processors
          </h2>
          <p>
            We do <strong>not</strong> sell, rent, or trade your personal data to third parties. Data
            is shared only with essential infrastructure and service providers as required to operate
            the platform:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Security &amp; Anti-Abuse:</strong> Cloudflare Turnstile for bot protection on
              login and registration forms, and Upstash Redis for rate-limiting enforcement.
            </li>
            <li>
              <strong>Payment Verification:</strong> Binance APIs (read-only deposit/Pay history
              queries) to confirm transaction IDs you submit for automatic wallet funding.
            </li>
            <li>
              <strong>Order Fulfillment:</strong> Downstream SMM service providers receive only the
              public target URL and requested quantity necessary to fulfill your order—never your
              Google email or personal identity.
            </li>
            <li>
              <strong>Legal Compliance:</strong> If required by applicable law, court order, or valid
              legal process.
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">
            6. Data Storage, Security &amp; Cookies
          </h2>
          <p>
            Your account and order data are stored in an access-controlled PostgreSQL database
            hosted on our dedicated server infrastructure. All traffic between your browser and
            https://aurasmm.tech is encrypted using HTTPS/TLS with HSTS enabled. We use essential
            HTTP-only session cookies solely to maintain your authenticated session.
          </p>
        </section>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">
            7. Data Retention &amp; Your Rights (Access, Correction, Deletion)
          </h2>
          <p>
            We retain your account profile for as long as your account remains active. You may
            exercise the following rights at any time:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Revoke Google Access:</strong> You can revoke AuraSmm&apos;s access to your
              Google account at any time via{" "}
              <a
                href="https://myaccount.google.com/permissions"
                target="_blank"
                rel="noreferrer"
                className="underline font-medium text-[#111413]"
              >
                Google Account Permissions
              </a>
              .
            </li>
            <li>
              <strong>Request Access, Export, or Deletion:</strong> Email{" "}
              <a href="mailto:boycreap@gmail.com" className="font-semibold underline text-[#111413]">
                boycreap@gmail.com
              </a>{" "}
              from your registered email address to request a copy, correction, or permanent deletion
              of your account and personal profile data. Financial ledger and fraud-prevention audit
              records may be retained where necessary for accounting or security compliance.
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">
            8. Children&apos;s Privacy &amp; Policy Updates
          </h2>
          <p>
            AuraSmm is not directed at individuals under 18 years of age, and we do not knowingly
            collect personal data from minors. We may update this Privacy Policy periodically; any
            updates will be posted on this page with a revised effective date.
          </p>
        </section>

        <div className="pt-4 border-t border-[#E4E0D3] flex flex-wrap items-center justify-between gap-3 text-xs text-[#5B625F]">
          <span>
            Data Controller / Support:{" "}
            <a href="mailto:boycreap@gmail.com" className="font-semibold text-[#111413] underline">
              boycreap@gmail.com
            </a>
          </span>
          <Link href="/terms" className="font-semibold text-[#111413] underline">
            Read Terms of Service →
          </Link>
        </div>
      </div>
    </main>
  );
}
