/** Date comparisons adapted from PR #1 (62b3409), now per product and with
 * proposed configurable 7/3 policy. No prices or installment rules live here. */
export type SubscriptionState = "trial" | "active" | "grace" | "suspended" | "archived";
export type BillingCycle = "mensual" | "anual";
export function subscriptionPolicy() {
    const days = (name: string, fallback: number, minimum: number) => {
        const value = Number(process.env[name] ?? fallback);
        if (!Number.isInteger(value) || value < minimum || value > 365)
            throw new Error(`Invalid subscription policy: ${name}`);
        return value;
    };
    return { trialDays: days("SUBSCRIPTION_TRIAL_DAYS", 7, 1), graceDays: days("SUBSCRIPTION_GRACE_DAYS", 3, 0) };
}
export function subscriptionState(row: {
    status: string;
    ends_at: Date | string;
    grace_days?: number;
    suspension_reason?: string | null;
}, now = new Date()): SubscriptionState {
    if (!["trial", "active", "grace", "suspended", "archived", "cancelled"].includes(row.status))
        return "suspended";
    if (row.status === "suspended" && row.suspension_reason !== "period_expired")
        return "suspended";
    if (["archived", "cancelled"].includes(row.status))
        return "archived";
    if (row.suspension_reason && row.suspension_reason !== "period_expired")
        return "suspended";
    const end = new Date(row.ends_at).getTime();
    if (!Number.isFinite(end))
        return "suspended";
    if (now.getTime() < end)
        return row.status === "trial" ? "trial" : "active";
    return now.getTime() < end + (row.grace_days ?? 0) * 86400000 ? "grace" : "suspended";
}
export function usableSubscription(state: SubscriptionState) { return ["trial", "active", "grace"].includes(state); }
export function addBillingPeriod(start: Date, cycle: BillingCycle): Date {
    if (!["mensual", "anual"].includes(cycle))
        throw new Error("Installments require approved financing policy");
    // UTC calendar arithmetic, clamp Jan 31 and leap days rather than overflowing.
    const month = start.getUTCMonth() + (cycle === "mensual" ? 1 : 12);
    const first = new Date(Date.UTC(start.getUTCFullYear(), month, 1, start.getUTCHours(), start.getUTCMinutes(), start.getUTCSeconds(), start.getUTCMilliseconds()));
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    first.setUTCDate(Math.min(start.getUTCDate(), last));
    return first;
}
export function renewalPeriod(end: Date | string | undefined, cycle: BillingCycle, now = new Date()) {
    const current = end ? new Date(end) : now;
    const startsAt = current > now ? current : now;
    return { startsAt, endsAt: addBillingPeriod(startsAt, cycle) };
}
export function normalizedMRR(amount: string | number | null, cycle: string) {
    if (amount === null || !["mensual", "anual"].includes(cycle))
        return null;
    const n = Number(amount);
    if (!Number.isFinite(n) || n < 0)
        return null;
    return cycle === "anual" ? n / 12 : n;
}
