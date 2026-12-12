import { createHash } from "node:crypto";

export const KOIOS_PREPROD_URL = "https://preprod.koios.rest/api/v1";
export const CERTIFICATE_METADATA_LABEL = 1337;
export const LEGACY_HASH_SCHEME = "LEGACY_FIELDS_JSON_SHA256" as const;
export const PDF_HASH_SCHEME = "PDF_SHA256" as const;

export type ServerHashScheme = typeof LEGACY_HASH_SCHEME | typeof PDF_HASH_SCHEME;

export interface CertificateRegistrationInput {
  certificateId: string;
  certificateHash: string;
  hashScheme: ServerHashScheme;
  metadataVersion: 1 | 2;
  transactionHash: string;
  studentName: string;
  courseName: string;
  institutionName: string;
  issueDate: string;
}

export type OnChainRegistrationCheck =
  | { status: "pending" }
  | { status: "invalid"; message: string }
  | { status: "confirmed"; blockHeight: number; blockHash: string; registeredAt: string | null };

interface KoiosTransaction {
  tx_hash?: string;
  block_height?: number | null;
  block_hash?: string | null;
  block_time?: number | string | null;
  tx_timestamp?: number | string | null;
}

interface KoiosMetadataRow {
  tx_hash?: string;
  metadata?: Record<string, unknown>;
}

interface RegistrationMetadata {
  application?: unknown;
  type?: unknown;
  certificateId?: unknown;
  certificateHash?: unknown;
  hashScheme?: unknown;
  version?: unknown;
}

export class KoiosRequestError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "KoiosRequestError";
  }
}

async function queryKoios(endpoint: "tx_info" | "tx_metadata", txHash: string) {
  let response: Response;
  try {
    response = await fetch(`${KOIOS_PREPROD_URL}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _tx_hashes: [txHash] }),
      cache: "no-store",
    });
  } catch {
    throw new KoiosRequestError(
      `Could not reach the Koios Preprod ${endpoint} endpoint. Retry when the service or network is available.`
    );
  }

  const responseText = await response.text();
  let data: unknown;
  try {
    data = JSON.parse(responseText);
  } catch {
    throw new KoiosRequestError(
      `Koios Preprod ${endpoint} returned an unreadable response.`,
      response.status
    );
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw new KoiosRequestError(
        "Koios Preprod rate limit reached. Wait briefly and retry.",
        response.status
      );
    }
    throw new KoiosRequestError(
      `Koios Preprod ${endpoint} request failed (HTTP ${response.status}).`,
      response.status
    );
  }
  if (!Array.isArray(data)) {
    throw new KoiosRequestError(
      `Koios Preprod ${endpoint} returned an unexpected response.`,
      response.status
    );
  }
  return data as unknown[];
}

function getLegacyFieldsHash(input: CertificateRegistrationInput) {
  const payload = JSON.stringify({
    id: input.certificateId.trim(),
    studentName: input.studentName.trim(),
    courseName: input.courseName.trim(),
    institutionName: input.institutionName.trim(),
    issueDate: input.issueDate.trim(),
  });
  return createHash("sha256").update(payload, "utf8").digest("hex");
}

export async function verifyOnChainRegistration(
  input: CertificateRegistrationInput
): Promise<OnChainRegistrationCheck> {
  if (
    (input.hashScheme === LEGACY_HASH_SCHEME && input.metadataVersion !== 1) ||
    (input.hashScheme === PDF_HASH_SCHEME && input.metadataVersion !== 2)
  ) {
    return { status: "invalid", message: "The certificate hash scheme and metadata version do not match." };
  }

  if (
    input.hashScheme === LEGACY_HASH_SCHEME &&
    getLegacyFieldsHash(input) !== input.certificateHash.toLowerCase()
  ) {
    return { status: "invalid", message: "The saved legacy SHA-256 does not match the certificate fields." };
  }

  const [txInfoResult, metadataResult] = await Promise.all([
    queryKoios("tx_info", input.transactionHash),
    queryKoios("tx_metadata", input.transactionHash),
  ]);
  const transaction = (txInfoResult as KoiosTransaction[]).find(
    (item) => item.tx_hash?.toLowerCase() === input.transactionHash.toLowerCase()
  );
  if (
    !transaction ||
    typeof transaction.block_height !== "number" ||
    transaction.block_height <= 0 ||
    !transaction.block_hash
  ) {
    return { status: "pending" };
  }

  const metadataRow = (metadataResult as KoiosMetadataRow[]).find(
    (item) => item.tx_hash?.toLowerCase() === input.transactionHash.toLowerCase()
  );
  const registration = metadataRow?.metadata?.[String(CERTIFICATE_METADATA_LABEL)] as
    | RegistrationMetadata
    | undefined;
  if (!registration || typeof registration !== "object" || Array.isArray(registration)) {
    return {
      status: "invalid",
      message: `Transaction is included in Preprod, but metadata label ${CERTIFICATE_METADATA_LABEL} is missing.`,
    };
  }

  const metadataSchemeMatches =
    (input.hashScheme === LEGACY_HASH_SCHEME &&
      registration.version === 1 &&
      registration.hashScheme === undefined) ||
    (input.hashScheme === PDF_HASH_SCHEME &&
      registration.version === 2 &&
      registration.hashScheme === PDF_HASH_SCHEME);
  if (
    registration.application !== "CertiChain" ||
    registration.type !== "certificate_registration" ||
    registration.certificateId !== input.certificateId ||
    typeof registration.certificateHash !== "string" ||
    registration.certificateHash.toLowerCase() !== input.certificateHash.toLowerCase() ||
    !metadataSchemeMatches
  ) {
    return {
      status: "invalid",
      message: `Transaction is included in Preprod, but metadata label ${CERTIFICATE_METADATA_LABEL} does not match this certificate ID, hash scheme, and SHA-256 hash.`,
    };
  }

  return {
    status: "confirmed",
    blockHeight: transaction.block_height,
    blockHash: transaction.block_hash,
    registeredAt: getBlockTimestamp(transaction),
  };
}

function getBlockTimestamp(transaction: KoiosTransaction): string | null {
  const timestamp = transaction.tx_timestamp ?? transaction.block_time;
  const milliseconds =
    typeof timestamp === "number"
      ? timestamp * 1000
      : typeof timestamp === "string" && /^\d+$/.test(timestamp)
        ? Number(timestamp) * 1000
        : typeof timestamp === "string"
          ? Date.parse(timestamp)
          : Number.NaN;
  return Number.isFinite(milliseconds) ? new Date(milliseconds).toISOString() : null;
}
