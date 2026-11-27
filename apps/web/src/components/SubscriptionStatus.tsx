import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { apiFetch } from "../lib/api";
export function SubscriptionStatus({ tenantId, children }: {
    tenantId?: string;
    children: React.ReactNode;
}) {
    const [products, setProducts] = useState<Array<{
        product: string;
        status: string;
        ends_at: string;
    }> | null>(null);
    const location = useLocation();
    useEffect(() => { let live = true; setProducts(null); const load = () => { void apiFetch<{
        productos: NonNullable<typeof products>;
    }>("/api/mi-plan").then(r => { if (live)
        setProducts(r.productos); }).catch(() => { }); }; load(); const t = setInterval(load, 60000); return () => { live = false; clearInterval(t); }; }, [tenantId]);
    const suspended = products?.length && products.every(p => !["trial", "active", "grace"].includes(p.status));
    const recovery = /^\/(mi-plan|soporte|fundador|auth)(\/|$)/.test(location.pathname);
    return <>{products && <aside role="status" className="border-b p-3 text-sm bg-amber-50 text-slate-900">
  {products.map(p => <span key={p.product} className="mr-3">{p.product}: {({ trial: "prueba", active: "activo", grace: "en gracia", suspended: "suspendido", archived: "archivado" } as Record<string, string>)[p.status] ?? p.status} · {new Date(p.ends_at).toLocaleDateString("es-CO")}</span>)}
  <Link to="/mi-plan" className="underline mr-3">Vigencias y renovación</Link><Link to="/soporte" className="underline">Soporte</Link>
 </aside>}{suspended && !recovery ? <div className="p-6">Las operaciones están suspendidas. Tus datos se conservan. Consulta Mi plan para renovar o solicitar una exportación autorizada.</div> : children}</>;
}
