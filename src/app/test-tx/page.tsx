"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useWallet, useAddress, useNetwork } from "@meshsdk/react";
import {
  KOIOS_PREPROD_URL,
  TEST_METADATA_LABEL,
  TEST_TRANSACTION_METADATA,
  buildMetadataTransaction,
  createPreprodProvider,
  getPreprodExplorerTxUrl,
  formatLovelaceToAda,
  formatKoiosError,
} from "@/lib/cardano";
import { copyToClipboard, truncateHash } from "@/lib/utils";

type TxStage =
  | "idle"
  | "building"
  | "built"
  | "signing"
  | "submitting"
  | "submitted"
  | "confirmed"
  | "error";

export default function TestTransactionPage() {
  const { connected, name, wallet } = useWallet();
  const bech32Address = useAddress();
  const networkId = useNetwork();

  const [stage, setStage] = useState<TxStage>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);

  const [utxoCount, setUtxoCount] = useState<number | null>(null);
  const [totalLovelace, setTotalLovelace] = useState<string | null>(null);
  const [changeAddress, setChangeAddress] = useState<string | null>(null);
  const [estimatedFee, setEstimatedFee] = useState<string | null>(null);
  const [unsignedTx, setUnsignedTx] = useState<string | null>(null);

  const [txHash, setTxHash] = useState<string | null>(null);
  const [txBlock, setTxBlock] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const isMainnet =
    networkId === 1 || (Boolean(bech32Address) && bech32Address!.startsWith("addr1"));
  const isTestnet =
    connected &&
    networkId === 0 &&
    (!bech32Address || bech32Address.startsWith("addr_test1"));

  const canBuild =
    connected &&
    isTestnet &&
    stage !== "building" &&
    stage !== "signing" &&
    stage !== "submitting";
  const canSignAndSubmit =
    connected && isTestnet && Boolean(unsignedTx) && stage === "built";

  const handleBuildTransaction = async () => {
    if (!connected || !wallet) {
      setErrorMessage("Please connect your Lace Wallet first.");
      setStage("error");
      return;
    }

    if (isMainnet || !isTestnet) {
      setErrorMessage(
        "Mainnet or unverified network detected. Please switch Lace Wallet to Cardano Preprod."
      );
      setStage("error");
      return;
    }

    setStage("building");
    setErrorMessage(null);
    setStatusNote(null);
    setUnsignedTx(null);
    setEstimatedFee(null);
    setTxHash(null);
    setTxBlock(null);

    try {
      const built = await buildMetadataTransaction(
        wallet,
        TEST_METADATA_LABEL,
        TEST_TRANSACTION_METADATA
      );

      setUtxoCount(built.utxoCount);
      setChangeAddress(built.changeAddress);
      setTotalLovelace(built.totalLovelace);
      setEstimatedFee(built.estimatedFee);
      setUnsignedTx(built.unsignedTx);
      setStage("built");
    } catch (err) {
      const msg = formatKoiosError(
        err,
        "Failed to build test transaction via Koios Preprod. Please check your connection and wallet UTXOs."
      );
      setErrorMessage(msg);
      setStage("error");
    }
  };

  const handleSignAndSubmit = async () => {
    if (!connected || !wallet || !unsignedTx) return;

    setErrorMessage(null);
    setStatusNote(null);
    setStage("signing");

    try {
      // 1. Prompt user approval in Lace and obtain full signed tx CBOR
      const signedTx = await wallet.signTxReturnFullTx(unsignedTx, false);

      // 2. Submit signed transaction via the connected Lace wallet
      setStage("submitting");
      const submittedHash = await wallet.submitTx(signedTx);

      if (!isMountedRef.current) return;
      setTxHash(submittedHash);
      setStage("submitted");
      setStatusNote("Transaction submitted. Polling Koios Preprod for block confirmation...");

      // 3. Track confirmation via KoiosProvider
      const provider = createPreprodProvider();
      provider.onTxConfirmed(submittedHash, () => {
        if (isMountedRef.current) {
          setStage("confirmed");
          setStatusNote("Transaction confirmed on Cardano Preprod.");
        }
      });
    } catch (err) {
      const msg = formatKoiosError(
        err,
        "Transaction signing or submission was cancelled or failed."
      );
      if (isMountedRef.current) {
        setErrorMessage(msg);
        setStage("error");
      }
    }
  };

  const handleRefreshStatus = async () => {
    if (!txHash || isCheckingStatus) return;

    setIsCheckingStatus(true);
    setStatusNote(null);

    try {
      const provider = createPreprodProvider();
      const info = await provider.fetchTxInfo(txHash);
      if (!isMountedRef.current) return;

      if (info && info.block) {
        setTxBlock(info.block);
        setStage("confirmed");
        setStatusNote(`Confirmed in block ${truncateHash(info.block, 10, 8)}.`);
      } else {
        setStatusNote("Transaction is not yet indexed in a block. Please wait a few seconds and refresh again.");
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      const errStr = err instanceof Error ? err.message : "";
      if (errStr.includes("404") || errStr.toLowerCase().includes("not found")) {
        setStatusNote("Transaction is still propagating and not yet indexed by Koios. Try refreshing again in 10–15 seconds.");
      } else {
        setStatusNote(
          formatKoiosError(
            err,
            "Unable to fetch transaction status from Koios right now. You can retry shortly or check CardanoScan."
          )
        );
      }
    } finally {
      if (isMountedRef.current) {
        setIsCheckingStatus(false);
      }
    }
  };

  const handleCopyTxHash = async () => {
    if (!txHash) return;
    const ok = await copyToClipboard(txHash);
    if (ok) {
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    }
  };

  const handleReset = () => {
    setStage("idle");
    setErrorMessage(null);
    setStatusNote(null);
    setUnsignedTx(null);
    setEstimatedFee(null);
    setTxHash(null);
    setTxBlock(null);
  };

  const getStageBadge = () => {
    switch (stage) {
      case "building":
        return { label: "Building Transaction...", cls: "bg-blue-50 text-blue-700 border-blue-200" };
      case "built":
        return { label: "Ready for Signature", cls: "bg-sky-50 text-sky-700 border-sky-200" };
      case "signing":
        return { label: "Awaiting Lace Approval...", cls: "bg-amber-50 text-amber-700 border-amber-200" };
      case "submitting":
        return { label: "Submitting via Lace...", cls: "bg-blue-50 text-blue-700 border-blue-200" };
      case "submitted":
        return { label: "Submitted (Pending Confirmation)", cls: "bg-amber-50 text-amber-700 border-amber-200" };
      case "confirmed":
        return { label: "Confirmed On-Chain", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" };
      case "error":
        return { label: "Error", cls: "bg-red-50 text-red-700 border-red-200" };
      default:
        return { label: "Idle", cls: "bg-slate-100 text-slate-700 border-slate-200" };
    }
  };

  const badge = getStageBadge();

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-bold uppercase tracking-wider mb-1.5">
            Isolated Preprod Integration Test • Koios
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Cardano Preprod Test Transaction
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Controlled metadata-only test transaction using Mesh SDK, Koios Preprod (
            <code className="font-mono text-[11px]">{KOIOS_PREPROD_URL}</code>), and Lace Wallet.
          </p>
        </div>

        <span
          className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border self-start sm:self-auto shrink-0 ${badge.cls}`}
        >
          {badge.label}
        </span>
      </div>

      {/* Wallet & Network Pre-flight Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">1. Wallet & Network Check</h3>

        {!connected ? (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900">
            <strong>Lace Wallet not connected.</strong> Click <strong>Connect Lace</strong> in the top-right header to begin.
          </div>
        ) : isMainnet ? (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-900">
            <strong>Mainnet Detected (Network ID {networkId ?? 1}).</strong> Mainnet transactions are blocked. Please switch your Lace Wallet to <strong>Preprod</strong>.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Connected Wallet</span>
                <span className="font-bold text-slate-900 capitalize text-sm">{name || "Lace"}</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Address</span>
                <span className="font-mono font-semibold text-slate-800">
                  {bech32Address ? truncateHash(bech32Address, 10, 6) : "Connected"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200/80">
                <span className="text-[10px] font-bold uppercase text-blue-600 block">CIP-30 Network ID</span>
                <span className="font-bold text-blue-900">0 (Testnet)</span>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              Note: CIP-30 network ID <code className="font-mono">0</code> is shared by Cardano testnets (Preprod and Preview) and does not prove Preprod on its own. Please ensure your Lace extension is set to <strong>Preprod</strong>.
            </p>
          </div>
        )}
      </div>

      {/* Metadata & UTXO Inspection Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">2. Test Transaction Payload (Label {TEST_METADATA_LABEL})</h3>
          <span className="text-[11px] font-semibold text-slate-500">No PII / No Certificate Data</span>
        </div>

        <pre className="bg-slate-900 text-slate-200 rounded-xl p-4 font-mono text-xs overflow-x-auto border border-slate-800">
          {JSON.stringify({ [TEST_METADATA_LABEL]: TEST_TRANSACTION_METADATA }, null, 2)}
        </pre>

        {/* UTXO & Fee Details (shown once built or attempted) */}
        {(utxoCount !== null || estimatedFee !== null) && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Available UTXOs</span>
              <span className="font-bold text-slate-900 text-sm">{utxoCount ?? 0}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Available tADA</span>
              <span className="font-bold text-slate-900 text-sm">
                {totalLovelace ? `${formatLovelaceToAda(totalLovelace)} tADA` : "—"}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Estimated Fee</span>
              <span className="font-bold text-blue-700 text-sm">
                {estimatedFee ? `${formatLovelaceToAda(estimatedFee)} tADA (${estimatedFee} Lovelace)` : "Calculated in wallet"}
              </span>
            </div>
          </div>
        )}

        {changeAddress && (
          <p className="text-[11px] text-slate-500">
            Change will return to your connected wallet:{" "}
            <span className="font-mono text-slate-700">{truncateHash(changeAddress, 12, 8)}</span>
          </p>
        )}

        {/* Error Box */}
        {errorMessage && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
            {errorMessage}
          </div>
        )}

        {/* Two-Step Action Buttons */}
        <div className="pt-2 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleBuildTransaction}
            disabled={!canBuild}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0b132b] hover:bg-[#1c2541] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors cursor-pointer"
          >
            {stage === "building" ? "Building..." : "1. Build Test Transaction"}
          </button>

          <button
            type="button"
            onClick={handleSignAndSubmit}
            disabled={!canSignAndSubmit}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors cursor-pointer"
          >
            {stage === "signing"
              ? "Waiting for Lace..."
              : stage === "submitting"
              ? "Submitting..."
              : "2. Sign & Submit via Lace"}
          </button>

          {(unsignedTx || txHash || stage === "error") && (
            <button
              type="button"
              onClick={handleReset}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ml-auto"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Submission & Confirmation Result Card */}
      {txHash && (
        <div
          className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${
            stage === "confirmed"
              ? "bg-emerald-50/70 border-emerald-200"
              : "bg-white border-slate-200 shadow-xs"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              3. Transaction Status & Explorer
            </h3>
            <div className="flex items-center gap-2">
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                  stage === "confirmed"
                    ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                {stage === "confirmed" ? "✓ Confirmed on Preprod" : "◷ Pending Confirmation"}
              </span>
              <button
                type="button"
                onClick={handleRefreshStatus}
                disabled={isCheckingStatus}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {isCheckingStatus ? "Checking..." : "↻ Refresh Status"}
              </button>
            </div>
          </div>

          {statusNote && (
            <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
              {statusNote}
            </p>
          )}

          {txBlock && (
            <p className="text-xs text-emerald-800 font-mono">
              Block Hash: {truncateHash(txBlock, 14, 10)}
            </p>
          )}

          <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold uppercase tracking-wider text-slate-400">
                Transaction Hash
              </span>
              <button
                type="button"
                onClick={handleCopyTxHash}
                className="text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
              >
                {copiedHash ? "✓ Copied" : "Copy Hash"}
              </button>
            </div>
            <p className="font-mono text-xs break-all select-all">{txHash}</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <a
              href={getPreprodExplorerTxUrl(txHash)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
            >
              View on Preprod CardanoScan ↗
            </a>
            <Link href="/" className="text-xs font-semibold text-slate-600 hover:text-slate-900">
              ← Back to Overview
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
