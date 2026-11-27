import { it, expect, describe } from "vitest";
import { cents, amount } from "../lib/money.js";
describe("FIN001 exact decimal cents", () => {
    it.each(["0.01", "0.10", "100.99", "999999999999.99", "-120.50"])("roundtrip %s", value => expect(amount(cents(value))).toBe(value));
    it("sums decimals exactly", () => expect(cents("0.10") + cents("0.20")).toBe(cents("0.30")));
    it("normalizes floating point representation noise without accepting sub-cent inputs", () => { expect(cents(0.1 + 0.2)).toBe(30n); expect(() => cents(0.014)).toThrow(); });
    it.each(["0.014", "0.028", "NaN", "Infinity", "1e5", "9999999999999", "--2", "1.234"])("rejects ambiguous precision %s", value => expect(() => cents(value)).toThrow());
    it("is exact for large aggregated balances", () => expect(amount(cents("999999999999.99") - cents("999999999999.98"))).toBe("0.01"));
});
