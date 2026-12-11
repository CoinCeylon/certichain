import { KoiosProvider, MeshTxBuilder } from "@meshsdk/core";
import type { MeshCardanoBrowserWallet } from "@meshsdk/react";

export const KOIOS_PREPROD_URL = "https://preprod.koios.rest/api/v1";

export const TEST_METADATA_LABEL = 674;

export const TEST_TRANSACTION_METADATA = {
  application: "CertiChain",
  purpose: "blockchain integration test",
  environment: "Preprod",
  version: 1,
} as const;

export const CERT_METADATA_LABEL = 1337;

export interface CertificateRegistrationMetadata {
  application: "CertiChain";
  type: "certificate_registration";
  certificateId: string;
  certificateHash: string;
  version: 1;
}

export function buildCertificateRegistrationMetadata(
  certificateId: string,
  certificateHash: string
): CertificateRegistrationMetadata {
  return {
    application: "CertiChain",
    type: "certificate_registration",
    certificateId,
    certificateHash,
    version: 1,
  };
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
  | { status: "confirmed"; blockHeight: number };

export async function checkCertificateRegistration(
  txHash: string,
  certificateId: string,
  certificateHash: string
): Promise<CertificateRegistrationCheck> {
  const request = async (endpoint: "tx_info" | "tx_metadata") => {
    const response = await fetch(`${KOIOS_PREPROD_URL}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _tx_hashes: [txHash] }),
    });
    if (!response.ok) {
      const error = new Error(`Koios Preprod request failed (HTTP ${response.status}).`);
      Object.assign(error, { status: response.status });
      throw error;
    }
    return response.json() as Promise<unknown>;
  };

  const [txInfoResult, metadataResult] = await Promise.all([
    request("tx_info"),
    request("tx_metadata"),
  ]);
  const transactions = Array.isArray(txInfoResult)
    ? (txInfoResult as Array<{ tx_hash?: string; block_height?: number | null; block_hash?: string | null }>)
    : [];
  const transaction = transactions.find(
    (item) => item.tx_hash?.toLowerCase() === txHash.toLowerCase()
  );

  if (!transaction || !transaction.block_height || !transaction.block_hash) {
    return { status: "pending" };
  }

  const metadataRows = Array.isArray(metadataResult)
    ? (metadataResult as Array<{ tx_hash?: string; metadata?: Record<string, unknown> }>)
    : [];
  const metadataRow = metadataRows.find(
    (item) => item.tx_hash?.toLowerCase() === txHash.toLowerCase()
  );
  const label = metadataRow?.metadata?.[String(CERT_METADATA_LABEL)];

  if (!label || typeof label !== "object" || Array.isArray(label)) {
    return {
      status: "invalid",
      message: `Transaction is included in Preprod, but metadata label ${CERT_METADATA_LABEL} is missing.`,
    };
  }

  const registration = label as Partial<CertificateRegistrationMetadata>;
  if (
    registration.application !== "CertiChain" ||
    registration.type !== "certificate_registration" ||
    registration.version !== 1 ||
    registration.certificateId !== certificateId ||
    registration.certificateHash?.toLowerCase() !== certificateHash.toLowerCase()
  ) {
    return {
      status: "invalid",
      message: `Transaction is included in Preprod, but metadata label ${CERT_METADATA_LABEL} does not match this certificate ID and SHA-256 hash.`,
    };
  }

  return { status: "confirmed", blockHeight: transaction.block_height };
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
      return `Koios Preprod service temporarily unavailable (HTTP ${status}). Please try again shortly.`;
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
