"use client";

import { useState, useRef, useEffect } from "react";
import { useWallet, useAddress, useNetwork, useWalletList } from "@meshsdk/react";
import { copyToClipboard, truncateHash } from "@/lib/utils";

export default function WalletConnect() {
  const { connected, connecting, name, connect, disconnect, error } = useWallet();
  const address = useAddress();
  const networkId = useNetwork();
  const installedWallets = useWalletList();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const isLaceInstalled = installedWallets.some(
    (w) => w.id?.toLowerCase() === "lace" || w.name?.toLowerCase() === "lace"
  );

  // Close popover when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleConnectLace = async () => {
    setLocalError(null);

    if (typeof window !== "undefined") {
      const hasLace =
        isLaceInstalled ||
        Boolean((window as unknown as { cardano?: { lace?: unknown } }).cardano?.lace);

      if (!hasLace) {
        setLocalError("Lace Wallet extension not detected. Please install Lace and refresh.");
        setDropdownOpen(true);
        return;
      }
    }

    try {
      await connect("lace");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to connect to Lace Wallet.";
      setLocalError(message);
      setDropdownOpen(true);
    }
  };

  const handleCopyAddress = async () => {
    if (!address) return;
    const ok = await copyToClipboard(address);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDisconnect = () => {
    disconnect();
    setLocalError(null);
    setDropdownOpen(false);
  };

  // Network & address prefix validation
  const isMainnet =
    networkId === 1 || (Boolean(address) && address!.startsWith("addr1"));
  const isTestnet =
    networkId === 0 && (!address || address.startsWith("addr_test1"));

  const displayError =
    localError ||
    (error
      ? error instanceof Error
        ? error.message
        : "Wallet connection error."
      : null);

  if (!connected) {
    return (
      <div className="relative" ref={containerRef}>
        <button
          type="button"
          onClick={handleConnectLace}
          disabled={connecting}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#0b132b] hover:bg-[#1c2541] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold shadow-sm border border-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {connecting ? (
            <>
              <svg className="animate-spin w-4 h-4 text-sky-400" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              <span>Connecting...</span>
            </>
          ) : (
            <>
              <span className="w-2 h-2 rounded-full bg-sky-400" />
              <span>Connect Lace</span>
            </>
          )}
        </button>

        {dropdownOpen && displayError && (
          <div className="absolute right-0 mt-2 w-72 rounded-xl bg-white border border-red-200 shadow-lg p-3.5 z-50 text-xs space-y-2">
            <div className="flex items-start justify-between gap-2">
              <span className="font-bold text-red-700">Connection Error</span>
              <button
                type="button"
                onClick={() => {
                  setLocalError(null);
                  setDropdownOpen(false);
                }}
                className="text-slate-400 hover:text-slate-600"
                aria-label="Close error"
              >
                ✕
              </button>
            </div>
            <p className="text-red-600 leading-relaxed">{displayError}</p>
            {!isLaceInstalled && (
              <a
                href="https://www.lace.io/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block font-semibold text-blue-600 hover:text-blue-800 underline"
              >
                Get Lace Wallet →
              </a>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setDropdownOpen((prev) => !prev)}
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          isMainnet
            ? "bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100"
            : "bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100"
        }`}
      >
        <svg width={16} height={16} className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
        </svg>
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            isMainnet ? "bg-amber-500" : "bg-emerald-500"
          }`}
        />
        <span className="capitalize font-bold">{name || "Lace"}</span>
        <span className="hidden sm:inline font-mono text-xs opacity-80">
          {address ? truncateHash(address, 9, 6) : "Connected"}
        </span>
        <svg width={14} height={14} className="w-3.5 h-3.5 opacity-70 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {dropdownOpen && (
        <div className="absolute right-0 mt-2 w-80 rounded-xl bg-white border border-slate-200 shadow-xl p-4 z-50 space-y-3 text-xs">
          {/* Wallet Header */}
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span className="font-bold text-slate-900 capitalize">
                {name || "Lace"} Wallet
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold text-[10px]">
              CIP-30
            </span>
          </div>

          {/* Address Display + Copy */}
          <div className="space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Bech32 Address
            </span>
            <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2">
              <span className="font-mono text-[11px] text-slate-800 truncate" title={address || ""}>
                {address ? truncateHash(address, 12, 8) : "Unavailable"}
              </span>
              {address && (
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="shrink-0 font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                >
                  {copied ? "✓ Copied" : "Copy"}
                </button>
              )}
            </div>
          </div>

          {/* Network Validation */}
          {isMainnet ? (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
              <p className="font-bold text-amber-800">Wrong Network (Mainnet)</p>
              <p className="text-[11px] leading-relaxed text-amber-800/90">
                Your wallet is on Cardano Mainnet (ID {networkId ?? 1}). Please switch Lace
                to <strong>Preprod</strong> testnet.
              </p>
            </div>
          ) : isTestnet ? (
            <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 space-y-1">
              <p className="font-bold text-blue-800">
                Testnet Detected (Network ID 0)
              </p>
              <p className="text-[11px] leading-relaxed text-blue-800/90">
                CIP-30 network ID <code className="font-mono">0</code> is shared by Cardano
                testnets (Preprod and Preview) and cannot distinguish between them. Ensure
                Lace is set to <strong>Preprod</strong>.
              </p>
            </div>
          ) : (
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
              <p className="text-[11px]">Checking wallet network...</p>
            </div>
          )}

          {/* Disconnect */}
          <div className="pt-1 border-t border-slate-100 flex justify-end">
            <button
              type="button"
              onClick={handleDisconnect}
              className="px-3 py-1.5 rounded-lg text-red-600 hover:bg-red-50 font-semibold transition-colors cursor-pointer"
            >
              Disconnect Wallet
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
