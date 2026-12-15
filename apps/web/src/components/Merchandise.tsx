import {useEffect, useState, type FormEvent} from "react";
import {apiFetch, startFinancialIntent} from "../lib/api";
import {RemoteRecordSelect} from "./RemoteRecordSelect";
import {Button} from "./ui/button";

const field = "block w-full rounded-lg border bg-transparent p-2 mt-1";
const today = () => new Date().toISOString().slice(0,10);
const message = (e:unknown) => e instanceof Error ? e.message : "No se pudo guardar la operación.";
type Due = {
  id:string; asiento_id:string; document:string; nombre:string; total:string; balance:string; operation_date:string;
  payments:{id:string; date:string; amount:string; reason:string|null; reverse:string|null; journal:string}[];
};

export function GoodsReceipt({warehouses,refresh}:{warehouses:{id:string;nombre:string}[];refresh:()=>void}) {
  const [opening,setOpening]=useState(false);
  const [product,setProduct]=useState("");
  const [extra,setExtra]=useState<string[]>([]);
  const [supplier,setSupplier]=useState("");
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(busy) return;
    const form=event.currentTarget;
    const data=new FormData(form);
    const value=(name:string)=>String(data.get(name)??"").trim();
    const common={product_id:product, warehouse_id:value("warehouse"),quantity:value("quantity")};
    const date=value("date");
    const body=opening ? {...common,date,value_cop:value("cost"),evidence:value("document"),
      ledger_entry_id:value("entry")||undefined,authorized:data.has("authorized")} :
      {supplier,document:value("document"),date,lines:[{...common,unit_cost:value("cost")},
        ...extra.map((product_id,i)=>({product_id,warehouse_id:common.warehouse_id,
          quantity:value("quantity"+i),unit_cost:value("cost"+i)}))]};
    setBusy(true);setError("");setNotice("");
    try {
      await apiFetch("/api/inventario/valoracion/"+(opening?"apertura":"recepcion"),{method:"POST",body:JSON.stringify(body)});
      setNotice(opening?"Apertura registrada.":"Recepción y obligación registradas. Consulta Gastos.");
      form.reset();setExtra([]);setProduct("");setSupplier("");refresh();
    } catch(e){setError(message(e));} finally {setBusy(false);}
  }
  return <details className="my-4 rounded-xl border p-4">
    <summary className="cursor-pointer font-semibold">Recepción valorizada y apertura</summary>
    <label className="mt-3 block"><input type="checkbox" checked={opening} disabled={busy}
      onChange={e=>{setOpening(e.target.checked);setExtra([]);setError("");setNotice("");}}/> Registrar apertura inicial</label>
    <p className="my-3 text-sm">{opening?"Para existencias positivas verifica el conteo, el valor y el asiento autorizado. Si no hay existencias, usa cero en cantidad y valor.":"Usa un documento por recepción. La compra queda en cuentas por pagar. No registres un segundo gasto."}</p>
    <form key={String(opening)} onSubmit={save}>
      <fieldset disabled={busy} className="grid gap-3 md:grid-cols-2">
        <RemoteRecordSelect label="Producto de mercancía" endpoint="/api/productos" value={product} onChange={setProduct}/>
        <label>Bodega de recepción<select name="warehouse" required className={field}>
          {warehouses.map(w=><option key={w.id} value={w.id}>{w.nombre}</option>)}</select></label>
        {!opening && <RemoteRecordSelect label="Proveedor de mercancía" endpoint="/api/gastos/proveedores" value={supplier} onChange={setSupplier}/>}
        <label>{opening?"Evidencia de apertura":"Documento del proveedor"}<input className={field} name="document" maxLength={120} required/></label>
        <label>Fecha de registro<input type="date" className={field} name="date" defaultValue={today()} required/></label>
        <label>Cantidad documentada<input name="quantity" type="number" min={opening?"0":"0.0001"} step="0.0001" className={field} required/></label>
        <label>{opening?"Valor total de apertura (COP)":"Costo unitario (COP)"}<input name="cost" type="number" min={opening?"0":"0.000001"} step={opening?"0.01":"0.000001"} className={field} required/></label>
        {opening && <><label>Identificador del asiento autorizado<input className={field} name="entry"/></label>
          <label><input name="authorized" type="checkbox"/> Verifiqué el asiento y la evidencia de apertura</label></>}
        {!opening&&extra.map((id,i)=><div key={i} className="grid gap-2 md:col-span-2 md:grid-cols-3">
          <RemoteRecordSelect label={"Producto de mercancía "+(i+2)} endpoint="/api/productos" value={id}
            onChange={v=>setExtra(rows=>rows.map((row,j)=>i===j?v:row))}/>
          <label>Cantidad<input name={"quantity"+i} type="number" min="0.0001" step="0.0001" className={field} required/></label>
          <label>Costo unitario (COP)<input name={"cost"+i} type="number" min="0.000001" step="0.000001" className={field} required/></label>
        </div>)}
        {!opening&&<div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={()=>setExtra([...extra,""])}>Agregar producto</Button>
          {extra.length>0&&<Button type="button" variant="secondary" onClick={()=>setExtra(extra.slice(0,-1))}>Quitar último</Button>}
        </div>}
        <Button type="submit" disabled={!product||(!opening&&(!supplier||extra.some(id=>!id)))||busy}>{opening?"Guardar apertura":"Recibir mercancía"}</Button>
      </fieldset>
    </form>
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  </details>;
}

export function GoodsPayables() {
  const [rows,setRows]=useState<Due[]>([]);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [action,setAction]=useState<{due:string;reverse?:string}>();
  async function load(){setRows(await apiFetch<Due[]>("/api/gastos/mercancia"));}
  useEffect(()=>{void load().catch(e=>setError(message(e)));},[]);
  const route=(id:string)=>"/api/gastos/mercancia/"+id;
  function begin(due:string,reverse?:string){
    startFinancialIntent(route(due));setAction({due,reverse});setError("");
  }
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!action||busy)return;
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);setError("");
    try{
      await apiFetch(route(action.due),{method:"POST",body:JSON.stringify({...fields,reverse:action.reverse})});
      setAction(undefined);await load();
    }catch(e){setError(message(e));}finally{setBusy(false);}
  }
  return <section className="my-4 space-y-3">
    <h2 className="font-semibold">Obligaciones por mercancía</h2>
    {error&&<p role="alert">{error}</p>}
    {rows.map(d=><article className="space-y-2 rounded-lg border p-4" key={d.id}>
      <strong>{d.nombre} · {d.document}</strong>
      <p>{d.operation_date} · Total {d.total} COP · Saldo {d.balance} COP</p>
      <p className="break-all text-sm">Asiento de recepción {d.asiento_id}</p>
      {d.payments.map(p=><div key={p.id} className="flex flex-wrap items-center gap-2 text-sm">
        <span>{p.date} · {p.reverse?"Reversión":"Abono"} {p.amount} COP {p.reason}</span>
        <span className="break-all">Asiento {p.journal}</span>
        {!p.reverse&&!d.payments.some(r=>r.reverse===p.id)&&
          <Button disabled={busy} variant="secondary" onClick={()=>begin(d.id,p.id)}>Revertir abono</Button>}
      </div>)}
      {d.balance!=="0.00"&&<Button disabled={busy} onClick={()=>begin(d.id)}>Abonar por banco</Button>}
      {action?.due===d.id&&<form key={action.reverse??"pay"} onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <label>Fecha del movimiento<input type="date" name="date" required defaultValue={today()} className={field}/></label>
        {action.reverse?<label>Motivo de reversión<input name="reason" required className={field}/></label>:
          <label>Abono en COP<input type="number" step="0.01" min="0.01" max={d.balance} name="amount" required className={field}/></label>}
        <Button type="submit" disabled={busy}>{action.reverse?"Confirmar reversión":"Registrar abono"}</Button>
        <Button type="button" disabled={busy} variant="secondary" onClick={()=>setAction(undefined)}>Cancelar</Button>
      </form>}
    </article>)}
  </section>;
}
