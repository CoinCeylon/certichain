"use client";

import { useState } from "react";
import Link from "next/link";
import { Certificate, CERTIFICATE_HASH_SCHEMES, getCertificateHashScheme } from "@/lib/certificates";
import { getPreprodExplorerTxUrl } from "@/lib/cardano";
import { copyToClipboard, formatDate } from "@/lib/utils";
import { downloadStoredCertificatePdf } from "@/lib/certificate-pdf";

interface CertificateModalProps {
  certificate: Certificate | null;
  onClose: () => void;
}

export default function CertificateModal({
  certificate,
  onClose,
}: CertificateModalProps) {
  const [copied, setCopied] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  if (!certificate) return null;

  const handleDownloadPdf = async () => {
    if (!certificate) return;
    setIsDownloading(true);
    setDownloadError(null);
    try {
      await downloadStoredCertificatePdf(certificate);
    } catch (error) {
      setDownloadError(
        error instanceof Error ? error.message : "Could not generate the certificate PDF."
      );
    } finally {
      setIsDownloading(false);
    }
  };
  const handleCopyHash = async () => {
    const success = await copyToClipboard(certificate.hash);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      {/* Click outside backdrop */}
      <div className="fixed inset-0" onClick={onClose} />

      {/* Modal Dialog */}
      <div className="relative bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full p-6 sm:p-8 z-10 overflow-hidden">
        {/* Certificate Decorative Border */}
        <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-blue-600 via-sky-400 to-indigo-600" />

        {/* Modal Header */}
        <div className="flex items-start justify-between pb-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 font-bold">
              ₳
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Official Digital Credential
              </h2>
              <p className="text-xs text-slate-500">
                Cryptographic record identifier: {certificate.id}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            aria-label="Close modal"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Certificate Credential Body */}
        <div className="my-6 p-6 rounded-xl bg-gradient-to-b from-slate-50 to-white border border-slate-200/90 shadow-2xs relative">
          <div className="text-center space-y-1 mb-6">
            <span className="text-[11px] font-bold tracking-widest text-blue-600 uppercase">
              CertiChain Verified Credential
            </span>
            <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {certificate.studentName}
            </h3>
            <p className="text-xs text-slate-500">
              has successfully fulfilled all institutional criteria for
            </p>
            <p className="text-base sm:text-lg font-bold text-blue-800">
              {certificate.courseName}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs pt-4 border-t border-slate-200">
            <div>
              <span className="text-slate-400 font-semibold uppercase text-[10px] block">
                Issuing Institution
              </span>
              <span className="font-bold text-slate-800 text-sm">
                {certificate.institutionName}
              </span>
            </div>
            <div>
              <span className="text-slate-400 font-semibold uppercase text-[10px] block">
                Issue Date
              </span>
              <span className="font-bold text-slate-800 text-sm">
                {formatDate(certificate.issueDate)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 font-semibold uppercase text-[10px] block">
                Registration Status
              </span>
              <span
                className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-full text-[11px] mt-1 ${
                  certificate.registrationStatus === "Confirmed"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : certificate.registrationStatus === "Submitted"
                    ? "bg-amber-50 text-amber-700 border border-amber-200"
                    : certificate.registrationStatus === "Failed"
                    ? "bg-red-50 text-red-700 border border-red-200"
                    : "bg-slate-100 text-slate-700 border border-slate-200"
                }`}
              >
                {certificate.registrationStatus === "Confirmed"
                  ? "✓ Blockchain Confirmed"
                  : certificate.registrationStatus
                  ? certificate.registrationStatus
                  : "Local Demo"}
              </span>
            </div>
            <div>
              <span className="text-slate-400 font-semibold uppercase text-[10px] block">
                Target Network
              </span>
              <span className="font-semibold text-slate-800 text-xs mt-1 block">
                {certificate.blockchainNetwork || "Cardano Preprod"}
              </span>
            </div>
          </div>

          {certificate.transactionHash && (
            <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between gap-2 text-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Cardano Tx Hash
              </span>
              <a
                href={getPreprodExplorerTxUrl(certificate.transactionHash)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-blue-600 hover:text-blue-800 underline truncate max-w-sm"
              >
                {certificate.transactionHash} ↗
              </a>
            </div>
          )}

          {/* Cryptographic Hash Section */}
          <div className="mt-5 pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <svg className="w-3.5 h-3.5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                {getCertificateHashScheme(certificate) === CERTIFICATE_HASH_SCHEMES.PDF_SHA256 ? "SHA-256 PDF File Digest" : "SHA-256 Fields JSON Digest (Legacy)"}
              </span>
              <button
                type="button"
                onClick={handleCopyHash}
                className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 focus:outline-none"
              >
                {copied ? (
                  <span className="text-emerald-600 font-bold">✓ Copied!</span>
                ) : (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    Copy Hash
                  </>
                )}
              </button>
            </div>
            <div className="bg-slate-900 rounded-lg p-2.5 text-slate-300 font-mono text-[11px] break-all border border-slate-800 select-all">
              {certificate.hash}
            </div>
            <p className="text-[10px] text-slate-400">Hash scheme: {getCertificateHashScheme(certificate)}</p>
          </div>
        </div>

        {downloadError && <p className="mb-2 text-xs text-red-700">{downloadError}</p>}
        {/* Modal Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Close
          </button>
          {getCertificateHashScheme(certificate) === CERTIFICATE_HASH_SCHEMES.PDF_SHA256 && (
            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={isDownloading}
              className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg border border-blue-200 text-blue-700 hover:bg-blue-50 disabled:opacity-50 transition-colors"
            >
              {isDownloading ? "Preparing PDF..." : "Download PDF"}
            </button>
          )}
          <Link
            href={`/verify?id=${encodeURIComponent(certificate.id)}`}
            onClick={onClose}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Verify Authenticity
          </Link>
        </div>
      </div>
    </div>
  );
}
