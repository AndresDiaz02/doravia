import LaunchQuotePanel from '../components/LaunchQuotePanel';
import CommercialSubscriptionRequests from'../components/CommercialSubscriptionRequests';
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, AlertCircle, Calendar, Zap, RefreshCw } from "lucide-react";
import { apiFetch } from "../lib/api";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";

interface MiPlanData {
  plan: {
    slug: string;
    nombre: string;
    product: "erp" | "pos" | "origen";
    precio_anual_cop: number;
    features: Record<string, boolean>;
    max_usuarios: number | null;
    max_facturas_ano: number | null;
  };
  suscripcion: {
    state:string;
    billing_cycle:string;
    grace_ends_at?:string;
    starts_at: string | null;
    ends_at: string;
    dias_restantes: number;
    en_trial: boolean;
    activo: boolean;
    ultimo_pago_confirmado_at: string | null;
  };
  uso: {
    facturas_usadas_ano: number;
    max_facturas_ano: number | null;
  };
  productos: Array<{
    product: "erp" | "pos" | "facturacion" | "nomina" | string;
    status: "active" | "inactive" | string;
    ends_at: string;
    plan_slug: string;
    plan_nombre: string;
    billing_cycle?:string;
    grace_ends_at?:string;
  }>;
}

const FEATURE_LABELS: Record<string, string> = {
  inventario:             "Inventario y bodegas",
  facturacion_recurrente: "Facturación recurrente",
  cotizaciones:           "Cotizaciones",
  gastos:                 "Gastos y compras",
  ia_asistente:           "Asistente IA",
  centros_costos:         "Centros de costos",
  cartera_avanzada:       "Cartera avanzada",
  ensamble:               "Ensamble (BOM)",
  pos:                    "Punto de venta (POS)",
  reportes_comparativos:  "Reportes comparativos",
};

const PRODUCT_LABELS: Record<string, string> = {
  erp: "ERP y contabilidad",
  pos: "Punto de venta",
  facturacion: "Facturación electrónica",
  origen: "Facturación electrónica",
  nomina: "Nómina electrónica",
};

const cop = (n: number) =>
  new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });

export default function MiPlan() {
  const [data, setData] = useState<MiPlanData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<MiPlanData>("/api/mi-plan")
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-action border-t-transparent" />
      </div>
    );
  }

  if (!data) return null;

  const { plan, suscripcion, uso, productos } = data;
  const porcentajeUso = uso.max_facturas_ano
    ? Math.min(100, (uso.facturas_usadas_ano / uso.max_facturas_ano) * 100)
    : null;
  const esProductoERP = plan.product === "erp";
  const productosCuenta=productos.map(p=>({...p,detalle:"Vence: "+fmtDate(p.ends_at)}));
  const labels:Record<string,string>={trial:"Prueba gratuita",active:"Activo",grace:"Período de gracia",suspended:"Suspendido",archived:"Archivado"};


  return (
    <div className="flex-1 space-y-6 p-4 sm:p-6 max-w-3xl"><LaunchQuotePanel/><CommercialSubscriptionRequests/>
      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-action">Cuenta y cobertura</p>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Mi plan</h1>
        <p className="text-sm text-gray-500">Estado de tu suscripción y uso actual</p>
      </div>

      <Card className="p-4 text-sm">La cobertura se evalúa por producto. Los datos se conservan durante la suspensión.
        <Link to="/soporte" className="ml-2 underline">Solicitar renovación o soporte</Link>
        <p>Las modalidades de pago pendientes de validación no están habilitadas para contratación.</p>
      </Card>
      {/* Estado del plan */}
      <Card className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">Plan actual</p>
            <p className="text-2xl font-bold text-gray-900 mt-0.5">{plan.nombre}</p>
            {plan.precio_anual_cop > 0 && (
              <p className="text-sm text-gray-500">{cop(plan.precio_anual_cop)} / año</p>
            )}
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
            suscripcion.activo && suscripcion.dias_restantes > 0
              ? suscripcion.en_trial
                ? "bg-amber-100 text-amber-700"
                : "bg-green-100 text-green-700"
              : "bg-red-100 text-red-700"
          }`}>
            {labels[suscripcion.state]??"Requiere revisión"}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {suscripcion.starts_at && (
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Calendar className="h-4 w-4 text-gray-400" />
              <span>Inicio: <strong>{fmtDate(suscripcion.starts_at)}</strong></span>
            </div>
          )}
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <Calendar className="h-4 w-4 text-gray-400" />
            <span>
              {suscripcion.en_trial ? "Prueba vence: " : "Vence: "}
              <strong>{fmtDate(suscripcion.ends_at)}</strong>
            </span>
          </div>
          {suscripcion.ultimo_pago_confirmado_at && (
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <RefreshCw className="h-4 w-4 text-gray-400" />
              <span>Último pago: <strong>{fmtDate(suscripcion.ultimo_pago_confirmado_at)}</strong></span>
            </div>
          )}
        </div>

        {/* Días restantes */}
        {suscripcion.dias_restantes > 0 && suscripcion.dias_restantes <= 30 && (
          <div className={`flex items-center gap-2 rounded-lg px-4 py-3 text-sm ${
            suscripcion.dias_restantes <= 5
              ? "bg-red-50 border border-red-200 text-red-700"
              : "bg-amber-50 border border-amber-200 text-amber-700"
          }`}>
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            {suscripcion.dias_restantes === 1
              ? "Vence hoy. Activa tu plan para seguir usando Doravia."
              : `Vence en ${suscripcion.dias_restantes} días.${suscripcion.en_trial ? " Activa tu plan para no perder el acceso." : " Renueva para continuar sin interrupciones."}`}
          </div>
        )}

        {/* Botón upgrade */}
        {(suscripcion.en_trial || suscripcion.dias_restantes <= 30) && (
          <Link to="/planes">
            <Button className="w-full">
              <Zap className="h-4 w-4" />
              {suscripcion.en_trial ? "Activar plan ahora" : "Renovar suscripción"}
            </Button>
          </Link>
        )}
      </Card>

      {/* Productos independientes contratados por la empresa */}
      <Card className="p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200">Cobertura de tu cuenta</h2>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Cada producto funciona por separado y comparte clientes, empresa y datos cuando los tienes juntos.</p>
          </div>
          <Link to="/modulos" className="text-xs font-medium text-action hover:underline">Gestionar</Link>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {productosCuenta.map((producto) => {
            const activo = ["active","trial","grace"].includes(producto.status);
            return (
              <div key={`${producto.product}-${producto.plan_slug}`} className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 dark:border-gray-700 dark:bg-gray-800">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">{PRODUCT_LABELS[producto.product] ?? producto.product}</p>
                  <p className="truncate text-xs text-gray-500 dark:text-gray-400">{producto.plan_nombre} · {producto.billing_cycle==="anual"?"Anual":producto.billing_cycle==="mensual"?"Mensual":"Ciclo histórico pendiente de clasificar"}</p>
                  <p className="text-xs">Vence: {fmtDate(producto.ends_at)}{producto.status==="grace"&&producto.grace_ends_at?` · Gracia hasta: ${fmtDate(producto.grace_ends_at)}`:""}</p>
                </div>
                <span className={`ml-3 flex-shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${activo ? "bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300" : "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300"}`}>
                  {labels[producto.status]??producto.status}
                </span>
              </div>
            );
          })}
        </div>
        <p className="rounded-lg bg-action/5 px-3 py-2 text-xs leading-5 text-gray-600 dark:text-gray-300">Puedes sumar POS o Nomina cuando lo necesites. Si tu ERP incluye Facturacion, no se cobra ni se mantiene como un plan separado.</p>
      </Card>

      {/* Uso de documentos */}
      {uso.max_facturas_ano !== null && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-semibold text-gray-700">Uso de documentos (año actual)</h2>
          <div className="flex items-center justify-between text-sm text-gray-600">
            <span>{uso.facturas_usadas_ano} facturas emitidas</span>
            <span>de {uso.max_facturas_ano}</span>
          </div>
          <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                porcentajeUso! >= 90 ? "bg-red-500" : porcentajeUso! >= 70 ? "bg-amber-500" : "bg-action"
              }`}
              style={{ width: `${porcentajeUso}%` }}
            />
          </div>
          {porcentajeUso! >= 80 && (
            <p className="text-xs text-amber-600">
              Llevas el {Math.round(porcentajeUso!)}% del límite anual.{" "}
              {esProductoERP
                ? "Considera actualizar tu plan."
                : "Los cupos de nuevas contrataciones requieren validación comercial; se conserva tu contrato vigente."}
            </p>
          )}
        </Card>
      )}

      {/* Módulos incluidos */}
      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-semibold text-gray-700">Módulos de tu plan</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {Object.entries(FEATURE_LABELS).map(([key, label]) => {
            const activo = plan.features[key] === true;
            return (
              <div key={key} className={`flex items-center gap-2 text-sm ${activo ? "text-gray-700" : "text-gray-300"}`}>
                <CheckCircle2 className={`h-4 w-4 flex-shrink-0 ${activo ? "text-green-500" : "text-gray-200"}`} />
                {label}
              </div>
            );
          })}
        </div>
        <div className="pt-2">
          <Link to="/planes" className="text-sm text-action hover:underline">
            Ver todos los planes →
          </Link>
        </div>
      </Card>
    </div>
  );
}
