"use client";

import "regenerator-runtime/runtime.js";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import {
  PDFDocument,
  PageSizes,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { Certificate, CERTIFICATE_HASH_SCHEMES, computeSha256Bytes, getCertificateHashScheme } from "@/lib/certificates";

const FONT_PATHS = {
  latinRegular: "/fonts/noto-sans-latin-regular.woff",
  latinBold: "/fonts/noto-sans-latin-bold.woff",
  sinhalaRegular: "/fonts/noto-sans-sinhala-regular.woff",
  sinhalaBold: "/fonts/noto-sans-sinhala-bold.woff",
} as const;

export type PdfCertificateData = Pick<
  Certificate,
  "id" | "studentName" | "courseName" | "institutionName" | "issueDate"
>;

async function fetchFont(path: string): Promise<Uint8Array> {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Could not load the embedded certificate font (${response.status}).`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

function splitFontRuns(
  text: string,
  latinFont: PDFFont,
  sinhalaFont: PDFFont
): Array<{ text: string; font: PDFFont }> {
  const runs: Array<{ text: string; font: PDFFont }> = [];
  for (const character of text) {
    const font = /[\u0d80-\u0dff]/u.test(character) ? sinhalaFont : latinFont;
    const previous = runs[runs.length - 1];
    if (previous?.font === font) previous.text += character;
    else runs.push({ text: character, font });
  }
  return runs;
}

function measureRuns(
  runs: Array<{ text: string; font: PDFFont }>,
  fontSize: number
): number {
  return runs.reduce(
    (width, run) => width + run.font.widthOfTextAtSize(run.text, fontSize),
    0
  );
}

function drawFittedText(
  page: PDFPage,
  text: string,
  centerX: number,
  y: number,
  maxWidth: number,
  fontSize: number,
  minFontSize: number,
  latinFont: PDFFont,
  sinhalaFont: PDFFont,
  color: ReturnType<typeof rgb>
) {
  const runs = splitFontRuns(text, latinFont, sinhalaFont);
  let size = fontSize;
  let width = measureRuns(runs, size);
  while (width > maxWidth && size > minFontSize) {
    size -= 0.5;
    width = measureRuns(runs, size);
  }

  let x = centerX - width / 2;
  for (const run of runs) {
    page.drawText(run.text, { x, y, size, font: run.font, color });
    x += run.font.widthOfTextAtSize(run.text, size);
  }
}

export function getCertificateVerificationUrl(certificateId: string): string {
  const configuredBaseUrl = process.env.NEXT_PUBLIC_CERTIFICATE_VERIFY_BASE_URL;
  const baseUrl =
    configuredBaseUrl ||
    (process.env.NODE_ENV !== "production" && typeof window !== "undefined"
      ? window.location.origin
      : "");
  if (!baseUrl) {
    throw new Error("Set NEXT_PUBLIC_CERTIFICATE_VERIFY_BASE_URL to create a public verification QR code.");
  }
  return new URL(
    `/verify/certificate/${encodeURIComponent(certificateId)}`,
    baseUrl
  ).toString();
}

export async function generateCertificatePdf(
  certificate: PdfCertificateData,
  verificationUrl: string
): Promise<{ bytes: Uint8Array; sha256: string }> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Web Crypto is unavailable; a valid PDF SHA-256 digest cannot be generated.");
  }

  const [latinRegularBytes, latinBoldBytes, sinhalaRegularBytes, sinhalaBoldBytes] =
    await Promise.all([
      fetchFont(FONT_PATHS.latinRegular),
      fetchFont(FONT_PATHS.latinBold),
      fetchFont(FONT_PATHS.sinhalaRegular),
      fetchFont(FONT_PATHS.sinhalaBold),
    ]);

  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [latinRegular, latinBold, sinhalaRegular, sinhalaBold] = await Promise.all([
    pdf.embedFont(latinRegularBytes, { subset: true }),
    pdf.embedFont(latinBoldBytes, { subset: true }),
    pdf.embedFont(sinhalaRegularBytes, { subset: true }),
    pdf.embedFont(sinhalaBoldBytes, { subset: true }),
  ]);

  const page = pdf.addPage([PageSizes.A4[1], PageSizes.A4[0]]);
  const { width, height } = page.getSize();
  const navy = rgb(0.08, 0.16, 0.31);
  const blue = rgb(0.12, 0.32, 0.78);
  const sky = rgb(0.22, 0.68, 0.91);
  const slate = rgb(0.31, 0.38, 0.48);
  const pale = rgb(0.9, 0.94, 0.99);
  const center = width / 2;

  page.drawRectangle({
    x: 24,
    y: 24,
    width: width - 48,
    height: height - 48,
    borderColor: blue,
    borderWidth: 2,
  });
  page.drawRectangle({
    x: 32,
    y: 32,
    width: width - 64,
    height: height - 64,
    borderColor: pale,
    borderWidth: 1,
  });
  page.drawRectangle({ x: 24, y: height - 35, width: width - 48, height: 11, color: navy });
  page.drawRectangle({ x: 24, y: height - 35, width: 150, height: 11, color: sky });

  page.drawText("CERTICHAIN", {
    x: 70,
    y: height - 83,
    size: 18,
    font: latinBold,
    color: navy,
  });
  page.drawText("CARDANO PREPROD DIGITAL CREDENTIAL", {
    x: 70,
    y: height - 101,
    size: 8,
    font: latinRegular,
    color: slate,
  });
  page.drawLine({
    start: { x: 70, y: height - 117 },
    end: { x: width - 70, y: height - 117 },
    thickness: 1,
    color: pale,
  });

  drawFittedText(page, "CERTIFICATE OF ACHIEVEMENT", center, height - 174, width - 150, 15, 12, latinBold, sinhalaBold, blue);
  drawFittedText(page, certificate.studentName, center, height - 239, width - 150, 34, 20, latinBold, sinhalaBold, navy);
  page.drawLine({
    start: { x: center - 60, y: height - 256 },
    end: { x: center + 60, y: height - 256 },
    thickness: 2,
    color: sky,
  });
  drawFittedText(page, "has successfully completed the program", center, height - 286, width - 180, 12, 10, latinRegular, sinhalaRegular, slate);
  drawFittedText(page, certificate.courseName, center, height - 326, width - 150, 23, 14, latinBold, sinhalaBold, blue);
  drawFittedText(page, certificate.institutionName, center, height - 367, width - 150, 14, 11, latinRegular, sinhalaRegular, slate);

  page.drawLine({
    start: { x: 70, y: 150 },
    end: { x: width - 70, y: 150 },
    thickness: 1,
    color: pale,
  });
  page.drawText("DATE OF ISSUE", { x: 80, y: 125, size: 8, font: latinBold, color: slate});
  page.drawText(certificate.issueDate, { x: 80, y: 105, size: 12, font: latinRegular, color: navy });
  page.drawText("CERTIFICATE ID", { x: 80, y: 77, size: 8, font: latinBold, color: slate});
  page.drawText(certificate.id, { x: 80, y: 57, size: 12, font: latinBold, color: blue });

  const qrDataUrl = await QRCode.toDataURL(verificationUrl, {
    errorCorrectionLevel: "Q",
    margin: 1,
    width: 280,
    color: { dark: "#16336f", light: "#ffffff" },
  });
  const qrBase64 = qrDataUrl.slice(qrDataUrl.indexOf(",") + 1);
  const qrBytes = Uint8Array.from(atob(qrBase64), (character) => character.charCodeAt(0));
  const qr = await pdf.embedPng(qrBytes);
  const qrSize = 86;
  page.drawImage(qr, { x: width - 80 - qrSize, y: 66, width: qrSize, height: qrSize });
  page.drawText("SCAN TO VERIFY", {
    x: width - 80 - qrSize - 1,
    y: 54,
    size: 7,
    font: latinBold,
    color: slate,
  });

  const fixedDate = new Date(`${certificate.issueDate}T00:00:00.000Z`);
  pdf.setTitle(`CertiChain Certificate ${certificate.id}`);
  pdf.setAuthor("CertiChain");
  pdf.setCreator("CertiChain Certificate Generator");
  pdf.setProducer("CertiChain");
  pdf.setCreationDate(fixedDate);
  pdf.setModificationDate(fixedDate);

  const bytes = await pdf.save({ useObjectStreams: false });
  const sha256 = await computeSha256Bytes(bytes);
  return { bytes, sha256 };
}

export function downloadCertificatePdf(bytes: Uint8Array, certificateId: string) {
  const exactBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([exactBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${certificateId}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function downloadStoredCertificatePdf(certificate: Certificate) {
  if (getCertificateHashScheme(certificate) !== CERTIFICATE_HASH_SCHEMES.PDF_SHA256) {
    throw new Error("This legacy certificate uses a fields-based hash and has no PDF-byte digest.");
  }

  const verificationUrl =
    certificate.verificationUrl ?? getCertificateVerificationUrl(certificate.id);
  const generated = await generateCertificatePdf(certificate, verificationUrl);
  if (generated.sha256 !== certificate.hash) {
    throw new Error("The regenerated PDF bytes do not match the certificate’s stored PDF SHA-256 digest.");
  }
  downloadCertificatePdf(generated.bytes, certificate.id);
}
