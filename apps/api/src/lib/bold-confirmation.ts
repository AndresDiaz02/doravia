/** Internal observation from a provider adapter, never accepted from an HTTP body.
 * Voucher v2 documents total/reference/status but not currency. Its adapter must
 * leave currency unknown; do not infer it from the amount or the purchase.
 */
export interface BoldObservation {
  source?: "voucher-v2" | "signed-event-v1";
  state: string;
  reference: string | null;
  amount: string | number | null;
  currency: string | null;
  transactionId: string | null;
}
export function decodeBoldVoucher(data: Record<string, unknown>): BoldObservation {
  const str = (key: string) => typeof data[key] === "string" ? data[key] as string : null;
  return { source: "voucher-v2", state: str("payment_status") ?? "UNKNOWN", reference: str("reference_id"),
    amount: typeof data.total === "string" || typeof data.total === "number" ? data.total : null,
    currency: null, transactionId: str("transaction_id") };
}
export function moneyMinor(value: unknown): bigint | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  if (typeof value === "number" && (!Number.isFinite(value) || value < 0)) return null;
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(String(value));
  return match ? BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0")) : null;
}
export function confirmationError(payment: { reference_id: string; monto: string; moneda: string }, observation: BoldObservation): string | null {
  if (observation.reference !== payment.reference_id) return "REFERENCE_MISMATCH";
  if (!observation.transactionId || observation.transactionId.length > 100) return "TRANSACTION_UNVERIFIED";
  if (moneyMinor(observation.amount) === null || moneyMinor(observation.amount) !== moneyMinor(payment.monto)) return "AMOUNT_MISMATCH";
  if (!observation.currency) return "CURRENCY_UNVERIFIED";
  if (payment.moneda !== "COP" || observation.currency !== payment.moneda) return "CURRENCY_MISMATCH";
  return null;
}
