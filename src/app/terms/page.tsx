import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service | AuraSMM",
  description: "Terms of Service for using AuraSMM (https://aurasmm.tech).",
};

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-[#FAF9F5] text-[#111413] py-12 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-[#E4E0D3] p-6 sm:p-10 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-[#E4E0D3] pb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#5E8C1F]">
              AuraSMM Legal
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
              Terms of Service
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
          <h2 className="text-base font-bold text-[#111413]">1. Acceptance of Terms</h2>
          <p>
            By accessing or using AuraSMM (https://aurasmm.tech), you agree to be bound by these
            Terms of Service and our Privacy Policy.
          </p>
        </section>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">2. Services &amp; Orders</h2>
          <p>
            AuraSMM provides automated social media marketing and engagement delivery tools. Target
            links submitted for orders must be public and accurate.
          </p>
        </section>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">3. Wallet &amp; Deposits</h2>
          <p>
            Wallet funds added via Binance Pay or supported Crypto (USDT / USDC) networks are
            verified automatically and credited to your AuraSMM balance for platform services.
            Ensure you send the exact requested amount on the selected network.
          </p>
        </section>

        <section className="space-y-2 text-sm text-[#323835] leading-relaxed">
          <h2 className="text-base font-bold text-[#111413]">4. Contact</h2>
          <p>
            For any questions regarding these terms, contact{" "}
            <a href="mailto:boycreap@gmail.com" className="font-semibold underline text-[#111413]">
              boycreap@gmail.com
            </a>
            .
          </p>
        </section>

        <div className="pt-4 border-t border-[#E4E0D3] flex flex-wrap items-center justify-between gap-3 text-xs text-[#5B625F]">
          <span>Contact: boycreap@gmail.com</span>
          <Link href="/privacy" className="font-semibold text-[#111413] underline">
            Read Privacy Policy →
          </Link>
        </div>
      </div>
    </main>
  );
}
