import { createHmac, timingSafeEqual } from "node:crypto";
import type { BoldObservation } from "./bold-confirmation.js";

/** Offline contract implementation from https://developers.bold.co/webhook
 * HMAC-SHA256 over Base64(raw bytes), hexadecimal x-bold-signature.
 * NOT wired to the HTTP webhook: merchant fixtures/configuration still require
 * validation before enabling any real event ingestion.
 */
export function decodeSignedBoldObservation(raw: Buffer, signature: string, secret: string, expectedMerchant: string): BoldObservation {
  if (!secret || !expectedMerchant || raw.length > 256 * 1024 || !/^[0-9a-fA-F]{64}$/.test(signature)) throw new Error("BOLD_SIGNATURE_INVALID");
  const expected = createHmac("sha256", secret).update(raw.toString("base64")).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, "hex"))) throw new Error("BOLD_SIGNATURE_INVALID");
  const parsed = JSON.parse(raw.toString("utf8")) as Record<string, unknown>;
  const object = (v: unknown): Record<string, unknown> => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};
  const data = object(parsed.data), amount = object(data.amount), metadata = object(data.metadata);
  const text = (value: unknown) => typeof value === "string" ? value : null;
  if (data.merchant_id !== expectedMerchant) throw new Error("BOLD_MERCHANT_MISMATCH");
  if (parsed.type !== "SALE_APPROVED" && parsed.type !== "SALE_REJECTED") throw new Error("BOLD_EVENT_UNSUPPORTED");
  const id = text(data.payment_id);
  if (!id || id.length > 100 || parsed.subject !== id) throw new Error("BOLD_TRANSACTION_INVALID");
  return { state: parsed.type === "SALE_APPROVED" ? "APPROVED" : "REJECTED", reference: text(metadata.reference),
    amount: typeof amount.total === "number" || typeof amount.total === "string" ? amount.total : null,
    currency: text(amount.currency), transactionId: id, source: "signed-event-v1" };
}
