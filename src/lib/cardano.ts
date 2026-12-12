import { KoiosProvider, MeshTxBuilder } from "@meshsdk/core";
import type { MeshCardanoBrowserWallet } from "@meshsdk/react";
import {
  CERTIFICATE_HASH_SCHEMES,
  type Certificate,
  type CertificateHashScheme,
  getCertificateHashScheme,
} from "@/lib/certificates";

export const KOIOS_PREPROD_URL = "https://preprod.koios.rest/api/v1";

export const TEST_METADATA_LABEL = 674;

export const TEST_TRANSACTION_METADATA = {
  application: "CertiChain",
  purpose: "blockchain integration test",
  environment: "Preprod",
  version: 1,
} as const;

export const CERT_METADATA_LABEL = 1337;

export type CertificateRegistrationMetadata =
  | {
      application: "CertiChain";
      type: "certificate_registration";
      certificateId: string;
      certificateHash: string;
      version: 1;
    }
  | {
      application: "CertiChain";
      type: "certificate_registration";
      certificateId: string;
      certificateHash: string;
      hashScheme: typeof CERTIFICATE_HASH_SCHEMES.PDF_SHA256;
      version: 2;
    };

export function buildCertificateRegistrationMetadata(
  certificateId: string,
  certificateHash: string,
  hashScheme: CertificateHashScheme = CERTIFICATE_HASH_SCHEMES.LEGACY_FIELDS_JSON_SHA256
): CertificateRegistrationMetadata {
  if (new TextEncoder().encode(certificateId).byteLength > 64) {
    throw new Error("Certificate ID exceeds Cardano’s 64-byte metadata text limit.");
  }
  if (!/^[0-9a-f]{64}$/i.test(certificateHash)) {
    throw new Error("Certificate hash must be a 32-byte SHA-256 hex digest.");
  }

  const common = {
    application: "CertiChain" as const,
    type: "certificate_registration" as const,
    certificateId,
    certificateHash,
  };
  if (hashScheme === CERTIFICATE_HASH_SCHEMES.PDF_SHA256) {
    return {
      ...common,
      hashScheme: CERTIFICATE_HASH_SCHEMES.PDF_SHA256,
      version: 2,
    };
  }
  if (hashScheme !== CERTIFICATE_HASH_SCHEMES.LEGACY_FIELDS_JSON_SHA256) {
    throw new Error("Unsupported certificate hash scheme.");
  }
  return { ...common, version: 1 };
}
export interface BuiltMetadataTxResult {
  unsignedTx: string;
  estimatedFee: string | null;
  utxoCount: number;
  totalLovelace: string;
  changeAddress: string;
}

export async function buildMetadataTransaction(
  wallet: MeshCardanoBrowserWallet,
  label: number,
  metadata: object
): Promise<BuiltMetadataTxResult> {
  const utxos = await wallet.getUtxosMesh();
  const changeAddress = await wallet.getChangeAddressBech32();

  let lovelaceSum = BigInt(0);
  for (const utxo of utxos) {
    const adaAsset = utxo.output.amount.find((a) => a.unit === "lovelace");
    if (adaAsset) {
      lovelaceSum += BigInt(adaAsset.quantity);
    }
  }

  if (utxos.length === 0 || lovelaceSum === BigInt(0)) {
    throw new Error(
      "No available UTXOs with test ADA found in your wallet. Please fund your Lace Preprod address from the Cardano Testnet Faucet."
    );
  }

  const provider = createPreprodProvider();
  const txBuilder = new MeshTxBuilder({
    fetcher: provider,
  });

  const unsignedTx = await txBuilder
    .metadataValue(label, metadata)
    .selectUtxosFrom(utxos)
    .changeAddress(changeAddress)
    .complete();

  const feeValue = txBuilder.meshTxBuilderBody?.fee;

  return {
    unsignedTx,
    estimatedFee: feeValue ? String(feeValue) : null,
    utxoCount: utxos.length,
    totalLovelace: lovelaceSum.toString(),
    changeAddress,
  };
}

export type CertificateRegistrationCheck =
  | { status: "pending" }
  | { status: "invalid"; message: string }
  | {
      status: "confirmed";
      blockHeight: number;
      registryStatus?:
        | "stored"
        | "already_exists"
        | "conflict"
        | "manual_update_required"
        | "unavailable";
      registryMessage?: string;
      registryEntry?: {
        certificateId: string;
        studentName: string;
        courseName: string;
        institutionName: string;
        issueDate: string;
        certificateHash: string;
        hashScheme: "LEGACY_FIELDS_JSON_SHA256" | "PDF_SHA256";
        version: 1 | 2;
        transactionHash: string;
      };
    };

const activeConfirmationRequests = new Map<
  string,
  Promise<CertificateRegistrationCheck>
>();

export function checkCertificateRegistration(
  txHash: string,
  certificate: Pick<
    Certificate,
    | "id"
    | "hash"
    | "hashScheme"
    | "studentName"
    | "courseName"
    | "institutionName"
    | "issueDate"
  >
): Promise<CertificateRegistrationCheck> {
  const requestKey = `${txHash.toLowerCase()}:${certificate.id.toUpperCase()}`;
  const activeRequest = activeConfirmationRequests.get(requestKey);
  if (activeRequest) return activeRequest;

  const hashScheme = getCertificateHashScheme(certificate);
  const request = fetch("/api/cardano/confirm-certificate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      txHash,
      certificateId: certificate.id,
      certificateHash: certificate.hash,
      hashScheme,
      studentName: certificate.studentName,
      courseName: certificate.courseName,
      institutionName: certificate.institutionName,
      issueDate: certificate.issueDate,
    }),
    cache: "no-store",
  }).then(async (response) => {
    const payload = (await response.json().catch(() => null)) as
      | (CertificateRegistrationCheck & { error?: { message?: string; code?: string } })
      | null;
    if (!response.ok) {
      const error = new Error(
        payload?.error?.message ?? "The CertiChain Koios verification route returned an unexpected error."
      );
      Object.assign(error, { status: response.status, code: payload?.error?.code });
      throw error;
    }

    if (
      payload?.status === "pending" ||
      (payload?.status === "invalid" && typeof payload.message === "string") ||
      (payload?.status === "confirmed" && Number.isInteger(payload.blockHeight) && payload.blockHeight > 0)
    ) {
      return payload as CertificateRegistrationCheck;
    }
    throw new Error("The CertiChain verification route returned an invalid confirmation response.");
  });

  activeConfirmationRequests.set(requestKey, request);
  const clearRequest = () => {
    if (activeConfirmationRequests.get(requestKey) === request) {
      activeConfirmationRequests.delete(requestKey);
    }
  };
  void request.then(clearRequest, clearRequest);
  return request;
}
export function createPreprodProvider(): KoiosProvider {
  return new KoiosProvider("preprod");
}

export function getPreprodExplorerTxUrl(txHash: string): string {
  return `https://preprod.cardanoscan.io/transaction/${txHash}`;
}

export function formatLovelaceToAda(lovelace: string | number | bigint): string {
  try {
    const value = BigInt(lovelace);
    const ada = Number(value) / 1_000_000;
    return ada.toFixed(6).replace(/\.?0+$/, "");
  } catch {
    return "0";
  }
}

export function formatKoiosError(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null) {
    const errObj = error as {
      response?: { status?: number };
      status?: number;
      message?: string;
    };
    const status = errObj.response?.status ?? errObj.status;
    if (status === 429) {
      return "Koios public API rate limit reached (HTTP 429). Please wait a few seconds and try again.";
    }
    if (status && status >= 500) {
      return errObj.message || `Koios Preprod service temporarily unavailable (HTTP ${status}). Please try again shortly.`;
    }
    if (errObj.message?.toLowerCase().includes("failed to fetch")) {
      return "Could not reach the CertiChain confirmation endpoint. Check your connection and retry; the saved certificate status was not changed.";
    }
    if (errObj.message) {
      if (errObj.message.includes("429")) {
        return "Koios public API rate limit reached (HTTP 429). Please wait a few seconds and try again.";
      }
      if (errObj.message.toLowerCase().includes("network error")) {
        return "Network error reaching Koios Preprod API (https://preprod.koios.rest/api/v1). Check your internet connection and try again.";
      }
      return errObj.message;
    }
  }
  return fallback;
}
