import {legacyTenantFixture,legacyFixtureDb,legacyEntries} from "./helpers/legacy-financial-fixtures.js";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { decodeSignedBoldObservation } from "../lib/bold-signed-observation.js";
import { createHmac, randomUUID } from "node:crypto";
import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import { eq, and, sql } from "drizzle-orm";

const { vouchers, requests } = vi.hoisted(() => { process.env.BOLD_API_KEY="pay002-synthetic-identity"; process.env.BOLD_SECRET_KEY="pay002-synthetic-signing-key"; return { vouchers: new Map<string, Record<string, unknown>>(), requests: [] as string[] }; });
vi.mock("../services/bold.service.js", async original => ({ ...await original<typeof import("../services/bold.service.js")>(),
  bold: { estadoPago: vi.fn(async (ref: string) => { requests.push(ref);return {ok:true,data:vouchers.get(ref)??{payment_status:"PENDING",reference_id:ref,total:1000}}; }) } }));
vi.mock("../services/email.service.js", () => ({enviarResetPassword:vi.fn(),enviarEmailBienvenida:vi.fn(async()=>undefined),enviarBienvenidaTrial:vi.fn()}));

describe("PAY002 local payment integrity (synthetic PostgreSQL/Bold)",()=>{
 let d: typeof import("@workspace/db"), pay: typeof import("../services/bold-payment-integrity.service.js"), auth: typeof import("../services/auth.service.js");
 let plan: typeof import("@workspace/db").plans.$inferSelect;
 let server: Server, base:string, token:string, foreignToken:string, tenantId:string, foreignTenant:string, adminId:string;
 const prefix=`p2-${Date.now().toString(36)}`;
 const plans: (typeof plan)[]=[];
 async function row(id:string){return (await d.db.select().from(d.bold_payments).where(eq(d.bold_payments.id,id)))[0];}
 async function tenant(){return (await d.db.select().from(d.tenants).where(eq(d.tenants.id,tenantId)))[0];}
 async function create(owner:string|null=tenantId, selected=plan, registration?:{email:string;secret:string}){
  const secretService=await import("../services/registration-payment.service.js");
  return pay.createBoldPurchase(selected,{tenant_id:owner,...(registration?{registro_email:registration.email,registro_secret_hash:secretService.hashRegistrationSecret(registration.secret),registro_secret_expires_at:secretService.registrationSecretExpiresAt()}: {})});
 }
 function approved(p:{reference_id:string;monto:string},extra:Record<string,unknown>={}){
  const o={state:"APPROVED",reference:p.reference_id,amount:p.monto,currency:"COP",transactionId:randomUUID(),...extra};
  if(o.state!=="APPROVED")return o;
  const raw=Buffer.from(JSON.stringify({id:randomUUID(),type:"SALE_APPROVED",subject:o.transactionId,data:{payment_id:o.transactionId,merchant_id:"synthetic-merchant",amount:{total:o.amount,currency:o.currency},metadata:{reference:o.reference}}}));
  const signature=createHmac("sha256","synthetic-event-secret").update(raw.toString("base64")).digest("hex");
  return decodeSignedBoldObservation(raw,signature,"synthetic-event-secret","synthetic-merchant");
 }
 async function post(path:string,body:unknown,credential?:string){const r=await fetch(base+path,{method:"POST",headers:{"Content-Type":"application/json",...(credential?{Authorization:`Bearer ${credential}`}:{})},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};}
 async function get(path:string,credential?:string){const r=await fetch(base+path,{headers:credential?{Authorization:`Bearer ${credential}`}:{}});return {status:r.status,body:await r.json()};}
 beforeAll(async()=>{
  const url=new URL(process.env.DATABASE_URL??"http://invalid");if(url.hostname!=="127.0.0.1"||!url.pathname.startsWith("/doravia_test_"))throw Error("Local synthetic PostgreSQL required");
  process.env.JWT_SECRET="pay002-synthetic-local-signing-secret";
  d=await import("@workspace/db");pay=await import("../services/bold-payment-integrity.service.js");auth=await import("../services/auth.service.js");
  for(const product of ["erp","pos","origen","nomina"]){const [p]=await d.db.insert(d.plans).values({slug:`${prefix}-${product}`,nombre:"PAY002 fixture",product,accounting_level:4,features:{inventario:true,pos:true,pos_multi_caja:true},precio_anual_cop:1000,document_limit:100}).returning();plans.push(p);}
  plan=plans[0];
  const makeTenant=async(n:string)=>{const [t]=await legacyTenantFixture(d.db.insert(d.tenants).values({nombre:`PAY002 ${n}`,nit:`${prefix}-${n}`,plan_id:plan.id,plan_starts_at:new Date(),plan_ends_at:new Date("2027-11-26T12:00:00Z"),onboarding_completado:true}).returning());return t;};
  tenantId=(await makeTenant("A")).id;foreignTenant=(await makeTenant("B")).id;
  const [u]=await d.db.insert(d.users).values({tenant_id:tenantId,nombre:"PAY002 admin",email:`${prefix}@example.invalid`,password_hash:"synthetic-not-credential",role:"admin"}).returning();adminId=u.id;
  const [foreign]=await d.db.insert(d.users).values({tenant_id:foreignTenant,nombre:"External accountant",email:`${prefix}-external@example.invalid`,password_hash:"synthetic",role:"contador",permisos_contables:true}).returning();
  await d.db.insert(d.user_accesos).values({tenant_id:tenantId,user_id:foreign.id,role:"contador",permisos_contables:true});
  token=(await auth.cambiarEmpresa(u.id,tenantId)).accessToken;foreignToken=(await auth.cambiarEmpresa(foreign.id,foreignTenant)).accessToken;
  const {default:boldRouter}=await import("../routes/bold.js");const {default:authRouter}=await import("../routes/auth.js");
  const app=express();app.use(express.json());app.use("/api/pagos/bold",boldRouter);app.use("/api/auth",authRouter);
  app.use((_err:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>res.status(500).json({error:"fixture error"}));
  server=await new Promise<Server>(resolve=>{const s=app.listen(0,"127.0.0.1",()=>resolve(s));});base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
 });
 // Retain this file's synthetic ledger for migration/data-preservation checks.
 // The existing guarded integration runner drops only its local QA schema on the next run.
 afterAll(async()=>{if(server)await new Promise<void>(resolve=>server.close(()=>resolve()));});

 it("atomically activates an approved annual ERP renewal with a single commission",async()=>{
  const p=await create();const previous=await tenant();const observation=approved(p);
  await pay.checkBoldPayment(p.reference_id,async()=>observation);
  const current=await row(p.id);expect(current.application_state).toBe("APPLIED");expect(current.estado).toBe("APPROVED");
  const expected=new Date(previous.plan_ends_at);expected.setFullYear(expected.getFullYear()+1);expect((await tenant()).plan_ends_at).toEqual(expected);
  expect(await d.db.select().from(d.comisiones_contador).where(eq(d.comisiones_contador.bold_payment_id,p.id))).toHaveLength(1);
  const [subscription]=await d.db.select().from(d.product_subscriptions).where(and(eq(d.product_subscriptions.tenant_id,tenantId),eq(d.product_subscriptions.product,"erp")));expect(subscription.ends_at).toEqual(expected);
 });
 it.each(["PENDING","PROCESSING","NO_TRANSACTION_FOUND","REJECTED","FAILED","VOIDED"])("preserves %s without local effects",async state=>{
  const p=await create();const before=(await tenant()).plan_ends_at;
  await pay.checkBoldPayment(p.reference_id,async()=>({...approved(p),state}));
  expect((await row(p.id)).applied_at).toBeNull();expect((await tenant()).plan_ends_at).toEqual(before);
 });
 it("handles duplicate and concurrent confirmations exactly once",async()=>{
  const p=await create();const o=approved(p);const before=(await tenant()).plan_ends_at;
  await Promise.all(Array.from({length:8},()=>pay.checkBoldPayment(p.reference_id,async()=>o)));
  await pay.checkBoldPayment(p.reference_id,async()=>{throw Error("should not need provider after confirmation");});
  const expected=new Date(before);expected.setFullYear(expected.getFullYear()+1);expect((await tenant()).plan_ends_at).toEqual(expected);
  expect(await d.db.select().from(d.comisiones_contador).where(eq(d.comisiones_contador.bold_payment_id,p.id))).toHaveLength(1);
  expect(await d.db.select().from(d.bold_payment_events).where(and(eq(d.bold_payment_events.payment_id,p.id),eq(d.bold_payment_events.kind,"application_applied")))).toHaveLength(1);
 });
 it("serializes two different valid payments for one company without losing a year",async()=>{
  const a=await create(),b=await create();const before=(await tenant()).plan_ends_at;
  await Promise.all([pay.recordBoldObservation(a.reference_id,approved(a)),pay.recordBoldObservation(b.reference_id,approved(b))]);
  await Promise.all([pay.applyConfirmedBoldPayment(a.id),pay.applyConfirmedBoldPayment(b.id)]);
  const expected=new Date(before);expected.setFullYear(expected.getFullYear()+2);expect((await tenant()).plan_ends_at).toEqual(expected);
 });
 it("recovers interruption after provider confirmation without querying the provider",async()=>{
  const p=await create();const before=(await tenant()).plan_ends_at;
  await pay.recordBoldObservation(p.reference_id,approved(p));expect((await row(p.id)).application_state).toBe("READY");expect((await tenant()).plan_ends_at).toEqual(before);
  await pay.reconcileBoldPayments();const first=(await tenant()).plan_ends_at;
  await pay.reconcileBoldPayments();await pay.reconcileBoldPayments();expect((await tenant()).plan_ends_at).toEqual(first);expect((await row(p.id)).application_state).toBe("APPLIED");
 });
 it("reclaims an expired worker lease and does not execute a live lease",async()=>{
  const p=await create();await pay.recordBoldObservation(p.reference_id,approved(p));
  await d.db.update(d.bold_payments).set({lease_token:randomUUID(),lease_until:new Date(Date.now()+60000)}).where(eq(d.bold_payments.id,p.id));
  await pay.reconcileBoldPayments();expect((await row(p.id)).application_state).toBe("READY");
  await d.db.update(d.bold_payments).set({lease_until:new Date(0)}).where(eq(d.bold_payments.id,p.id));
  await Promise.all([pay.reconcileBoldPayments(),pay.reconcileBoldPayments()]);expect((await row(p.id)).application_state).toBe("APPLIED");
 });
 it.each([["amount",999,"AMOUNT_MISMATCH"],["currency","USD","CURRENCY_MISMATCH"],["currency",null,"CURRENCY_UNVERIFIED"],["reference","not-this-order","REFERENCE_MISMATCH"]])("blocks mismatching %s",async(key,value,code)=>{
  const p=await create();const before=(await tenant()).plan_ends_at;
  await pay.checkBoldPayment(p.reference_id,async()=>approved(p,{[key as string]:value}));
  expect((await row(p.id)).last_error_code).toBe(code);expect((await row(p.id)).applied_at).toBeNull();expect((await tenant()).plan_ends_at).toEqual(before);
 });
 it("retains production voucher evidence but blocks unknown currency and unsigned webhooks",async()=>{
  const p=await create();vouchers.set(p.reference_id,{payment_status:"APPROVED",reference_id:p.reference_id,total:1000,transaction_id:randomUUID()});
  const result=await get(`/api/pagos/bold/status/${p.reference_id}`,token);
  expect(result.status).toBe(200);expect(result.body.estado).toBe("APPROVED");expect(result.body.application_state).toBe("BLOCKED");expect((await row(p.id)).last_error_code).toBe("CURRENCY_UNVERIFIED");
  expect((await post("/api/pagos/bold/webhook",{reference_id:p.reference_id,payment_status:"APPROVED"})).status).toBe(503);
 });
 it("never reuses one provider transaction across references",async()=>{
  const a=await create(),b=await create();const transactionId=randomUUID();
  await pay.checkBoldPayment(a.reference_id,async()=>approved(a,{transactionId}));
  await pay.checkBoldPayment(b.reference_id,async()=>approved(b,{transactionId}));
  expect((await row(b.id)).application_state).toBe("BLOCKED");expect((await row(b.id)).last_error_code).toBe("PROVIDER_TRANSACTION_REUSED");
 });
 it("does not downgrade or reapply an applied payment on a conflicting provider status",async()=>{
  const p=await create();await pay.checkBoldPayment(p.reference_id,async()=>approved(p));const before=(await tenant()).plan_ends_at;
  await pay.recordBoldObservation(p.reference_id,{...approved(p),state:"REJECTED"});expect((await row(p.id)).application_state).toBe("APPLIED");expect((await row(p.id)).estado).toBe("APPROVED");expect((await tenant()).plan_ends_at).toEqual(before);
 });
 it("persists provider timeouts for retry and recovers through repeated reconciliation",async()=>{
  const p=await create();await pay.checkBoldPayment(p.reference_id,async()=>{throw Error("synthetic timeout");});expect((await row(p.id)).last_error_code).toBe("PROVIDER_CHECK_FAILED");
  await d.db.update(d.bold_payments).set({next_attempt_at:new Date(0)}).where(eq(d.bold_payments.id,p.id));
  const reader=async(ref:string)=>ref===p.reference_id?approved(p):{state:"PENDING",reference:ref,amount:null,currency:null,transactionId:null};
  await Promise.all([pay.reconcileBoldPayments({poll:true,reader,limit:100}),pay.reconcileBoldPayments({poll:true,reader,limit:100})]);
  expect((await row(p.id)).application_state).toBe("APPLIED");
 });
 it("rejects nonexistent references before invoking the provider",async()=>{
  const reader=vi.fn();await expect(pay.checkBoldPayment("missing-payment",reader)).rejects.toThrow("PAYMENT_NOT_FOUND");expect(reader).not.toHaveBeenCalled();
 });
 it("keeps company scope, revoked sessions and checkout terms authoritative",async()=>{
  const p=await create();const calls=requests.length;
  expect((await get(`/api/pagos/bold/status/${p.reference_id}`,foreignToken)).status).toBe(404);
  expect((await get(`/api/pagos/bold/public/status/${p.reference_id}`)).status).toBe(404);
  await d.db.update(d.users).set({activo:false}).where(eq(d.users.id,adminId));
  expect((await get(`/api/pagos/bold/status/${p.reference_id}`,token)).status).toBe(401);expect(requests.length).toBe(calls);
  await d.db.update(d.users).set({activo:true}).where(eq(d.users.id,adminId));token=(await auth.cambiarEmpresa(adminId,tenantId)).accessToken;
  expect((await post("/api/pagos/bold/intent",{plan_id:plan.slug,ciclo:"mensual"},token)).status).toBe(409);
  const intent=await post("/api/pagos/bold/intent",{plan_id:plan.slug,monto:1,tenant_id:foreignTenant},token);expect(intent.status).toBe(200);expect(intent.body.monto).toBe(1000);
  const [created]=await d.db.select().from(d.bold_payments).where(eq(d.bold_payments.reference_id,intent.body.reference_id));expect(created.tenant_id).toBe(tenantId);
 });
 it("rolls back subscription, year and commission together, retains approval, then recovers",async()=>{
  const p=await create();await pay.recordBoldObservation(p.reference_id,approved(p));const before=(await tenant()).plan_ends_at;
  await d.db.execute(sql.raw(`CREATE FUNCTION pay002_fixture_commission_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.bold_payment_id='${p.id}'::uuid THEN RAISE EXCEPTION 'synthetic commission failure'; END IF; RETURN NEW; END $$`));
  await d.db.execute(sql`CREATE TRIGGER pay002_fixture_commission_failure BEFORE INSERT ON comisiones_contador FOR EACH ROW EXECUTE FUNCTION pay002_fixture_commission_failure()`);
  try{await pay.applyConfirmedBoldPayment(p.id);expect((await row(p.id)).application_state).toBe("RETRY");expect((await tenant()).plan_ends_at).toEqual(before);expect(await d.db.select().from(d.comisiones_contador).where(eq(d.comisiones_contador.bold_payment_id,p.id))).toHaveLength(0);}
  finally{await d.db.execute(sql`DROP TRIGGER pay002_fixture_commission_failure ON comisiones_contador`);await d.db.execute(sql`DROP FUNCTION pay002_fixture_commission_failure()`);}
  await d.db.update(d.bold_payments).set({next_attempt_at:new Date(0)}).where(eq(d.bold_payments.id,p.id));await pay.reconcileBoldPayments();expect((await row(p.id)).application_state).toBe("APPLIED");
  const events=await d.db.select().from(d.bold_payment_events).where(eq(d.bold_payment_events.payment_id,p.id));expect(events.some(e=>e.kind==="application_failed")).toBe(true);expect(events.filter(e=>e.kind==="application_applied")).toHaveLength(1);
 });
 it("preserves PR4 buyer proof and atomically registers exactly one company",async()=>{
  const email=`${prefix}-register@example.invalid`,secret="synthetic-registration-proof";const p=await create(null,plan,{email,secret});await pay.recordBoldObservation(p.reference_id,approved(p));
  const body={bold_reference:p.reference_id,registration_secret:secret,tenant_nombre:"Registered fixture",nit:`${prefix}-reg`,usuario_nombre:"Synthetic buyer",email,password:"Synthetic-password-002!",plan_id:plans[1].slug,monto:1};
  expect((await post("/api/auth/register-from-payment",{...body,registration_secret:"stolen-reference"})).status).toBe(403);
  const results=await Promise.all([post("/api/auth/register-from-payment",body),post("/api/auth/register-from-payment",body)]);expect(results.filter(r=>r.status===201)).toHaveLength(1);
  const stored=await row(p.id);expect(stored.application_state).toBe("APPLIED");expect(stored.registro_secret_used_at).not.toBeNull();
  const accounts=await d.db.select().from(d.tenants).where(eq(d.tenants.nit,body.nit));expect(accounts).toHaveLength(1);expect(accounts[0].plan_id).toBe(plan.id);
  expect(await d.db.select().from(d.product_subscriptions).where(eq(d.product_subscriptions.tenant_id,accounts[0].id))).toHaveLength(1);
  expect((await post("/api/auth/register-from-payment",body)).status).toBe(409);
 });
 it("keeps expired registration secrets restricted without losing the payment",async()=>{
  const email=`${prefix}-expired@example.invalid`,secret="synthetic-expired-proof";const p=await create(null,plan,{email,secret});await pay.recordBoldObservation(p.reference_id,approved(p));
  await d.db.update(d.bold_payments).set({registro_secret_expires_at:new Date(0)}).where(eq(d.bold_payments.id,p.id));
  const result=await post("/api/auth/register-from-payment",{bold_reference:p.reference_id,registration_secret:secret,tenant_nombre:"Expired",nit:`${prefix}-exp`,usuario_nombre:"Buyer",email,password:"Synthetic-password-002!"});expect(result.status).toBe(410);expect((await row(p.id)).tenant_id).toBeNull();expect((await row(p.id)).provider_confirmation).not.toBeNull();
 });
 it("activates each first independent product without changing the ERP subscription",async()=>{
  const before=(await tenant()).plan_ends_at;
  for(const selected of plans.slice(1)){const p=await create(tenantId,selected);await pay.checkBoldPayment(p.reference_id,async()=>approved(p));expect((await row(p.id)).application_state).toBe("APPLIED");}
  expect((await tenant()).plan_ends_at).toEqual(before);
  const renewal=await create(tenantId,plans[1]);await pay.checkBoldPayment(renewal.reference_id,async()=>approved(renewal));expect((await row(renewal.id)).last_error_code).toBe("SUB001_PRODUCT_RENEWAL_UNRESOLVED");
 });
 it("rejects purchase mutations and a changed product catalog without activation",async()=>{
  const p=await create();await expect(d.db.update(d.bold_payments).set({monto:"1"}).where(eq(d.bold_payments.id,p.id))).rejects.toThrow();
  await d.db.update(d.plans).set({product:"pos"}).where(eq(d.plans.id,plan.id));
  try{await pay.checkBoldPayment(p.reference_id,async()=>approved(p));expect((await row(p.id)).last_error_code).toBe("PRODUCT_MISMATCH");}
  finally{await d.db.update(d.plans).set({product:"erp"}).where(eq(d.plans.id,plan.id));}
 });
 it("keeps production checkout closed until currency evidence is validated",async()=>{
  vi.stubEnv("NODE_ENV","production");
  try {
   expect((await post("/api/pagos/bold/public/intent",{plan_id:plan.slug,registro_email:"synthetic@example.invalid"})).status).toBe(503);
   expect((await post("/api/pagos/bold/intent",{plan_id:plan.slug},token)).status).toBe(503);
   expect((await post("/api/pagos/bold/webhook",{})).status).toBe(503);
  }finally{vi.unstubAllEnvs();}
 });
 it("rolls back buyer consumption and company creation when product activation fails",async()=>{
  const email=`${prefix}-rollback@example.invalid`,secret="synthetic-rollback-secret";const p=await create(null,plan,{email,secret});await pay.recordBoldObservation(p.reference_id,approved(p));
  const nit=`${prefix}-rollback`;
  await d.db.execute(sql.raw(`CREATE FUNCTION pay002_fixture_registration_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF EXISTS(SELECT 1 FROM tenants WHERE id=NEW.tenant_id AND nit='${nit}') THEN RAISE EXCEPTION 'synthetic activation failure'; END IF; RETURN NEW; END $$`));
  await d.db.execute(sql`CREATE TRIGGER pay002_fixture_registration_failure BEFORE INSERT ON product_subscriptions FOR EACH ROW EXECUTE FUNCTION pay002_fixture_registration_failure()`);
  const body={bold_reference:p.reference_id,registration_secret:secret,tenant_nombre:"Rollback fixture",nit,usuario_nombre:"Buyer",email,password:"Synthetic-password-002!"};
  try {
   const result=await post("/api/auth/register-from-payment",body);expect(result.status).toBe(422);expect(JSON.stringify(result.body)).not.toContain("INSERT");
   expect((await row(p.id)).tenant_id).toBeNull();expect((await row(p.id)).registro_secret_used_at).toBeNull();
   expect(await d.db.select().from(d.tenants).where(eq(d.tenants.nit,nit))).toHaveLength(0);
   expect(await d.db.select().from(d.users).where(eq(d.users.email,email))).toHaveLength(0);
  }finally{await d.db.execute(sql`DROP TRIGGER pay002_fixture_registration_failure ON product_subscriptions`);await d.db.execute(sql`DROP FUNCTION pay002_fixture_registration_failure()`);}
  expect((await post("/api/auth/register-from-payment",body)).status).toBe(201);
  const events=await d.db.select().from(d.bold_payment_events).where(eq(d.bold_payment_events.payment_id,p.id));expect(events.some(e=>e.kind==="registration_not_completed")).toBe(true);
 });

 it("does not keep a payment row locked during the simulated provider request",async()=>{
  const p=await create();
  await pay.checkBoldPayment(p.reference_id,async()=>{
   await d.db.transaction(async tx=>{await tx.select().from(d.bold_payments).where(eq(d.bold_payments.id,p.id)).for("update",{noWait:true});});
   return approved(p);
  });
  expect((await row(p.id)).application_state).toBe("APPLIED");
 });
 it("blocks ambiguous accountant attribution and rolls back all entitlement changes",async()=>{
  const [second]=await d.db.insert(d.users).values({tenant_id:foreignTenant,nombre:"Second accountant",email:`${prefix}-second@example.invalid`,password_hash:"synthetic",role:"contador"}).returning();
  const [access]=await d.db.insert(d.user_accesos).values({tenant_id:tenantId,user_id:second.id,role:"contador"}).returning();
  const p=await create();const before=(await tenant()).plan_ends_at;
  try {
   await pay.checkBoldPayment(p.reference_id,async()=>approved(p));expect((await row(p.id)).last_error_code).toBe("SUB001_COMMISSION_ATTRIBUTION_UNRESOLVED");
   expect((await tenant()).plan_ends_at).toEqual(before);
   expect(await d.db.select().from(d.comisiones_contador).where(eq(d.comisiones_contador.bold_payment_id,p.id))).toHaveLength(0);
  }finally{await d.db.delete(d.user_accesos).where(eq(d.user_accesos.id,access.id));}
 });
 it("enforces tenant linkage, one commission and immutable applied evidence in PostgreSQL",async()=>{
  const p=await create();await pay.checkBoldPayment(p.reference_id,async()=>approved(p));
  await expect(d.db.update(d.bold_payments).set({tenant_id:foreignTenant}).where(eq(d.bold_payments.id,p.id))).rejects.toThrow();
  await expect(d.db.update(d.bold_payments).set({application_state:"READY",applied_at:null}).where(eq(d.bold_payments.id,p.id))).rejects.toThrow();
  const [commission]=await d.db.select().from(d.comisiones_contador).where(eq(d.comisiones_contador.bold_payment_id,p.id));
  await expect(d.db.insert(d.comisiones_contador).values({...commission,id:randomUUID()})).rejects.toThrow();
  await expect(d.db.update(d.comisiones_contador).set({tenant_id:foreignTenant}).where(eq(d.comisiones_contador.id,commission.id))).rejects.toThrow();
 });

 it("does not reactivate a suspended company merely because a payment was confirmed",async()=>{
  const p=await create();await pay.recordBoldObservation(p.reference_id,approved(p));const before=(await tenant()).plan_ends_at;
  await d.db.update(d.tenants).set({activo:false}).where(eq(d.tenants.id,tenantId));
  try{
   await pay.applyConfirmedBoldPayment(p.id);expect((await row(p.id)).last_error_code).toBe("SUB001_TENANT_SUSPENSION_UNRESOLVED");
   expect((await tenant()).activo).toBe(false);expect((await tenant()).plan_ends_at).toEqual(before);
  }finally{await d.db.update(d.tenants).set({activo:true}).where(eq(d.tenants.id,tenantId));}
 });

});
