"use client";

import { useState } from "react";
import Link from "next/link";
import { Certificate, updateCertificate } from "@/lib/certificates";
import {
  checkCertificateRegistration,
  formatKoiosError,
  getPreprodExplorerTxUrl,
  type CertificateRegistrationCheck,
} from "@/lib/cardano";
import { formatDate, truncateHash } from "@/lib/utils";
import CertificateModal from "@/components/certificate-modal";

interface CertificateTableProps {
  certificates: Certificate[];
  emptyMessage?: string;
}

function getRegistrationDisplay(cert: Certificate) {
  if (cert.registrationStatus === "Confirmed") {
    return {
      label: "Blockchain Confirmed",
      badgeClass: "bg-emerald-50 text-emerald-700 border border-emerald-200",
      dotClass: "bg-emerald-500",
    };
  }
  if (cert.registrationStatus === "Submitted") {
    return {
      label: "Submitted – Waiting for blockchain confirmation",
      badgeClass: "bg-amber-50 text-amber-700 border border-amber-200",
      dotClass: "bg-amber-500",
    };
  }
  if (cert.registrationStatus === "Awaiting Signature") {
    return {
      label: "Awaiting Signature",
      badgeClass: "bg-blue-50 text-blue-700 border border-blue-200",
      dotClass: "bg-blue-500",
    };
  }
  if (cert.registrationStatus === "Failed") {
    return {
      label: "Registration Failed",
      badgeClass: "bg-red-50 text-red-700 border border-red-200",
      dotClass: "bg-red-500",
    };
  }
  if (cert.registrationStatus === "Draft") {
    return {
      label: "Draft (Local Only)",
      badgeClass: "bg-slate-100 text-slate-700 border border-slate-200",
      dotClass: "bg-slate-400",
    };
  }
  return {
    label: "Local Demo",
    badgeClass: "bg-slate-100 text-slate-600 border border-slate-200",
    dotClass: "bg-slate-400",
  };
}

export default function CertificateTable({
  certificates,
  emptyMessage = "No certificates found in registry.",
}: CertificateTableProps) {
  const [selectedCertificateId, setSelectedCertificateId] = useState<string | null>(null);
  const selectedCertificate =
    certificates.find((certificate) => certificate.id === selectedCertificateId) ?? null;  const [checkingCertificateId, setCheckingCertificateId] = useState<string | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<{
    certificateId: string;
    kind: "pending" | "error" | "confirmed";
    text: string;
    registryEntry?: Extract<CertificateRegistrationCheck, { status: "confirmed" }>["registryEntry"];
  } | null>(null);

  const refreshConfirmation = async (certificate: Certificate) => {
    if (!certificate.transactionHash || checkingCertificateId) return;
    setCheckingCertificateId(certificate.id);
    setConfirmationMessage({
      certificateId: certificate.id,
      kind: "pending",
      text: "Checking Preprod inclusion and certificate metadata...",
    });

    try {
      const result = await checkCertificateRegistration(certificate.transactionHash, certificate);
      if (result.status === "pending") {
        setConfirmationMessage({
          certificateId: certificate.id,
          kind: "pending",
          text: "Still pending in Koios. Retry shortly; the saved status was not changed.",
        });
      } else if (result.status === "invalid") {
        setConfirmationMessage({
          certificateId: certificate.id,
          kind: "error",
          text: result.message,
        });
      } else {
        const updated = updateCertificate(certificate.id, {
          registrationStatus: "Confirmed",
          status: "Verified",
          registeredAt: new Date().toISOString(),
        });
        setConfirmationMessage({
          certificateId: certificate.id,
          kind: updated ? "confirmed" : "error",
          text: !updated
            ? "Koios verified the transaction, but the saved certificate record could not be updated."
            : result.registryStatus === "manual_update_required"
              ? result.registryMessage ?? "Confirmed on-chain. Add the entry to the static registry and redeploy."
              : result.registryStatus === "conflict" || result.registryStatus === "unavailable"
                ? result.registryMessage ?? "Confirmed on-chain, but the static registry update needs attention."
                : `Confirmed in block ${result.blockHeight}; metadata matches this certificate.`,
          registryEntry: result.registryEntry,
        });
      }
    } catch (error) {
      setConfirmationMessage({
        certificateId: certificate.id,
        kind: "error",
        text: `${formatKoiosError(error, "Unable to query Koios Preprod.")} The saved status was not changed; retry when the service is available.`,
      });
    } finally {
      setCheckingCertificateId(null);
    }
  };
  if (certificates.length === 0) {
    return (
      <div className="text-center py-12 px-4 rounded-xl bg-slate-50/50 border border-dashed border-slate-300">
        <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-3">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <p className="text-sm font-semibold text-slate-700">{emptyMessage}</p>
        <p className="text-xs text-slate-500 mt-1">
          Issue a new certificate to begin tracking credentials.
        </p>
        <Link
          href="/issue"
          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors"
        >
          ＋ Issue Certificate
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto -mx-4 sm:mx-0">
        <div className="inline-block min-w-full align-middle">
          <div className="overflow-hidden border border-slate-200/90 rounded-xl bg-white shadow-2xs">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50/80">
                <tr>
                  <th scope="col" className="py-3.5 pl-4 pr-3 text-left text-xs font-bold uppercase tracking-wider text-slate-500 sm:pl-6">
                    Certificate ID
                  </th>
                  <th scope="col" className="px-3 py-3.5 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                    Student Name
                  </th>
                  <th scope="col" className="px-3 py-3.5 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                    Course
                  </th>
                  <th scope="col" className="px-3 py-3.5 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                    Institution
                  </th>
                  <th scope="col" className="px-3 py-3.5 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                    Issue Date
                  </th>
                  <th scope="col" className="px-3 py-3.5 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                    Registration
                  </th>
                  <th scope="col" className="px-3 py-3.5 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                    Tx Hash
                  </th>
                  <th scope="col" className="relative py-3.5 pl-3 pr-4 sm:pr-6 text-right text-xs font-bold uppercase tracking-wider text-slate-500">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {certificates.map((cert) => {
                  const reg = getRegistrationDisplay(cert);
                  return (
                    <tr key={cert.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Certificate ID */}
                      <td className="whitespace-nowrap py-4 pl-4 pr-3 text-sm font-bold text-blue-600 sm:pl-6 font-mono">
                        {cert.id}
                      </td>

                      {/* Student Name */}
                      <td className="whitespace-nowrap px-3 py-4 text-sm font-semibold text-slate-900">
                        {cert.studentName}
                      </td>

                      {/* Course */}
                      <td className="px-3 py-4 text-sm text-slate-600 max-w-xs truncate" title={cert.courseName}>
                        {cert.courseName}
                      </td>

                      {/* Institution */}
                      <td className="px-3 py-4 text-sm text-slate-600 max-w-xs truncate" title={cert.institutionName}>
                        {cert.institutionName}
                      </td>

                      {/* Issue Date */}
                      <td className="whitespace-nowrap px-3 py-4 text-xs font-medium text-slate-500">
                        {formatDate(cert.issueDate)}
                      </td>

                      {/* Blockchain Registration Status */}
                      <td className="px-3 py-4 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${reg.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${reg.dotClass}`} />
                            {reg.label}
                          </span>
                          {(cert.registrationStatus === "Submitted" || cert.registrationStatus === "Confirmed") && cert.transactionHash && (
                            <>
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                <span className="h-2.5 w-2.5 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" aria-hidden="true" />
                                Checking automatically
                              </span>
                              <button
                                type="button"
                                onClick={() => void refreshConfirmation(cert)}
                                disabled={checkingCertificateId !== null}
                                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                              >
                                {checkingCertificateId === cert.id
                                  ? "Checking..."
                                  : cert.registrationStatus === "Confirmed"
                                    ? "↻ Verify / Publish"
                                    : "↻ Check Koios"}
                              </button>
                            </>
                          )}
                        </div>
                        {confirmationMessage?.certificateId === cert.id && (
                          <div className={`mt-1 max-w-xs whitespace-normal text-[11px] ${confirmationMessage.kind === "error" ? "text-red-700" : confirmationMessage.kind === "confirmed" ? "text-emerald-700" : "text-slate-500"}`}>
                            <p>{confirmationMessage.text}</p>
                            {confirmationMessage.registryEntry && (
                              <div className="mt-2 space-y-1">
                                <pre className="max-h-32 overflow-auto rounded bg-slate-950 p-2 text-left text-[9px] text-slate-100">
                                  {JSON.stringify(confirmationMessage.registryEntry, null, 2)}
                                </pre>
                                <button
                                  type="button"
                                  onClick={() => void navigator.clipboard.writeText(JSON.stringify(confirmationMessage.registryEntry, null, 2))}
                                  className="rounded border border-slate-300 bg-white px-2 py-1 font-semibold text-slate-700"
                                >
                                  Copy registry JSON
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Transaction Hash & Explorer Link */}
                      <td className="whitespace-nowrap px-3 py-4 text-xs">
                        {cert.transactionHash ? (
                          <a
                            href={getPreprodExplorerTxUrl(cert.transactionHash)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={cert.transactionHash}
                            className="inline-flex items-center gap-1 font-mono text-blue-600 hover:text-blue-800 underline"
                          >
                            {truncateHash(cert.transactionHash, 6, 4)} ↗
                          </a>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="whitespace-nowrap py-4 pl-3 pr-4 text-right text-xs font-medium sm:pr-6">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedCertificateId(cert.id)}
                            className="px-2.5 py-1.5 rounded-md text-slate-700 bg-slate-100 hover:bg-slate-200 font-semibold transition-colors cursor-pointer"
                          >
                            View
                          </button>
                          <Link
                            href={`/verify?id=${encodeURIComponent(cert.id)}`}
                            className="px-2.5 py-1.5 rounded-md text-blue-700 bg-blue-50 hover:bg-blue-100 font-semibold transition-colors"
                          >
                            Verify
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Detail Credential Modal */}
      <CertificateModal
        certificate={selectedCertificate}
        onClose={() => setSelectedCertificateId(null)}
      />
    </>
  );
}
