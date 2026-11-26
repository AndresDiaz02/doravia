import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
const require = createRequire(import.meta.url);
// Load the transitive dependency actually used by Express; do not add a runtime dependency.
const proxyAddr = createRequire(require.resolve("express"))("proxy-addr") as { compile(subnet:string): (ip:string)=>boolean };

describe("SEC005 proxy-addr trust boundaries", () => {
  it.each(["::ffff:10.0.0.0/8", "::/1"])("does not trust arbitrary IPv4 clients through %s", subnet => {
    expect(proxyAddr.compile(subnet)("203.0.113.23")).toBe(false);
  });
  it("preserves correctly expressed private IPv4 and mapped IPv6 trust", () => {
    for (const subnet of ["10.0.0.0/8", "::ffff:10.0.0.0/104"]) {
      const trusted=proxyAddr.compile(subnet);
      expect(trusted("10.1.2.3")).toBe(true);
      expect(trusted("203.0.113.23")).toBe(false);
    }
  });
});
