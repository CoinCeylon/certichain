"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import WalletConnect from "@/components/wallet-connect";

interface HeaderProps {
  onToggleSidebar?: () => void;
}

export default function Header({ onToggleSidebar }: HeaderProps) {
  const pathname = usePathname();

  const getPageDetails = () => {
    if (pathname === "/") {
      return {
        title: "Overview",
        subtitle: "Institutional Dashboard & Verification Metrics",
      };
    }
    if (pathname.startsWith("/issue")) {
      return {
        title: "Issue Certificate",
        subtitle: "Generate tamper-proof cryptographic credential hashes",
      };
    }
    if (pathname.startsWith("/certificates")) {
      return {
        title: "All Certificates",
        subtitle: "Registry of issued digital certificates",
      };
    }
    if (pathname.startsWith("/verify")) {
      return {
        title: "Verify Certificate",
        subtitle: "Validate certificate authenticity and hash integrity",
      };
    }
    return {
      title: "CertiChain Dashboard",
      subtitle: "Decentralized Certificate Verification",
    };
  };

  const { title, subtitle } = getPageDetails();

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
      {/* Left: Mobile hamburger & Page Title */}
      <div className="flex items-center gap-3 sm:gap-4">
        <button
          onClick={onToggleSidebar}
          className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 lg:hidden focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label="Open mobile navigation"
        >
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {title}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 hidden sm:block">
            {subtitle}
          </p>
        </div>
      </div>

      {/* Right: Network indicator & Quick Actions */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Network Badge */}
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 shadow-xs">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-500"></span>
          </span>
          <span className="hidden md:inline">Network:</span>
          <span className="text-blue-700 font-bold">Cardano Preprod</span>
          <span className="text-[10px] font-medium bg-blue-100 text-blue-800 px-1.5 py-0.2 rounded">Demo</span>
        </div>

        {/* Quick Issue Button (visible if not on /issue) */}
        {pathname !== "/issue" && (
          <Link
            href="/issue"
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 4v16m8-8H4" />
            </svg>
            <span>Issue</span>
          </Link>
        )}

        {/* Lace CIP-30 Wallet Connect */}
        <WalletConnect />
      </div>
    </header>
  );
}
