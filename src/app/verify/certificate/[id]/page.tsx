"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { CertificateHashScheme } from "@/lib/certificates";
import { formatDate } from "@/lib/utils";

interface VerifiedCertificate {
  id: string;
  studentName: string;
  courseName: string;
  institutionName: string;
  issueDate: string;
  hashScheme: CertificateHashScheme;
  hash: string;
  blockchainNetwork: string;
  registrationStatus: string;
  registeredAt: string | null;
}

interface VerificationResult {
  status: "verified" | "unregistered" | "unverifiable";
  message?: string;
  certificate?: VerifiedCertificate;
  transaction?: { hash: string; blockHeight: number; blockHash: string };
}

function DataRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-sm font-semibold text-slate-900">{value}</dd>
    </div>
  );
}

function PublicCertificateVerificationContent({ certificateId }: { certificateId: string }) {
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/public/certificates/${encodeURIComponent(certificateId)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = (await response.json().catch(() => null)) as VerificationResult | null;
        if (payload && ["verified", "unregistered", "unverifiable"].includes(payload.status)) {
          setResult(payload);
        } else {
          setResult({
            status: "unverifiable",
            message: "The verification service returned an unexpected response.",
          });
        }
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setResult({
          status: "unverifiable",
          message: "Could not reach the public verification service. Check your connection and retry.",
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [certificateId]);

  const certificate = result?.certificate;
  const transaction = result?.transaction;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="text-center">
        <Link href="/" className="text-sm font-extrabold tracking-[0.18em] text-blue-700">
          CERTICHAIN
        </Link>
        <p className="mt-4 text-xs font-bold uppercase tracking-[0.16em] text-slate-500">
          Public certificate verification
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Verify blockchain registration
        </h1>
        <p className="mt-2 font-mono text-sm text-slate-500">{certificateId}</p>
      </header>

      {loading && (
        <section role="status" className="rounded-2xl border border-blue-200 bg-white p-10 text-center shadow-sm">
          <span className="mx-auto block h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
          <p className="mt-4 text-sm font-semibold text-slate-700">Checking the public registry and Cardano Preprod...</p>
          <p className="mt-1 text-xs text-slate-500">No wallet connection is needed.</p>
        </section>
      )}

      {!loading && result?.status === "verified" && certificate && transaction && (
        <section className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm">
          <div className="flex items-center gap-4 bg-emerald-50 px-5 py-5 sm:px-7">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-2xl font-bold text-emerald-700" aria-hidden="true">
              ✓
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Blockchain Registration Verified</p>
              <p className="mt-1 text-sm text-emerald-900">Koios verified transaction inclusion and matching metadata on Cardano Preprod.</p>
            </div>
          </div>

          <div className="space-y-6 p-5 sm:p-7">
            <dl className="grid gap-3 sm:grid-cols-2">
              <DataRow label="Certificate ID" value={certificate.id} />
              <DataRow label="Student name" value={certificate.studentName} />
              <DataRow label="Course" value={certificate.courseName} />
              <DataRow label="Institution" value={certificate.institutionName} />
              <DataRow label="Issue date" value={formatDate(certificate.issueDate)} />
              <DataRow label="Hash scheme" value={certificate.hashScheme} />
            </dl>

            <div className="space-y-2 rounded-xl bg-slate-950 p-4 text-slate-100">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Registered SHA-256 digest</p>
              <p className="break-all font-mono text-xs leading-relaxed">{certificate.hash}</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Transaction</p>
                <a
                  href={`https://preprod.cardanoscan.io/transaction/${encodeURIComponent(transaction.hash)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 block break-all font-mono text-xs text-blue-700 underline"
                  title={transaction.hash}
                >
                  {transaction.hash} ↗
                </a>
                <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Block</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{transaction.blockHeight.toLocaleString()}</p>
                <p className="mt-1 break-all font-mono text-[10px] text-slate-500">{transaction.blockHash}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Blockchain registration status</p>
                <p className="mt-2 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  {certificate.registrationStatus}
                </p>
                <p className="mt-4 text-[10px] font-bold uppercase tracking-wider text-slate-500">Registered at</p>
                <p className="mt-1 text-sm text-slate-700">
                  {certificate.registeredAt
                    ? new Date(certificate.registeredAt).toLocaleString()
                    : "Block timestamp unavailable"}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950">
              This result verifies that Cardano Preprod contains a CertiChain registration for this certificate ID and digest. It does not verify the authenticity of a PDF currently held by a viewer. To compare a file, calculate its SHA-256 digest and compare it with the registered digest above.
            </div>
          </div>
        </section>
      )}

      {!loading && result?.status === "unregistered" && (
        <section className="rounded-2xl border border-amber-200 bg-white p-7 text-center shadow-sm">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-2xl text-amber-700" aria-hidden="true">?</span>
          <h2 className="mt-4 text-lg font-bold text-slate-900">Certificate Not Registered</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">{result.message}</p>
        </section>
      )}

      {!loading && result?.status === "unverifiable" && (
        <section className="rounded-2xl border border-red-200 bg-white p-7 text-center shadow-sm">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-100 text-2xl font-bold text-red-700" aria-hidden="true">!</span>
          <h2 className="mt-4 text-lg font-bold text-slate-900">Verification Could Not Be Completed</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">{result.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Retry verification
          </button>
        </section>
      )}

      <footer className="text-center">
        <Link href="/verify" className="text-sm font-semibold text-blue-700 hover:text-blue-900">
          Open certificate verification search
        </Link>
      </footer>
    </div>
  );
}

export default function PublicCertificateVerificationPage() {
  const params = useParams<{ id: string }>();
  return <PublicCertificateVerificationContent key={params.id} certificateId={params.id} />;
}
