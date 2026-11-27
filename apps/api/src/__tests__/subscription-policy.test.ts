import { isSubscriptionLimitError } from "../lib/subscription-errors.js";
import { describe, it, expect, afterEach, vi } from "vitest";
import { subscriptionPolicy, subscriptionState, usableSubscription, addBillingPeriod, renewalPeriod, normalizedMRR } from "../lib/subscription-policy.js";
import { recoveryRoute } from "../services/subscription-lifecycle.service.js";
vi.mock("@workspace/db", () => ({ db: {}, tenants: {}, plans: {}, product_subscriptions: {}, subscription_transitions: {}, plan_features: {} }));
describe("SUB001 deterministic policy", () => {
    afterEach(() => vi.unstubAllEnvs());
    it("defaults to configurable 7 trial / 3 grace", () => { vi.stubEnv("SUBSCRIPTION_TRIAL_DAYS", "7"); vi.stubEnv("SUBSCRIPTION_GRACE_DAYS", "3"); expect(subscriptionPolicy()).toEqual({ trialDays: 7, graceDays: 3 }); vi.stubEnv("SUBSCRIPTION_TRIAL_DAYS", "10"); expect(subscriptionPolicy().trialDays).toBe(10); });
    it.each(["-1", "0", "1.5", "NaN", "366"])("rejects invalid trial %s", value => { vi.stubEnv("SUBSCRIPTION_TRIAL_DAYS", value); expect(subscriptionPolicy).toThrow(); });
    it.each([
        ["trial", "2027-01-07T23:59:59Z", "trial"], ["trial", "2027-01-08T00:00:00Z", "grace"],
        ["active", "2027-01-10T23:59:59Z", "grace"], ["grace", "2027-01-11T00:00:00Z", "suspended"],
        ["archived", "2027-01-01T00:00:00Z", "archived"], ["cancelled", "2027-01-01T00:00:00Z", "archived"],
        ["suspended", "2027-01-01T00:00:00Z", "suspended"], ["unknown", "2027-01-01T00:00:00Z", "suspended"],
    ])("evaluates %s at %s => %s", (status, now, state) => expect(subscriptionState({ status, ends_at: new Date("2027-01-08T00:00:00Z"), grace_days: 3 }, new Date(now))).toBe(state));
    it("manual restrictions override valid dates", () => expect(subscriptionState({ status: "active", ends_at: "2030-01-01", suspension_reason: "manual" })).toBe("suspended"));
    it("invalid dates fail closed", () => expect(subscriptionState({ status: "active", ends_at: "invalid" })).toBe("suspended"));
    it.each(["trial", "active", "grace"] as const)("allows %s", state => expect(usableSubscription(state)).toBe(true));
    it.each(["suspended", "archived"] as const)("blocks %s", state => expect(usableSubscription(state)).toBe(false));
    it.each([
        ["2027-01-31T12:34:00Z", "mensual", "2027-02-28T12:34:00.000Z"],
        ["2028-01-31T12:34:00Z", "mensual", "2028-02-29T12:34:00.000Z"],
        ["2028-02-29T12:34:00Z", "anual", "2029-02-28T12:34:00.000Z"],
    ] as const)("clamps UTC calendar %s %s", (start, cycle, end) => expect(addBillingPeriod(new Date(start), cycle).toISOString()).toBe(end));
    it("early renewal preserves remaining paid days", () => expect(renewalPeriod("2027-03-01", "anual", new Date("2027-01-01")).endsAt.toISOString()).toBe("2028-03-01T00:00:00.000Z"));
    it("expired renewal starts at confirmation", () => expect(renewalPeriod("2026-01-01", "mensual", new Date("2027-01-01")).endsAt.toISOString()).toBe("2027-02-01T00:00:00.000Z"));
    it("installments do not imply monthly contracts", () => expect(() => addBillingPeriod(new Date(), "cuotas" as "mensual")).toThrow());
    it.each([[1200, "anual", 100], [200, "mensual", 200], [1200, "legacy_unknown", null], [null, "anual", null], [-1, "anual", null]] as const)("normalizes %s %s", (amount, cycle, result) => expect(normalizedMRR(amount, cycle)).toBe(result));
    it.each(["/api/mi-plan", "/api/soporte", "/api/auth/me", "/api/exportar/clientes"])("permits admin recovery %s", path => expect(recoveryRoute(path, "GET", "admin")).toBe(true));
    it.each(["/api/pos/ventas", "/api/clientes", "/api/nomina/emitir", "/api/mi-plan-evil"])("no recovery bypass %s", path => expect(recoveryRoute(path, "POST", "cajero")).toBe(false));
    it("accountants may export but cashiers cannot", () => { expect(recoveryRoute("/api/exportar/clientes", "GET", "contador")).toBe(true); expect(recoveryRoute("/api/exportar/clientes", "GET", "cajero")).toBe(false); });
    it("recognizes wrapped PostgreSQL quota errors without exposing SQL", () => expect(isSubscriptionLimitError({ cause: { code: "23514", constraint_name: "sub001_limit_exceeded" } })).toBe(true));
    it("never reclassifies tenant-integrity constraints as quota errors", () => expect(isSubscriptionLimitError({ cause: { code: "23514", constraint_name: "sec004_other" } })).toBe(false));
});
