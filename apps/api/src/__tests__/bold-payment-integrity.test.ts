import { createHmac } from "node:crypto";
import { decodeSignedBoldObservation } from "../lib/bold-signed-observation.js";
import { describe, it, expect } from "vitest";
import { confirmationError, decodeBoldVoucher, moneyMinor } from "../lib/bold-confirmation.js";
import { boldPaymentStatus } from "../../../web/src/lib/bold-payment-status.js";

describe("PAY002 confirmation contract and display", () => {
  it("uses exact monetary comparisons and rejects ambiguous values", () => {
    expect(moneyMinor("590000.00")).toBe(59000000n);
    expect(moneyMinor("0.01")).toBe(1n);
    for(const value of ["1e5","NaN",NaN,Infinity,-1,"1.001",null,{}])expect(moneyMinor(value)).toBeNull();
  });
  it("does not invent a currency in voucher v2", () => {
    const observation=decodeBoldVoucher({reference_id:"r",payment_status:"APPROVED",total:100,transaction_id:"t",currency:"COP"});
    expect(observation.currency).toBeNull(); // not part of the validated documented contract
    expect(confirmationError({reference_id:"r",monto:"100.00",moneda:"COP"},observation)).toBe("CURRENCY_UNVERIFIED");
  });
  it("requires reference, amount, currency and transaction correspondence", () => {
    const p={reference_id:"r",monto:"100.00",moneda:"COP"};
    const o={reference:"r",amount:100,currency:"COP",transactionId:"tx",state:"APPROVED"};
    expect(confirmationError(p,o)).toBeNull();
    expect(confirmationError(p,{...o,reference:"foreign"})).toBe("REFERENCE_MISMATCH");
    expect(confirmationError(p,{...o,amount:99})).toBe("AMOUNT_MISMATCH");
    expect(confirmationError(p,{...o,currency:"USD"})).toBe("CURRENCY_MISMATCH");
  });
  it("never displays provider approval as a committed activation", () => {
    for(const state of [undefined,"READY","RETRY","BLOCKED","LEGACY_REVIEW"])expect(boldPaymentStatus("APPROVED",state)).toBe("activation_pending");
    expect(boldPaymentStatus("APPROVED","APPLIED")).toBe("approved");
    expect(boldPaymentStatus("VOIDED","PENDING")).toBe("declined");
  });
  it("validates the documented signed event including its currency and merchant", () => {
    const raw=Buffer.from(JSON.stringify({type:"SALE_APPROVED",subject:"tx",data:{payment_id:"tx",merchant_id:"synthetic-merchant",amount:{total:100,currency:"COP"},metadata:{reference:"r"}}}));
    const signature=createHmac("sha256","synthetic-secret").update(raw.toString("base64")).digest("hex");
    const result=decodeSignedBoldObservation(raw,signature,"synthetic-secret","synthetic-merchant");expect(result.currency).toBe("COP");expect(result.reference).toBe("r");expect(result.source).toBe("signed-event-v1");
    expect(()=>decodeSignedBoldObservation(raw,signature,"synthetic-secret","foreign-merchant")).toThrow("BOLD_MERCHANT_MISMATCH");
    expect(()=>decodeSignedBoldObservation(Buffer.concat([raw,Buffer.from(" ")]),signature,"synthetic-secret","synthetic-merchant")).toThrow("BOLD_SIGNATURE_INVALID");
  });
  it("does not confuse HMAC of raw JSON with the documented Base64 signature", () => {
    const raw=Buffer.from('{"type":"SALE_APPROVED"}');
    const incorrect=createHmac("sha256","synthetic-secret").update(raw).digest("hex");
    expect(()=>decodeSignedBoldObservation(raw,incorrect,"synthetic-secret","synthetic-merchant")).toThrow("BOLD_SIGNATURE_INVALID");
  });

});
