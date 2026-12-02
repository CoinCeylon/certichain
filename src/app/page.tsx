"use client";

import Link from "next/link";
import StatCard from "@/components/stat-card";
import CertificateTable from "@/components/certificate-table";
import { useCertificates } from "@/lib/certificates";

export default function DashboardPage() {
  const certificates = useCertificates();

  const totalCerts = certificates.length;
  const verifiedCerts = certificates.filter((c) => c.status === "Verified").length;
  const pendingCerts = certificates.filter((c) => c.status === "Pending").length;
  const recentCertificates = certificates.slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Top Banner / Welcome Action */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0b132b] via-[#1c2541] to-[#1e3a8a] text-white p-6 sm:p-8 shadow-md border border-slate-800 relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-10 pointer-events-none flex items-center justify-center">
          <svg className="w-96 h-96" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
          </svg>
        </div>

        <div className="max-w-2xl relative z-10 space-y-3">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-blue-500/20 text-sky-300 text-xs font-semibold border border-blue-400/30">
            <span>🛡️ UniHack 2026 Prototype</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Decentralized Credential Management
          </h2>
          <p className="text-slate-300 text-sm leading-relaxed">
            CertiChain empowers accredited universities and institutions to issue tamper-proof
            digital academic certificates. Cryptographic hashes protect student privacy while
            preparing for permanent anchor verification on Cardano.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <Link
              href="/issue"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm shadow-sm transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 4v16m8-8H4" />
              </svg>
              Issue New Certificate
            </Link>
            <Link
              href="/verify"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 border border-slate-700 font-semibold text-sm transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
              Verify Certificate
            </Link>
          </div>
        </div>
      </div>

      {/* Statistics Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <StatCard
          title="Total Certificates"
          value={totalCerts}
          subtitle="Registered in workspace"
          badge={{ text: "Active", variant: "blue" }}
          icon={
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          }
        />

        <StatCard
          title="Verified Certificates"
          value={verifiedCerts}
          subtitle="Validated local records"
          badge={{ text: "Verified", variant: "green" }}
          icon={
            <svg className="w-5 h-5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          }
        />

        <StatCard
          title="Pending Certificates"
          value={pendingCerts}
          subtitle="Awaiting blockchain batch"
          badge={{ text: "Pending", variant: "amber" }}
          icon={
            <svg className="w-5 h-5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
        />

        <StatCard
          title="Blockchain Network"
          value="Cardano"
          subtitle="Preprod Testnet Environment"
          badge={{ text: "Demo Mode", variant: "slate" }}
          icon={
            <span className="font-extrabold text-blue-600 text-lg">₳</span>
          }
        />
      </div>

      {/* Recent Certificates Section */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Recent Certificates
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              Latest credential issuances and registration activity
            </p>
          </div>
          <Link
            href="/certificates"
            className="text-xs sm:text-sm font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 self-start sm:self-auto"
          >
            <span>View all certificates</span>
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>

        <CertificateTable certificates={recentCertificates} />
      </div>

      {/* Information / Cardano Notice Box */}
      <div className="rounded-2xl bg-blue-50/80 border border-blue-100 p-5 sm:p-6 text-slate-700 flex flex-col md:flex-row items-start gap-4">
        <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs font-bold">
          ℹ
        </div>
        <div className="space-y-1.5 flex-1">
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            Cardano Preprod Architecture & Privacy Model
          </h4>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            CertiChain adheres to institutional data privacy standards. Student names, course details,
            and personal identification numbers are <strong>never stored directly on-chain</strong>.
            Instead, a deterministic <strong>SHA-256 cryptographic digest</strong> is computed client-side.
            In production, only this zero-knowledge hash is anchored into Cardano ledger transaction metadata.
          </p>
          <div className="pt-1 flex flex-wrap gap-4 text-xs font-semibold text-blue-700">
            <span>✓ Zero PII Stored On-Chain</span>
            <span>✓ SHA-256 Cryptographic Tamper-Proofing</span>
            <span>✓ Cardano Preprod Compatible</span>
          </div>
        </div>
      </div>
    </div>
  );
}
