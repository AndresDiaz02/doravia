import {legacyTenantFixture,legacyFixtureDb,legacyEntries} from "./helpers/legacy-financial-fixtures.js";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import * as XLSX from "xlsx";
import bcrypt from "bcryptjs";

// Real application routers and authentication. Every row and credential is synthetic.
describe("SEC005 multipart, Excel, HTTP parsing and session compatibility (PostgreSQL)", () => {
  let d: typeof import("@workspace/db");
  let auth: typeof import("../services/auth.service.js");
  let server: Server, base: string, plan: string, credential: string, user: string;
  const tenants: string[] = [];
  const email = `sec005-${Date.now()}@example.invalid`;
  const password = "Synthetic-local-password-005!";
  beforeAll(async () => {
    const u = new URL(process.env.DATABASE_URL ?? "http://invalid");
    if (u.hostname !== "127.0.0.1" || !u.pathname.startsWith("/doravia_test_")) throw new Error("Literal loopback QA database required");
    process.env.JWT_SECRET = "sec005-local-test-only-signing-key";
    d = await import("@workspace/db"); auth = await import("../services/auth.service.js");
    const [p] = await d.db.insert(d.plans).values({slug:`d5-${Date.now()}`,nombre:"Dependency fixture",accounting_level:4,features:{pos:true,inventario:true},precio_anual_cop:0}).returning(); plan=p.id;
    for (let i=0;i<2;i++) {
      const [t] = await legacyTenantFixture(d.db.insert(d.tenants).values({nombre:`Dependency fixture ${i}`,nit:`d5-${Date.now()}-${i}`,plan_id:plan,plan_starts_at:new Date(),plan_ends_at:new Date(Date.now()+86400000),onboarding_completado:true}).returning()); tenants.push(t.id);
    }
    const [account] = await d.db.insert(d.users).values({tenant_id:tenants[0],nombre:"Synthetic admin",email,role:"admin",password_hash:await bcrypt.hash(password,10)}).returning(); user=account.id;
    credential=(await auth.cambiarEmpresa(user,tenants[0])).accessToken;
    const {authenticate} = await import("../middleware/auth.js");
    const {default:clients} = await import("../routes/clientes.js");
    const {default:products} = await import("../routes/productos.js");
    const app=express(); app.set("trust proxy",1); app.use(express.json({limit:"8kb"}));
    app.get("/ip",(req,res)=>res.json({ip:req.ip}));
    app.post("/echo",(req,res)=>res.json(req.body));
    app.use("/api/clientes",authenticate,clients); app.use("/api/productos",authenticate,products);
    app.use((err: {code?:string;status?:number},_req:express.Request,res:express.Response,_next:express.NextFunction)=>res.status(err.code==="LIMIT_FILE_SIZE"?413:err.status??400).json({code:err.code??"INVALID_REQUEST"}));
    server=await new Promise<Server>(resolve=>{const s=app.listen(0,"127.0.0.1",()=>resolve(s));});base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    if(server)await new Promise<void>(resolve=>server.close(()=>resolve()));
    if(!d||tenants.length!==2)return;
    await d.db.delete(d.productos).where(inArray(d.productos.tenant_id,tenants));
    await d.db.delete(d.clientes).where(inArray(d.clientes.tenant_id,tenants));
    await d.db.delete(d.audit_log).where(inArray(d.audit_log.tenant_id,tenants));
    await d.db.delete(d.refresh_tokens).where(eq(d.refresh_tokens.user_id,user));
    await d.db.delete(d.users).where(eq(d.users.id,user));
    await d.db.delete(d.tenants).where(inArray(d.tenants.id,tenants));await d.db.delete(d.plans).where(eq(d.plans.id,plan));
  });
  async function upload(path:string,bytes:Buffer,name:string,field="archivo",token=credential) {
    const form=new FormData();form.append(field,new Blob([new Uint8Array(bytes)]),name);
    const r=await fetch(base+path,{method:"POST",headers:{Authorization:`Bearer ${token}`},body:form});return {status:r.status,body:await r.json()};
  }
  it("imports Excel clients through Multer/SheetJS and keeps another company's matching identifier untouched",async()=>{
    await d.db.insert(d.clientes).values({tenant_id:tenants[1],nombre:"Foreign remains",tipo_persona:"juridica",tipo_documento:"NIT",numero_documento:"000005"});
    const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet([{nombre:"María Importada",tipo_documento:"NIT",numero_documento:"000005"}]),"Clientes");
    const bytes=XLSX.write(wb,{type:"buffer",bookType:"xlsx"});
    const result=await upload("/api/clientes/importar",bytes,"clients.xlsx");expect(result.status).toBe(200);expect(result.body.importados).toBe(1);
    expect((await upload("/api/clientes/importar",bytes,"clients.xlsx")).body.actualizados).toBe(1);
    const foreign=await d.db.select().from(d.clientes).where(eq(d.clientes.tenant_id,tenants[1]));expect(foreign[0].nombre).toBe("Foreign remains");
  });
  it("imports products from CSV and rejects binary or oversized files and unexpected fields",async()=>{
    const csv=Buffer.from("codigo,nombre,tipo,precio_base,iva_pct\nSEC005,Producto sintético,producto,100,19");
    const result=await upload("/api/productos/importar",csv,"products.csv");expect(result.status).toBe(200);expect(result.body.creados).toBe(1);
    expect((await upload("/api/productos/importar",Buffer.from([0,1,2]),"invalid.csv")).status).toBe(400);
    expect((await upload("/api/productos/importar",csv,"products.csv","unexpected")).body.code).toBe("LIMIT_UNEXPECTED_FILE");
    expect((await upload("/api/productos/importar",Buffer.alloc(5*1024*1024+1,65),"large.csv")).status).toBe(413);
    expect((await upload("/api/productos/importar",csv,"products.csv","archivo","invalid-token")).status).toBe(401);
  });
  it("logs in, rotates refresh tokens and keeps old refresh tokens unusable",async()=>{
    const session=await auth.login(email,password);
    if(!("refreshToken" in session))throw new Error("Unexpected company selection flow");
    const renewed=await auth.refreshAccessToken(session.refreshToken);
    expect(renewed.accessToken).toBeTruthy();
    await expect(auth.refreshAccessToken(session.refreshToken)).rejects.toThrow();
    const r=await fetch(base+"/api/clientes",{headers:{Authorization:`Bearer ${renewed.accessToken}`}});expect(r.status).toBe(200);
    await expect(auth.login(email,"wrong-password")).rejects.toThrow();
  });
  it("preserves JSON size limits, malformed JSON rejection and one-hop proxy parsing",async()=>{
    const normal=await fetch(base+"/echo",{method:"POST",headers:{"Content-Type":"application/json"},body:'{"valid":true}'});expect(normal.status).toBe(200);expect(await normal.json()).toEqual({valid:true});
    expect((await fetch(base+"/echo",{method:"POST",headers:{"Content-Type":"application/json"},body:'{broken'})).status).toBe(400);
    expect((await fetch(base+"/echo",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({large:"x".repeat(9000)})})).status).toBe(413);
    const ip=await fetch(base+"/ip",{headers:{"X-Forwarded-For":"198.51.100.10, 203.0.113.20"}});expect((await ip.json()).ip).toBe("203.0.113.20");
  });
});
