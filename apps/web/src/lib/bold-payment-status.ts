/** Provider approval is not proof that local subscription activation committed. */
export function boldPaymentStatus(estado: string, applicationState?: string): "approved" | "activation_pending" | "declined" | "pending" {
  if (estado === "APPROVED") return applicationState === "APPLIED" ? "approved" : "activation_pending";
  if (["REJECTED", "FAILED", "VOIDED"].includes(estado)) return "declined";
  return "pending";
}
