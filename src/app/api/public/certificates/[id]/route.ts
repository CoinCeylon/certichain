import {
  LEGACY_HASH_SCHEME,
  PDF_HASH_SCHEME,
  KoiosRequestError,
  verifyOnChainRegistration,
  type CertificateRegistrationInput,
} from "@/lib/server/cardano-registration";
import { findStaticCertificate } from "@/lib/server/certificate-registry";

const CERTIFICATE_ID_PATTERN = /^CERT-[A-Z0-9]{4}-[A-Z0-9]{1,16}$/i;

function unavailableResponse(message: string, status = 503) {
  return Response.json(
    { status: "unverifiable", message },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await context.params;
  const certificateId = rawId.trim().toUpperCase();
  if (!CERTIFICATE_ID_PATTERN.test(certificateId)) {
    return Response.json(
      { status: "unverifiable", message: "The certificate ID format is invalid." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  let record;
  try {
    record = await findStaticCertificate(certificateId);
  } catch (error) {
    return unavailableResponse(
      error instanceof Error
        ? error.message
        : "The public certificate registry is temporarily unavailable."
    );
  }
  if (!record) {
    return Response.json(
      {
        status: "unregistered",
        message: "No verified public registry record exists for this certificate ID.",
      },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const schemeAndVersionMatch =
    (record.hashScheme === LEGACY_HASH_SCHEME && record.version === 1) ||
    (record.hashScheme === PDF_HASH_SCHEME && record.version === 2);
  if (
    record.certificateId.toUpperCase() !== certificateId ||
    !schemeAndVersionMatch ||
    !/^[0-9a-f]{64}$/i.test(record.certificateHash) ||
    !/^[0-9a-f]{64}$/i.test(record.transactionHash) ||
    typeof record.studentName !== "string" ||
    typeof record.courseName !== "string" ||
    typeof record.institutionName !== "string" ||
    typeof record.issueDate !== "string"
  ) {
    return unavailableResponse("The public registry record is incomplete or internally inconsistent.", 422);
  }

  const input: CertificateRegistrationInput = {
    certificateId: record.certificateId,
    certificateHash: record.certificateHash,
    hashScheme: record.hashScheme,
    metadataVersion: record.version,
    transactionHash: record.transactionHash,
    studentName: record.studentName,
    courseName: record.courseName,
    institutionName: record.institutionName,
    issueDate: record.issueDate,
  };

  try {
    const verification = await verifyOnChainRegistration(input);
    if (verification.status === "pending") {
      return unavailableResponse("Koios could not currently confirm transaction inclusion. Please retry.");
    }
    if (verification.status === "invalid") {
      return unavailableResponse(verification.message, 422);
    }

    return Response.json(
      {
        status: "verified",
        certificate: {
          id: record.certificateId,
          studentName: record.studentName,
          courseName: record.courseName,
          institutionName: record.institutionName,
          issueDate: record.issueDate,
          hashScheme: record.hashScheme,
          hash: record.certificateHash.toLowerCase(),
          blockchainNetwork: "Cardano Preprod",
          registrationStatus: "Confirmed",
          registeredAt: verification.registeredAt,
        },
        transaction: {
          hash: record.transactionHash.toLowerCase(),
          blockHeight: verification.blockHeight,
          blockHash: verification.blockHash,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const message =
      error instanceof KoiosRequestError
        ? error.message
        : "Koios Preprod verification is temporarily unavailable. Please retry.";
    return unavailableResponse(message, error instanceof KoiosRequestError && error.status === 429 ? 429 : 503);
  }
}
