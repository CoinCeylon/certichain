"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useCertificates, resetToDemo } from "@/lib/certificates";
import CertificateTable from "@/components/certificate-table";

export default function AllCertificatesPage() {
  const certificates = useCertificates();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | "Verified" | "Pending">("All");

  const handleResetData = () => {
    if (confirm("Reset local storage back to the default UniHack demo certificates?")) {
      resetToDemo();
    }
  };

  // Filter certificates based on search query and status filter
  const filteredCertificates = useMemo(() => {
    return certificates.filter((cert) => {
      const query = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !query ||
        cert.id.toLowerCase().includes(query) ||
        cert.studentName.toLowerCase().includes(query) ||
        cert.courseName.toLowerCase().includes(query) ||
        cert.institutionName.toLowerCase().includes(query) ||
        (cert.transactionHash && cert.transactionHash.toLowerCase().includes(query));

      const matchesStatus =
        statusFilter === "All" || cert.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [certificates, searchQuery, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Certificate Registry
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Browse, search, and inspect all issued academic credentials in this workspace
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetData}
            title="Reset data to initial demo state"
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
          >
            ↺ Reset Demo
          </button>
          <Link
            href="/issue"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 4v16m8-8H4" />
            </svg>
            <span>Issue Certificate</span>
          </Link>
        </div>
      </div>

      {/* Filter and Search Bar Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="text"
              placeholder="Search by ID, student name, or course..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-9 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
            {(["All", "Verified", "Pending"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  statusFilter === status
                    ? "bg-white text-slate-900 shadow-2xs font-bold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* Status count indicator */}
        <div className="text-xs text-slate-500 flex items-center justify-between pt-1 border-t border-slate-100">
          <span>
            Showing <strong className="text-slate-800">{filteredCertificates.length}</strong> of{" "}
            <strong className="text-slate-800">{certificates.length}</strong> total certificates
          </span>
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="text-blue-600 hover:text-blue-800 font-semibold"
            >
              Clear filter
            </button>
          )}
        </div>
      </div>

      {/* Certificates Table */}
      <CertificateTable
        certificates={filteredCertificates}
        emptyMessage={
          searchQuery
            ? `No certificates matched "${searchQuery}".`
            : "No certificates found in registry."
        }
      />
    </div>
  );
}
