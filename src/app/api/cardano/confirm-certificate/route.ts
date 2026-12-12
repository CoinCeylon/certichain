import { createHash } from "node:crypto";

const KOIOS_PREPROD_URL = "https://preprod.koios.rest/api/v1";
const CERT_METADATA_LABEL = 1337;
const LEGACY_HASH_SCHEME = "LEGACY_FIELDS_JSON_SHA256";
const PDF_HASH_SCHEME = "PDF_SHA256";

interface KoiosTransaction {
  tx_hash?: string;
  block_height?: number | null;
  block_hash?: string | null;
}

interface KoiosMetadataRow {
  tx_hash?: string;
  metadata?: Record<string, unknown>;
}

interface CertificateRegistrationMetadata {
  application?: unknown;
  type?: unknown;
  certificateId?: unknown;
  certificateHash?: unknown;
  studentName?: unknown;
  courseName?: unknown;
  institutionName?: unknown;
  issueDate?: unknown;
  hashScheme?: unknown;
  version?: unknown;
}

class KoiosRequestError extends Error {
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

function errorResponse(error: unknown) {
  const koiosError = error instanceof KoiosRequestError ? error : null;
  const status = koiosError?.status === 429 ? 429 : 503;
  return Response.json(
    {
      error: {
        code: status === 429 ? "KOIOS_RATE_LIMITED" : "KOIOS_UNAVAILABLE",
        message:
          koiosError?.message ??
          "Koios Preprod confirmation lookup failed unexpectedly. Retry shortly.",
      },
    },
    { status }
  );
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: { code: "INVALID_REQUEST", message: "Request body must be valid JSON." } }, { status: 400 });
  }

  if (typeof body !== "object" || body === null) {
    return Response.json({ error: { code: "INVALID_REQUEST", message: "A transaction hash, certificate ID, and certificate hash are required." } }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const {
    txHash,
    certificateId,
    certificateHash,
    hashScheme,
    studentName,
    courseName,
    institutionName,
    issueDate,
  } = input;
  if (
    typeof txHash !== "string" || !/^[0-9a-f]{64}$/i.test(txHash) ||
    typeof certificateId !== "string" || certificateId.trim().length === 0 || certificateId.length > 128 ||
    typeof certificateHash !== "string" || !/^[0-9a-f]{64}$/i.test(certificateHash) ||
    (hashScheme !== LEGACY_HASH_SCHEME && hashScheme !== PDF_HASH_SCHEME) ||
    (hashScheme === LEGACY_HASH_SCHEME &&
      [studentName, courseName, institutionName, issueDate].some((field) => typeof field !== "string"))
  ) {
    return Response.json({ error: { code: "INVALID_REQUEST", message: "Transaction hash, certificate ID, or certificate SHA-256 hash is invalid." } }, { status: 400 });
  }

  if (hashScheme === LEGACY_HASH_SCHEME) {
    const legacyPayload = JSON.stringify({
      id: certificateId.trim(),
      studentName: (studentName as string).trim(),
      courseName: (courseName as string).trim(),
      institutionName: (institutionName as string).trim(),
      issueDate: (issueDate as string).trim(),
    });
    const computedLegacyHash = createHash("sha256").update(legacyPayload, "utf8").digest("hex");
    if (computedLegacyHash !== certificateHash.toLowerCase()) {
      return Response.json({
        status: "invalid" as const,
        message: "The saved legacy SHA-256 does not match the certificate fields.",
      });
    }
  }

  try {
    const [txInfoResult, metadataResult] = await Promise.all([
      queryKoios("tx_info", txHash),
      queryKoios("tx_metadata", txHash),
    ]);
    const transactions = txInfoResult as KoiosTransaction[];
    const transaction = transactions.find(
      (item) => item.tx_hash?.toLowerCase() === txHash.toLowerCase()
    );

    if (
      !transaction ||
      typeof transaction.block_height !== "number" ||
      transaction.block_height <= 0 ||
      !transaction.block_hash
    ) {
      return Response.json({ status: "pending" as const });
    }

    const metadataRows = metadataResult as KoiosMetadataRow[];
    const metadataRow = metadataRows.find(
      (item) => item.tx_hash?.toLowerCase() === txHash.toLowerCase()
    );
    const registration = metadataRow?.metadata?.[String(CERT_METADATA_LABEL)] as
      | CertificateRegistrationMetadata
      | undefined;

    if (!registration || typeof registration !== "object" || Array.isArray(registration)) {
      return Response.json({
        status: "invalid" as const,
        message: `Transaction is included in Preprod, but metadata label ${CERT_METADATA_LABEL} is missing.`,
      });
    }

    const metadataSchemeMatches =
      (hashScheme === LEGACY_HASH_SCHEME &&
        registration.version === 1 &&
        registration.hashScheme === undefined) ||
      (hashScheme === PDF_HASH_SCHEME &&
        registration.version === 2 &&
        registration.hashScheme === PDF_HASH_SCHEME);

    if (
      registration.application !== "CertiChain" ||
      registration.type !== "certificate_registration" ||
      registration.certificateId !== certificateId ||
      typeof registration.certificateHash !== "string" ||
      registration.certificateHash.toLowerCase() !== certificateHash.toLowerCase() ||
      !metadataSchemeMatches
    ) {
      return Response.json({
        status: "invalid" as const,
        message: `Transaction is included in Preprod, but metadata label ${CERT_METADATA_LABEL} does not match this certificate ID and SHA-256 hash.`,
      });
    }

    return Response.json({
      status: "confirmed" as const,
      blockHeight: transaction.block_height,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
