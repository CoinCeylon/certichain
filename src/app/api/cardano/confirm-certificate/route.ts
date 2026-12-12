import {
  LEGACY_HASH_SCHEME,
  PDF_HASH_SCHEME,
  KoiosRequestError,
  verifyOnChainRegistration,
  type CertificateRegistrationInput,
} from "@/lib/server/cardano-registration";
import {
  addVerifiedCertificateToStaticRegistry,
  type StaticCertificateEntry,
} from "@/lib/server/certificate-registry";

function getErrorResponse(error: unknown) {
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
    return Response.json(
      { error: { code: "INVALID_REQUEST", message: "Request body must be valid JSON." } },
      { status: 400 }
    );
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return Response.json(
      { error: { code: "INVALID_REQUEST", message: "A certificate registration payload is required." } },
      { status: 400 }
    );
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
    typeof certificateId !== "string" || !/^CERT-[A-Z0-9]{4}-[A-Z0-9]{1,16}$/i.test(certificateId) ||
    typeof certificateHash !== "string" || !/^[0-9a-f]{64}$/i.test(certificateHash) ||
    (hashScheme !== LEGACY_HASH_SCHEME && hashScheme !== PDF_HASH_SCHEME) ||
    typeof studentName !== "string" || studentName.trim().length === 0 ||
    typeof courseName !== "string" || courseName.trim().length === 0 ||
    typeof institutionName !== "string" || institutionName.trim().length === 0 ||
    typeof issueDate !== "string" || issueDate.trim().length === 0
  ) {
    return Response.json(
      {
        error: {
          code: "INVALID_REQUEST",
          message: "Transaction hash, certificate ID, hash scheme, certificate digest, or certificate details are invalid.",
        },
      },
      { status: 400 }
    );
  }

  const registration: CertificateRegistrationInput = {
    transactionHash: txHash,
    certificateId,
    certificateHash,
    hashScheme,
    metadataVersion: hashScheme === LEGACY_HASH_SCHEME ? 1 : 2,
    studentName,
    courseName,
    institutionName,
    issueDate,
  };

  try {
    const result = await verifyOnChainRegistration(registration);
    if (result.status !== "confirmed") {
      return Response.json(result);
    }

    const registryEntry: StaticCertificateEntry = {
      certificateId: registration.certificateId,
      studentName: registration.studentName,
      courseName: registration.courseName,
      institutionName: registration.institutionName,
      issueDate: registration.issueDate,
      certificateHash: registration.certificateHash.toLowerCase(),
      hashScheme: registration.hashScheme,
      version: registration.metadataVersion,
      transactionHash: registration.transactionHash.toLowerCase(),
    };
    const registryResult = await addVerifiedCertificateToStaticRegistry(registryEntry);
    return Response.json({
      ...result,
      registryStatus: registryResult.status,
      ...(registryResult.status !== "stored" && registryResult.status !== "already_exists"
        ? { registryMessage: registryResult.message, registryEntry }
        : {}),
    });
  } catch (error) {
    return getErrorResponse(error);
  }
}
