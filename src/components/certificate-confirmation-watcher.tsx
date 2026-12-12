"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Certificate,
  getCertificateById,
  updateCertificate,
  useCertificates,
} from "@/lib/certificates";
import { checkCertificateRegistration } from "@/lib/cardano";

const FIRST_RETRY_MS = 12_000;
const MAX_RETRY_MS = 60_000;
const MAX_POLLING_MS = 10 * 60_000;

interface PollJob {
  cancelled: boolean;
  cancelWait?: () => void;
}

interface PollNotice {
  certificateId: string;
  message: string;
  registryEntry?: Extract<
    Awaited<ReturnType<typeof checkCertificateRegistration>>,
    { status: "confirmed" }
  >["registryEntry"];
}

function wait(ms: number, job: PollJob) {
  return new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, ms);
    const cancel = () => {
      window.clearTimeout(timer);
      resolve();
    };
    job.cancelWait = cancel;
  });
}

export default function CertificateConfirmationWatcher() {
  const certificates = useCertificates();
  const activeJobs = useRef(new Map<string, PollJob>());
  const [notice, setNotice] = useState<PollNotice | null>(null);
  const [wakeSignal, setWakeSignal] = useState(0);

  const wake = useCallback(() => setWakeSignal((value) => value + 1), []);

  useEffect(() => {
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      window.removeEventListener("focus", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [wake]);

  useEffect(() => {
    const submitted = certificates.filter(
      (certificate) =>
        certificate.registrationStatus === "Submitted" &&
        Boolean(certificate.transactionHash)
    );
    const submittedIds = new Set(submitted.map((certificate) => certificate.id));

    for (const [certificateId, job] of activeJobs.current) {
      if (!submittedIds.has(certificateId)) {
        job.cancelled = true;
        job.cancelWait?.();
        activeJobs.current.delete(certificateId);
      }
    }

    for (const certificate of submitted) {
      if (!certificate.transactionHash || activeJobs.current.has(certificate.id)) continue;

      const job: PollJob = { cancelled: false };
      activeJobs.current.set(certificate.id, job);

      void pollCertificate(certificate, job).finally(() => {
        if (activeJobs.current.get(certificate.id) === job) {
          activeJobs.current.delete(certificate.id);
        }
      });
    }

    async function pollCertificate(certificate: Certificate, job: PollJob) {
      const startedAt = Date.now();
      let retryDelay = FIRST_RETRY_MS;
      let failureCount = 0;

      while (!job.cancelled && Date.now() - startedAt < MAX_POLLING_MS) {
        try {
          const result = await checkCertificateRegistration(
            certificate.transactionHash!,
            certificate
          );
          if (job.cancelled) return;

          if (result.status === "confirmed") {
            const latest = getCertificateById(certificate.id);
            if (latest?.registrationStatus !== "Confirmed") {
              updateCertificate(certificate.id, {
                registrationStatus: "Confirmed",
                status: "Verified",
                registeredAt: new Date().toISOString(),
              });
            }
            setNotice(
              result.registryStatus &&
                result.registryStatus !== "stored" &&
                result.registryStatus !== "already_exists"
                ? {
                    certificateId: certificate.id,
                    message:
                      result.registryMessage ??
                      "Cardano confirmed this certificate, but the static registry needs attention.",
                    registryEntry: result.registryEntry,
                  }
                : null
            );
            return;
          }

          if (result.status === "invalid") {
            setNotice({
              certificateId: certificate.id,
              message: `Automatic verification could not confirm this transaction: ${result.message}`,
            });
            return;
          }

          failureCount = 0;
          retryDelay = FIRST_RETRY_MS;
          setNotice(null);
        } catch {
          if (job.cancelled) return;
          failureCount += 1;
          retryDelay = Math.min(
            FIRST_RETRY_MS * 2 ** Math.min(failureCount - 1, 3),
            MAX_RETRY_MS
          );
          setNotice({
            certificateId: certificate.id,
            message: `Koios is temporarily unavailable. ${certificate.id} remains Submitted; automatic retry continues.`,
          });
        }

        if (job.cancelled) return;
        const remaining = MAX_POLLING_MS - (Date.now() - startedAt);
        if (remaining <= 0) break;
        await wait(Math.min(retryDelay, remaining), job);
      }

      if (!job.cancelled) {
        setNotice({
          certificateId: certificate.id,
          message: `Automatic checks are paused for ${certificate.id}. It remains Submitted; revisit this page or use Check Koios to resume verification.`,
        });
      }
    }

  }, [certificates, wakeSignal]);

  useEffect(
    () => () => {
      for (const job of activeJobs.current.values()) {
        job.cancelled = true;
        job.cancelWait?.();
      }
      activeJobs.current.clear();
    },
    []
  );

  useEffect(() => {
    const clearResolvedNotice = () => {
      setNotice((current) =>
        current && getCertificateById(current.certificateId)?.registrationStatus === "Confirmed"
          ? null
          : current
      );
    };
    window.addEventListener("certichain-update", clearResolvedNotice);
    window.addEventListener("storage", clearResolvedNotice);
    return () => {
      window.removeEventListener("certichain-update", clearResolvedNotice);
      window.removeEventListener("storage", clearResolvedNotice);
    };
  }, []);

  if (!notice) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-[100] max-w-sm rounded-xl border border-amber-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-lg"
    >
      <p className="font-semibold text-amber-800">Confirmation status</p>
      <p className="mt-1">{notice.message}</p>
      {notice.registryEntry && (
        <div className="mt-2">
          <p className="text-xs">Copy this verified entry into <code>src/data/certificates.json</code> and redeploy:</p>
          <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-slate-950 p-2 text-[10px] text-slate-100">
            {JSON.stringify(notice.registryEntry, null, 2)}
          </pre>
          <button
            type="button"
            onClick={() => void navigator.clipboard.writeText(JSON.stringify(notice.registryEntry, null, 2))}
            className="mt-2 rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold hover:bg-slate-50"
          >
            Copy registry entry
          </button>
        </div>
      )}
    </div>
  );
}
