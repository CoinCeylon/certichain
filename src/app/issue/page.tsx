"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useWallet, useAddress, useNetwork } from "@meshsdk/react";
import {
  Certificate,
  RegistrationStatus,
  CERTIFICATE_HASH_SCHEMES,
  getCertificateById,
  getCertificateHashScheme,
  generateCertificateId,
  saveCertificate,
  updateCertificate,
} from "@/lib/certificates";
import {
  CERT_METADATA_LABEL,
  buildCertificateRegistrationMetadata,
  checkCertificateRegistration,
  buildMetadataTransaction,
  getPreprodExplorerTxUrl,
  formatLovelaceToAda,
  formatKoiosError,
} from "@/lib/cardano";
import {
  downloadCertificatePdf,
  downloadStoredCertificatePdf,
  generateCertificatePdf,
  getCertificateVerificationUrl,
} from "@/lib/certificate-pdf";
import { copyToClipboard } from "@/lib/utils";

export default function IssueCertificatePage() {
  const today = new Date().toISOString().split("T")[0];

  const { connected, name, wallet } = useWallet();
  const bech32Address = useAddress();
  const networkId = useNetwork();

  const [studentName, setStudentName] = useState("");
  const [courseName, setCourseName] = useState("");
  const [institutionName, setInstitutionName] = useState("");
  const [issueDate, setIssueDate] = useState(today);

  const [isPreparing, setIsPreparing] = useState(false);
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [issuedCertificate, setIssuedCertificate] = useState<Certificate | null>(null);

  // Cardano transaction preparation & submission state
  const [isBuildingTx, setIsBuildingTx] = useState(false);
  const [isSigningOrSubmitting, setIsSigningOrSubmitting] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [txError, setTxError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const [unsignedTx, setUnsignedTx] = useState<string | null>(null);
  const [estimatedFee, setEstimatedFee] = useState<string | null>(null);
  const [utxoCount, setUtxoCount] = useState<number | null>(null);
  const [totalLovelace, setTotalLovelace] = useState<string | null>(null);

  const [copiedId, setCopiedId] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);
  const [copiedTxHash, setCopiedTxHash] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [pdfDownloadError, setPdfDownloadError] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const syncIssuedCertificate = () => {
      setIssuedCertificate((current) => {
        if (!current) return current;
        const latest = getCertificateById(current.id);
        if (
          latest &&
          (latest.registrationStatus !== current.registrationStatus ||
            latest.transactionHash !== current.transactionHash ||
            latest.registeredAt !== current.registeredAt ||
            latest.status !== current.status)
        ) {
          return latest;
        }
        return current;
      });
    };
    window.addEventListener("certichain-update", syncIssuedCertificate);
    window.addEventListener("storage", syncIssuedCertificate);
    return () => {
      window.removeEventListener("certichain-update", syncIssuedCertificate);
      window.removeEventListener("storage", syncIssuedCertificate);
    };
  }, []);

  const isMainnet =
    networkId === 1 || (Boolean(bech32Address) && bech32Address!.startsWith("addr1"));
  const isTestnet =
    connected &&
    networkId === 0 &&
    (!bech32Address || bech32Address.startsWith("addr_test1"));

  const validate = () => {
    const errs: { [key: string]: string } = {};
    if (!studentName.trim()) {
      errs.studentName = "Student full name is required.";
    }
    if (!courseName.trim()) {
      errs.courseName = "Course or degree title is required.";
    }
    if (!institutionName.trim()) {
      errs.institutionName = "Issuing institution name is required.";
    }
    if (!issueDate.trim()) {
      errs.issueDate = "Issue date is required.";
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const prepareCardanoTx = async (cert: Certificate) => {
    setTxError(null);
    setUnsignedTx(null);
    setEstimatedFee(null);

    if (!connected || !wallet) {
      setTxError("Lace Wallet is not connected. Connect Lace in the header to prepare the Cardano registration transaction.");
      return;
    }

    if (isMainnet || !isTestnet) {
      setTxError("Mainnet or unverified network detected. Please switch your Lace Wallet to Cardano Preprod.");
      return;
    }

    setIsBuildingTx(true);
    try {
      const hashScheme = getCertificateHashScheme(cert);
      if (hashScheme === CERTIFICATE_HASH_SCHEMES.PDF_SHA256) {
        if (!cert.verificationUrl) {
          throw new Error("The PDF certificate is missing its saved verification URL.");
        }
        const regeneratedPdf = await generateCertificatePdf(cert, cert.verificationUrl);
        if (regeneratedPdf.sha256 !== cert.hash) {
          throw new Error("The generated PDF bytes do not match the stored PDF_SHA256 digest. Registration was not prepared.");
        }
      }
      const metadata = buildCertificateRegistrationMetadata(cert.id, cert.hash, hashScheme);
      const built = await buildMetadataTransaction(
        wallet,
        CERT_METADATA_LABEL,
        metadata
      );

      if (!isMountedRef.current) return;
      setUnsignedTx(built.unsignedTx);
      setEstimatedFee(built.estimatedFee);
      setUtxoCount(built.utxoCount);
      setTotalLovelace(built.totalLovelace);
    } catch (err) {
      if (!isMountedRef.current) return;
      setTxError(
        formatKoiosError(
          err,
          "Failed to prepare Cardano transaction. Ensure Lace has Preprod tADA and try again."
        )
      );
    } finally {
      if (isMountedRef.current) {
        setIsBuildingTx(false);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsPreparing(true);
    setTxError(null);
    setStatusNote(null);

    try {
      const certId = generateCertificateId();
      const certificateData = {
        id: certId,
        studentName: studentName.trim(),
        courseName: courseName.trim(),
        institutionName: institutionName.trim(),
        issueDate: issueDate.trim(),
      };
      const verificationUrl = getCertificateVerificationUrl(certId);
      const pdf = await generateCertificatePdf(certificateData, verificationUrl);
      const newCertificate: Certificate = {
        ...certificateData,
        hash: pdf.sha256,
        hashScheme: CERTIFICATE_HASH_SCHEMES.PDF_SHA256,
        verificationUrl,
        status: "Pending",
        blockchainNetwork: "Cardano Preprod",
        registrationStatus: "Draft",
      };

      saveCertificate(newCertificate);
      setIssuedCertificate(newCertificate);
      downloadCertificatePdf(pdf.bytes, certId);
      await prepareCardanoTx(newCertificate);
    } catch (err) {
      console.error("Error creating PDF certificate:", err);
      setErrors({
        form:
          err instanceof Error
            ? err.message
            : "Failed to generate the PDF certificate and SHA-256 digest.",
      });
    } finally {
      setIsPreparing(false);
    }
  };
  const checkAndApplyConfirmation = async (certificate: Certificate) => {
    try {
      const result = await checkCertificateRegistration(certificate.transactionHash!, certificate);

      if (result.status === "pending") {
        if (isMountedRef.current) {
          setStatusNote("Transaction is not yet indexed by Koios. It remains Submitted; retry in 10–15 seconds.");
        }
        return;
      }
      if (result.status === "invalid") {
        if (isMountedRef.current) {
          setStatusNote(null);
          setTxError(result.message);
        }
        return;
      }

      const confirmedCert = updateCertificate(certificate.id, {
        registrationStatus: "Confirmed",
        status: "Verified",
        registeredAt: new Date().toISOString(),
      });
      if (!confirmedCert) {
        if (isMountedRef.current) {
          setTxError("Koios verified this transaction, but the saved certificate record could not be updated.");
        }
        return;
      }

      if (isMountedRef.current) {
        setIssuedCertificate(confirmedCert);
        setTxError(null);
        setStatusNote(
          result.registryStatus &&
            result.registryStatus !== "stored" &&
            result.registryStatus !== "already_exists"
            ? `${result.registryMessage ?? "The on-chain registration was verified, but the static registry needs attention."} The transaction remains confirmed.`
            : `Confirmed in block ${result.blockHeight}; metadata label ${CERT_METADATA_LABEL} matches this certificate.`
        );
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setStatusNote("The certificate remains Submitted. Retry the Koios check when the service is available.");
      setTxError(
        formatKoiosError(
          err,
          "Unable to query Koios Preprod right now. The transaction has not been marked Failed. Please retry shortly."
        )
      );
    }
  };
  const handleRegisterOnCardano = async () => {
    if (!issuedCertificate || !wallet || !connected) return;

    // Prevent accidental duplicate registration
    if (
      issuedCertificate.registrationStatus === "Submitted" ||
      issuedCertificate.registrationStatus === "Confirmed"
    ) {
      return;
    }

    if (isMainnet || !isTestnet) {
      setTxError("Mainnet or unverified network detected. Switch Lace to Cardano Preprod before signing.");
      return;
    }

    if (!unsignedTx) {
      await prepareCardanoTx(issuedCertificate);
      return;
    }

    setTxError(null);
    setStatusNote(null);
    setIsSigningOrSubmitting(true);

    // Update status to Awaiting Signature
    const awaiting = updateCertificate(issuedCertificate.id, {
      registrationStatus: "Awaiting Signature",
    });
    if (awaiting) setIssuedCertificate(awaiting);

    try {
      // 1. Request explicit user signature in Lace
      const signedTx = await wallet.signTxReturnFullTx(unsignedTx, false);

      // 2. Submit signed transaction to Cardano Preprod via Lace
      const submittedHash = await wallet.submitTx(signedTx);

      // 3. Save txHash & Submitted status (NOT Confirmed yet!)
      const submittedCert = updateCertificate(issuedCertificate.id, {
        transactionHash: submittedHash,
        registrationStatus: "Submitted",
      });
      if (isMountedRef.current) {
        if (submittedCert) setIssuedCertificate(submittedCert);
        setUnsignedTx(null);
        setStatusNote(
          "Submitted – waiting for blockchain confirmation. Automatic Koios checks are running."
        );
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      const failedCert = updateCertificate(issuedCertificate.id, {
        registrationStatus: "Failed",
      });
      if (failedCert) setIssuedCertificate(failedCert);

      setTxError(
        formatKoiosError(
          err,
          "Transaction signing or submission was rejected or failed. Your certificate data is preserved safely—you can retry."
        )
      );
    } finally {
      if (isMountedRef.current) {
        setIsSigningOrSubmitting(false);
      }
    }
  };

  const handleRefreshConfirmation = async () => {
    if (!issuedCertificate?.transactionHash || isCheckingStatus) return;

    setIsCheckingStatus(true);
    setTxError(null);
    setStatusNote("Checking transaction inclusion and certificate metadata with Koios Preprod...");

    try {
      await checkAndApplyConfirmation(issuedCertificate);
    } finally {
      if (isMountedRef.current) {
        setIsCheckingStatus(false);
      }
    }
  };
  const handleResetForm = () => {
    setStudentName("");
    setCourseName("");
    setInstitutionName("");
    setIssueDate(today);
    setErrors({});
    setIssuedCertificate(null);
    setUnsignedTx(null);
    setEstimatedFee(null);
    setUtxoCount(null);
    setTotalLovelace(null);
    setTxError(null);
    setStatusNote(null);
  };

  const handleDownloadPdf = async () => {
    if (!issuedCertificate) return;
    setIsDownloadingPdf(true);
    setPdfDownloadError(null);
    try {
      await downloadStoredCertificatePdf(issuedCertificate);
    } catch (error) {
      setPdfDownloadError(
        error instanceof Error ? error.message : "Could not download this PDF certificate."
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  };
  const handleCopy = async (text: string, type: "id" | "hash" | "tx") => {
    const success = await copyToClipboard(text);
    if (success) {
      if (type === "id") {
        setCopiedId(true);
        setTimeout(() => setCopiedId(false), 2000);
      } else if (type === "hash") {
        setCopiedHash(true);
        setTimeout(() => setCopiedHash(false), 2000);
      } else {
        setCopiedTxHash(true);
        setTimeout(() => setCopiedTxHash(false), 2000);
      }
    }
  };

  const getRegBadge = (regStatus?: RegistrationStatus) => {
    switch (regStatus) {
      case "Confirmed":
        return "bg-emerald-100 text-emerald-800 border-emerald-300";
      case "Submitted":
        return "bg-amber-50 text-amber-800 border-amber-200";
      case "Awaiting Signature":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "Failed":
        return "bg-red-50 text-red-700 border-red-200";
      default:
        return "bg-slate-100 text-slate-700 border-slate-200";
    }
  };

  const previewMetadata = issuedCertificate
    ? {
        [CERT_METADATA_LABEL]: buildCertificateRegistrationMetadata(
          issuedCertificate.id,
          issuedCertificate.hash,
          getCertificateHashScheme(issuedCertificate)
        ),
      }
    : null;

  const isAlreadySubmittedOrConfirmed =
    issuedCertificate?.registrationStatus === "Submitted" ||
    issuedCertificate?.registrationStatus === "Confirmed";

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Page Description Header */}
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          Issue New Academic Certificate
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Generate a downloadable PDF certificate and register its PDF-byte SHA-256 proof on Cardano Preprod.
        </p>
      </div>

      {/* Review & Registration Screen */}
      {issuedCertificate ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-md p-6 sm:p-8 space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-xl ${
                  issuedCertificate.registrationStatus === "Confirmed"
                    ? "bg-emerald-100 text-emerald-600"
                    : "bg-blue-100 text-blue-600"
                }`}
              >
                {issuedCertificate.registrationStatus === "Confirmed" ? "✓" : "₳"}
              </div>
              <div>
                <span className="text-xs font-bold text-blue-700 uppercase tracking-wider">
                  {issuedCertificate.registrationStatus === "Confirmed"
                    ? "Blockchain Registration Complete"
                    : "Review & Register on Cardano"}
                </span>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900">
                  {issuedCertificate.id}
                </h3>
              </div>
            </div>

            <span
              className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${getRegBadge(
                issuedCertificate.registrationStatus
              )}`}
            >
              {issuedCertificate.registrationStatus || "Draft"}
            </span>
          </div>

          {/* Certificate & Network Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Certificate ID</span>
                <span className="font-mono font-bold text-blue-700 text-sm">{issuedCertificate.id}</span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(issuedCertificate.id, "id")}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
              >
                {copiedId ? "✓ Copied" : "Copy"}
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Issuing Institution</span>
              <span className="font-bold text-slate-900 text-sm">{issuedCertificate.institutionName}</span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Student & Course (Off-Chain Only)</span>
              <span className="font-semibold text-slate-800 block">{issuedCertificate.studentName}</span>
              <span className="text-slate-500 text-[11px]">{issuedCertificate.courseName}</span>
            </div>

            <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80">
              <span className="text-blue-600 block text-[10px] uppercase font-bold">Blockchain Network</span>
              <span className="font-bold text-blue-900 text-sm block">Cardano Preprod (Koios)</span>
              <span className="text-[11px] text-blue-800/80">
                CIP-30 ID 0 is shared with Preview—ensure Lace is set to Preprod.
              </span>
            </div>
          </div>

          {/* SHA-256 Hash */}
          <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                SHA-256 PDF File Digest
              </span>
              <button
                type="button"
                onClick={() => handleCopy(issuedCertificate.hash, "hash")}
                className="text-xs text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
              >
                {copiedHash ? "✓ Copied" : "Copy Full Hash"}
              </button>
            </div>
            <p className="font-mono text-xs text-slate-300 break-all bg-slate-950 p-2.5 rounded-lg border border-slate-800 select-all">
              {issuedCertificate.hash}
            </p>
            <p className="text-[10px] text-slate-400">Hash scheme: {getCertificateHashScheme(issuedCertificate)}</p>
          </div>

          {/* On-Chain Metadata Preview */}
          {previewMetadata && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700">
                  On-Chain Metadata Payload (Label {CERT_METADATA_LABEL})
                </span>
                <span className="text-[11px] text-emerald-700 font-semibold">
                  ✓ Zero Student PII On-Chain
                </span>
              </div>
              <pre className="bg-slate-900 text-slate-200 rounded-xl p-3.5 font-mono text-[11px] overflow-x-auto border border-slate-800">
                {JSON.stringify(previewMetadata, null, 2)}
              </pre>
            </div>
          )}

          {/* Wallet / Fee Summary */}
          {!isAlreadySubmittedOrConfirmed && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Connected Wallet</span>
                <span className="font-bold text-slate-900 capitalize">
                  {connected ? `${name || "Lace"}` : "Not Connected"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Available UTXOs / tADA</span>
                <span className="font-bold text-slate-900">
                  {utxoCount !== null && totalLovelace
                    ? `${utxoCount} (${formatLovelaceToAda(totalLovelace)} tADA)`
                    : "—"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Estimated Fee</span>
                <span className="font-bold text-blue-700">
                  {estimatedFee
                    ? `${formatLovelaceToAda(estimatedFee)} tADA`
                    : isBuildingTx
                    ? "Calculating..."
                    : "Pending build"}
                </span>
              </div>
            </div>
          )}

          {/* Error / Status Notes */}
          {txError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs space-y-2">
              <p className="font-medium">{txError}</p>
              {!isAlreadySubmittedOrConfirmed && (
                <button
                  type="button"
                  onClick={() => prepareCardanoTx(issuedCertificate)}
                  disabled={isBuildingTx}
                  className="px-3 py-1.5 rounded-lg bg-white border border-red-300 text-red-700 hover:bg-red-100 font-semibold transition-colors cursor-pointer"
                >
                  {isBuildingTx ? "Preparing..." : "↻ Retry Prepare Transaction"}
                </button>
              )}
            </div>
          )}

          {statusNote && (
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-medium">
              {statusNote}
            </div>
          )}

          {issuedCertificate.hashScheme === CERTIFICATE_HASH_SCHEMES.PDF_SHA256 && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleDownloadPdf()}
                disabled={isDownloadingPdf}
                className="px-4 py-2 rounded-lg border border-blue-200 bg-white text-blue-700 text-xs font-semibold hover:bg-blue-50 disabled:opacity-50"
              >
                {isDownloadingPdf ? "Preparing PDF..." : "Download Certificate PDF"}
              </button>
              {pdfDownloadError && <p className="text-xs text-red-700">{pdfDownloadError}</p>}
            </div>
          )}
          {/* Submitted / Confirmed Transaction Details */}
          {issuedCertificate.transactionHash && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  Cardano Preprod Transaction
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRefreshConfirmation}
                    disabled={isCheckingStatus}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {isCheckingStatus ? "Checking..." : "↻ Refresh Status"}
                  </button>
                  <a
                    href={getPreprodExplorerTxUrl(issuedCertificate.transactionHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                  >
                    Preprod CardanoScan ↗
                  </a>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 bg-slate-900 text-slate-200 rounded-lg px-3 py-2 font-mono text-[11px]">
                <span className="truncate select-all">{issuedCertificate.transactionHash}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(issuedCertificate.transactionHash!, "tx")}
                  className="shrink-0 text-sky-400 hover:text-sky-300 font-sans font-semibold cursor-pointer"
                >
                  {copiedTxHash ? "✓ Copied" : "Copy"}
                </button>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center gap-3">
            {!isAlreadySubmittedOrConfirmed && (
              <button
                type="button"
                onClick={handleRegisterOnCardano}
                disabled={
                  isBuildingTx ||
                  isSigningOrSubmitting ||
                  !connected ||
                  isMainnet ||
                  (!unsignedTx && !txError)
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-sm shadow-sm transition-colors cursor-pointer"
              >
                {isSigningOrSubmitting
                  ? "Awaiting Lace Approval..."
                  : issuedCertificate.registrationStatus === "Failed"
                  ? "Retry Register on Cardano"
                  : "Register on Cardano"}
              </button>
            )}

            <Link
              href={`/verify?id=${encodeURIComponent(issuedCertificate.id)}`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm transition-colors"
            >
              Verify Locally
            </Link>

            <Link
              href="/certificates"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm transition-colors"
            >
              All Certificates
            </Link>

            <button
              type="button"
              onClick={handleResetForm}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold text-sm transition-colors ml-auto cursor-pointer"
            >
              Issue Another
            </button>
          </div>
        </div>
      ) : (
        /* Form Card */
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 sm:p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            {errors.form && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {errors.form}
              </div>
            )}

            {/* Student Name */}
            <div>
              <label htmlFor="studentName" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Student Full Name <span className="text-red-500">*</span>
              </label>
              <input
                id="studentName"
                type="text"
                placeholder="e.g. Kasun Perera"
                value={studentName}
                onChange={(e) => {
                  setStudentName(e.target.value);
                  if (errors.studentName) setErrors({ ...errors, studentName: "" });
                }}
                className={`w-full px-4 py-2.5 rounded-xl border text-sm text-slate-900 bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all ${
                  errors.studentName
                    ? "border-red-300 focus:ring-red-400"
                    : "border-slate-300 focus:border-blue-500 focus:ring-blue-100"
                }`}
              />
              {errors.studentName && (
                <p className="mt-1 text-xs text-red-600 font-medium">{errors.studentName}</p>
              )}
            </div>

            {/* Course Name */}
            <div>
              <label htmlFor="courseName" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Course or Program Name <span className="text-red-500">*</span>
              </label>
              <input
                id="courseName"
                type="text"
                placeholder="e.g. BSc (Hons) in Computer Science"
                value={courseName}
                onChange={(e) => {
                  setCourseName(e.target.value);
                  if (errors.courseName) setErrors({ ...errors, courseName: "" });
                }}
                className={`w-full px-4 py-2.5 rounded-xl border text-sm text-slate-900 bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all ${
                  errors.courseName
                    ? "border-red-300 focus:ring-red-400"
                    : "border-slate-300 focus:border-blue-500 focus:ring-blue-100"
                }`}
              />
              {errors.courseName && (
                <p className="mt-1 text-xs text-red-600 font-medium">{errors.courseName}</p>
              )}
            </div>

            {/* Institution Name */}
            <div>
              <label htmlFor="institutionName" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Issuing Institution Name <span className="text-red-500">*</span>
              </label>
              <input
                id="institutionName"
                type="text"
                placeholder="e.g. University of Colombo"
                value={institutionName}
                onChange={(e) => {
                  setInstitutionName(e.target.value);
                  if (errors.institutionName) setErrors({ ...errors, institutionName: "" });
                }}
                className={`w-full px-4 py-2.5 rounded-xl border text-sm text-slate-900 bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all ${
                  errors.institutionName
                    ? "border-red-300 focus:ring-red-400"
                    : "border-slate-300 focus:border-blue-500 focus:ring-blue-100"
                }`}
              />
              {errors.institutionName && (
                <p className="mt-1 text-xs text-red-600 font-medium">{errors.institutionName}</p>
              )}
            </div>

            {/* Issue Date */}
            <div>
              <label htmlFor="issueDate" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Issue Date <span className="text-red-500">*</span>
              </label>
              <input
                id="issueDate"
                type="date"
                value={issueDate}
                onChange={(e) => {
                  setIssueDate(e.target.value);
                  if (errors.issueDate) setErrors({ ...errors, issueDate: "" });
                }}
                className={`w-full px-4 py-2.5 rounded-xl border text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 transition-all ${
                  errors.issueDate
                    ? "border-red-300 focus:ring-red-400"
                    : "border-slate-300 focus:border-blue-500 focus:ring-blue-100"
                }`}
              />
              {errors.issueDate && (
                <p className="mt-1 text-xs text-red-600 font-medium">{errors.issueDate}</p>
              )}
            </div>

            {/* Architecture Tip */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
              <span className="font-bold text-slate-700 block">🔒 Privacy-Preserving Hash & Cardano Registration</span>
              <p>
                Submitting this form creates and downloads the PDF, hashes its exact bytes, and prepares a Cardano
                Preprod transaction containing only the Certificate ID and PDF hash (no student PII).
                You will review the metadata and fee before signing in Lace.
              </p>
            </div>

            {/* Submit Action */}
            <div className="pt-2 flex items-center justify-end gap-3">
              <Link
                href="/certificates"
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={isPreparing}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-sm shadow-sm transition-colors cursor-pointer"
              >
                {isPreparing ? (
                  <>
                    <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                    </svg>
                    <span>Preparing Certificate...</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 4v16m8-8H4" />
                    </svg>
                    <span>Prepare Certificate & Transaction</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
