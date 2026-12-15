import {useState,type FormEvent} from "react";
import {useSearchParams} from "react-router-dom";
import {LAUNCH_CATALOG} from "@workspace/shared";
import {apiFetch} from "../lib/api";
import CommercialCatalog from "../components/CommercialCatalog";

// Only the isolated local test build has a synthetic plan. Never submit a commercial SKU.
function LocalTrial(){
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function activate(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(busy)return;
    const fields=Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    try{
      await apiFetch("/api/auth/register-trial",{method:"POST",body:JSON.stringify({...fields,plan_slug:"qa002-local"})});
      location.replace("/login");
    }catch(err){setError(err instanceof Error?err.message:"No se pudo crear la prueba.");setBusy(false);}
  }
  return <form onSubmit={activate} className="mx-auto grid max-w-xl gap-3 border p-5">
    <h2 className="font-semibold">Prueba local sin contratación</h2>
    <p>La simulación usa datos ficticios y un plan de prueba independiente del catálogo.</p>
    <label>Empresa <input name="tenant_nombre" required/></label>
    <label>NIT de prueba <input name="nit" required/></label>
    <label>Administrador <input name="usuario_nombre" required/></label>
    <label>Correo de prueba <input type="email" name="email" required/></label>
    <label>Contraseña <input type="password" name="password" required minLength={8}/></label>
    {error&&<p role="alert">{error}</p>}
    <button className="rounded bg-indigo-700 p-2 text-white" disabled={busy}>Activar prueba local</button>
  </form>;
}

export function Register(){
  const [params,setParams]=useSearchParams();
  const plan=params.get("plan")??"";
  return <>
    <label className="mx-auto block max-w-6xl px-5 pt-5">Consultar plan
      <select className="ml-3 rounded border p-2" value={plan} onChange={e=>setParams({plan:e.target.value})}>
        <option value="">Selecciona un plan</option>
        {LAUNCH_CATALOG.offers.map((p:{sku:string;brand:string;name:string})=><option key={p.sku} value={p.sku}>{p.brand} · {p.name}</option>)}
      </select>
    </label>
    <CommercialCatalog/>
    {import.meta.env.MODE==="qa002" && location.origin==="http://127.0.0.1:8987" &&
      import.meta.env.VITE_API_URL==="http://127.0.0.1:8997" && plan==="semilla" && <LocalTrial/>}
  </>;
}
export default Register;
