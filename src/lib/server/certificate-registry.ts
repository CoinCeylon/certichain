import "server-only";
import { randomUUID } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import bundledRegistry from "@/data/certificates.json";

export interface StaticCertificateEntry {
  certificateId: string;
  studentName: string;
  courseName: string;
  institutionName: string;
  issueDate: string;
  certificateHash: string;
  hashScheme: "LEGACY_FIELDS_JSON_SHA256" | "PDF_SHA256";
  version: 1 | 2;
  transactionHash: string;
}

interface StaticCertificateRegistry {
  certificates: StaticCertificateEntry[];
}

export type RegistryWriteResult =
  | { status: "stored" }
  | { status: "already_exists" }
  | { status: "conflict"; message: string }
  | { status: "manual_update_required"; message: string }
  | { status: "unavailable"; message: string };

const registryPath = join(process.cwd(), "src", "data", "certificates.json");
let queuedWrite: Promise<void> = Promise.resolve();

function validateRegistry(value: unknown): StaticCertificateRegistry {
  if (
    typeof value !== "object" || value === null ||
    !Array.isArray((value as { certificates?: unknown }).certificates)
  ) {
    throw new Error("The static certificate registry has an invalid JSON structure.");
  }
  const registry = value as StaticCertificateRegistry;
  const ids = registry.certificates.map((entry) => entry.certificateId.toUpperCase());
  if (new Set(ids).size !== ids.length) {
    throw new Error("The static certificate registry contains duplicate certificate IDs.");
  }
  return registry;
}

export async function readStaticCertificateRegistry(): Promise<StaticCertificateRegistry> {
  if (process.env.NODE_ENV === "production") {
    return validateRegistry(bundledRegistry);
  }

  const content = await readFile(registryPath, "utf8");
  return validateRegistry(JSON.parse(content));
}

export async function findStaticCertificate(
  certificateId: string
): Promise<StaticCertificateEntry | undefined> {
  const registry = await readStaticCertificateRegistry();
  const normalizedId = certificateId.trim().toUpperCase();
  return registry.certificates.find(
    (entry) => entry.certificateId.toUpperCase() === normalizedId
  );
}

function areSameEntry(left: StaticCertificateEntry, right: StaticCertificateEntry) {
  return (
    left.certificateId === right.certificateId &&
    left.studentName === right.studentName &&
    left.courseName === right.courseName &&
    left.institutionName === right.institutionName &&
    left.issueDate === right.issueDate &&
    left.certificateHash.toLowerCase() === right.certificateHash.toLowerCase() &&
    left.hashScheme === right.hashScheme &&
    left.version === right.version &&
    left.transactionHash.toLowerCase() === right.transactionHash.toLowerCase()
  );
}

export function addVerifiedCertificateToStaticRegistry(
  entry: StaticCertificateEntry
): Promise<RegistryWriteResult> {
  if (process.env.NODE_ENV === "production") {
    return Promise.resolve({
      status: "manual_update_required",
      message:
        "The deployed static registry is read-only. Add this verified entry to src/data/certificates.json and redeploy.",
    });
  }

  const operation = queuedWrite.then(async (): Promise<RegistryWriteResult> => {
    try {
      const registry = validateRegistry(JSON.parse(await readFile(registryPath, "utf8")));
      const existing = registry.certificates.find(
        (item) => item.certificateId.toUpperCase() === entry.certificateId.toUpperCase()
      );
      if (existing) {
        return areSameEntry(existing, entry)
          ? { status: "already_exists" }
          : {
              status: "conflict",
              message: `Certificate ID ${entry.certificateId} already has a different registry entry. The existing entry was preserved.`,
            };
      }

      registry.certificates.push(entry);
      const temporaryPath = `${registryPath}.${randomUUID()}.tmp`;
      await writeFile(temporaryPath, `${JSON.stringify(registry, null, 2)}\n`, "utf8");
      await rename(temporaryPath, registryPath);
      return { status: "stored" };
    } catch (error) {
      return {
        status: "unavailable",
        message:
          error instanceof Error
            ? `The certificate was verified, but the local static registry could not be updated: ${error.message}`
            : "The certificate was verified, but the local static registry could not be updated.",
      };
    }
  });

  queuedWrite = operation.then(() => undefined, () => undefined);
  return operation;
}
