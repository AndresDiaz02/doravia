import{apiFetch}from'../lib/api';
import { useEffect, useState } from 'react';
import { LAUNCH_CATALOG as COMMERCIAL_CATALOG, LAUNCH_CATALOG_VERSION, catalogOffer as commercialOffer, catalogPackage as commercialPackage, type CommercialCycle } from '@workspace/shared';
import { useSearchParams } from 'react-router-dom';
export default function CommercialCatalog() {
    const [query] = useSearchParams();
    const [cycle, setCycle] = useState<CommercialCycle>('anual');
    const [quote, setQuote] = useState<{
        amount_cop: number;
        name: string;
    } | null>(null);
    const sku = query.get('plan');
    const item = sku ? commercialOffer(sku,LAUNCH_CATALOG_VERSION) ?? commercialPackage(sku,LAUNCH_CATALOG_VERSION) : null;
    const [failed,setFailed]=useState(false);
    useEffect(() => {
        let current=true;
        setQuote(null);
        setFailed(false);
        if (sku) void apiFetch<{amount_cop:number;name:string}>('/api/catalog/quote?sku=' + encodeURIComponent(sku) + '&cycle=' + cycle+'&catalog_version='+LAUNCH_CATALOG_VERSION)
            .then(result=>{if(current)setQuote(result);})
            .catch(()=>{if(current)setFailed(true);});
        return ()=>{current=false;};
    }, [sku, cycle]);
    return <main className="max-w-6xl mx-auto p-5 space-y-5"><h1 className="text-2xl font-bold">Catálogo Doravia</h1><p>Precios provisionales en COP. Mensual sin permanencia; anual: diez mensualidades por doce meses. Impuestos y disponibilidad pendientes de validación. No se reciben pagos ni se habilitan nuevas cuentas gratuitas.</p><p>Prueba de 7 días y gracia de 3 días según condiciones del producto. Financiación propia deshabilitada.</p><label>Modalidad <select value={cycle} onChange={e => setCycle(e.target.value as CommercialCycle)}><option value="anual">Anual</option><option value="mensual">Mensual</option></select></label>{sku && !item && <p role="alert">SKU desconocido. No se seleccionó otro plan.</p>}{item && <aside><h2>{'brand' in item ? item.brand + ' ' : ''}{item.name}</h2><p>{quote ? 'Precio provisional: $' + quote.amount_cop.toLocaleString('es-CO') : failed ? 'No se pudo consultar el precio. Vuelve a seleccionar la modalidad.' : 'Consultando precio provisional…'}</p><p>Contratación bloqueada hasta completar validaciones.</p></aside>}<div className="grid md:grid-cols-3 gap-4">{COMMERCIAL_CATALOG.offers.map((p:any) => <article key={p.sku} className="border rounded-xl p-4"><h2 className="font-bold">{p.brand} · {p.name}</h2><p>${(cycle === 'anual' ? p.annual_cop : p.monthly_cop).toLocaleString('es-CO')} / {cycle === 'anual' ? 'año' : 'mes'}</p><p>{p.limits.max_usuarios ?? 'Pendiente'} usuarios · {p.limits.max_bodegas ?? 'Pendiente'} bodegas</p>{p.limits.max_empleados && <p>{p.limits.max_empleados} empleados</p>}<p>Doravia AI incluida; créditos y presupuesto pendientes. Sin IA ilimitada.</p><p>{p.availability.replace(/_/g, ' ')}</p><button disabled>Contratación no disponible</button></article>)}</div><h2>Paquetes empresariales</h2>{COMMERCIAL_CATALOG.packages.map((p:any) => <article key={p.sku}><h3>{p.name} · ${(cycle === 'anual' ? p.annual_cop : p.monthly_cop).toLocaleString('es-CO')}</h3><p>{p.components.map((s:string) => commercialOffer(s,LAUNCH_CATALOG_VERSION)!.brand + ' ' + commercialOffer(s,LAUNCH_CATALOG_VERSION)!.name).join(' + ')}</p><p>Bloqueado por validación de componentes. No se suman cupos.</p></article>)}<p>Versión {COMMERCIAL_CATALOG.version}. Se conservan las condiciones de contratos anteriores.</p></main>;
}
