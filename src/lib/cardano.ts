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
