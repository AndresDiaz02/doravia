import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { leerFilasImportacion } from "../lib/spreadsheet-import.js";
import { generarPdfFactura } from "../services/pdf.service.js";

const { sendMail } = vi.hoisted(() => ({ sendMail: vi.fn(async (_message: unknown) => ({ error: null as null | { message: string } })) }));
vi.mock("resend", () => ({ Resend: class { emails = { send: sendMail }; } }));

const tenant = { nombre: "Empresa sintética SEC005", nit: "900000005", correo: "fixture@example.invalid" };
const client = { nombre: "Cliente sintético", tipo_documento: "NIT", numero_documento: "900000006", correo: "recipient@example.invalid" };
const invoice = { numero: "QA-005", fecha_emision: new Date("2026-11-26T12:00:00Z"), estado: "aceptada", subtotal: "100", descuento_total: "0", iva_total: "19", total: "119" };
const items = [{ descripcion: "Servicio sintético", cantidad: "1", precio_unitario: "100", iva_pct: "19", total: "119" }];
let pdf: Buffer;
let email: typeof import("../services/email.service.js");

beforeAll(async () => {
  vi.stubEnv("RESEND_API_KEY", "re_synthetic_test_no_network");
  email = await import("../services/email.service.js");
  const chunks: Buffer[] = [];
  const stream = generarPdfFactura(invoice as never, client as never, items as never, tenant as never);
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  pdf = Buffer.concat(chunks);
});
afterAll(() => vi.unstubAllEnvs());

describe("SEC005 document dependency compatibility", () => {
  it("round-trips Excel accents, numeric identifiers and existing import limits", () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{ nombre: "María Núñez", numero_documento: "001234", precio: 1234.5 }]), "Clientes");
    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    const rows = leerFilasImportacion({ originalname: "fixture.xlsx", buffer }, 1000);
    expect(rows[0].nombre).toBe("María Núñez");
    expect(rows[0].numero_documento).toBe("001234");
    expect(rows[0].precio).toBe(1234.5);
    expect(Object.getPrototypeOf(rows[0])).toBeNull();
  });
  it("keeps multi-sheet imports rejected", () => {
    const wb = XLSX.utils.book_new();
    for (const name of ["One", "Two"]) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{ nombre: "Fixture" }]), name);
    expect(() => leerFilasImportacion({ originalname: "fixture.xlsx", buffer: XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) }, 1000)).toThrow("una sola hoja");
  });
  it("generates a complete PDF through the application service", () => {
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.subarray(-30).toString()).toContain("%%EOF");
    expect(pdf.length).toBeGreaterThan(1000);
  });
  it("sends invoice PDF through simulated Resend without SMTP", async () => {
    sendMail.mockClear();
    await email.enviarFacturaAceptada(invoice as never, client as never, tenant as never, pdf);
    expect(sendMail).toHaveBeenCalledOnce();
    const message = sendMail.mock.calls[0][0] as { to: string; attachments: {content:Buffer;filename:string}[] };
    expect(message.to).toBe(client.correo);
    expect(message.attachments[0].filename).toContain("QA-005");
    expect(message.attachments[0].content).toEqual(pdf);
  });
  it("escapes notification content and reports simulated transport failure", async () => {
    sendMail.mockClear();
    await email.enviarNotificacionSistema({destinatario:client.correo,titulo:"<script>synthetic</script>",mensaje:"A & B"});
    const message = sendMail.mock.calls[0][0] as {html:string};
    expect(message.html).not.toContain("<script>"); expect(message.html).toContain("&lt;script&gt;");
    sendMail.mockResolvedValueOnce({error:{message:"Synthetic provider failure"}});
    await expect(email.enviarResetPassword(client.correo,"Fixture","synthetic-token")).rejects.toThrow("Synthetic provider failure");
  });
});
