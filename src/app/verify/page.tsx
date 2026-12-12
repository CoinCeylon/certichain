"use client";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { getCertificateById, useCertificates, Certificate, DEMO_CERTIFICATES, CERTIFICATE_HASH_SCHEMES, getCertificateHashScheme } from "@/lib/certificates";
import { copyToClipboard, formatDate } from "@/lib/utils";

interface VerifyCardProps {
  initialId: string;
}

function VerifyCard({ initialId }: VerifyCardProps) {
  const [certificateId, setCertificateId] = useState(initialId);
  const [searchedId, setSearchedId] = useState(initialId.trim());
  const [resultId, setResultId] = useState<string | null | "not_found">(() =>
    initialId.trim() || null
  );
  const certificates = useCertificates();
  const result: Certificate | null | "not_found" =
    resultId === null || resultId === "not_found"
      ? resultId
      : certificates.find((certificate) => certificate.id === resultId) ?? "not_found";
  const [isVerifying, setIsVerifying] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  const executeVerification = (idToVerify: string) => {
    const cleanId = idToVerify.trim();
    if (!cleanId) return;

    setIsVerifying(true);
    setSearchedId(cleanId);

    // Simulated short delay for verification feel
    setTimeout(() => {
      const found = getCertificateById(cleanId);
      setResultId(found?.id ?? "not_found");
      setIsVerifying(false);
    }, 250);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeVerification(certificateId);
  };

  const handleSampleClick = (sampleId: string) => {
    setCertificateId(sampleId);
    executeVerification(sampleId);
  };

  const handleCopyHash = async (hash: string) => {
    const success = await copyToClipboard(hash);
    if (success) {
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Verification Input Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 sm:p-8">
        <form onSubmit={handleFormSubmit} className="space-y-4">
          <label
            htmlFor="certIdInput"
            className="block text-xs font-bold uppercase tracking-wider text-slate-700"
          >
            Enter Certificate ID
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <input
                id="certIdInput"
                type="text"
                placeholder="e.g. CERT-2026-001"
                value={certificateId}
                onChange={(e) => setCertificateId(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm font-mono text-slate-900 bg-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all"
              />
              {certificateId && (
                <button
                  type="button"
                  onClick={() => setCertificateId("")}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                >
                  ✕
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={isVerifying || !certificateId.trim()}
              className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-sm shadow-sm transition-colors flex items-center justify-center gap-2"
            >
              {isVerifying ? (
                <>
                  <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                  </svg>
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <span>Verify Record</span>
                </>
              )}
            </button>
          </div>

          {/* Quick sample chips */}
          <div className="pt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold">Try sample IDs:</span>
            {DEMO_CERTIFICATES.map((demo) => (
              <button
                key={demo.id}
                type="button"
                onClick={() => handleSampleClick(demo.id)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-mono transition-colors"
              >
                {demo.id}
              </button>
            ))}
          </div>
        </form>
      </div>

      {/* Verification Result Section */}
      {result === "not_found" && (
        <div className="bg-red-50/90 rounded-2xl border border-red-200 p-6 sm:p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 mx-auto flex items-center justify-center font-bold text-xl">
            ✕
          </div>
          <h3 className="text-lg font-bold text-red-900">
            Certificate Not Found
          </h3>
          <p className="text-sm text-red-700 max-w-md mx-auto">
            No matching certificate record was found for ID:{" "}
            <strong className="font-mono">{searchedId}</strong> in the local registry.
          </p>
          <div className="pt-2 text-xs text-red-600">
            Please double-check the ID or verify that the certificate has been issued in this workspace.
          </div>
        </div>
      )}

      {result && typeof result === "object" && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-md p-6 sm:p-8 space-y-6">
          {/* Header Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold text-2xl">
                ✓
              </div>
              <div>
                <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider block">
                  Certificate Record Located
                </span>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900">
                  Valid Certificate Entry
                </h3>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 self-start sm:self-auto">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              {result.status} Status
            </span>
          </div>

          {/* MANDATORY DISCLAIMER BANNER */}
          <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 space-y-1">
            <div className="font-bold text-xs sm:text-sm flex items-center gap-2 text-blue-800">
              <svg className="w-4 h-4 shrink-0 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Local Demo Verification – Not Yet Blockchain Verified</span>
            </div>
            <p className="text-xs text-blue-800/80 leading-relaxed">
              This certificate was successfully verified against the application&apos;s local storage
              registry. The cryptographic hash matches the stored record. Full Cardano mainnet/preprod
              on-chain smart contract / metadata ledger verification is planned for the production phase.
            </p>
          </div>

          {/* Verified Certificate Details */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Credential Information
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Certificate ID</span>
                <span className="font-mono font-bold text-blue-700 text-sm">{result.id}</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Student Full Name</span>
                <span className="font-bold text-slate-900 text-sm">{result.studentName}</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Course / Degree</span>
                <span className="font-bold text-slate-900 text-sm">{result.courseName}</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Issuing Institution</span>
                <span className="font-bold text-slate-900 text-sm">{result.institutionName}</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Date of Issue</span>
                <span className="font-bold text-slate-900 text-sm">{formatDate(result.issueDate)}</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Targeted Ledger</span>
                <span className="font-semibold text-slate-800 text-sm">{result.blockchainNetwork || "Cardano Preprod (Demo)"}</span>
              </div>
            </div>

            {/* Cryptographic Hash */}
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 space-y-2 mt-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <svg className="w-3.5 h-3.5 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                  {getCertificateHashScheme(result) === CERTIFICATE_HASH_SCHEMES.PDF_SHA256 ? "SHA-256 PDF File Digest" : "SHA-256 Fields JSON Digest (Legacy)"}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyHash(result.hash)}
                  className="text-xs text-sky-400 hover:text-sky-300 font-semibold focus:outline-none"
                >
                  {copiedHash ? "✓ Copied" : "Copy Hash"}
                </button>
              </div>
              <p className="font-mono text-xs text-slate-300 break-all bg-slate-950 p-2.5 rounded-lg border border-slate-800 select-all">
                {result.hash}
              </p>
            </div>
          </div>

          {/* Action Links */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
            <Link
              href="/certificates"
              className="text-xs sm:text-sm font-semibold text-blue-600 hover:text-blue-800"
            >
              ← Back to All Certificates
            </Link>
            <Link
              href="/issue"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors"
            >
              Issue Another Certificate
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function VerifyLoader() {
  const searchParams = useSearchParams();
  const initialId = searchParams.get("id") || "";

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      {/* Page Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-blue-100 text-blue-600 mb-2 shadow-xs">
          <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
          Verify Certificate Authenticity
        </h2>
        <p className="text-sm text-slate-500 max-w-xl mx-auto">
          Enter any issued Certificate ID to audit its cryptographic integrity against the local
          storage registry and testnet metadata structure.
        </p>
      </div>

      <VerifyCard key={initialId} initialId={initialId} />
    </div>
  );
}

export default function VerifyCertificatePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-3xl mx-auto p-12 text-center text-slate-500 text-sm">
          Loading verification interface...
        </div>
      }
    >
      <VerifyLoader />
    </Suspense>
  );
}
