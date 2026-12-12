import { useMemo, useSyncExternalStore } from "react";

export const CERTIFICATE_HASH_SCHEMES = {
  LEGACY_FIELDS_JSON_SHA256: "LEGACY_FIELDS_JSON_SHA256",
  PDF_SHA256: "PDF_SHA256",
} as const;

export type CertificateHashScheme =
  (typeof CERTIFICATE_HASH_SCHEMES)[keyof typeof CERTIFICATE_HASH_SCHEMES];
export type RegistrationStatus =
  | "Draft"
  | "Awaiting Signature"
  | "Submitted"
  | "Confirmed"
  | "Failed";

export interface Certificate {
  id: string;
  studentName: string;
  courseName: string;
  institutionName: string;
  issueDate: string;
  hash: string;
  hashScheme?: CertificateHashScheme;
  verificationUrl?: string;
  status: "Verified" | "Pending";
  transactionHash?: string;
  blockchainNetwork?: string;
  registrationStatus?: RegistrationStatus;
  registeredAt?: string;
  isDemo?: boolean;
}

const STORAGE_KEY = "certichain_certificates";

export const DEMO_CERTIFICATES: Certificate[] = [
  {
    id: "CERT-2026-001",
    studentName: "Kasun Perera",
    courseName: "BSc (Hons) in Software Engineering",
    institutionName: "University of Colombo",
    issueDate: "2026-11-20",
    hash: "a4f89d38c645e7f12e098416d8a34bc98e9184562095b8d234a2e56487e21245",
    status: "Verified",
    blockchainNetwork: "Cardano Preprod",
    isDemo: true,
  },
  {
    id: "CERT-2026-002",
    studentName: "Amali Fernando",
    courseName: "Postgraduate Diploma in Data Science",
    institutionName: "University of Moratuwa",
    issueDate: "2026-11-22",
    hash: "c28b5e9821d3f654b419823f6e10984ba984138e42b291048b321a648e918234",
    status: "Verified",
    blockchainNetwork: "Cardano Preprod",
    isDemo: true,
  },
  {
    id: "CERT-2026-003",
    studentName: "Nimal Silva",
    courseName: "Certificate in Cyber Security & Cryptography",
    institutionName: "University of Kelaniya",
    issueDate: "2026-11-25",
    hash: "f714e82b3a9856cd241982b54e31890cdba41982305bf81023e981248012bcf8",
    status: "Pending",
    blockchainNetwork: "Cardano Preprod",
    isDemo: true,
  },
];

const DEMO_STRING = JSON.stringify(DEMO_CERTIFICATES);

function dispatchUpdate() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("certichain-update"));
  }
}

function subscribe(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener("certichain-update", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("certichain-update", callback);
  };
}

function getSnapshot(): string {
  if (typeof window === "undefined") return DEMO_STRING;
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) {
    localStorage.setItem(STORAGE_KEY, DEMO_STRING);
    return DEMO_STRING;
  }
  return stored;
}

function getServerSnapshot(): string {
  return DEMO_STRING;
}

/**
 * Custom React hook for safely reading & synchronizing certificates with localStorage
 */
export function useCertificates(): Certificate[] {
  const rawString = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return useMemo(() => {
    try {
      const parsed = JSON.parse(rawString);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as Certificate[];
      }
      return DEMO_CERTIFICATES;
    } catch {
      return DEMO_CERTIFICATES;
    }
  }, [rawString]);
}

/**
 * Computes a standard SHA-256 hex digest using Web Crypto API
 */
export async function computeSha256Bytes(data: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Web Crypto is unavailable; this certificate cannot be assigned a valid SHA-256 digest.");
  }

  const exactBytes = data.buffer.slice(
    data.byteOffset,
    data.byteOffset + data.byteLength
  ) as ArrayBuffer;
  const hashBuffer = await globalThis.crypto.subtle.digest("SHA-256", exactBytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Computes SHA-256 from the UTF-8 bytes of a string (legacy certificate payloads).
 */
export async function computeSha256(data: string): Promise<string> {
  return computeSha256Bytes(new TextEncoder().encode(data));
}

/**
 * Missing schemes identify certificates created before scheme versioning.
 */
export function getCertificateHashScheme(
  certificate: Pick<Certificate, "hashScheme">
): CertificateHashScheme {
  return certificate.hashScheme ?? CERTIFICATE_HASH_SCHEMES.LEGACY_FIELDS_JSON_SHA256;
}
/**
 * Generates deterministic payload string to hash
 */
export function getCertificatePayload(data: {
  id: string;
  studentName: string;
  courseName: string;
  institutionName: string;
  issueDate: string;
}): string {
  return JSON.stringify({
    id: data.id.trim(),
    studentName: data.studentName.trim(),
    courseName: data.courseName.trim(),
    institutionName: data.institutionName.trim(),
    issueDate: data.issueDate.trim(),
  });
}

/**
 * Generates unique certificate ID in format CERT-2026-XXXX
 */
export function generateCertificateId(): string {
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  return `CERT-2026-${randomNum}`;
}

/**
 * Safe retrieval from LocalStorage with fallback demo data
 */
export function getCertificates(): Certificate[] {
  if (typeof window === "undefined") {
    return DEMO_CERTIFICATES;
  }

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      localStorage.setItem(STORAGE_KEY, DEMO_STRING);
      return DEMO_CERTIFICATES;
    }
    const parsed = JSON.parse(stored);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as Certificate[];
    }
    localStorage.setItem(STORAGE_KEY, DEMO_STRING);
    return DEMO_CERTIFICATES;
  } catch (error) {
    console.error("Failed to read certificates from localStorage:", error);
    return DEMO_CERTIFICATES;
  }
}

/**
 * Get single certificate by ID
 */
export function getCertificateById(id: string): Certificate | undefined {
  if (!id) return undefined;
  const certs = getCertificates();
  const normalizedId = id.trim().toUpperCase();
  return certs.find((c) => c.id.toUpperCase() === normalizedId);
}

/**
 * Save or update certificate in LocalStorage
 */
export function saveCertificate(certificate: Certificate): void {
  if (typeof window === "undefined") return;

  try {
    const currentList = getCertificates();
    const updatedList = [
      certificate,
      ...currentList.filter((item) => item.id.toUpperCase() !== certificate.id.toUpperCase()),
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList));
    dispatchUpdate();
  } catch (error) {
    console.error("Failed to save certificate:", error);
  }
}

/**
 * Update specific fields on an existing certificate in LocalStorage
 */
export function updateCertificate(
  id: string,
  updates: Partial<Certificate>
): Certificate | undefined {
  if (typeof window === "undefined" || !id) return undefined;

  try {
    const currentList = getCertificates();
    const normalizedId = id.trim().toUpperCase();
    let updatedCert: Certificate | undefined;

    const updatedList = currentList.map((item) => {
      if (item.id.toUpperCase() === normalizedId) {
        updatedCert = { ...item, ...updates };
        return updatedCert;
      }
      return item;
    });

    if (updatedCert) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList));
      dispatchUpdate();
    }
    return updatedCert;
  } catch (error) {
    console.error("Failed to update certificate:", error);
    return undefined;
  }
}

/**
 * Reset local storage back to default demo certificates
 */
export function resetToDemo(): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, DEMO_STRING);
  dispatchUpdate();
}
