import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch, cop, fecha } from "../lib/api";
import { Card, CardContent } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { TrendingUp, AlertTriangle, Clock, Users } from "lucide-react";
import { HelpTooltip } from "../components/HelpTooltip";

interface ResumenCartera {
  total_cartera: string;
  facturas_pendientes: number;
  total_vencida: string;
  facturas_vencidas: number;
  top_deudores: { cliente_id: string; nombre: string; total_pendiente: string; facturas_pendientes: number }[];
}

interface BucketInfo { count: number; total: string }
interface AgingData {
  facturas: FacturaAging[];
  resumen: Record<string, BucketInfo>;
  total_cartera: string;
}

interface FacturaAging {
  id: string;
  numero: string;
  fecha_emision: string;
  fecha_vencimiento: string | null;
  total: string;
  saldo: string;
  dias_vencida: number;
  bucket: string;
  cliente: { id: string; nombre: string; numero_documento: string };
}

interface EstadoCuenta {
  cliente: { id: string; nombre: string; numero_documento: string };
  facturas: {
    id: string; numero: string; fecha_emision: string;
    fecha_vencimiento: string | null; estado: string; total: string; pagada_at: string | null;
  }[];
  resumen: { total_facturado: string; total_pagado: string; saldo_pendiente: string; facturas_pendientes: number };
}

type TabActiva = "resumen" | "aging" | "estado_cuenta";

const BUCKET_LABELS: Record<string, string> = {
  al_dia: "Al día",
  "1_30": "1–30 días",
  "31_60": "31–60 días",
  "61_90": "61–90 días",
  mas_90: "Más de 90 días",
};

const BUCKET_COLOR: Record<string, "green" | "yellow" | "red" | "gray" | "blue"> = {
  al_dia: "green",
  "1_30": "yellow",
  "31_60": "yellow",
  "61_90": "red",
  mas_90: "red",
};

export default function Cartera() {
  const [tab, setTab] = useState<TabActiva>("resumen");
  const [resumen, setResumen] = useState<ResumenCartera | null>(null);
  const [aging, setAging] = useState<AgingData | null>(null);
  const [clienteId, setClienteId] = useState("");
  const [clientes, setClientes] = useState<{ id: string; nombre: string }[]>([]);
  const [estadoCuenta, setEstadoCuenta] = useState<EstadoCuenta | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingAging, setLoadingAging] = useState(false);
  const [loadingEC, setLoadingEC] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([
      apiFetch<ResumenCartera>("/api/cartera/resumen"),
      apiFetch<{ data: { id: string; nombre: string }[] }>("/api/clientes?limit=200"),
    ]).then(([r, cls]) => {
      setResumen(r);
      setClientes(cls.data);
    }).catch(() => setError("No se pudo cargar la cartera."))
      .finally(() => setLoading(false));
  }, []);

  async function cargarAging() {
    setLoadingAging(true);
    try {
      const r = await apiFetch<AgingData>("/api/cartera/aging");
      setAging(r);
    } catch { setError("No se pudo cargar el aging."); }
    finally { setLoadingAging(false); }
  }

  async function cargarEstadoCuenta() {
    if (!clienteId) return;
    setLoadingEC(true);
    try {
      const r = await apiFetch<EstadoCuenta>(`/api/cartera/estado-cuenta/${clienteId}`);
      setEstadoCuenta(r);
    } catch { setError("No se pudo cargar el estado de cuenta."); }
    finally { setLoadingEC(false); }
  }

  useEffect(() => {
    if (tab === "aging" && !aging) cargarAging();
  }, [tab]);

  if (loading) return <p className="p-8 text-gray-500 dark:text-gray-400">Cargando cartera…</p>;

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <div className="mb-6">
        <div className="flex items-center gap-2">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-action">Recaudo</p>
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Cartera</h1>
          </div>
          <HelpTooltip text="Cartera son todas las facturas que aún no han sido pagadas por tus clientes. Aquí puedes ver cuánto te deben, quién debe más y hace cuánto tiempo." />
        </div>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Cuentas por cobrar, vencimientos y estado de cada cliente.</p>
      </div>

      {error && (
        <div className="mb-4 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error} <button className="ml-2 underline" onClick={() => setError(null)}>Cerrar</button>
        </div>
      )}

      {/* KPI cards */}
      {resumen && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-1">
                <TrendingUp className="w-4 h-4 text-blue-500" />
                <p className="text-xs text-gray-500 dark:text-gray-400">Total cartera</p>
              </div>
              <p className="text-xl font-bold text-gray-900 dark:text-gray-100">{cop(resumen.total_cartera)}</p>
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">{resumen.facturas_pendientes} factura(s) pendiente(s)</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-1">
                <AlertTriangle className="w-4 h-4 text-red-500" />
                <p className="text-xs text-gray-500 dark:text-gray-400">Cartera vencida</p>
                <HelpTooltip text="Son las facturas cuya fecha de vencimiento ya pasó y todavía no han sido pagadas. Entre más alta sea, más urgente es gestionar el cobro." side="bottom" />
              </div>
              <p className="text-xl font-bold text-red-600">{cop(resumen.total_vencida)}</p>
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">{resumen.facturas_vencidas} factura(s) vencida(s)</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-1">
                <Clock className="w-4 h-4 text-amber-500" />
                <p className="text-xs text-gray-500 dark:text-gray-400">% Cartera vencida</p>
              </div>
              <p className="text-xl font-bold text-amber-600">
                {Number(resumen.total_cartera) > 0
                  ? ((Number(resumen.total_vencida) / Number(resumen.total_cartera)) * 100).toFixed(1)
                  : "0.0"}%
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-1">
                <Users className="w-4 h-4 text-green-500" />
                <p className="text-xs text-gray-500 dark:text-gray-400">Top deudor</p>
              </div>
              {resumen.top_deudores[0] ? (
                <>
                  <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">{resumen.top_deudores[0].nombre}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{cop(resumen.top_deudores[0].total_pendiente)}</p>
                </>
              ) : (
                <p className="text-sm text-gray-400 dark:text-gray-500">Sin deudores</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tabs */}
      <div className="mb-6 flex w-full gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white p-1.5 dark:border-gray-700 dark:bg-slate-900">
        {(["resumen", "aging", "estado_cuenta"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === t ? "bg-action text-white shadow-sm shadow-action/20" : "text-gray-500 dark:text-gray-400 hover:bg-action/5 hover:text-gray-700 dark:hover:text-gray-200"
            }`}
          >
            {{ resumen: "Top deudores", aging: "Aging de cartera", estado_cuenta: "Estado de cuenta" }[t]}
          </button>
        ))}
      </div>

      {/* Tab: Resumen / top deudores */}
      {tab === "resumen" && resumen && (
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
          {resumen.top_deudores.length === 0 ? (
            <div className="py-16 text-center text-gray-400 dark:text-gray-500">
              <p>No hay cuentas por cobrar pendientes.</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-gray-600 dark:text-gray-300">Cliente</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-600 dark:text-gray-300">Total pendiente</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-600 dark:text-gray-300">Facturas</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                {resumen.top_deudores.map((d) => (
                  <tr key={d.cliente_id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                    <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-100">{d.nombre}</td>
                    <td className="px-4 py-3 text-right font-semibold text-gray-900 dark:text-gray-100">{cop(d.total_pendiente)}</td>
                    <td className="px-4 py-3 text-right text-gray-500 dark:text-gray-400">{d.facturas_pendientes}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        className="text-xs text-green-600 hover:underline"
                        onClick={() => { setClienteId(d.cliente_id); setTab("estado_cuenta"); void cargarEstadoCuenta(); }}
                      >
                        Ver estado de cuenta
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tab: Aging */}
      {tab === "aging" && (
        <div className="space-y-4">
          {loadingAging && <p className="text-sm text-gray-500 dark:text-gray-400">Cargando aging…</p>}
          {aging && (
            <>
              {/* Resumen por bucket */}
              {/* El aging clasifica la cartera según cuántos días lleva vencida */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                {Object.entries(aging.resumen).map(([bucket, info]) => (
                  <div key={bucket} className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-3 text-center">
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">{BUCKET_LABELS[bucket] ?? bucket}</p>
                    <p className="font-semibold text-gray-900 dark:text-gray-100 text-sm">{cop(info.total)}</p>
                    <p className="text-xs text-gray-400 dark:text-gray-500">{info.count} factura(s)</p>
                  </div>
                ))}
              </div>

              {/* Tabla detalle */}
              {aging.facturas.length === 0 ? (
                <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 py-12 text-center text-gray-400 dark:text-gray-500">No hay cartera pendiente.</div>
              ) : (
                <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                      <tr>
                        <th className="px-4 py-3 text-left font-medium text-gray-600 dark:text-gray-300">Factura</th>
                        <th className="px-4 py-3 text-left font-medium text-gray-600 dark:text-gray-300">Cliente</th>
                        <th className="px-4 py-3 text-left font-medium text-gray-600 dark:text-gray-300">Vencimiento</th>
                        <th className="px-4 py-3 text-left font-medium text-gray-600 dark:text-gray-300">
                          <span className="flex items-center gap-1">
                            Antigüedad
                            <HelpTooltip text="Clasifica la deuda según cuántos días lleva vencida. 'Al día' = aún no vence. Más de 90 días = cobro urgente." side="bottom" />
                          </span>
                        </th>
                        <th className="px-4 py-3 text-right font-medium text-gray-600 dark:text-gray-300">Saldo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                      {aging.facturas.map((f) => (
                        <tr key={f.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                          <td className="px-4 py-3">
                            <Link to={`/facturas/${f.id}`} className="font-medium text-green-700 hover:underline">{f.numero}</Link>
                          </td>
                          <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{f.cliente.nombre}</td>
                          <td className="px-4 py-3 text-gray-500 dark:text-gray-400 whitespace-nowrap">{f.fecha_vencimiento ? fecha(f.fecha_vencimiento) : "—"}</td>
                          <td className="px-4 py-3">
                            <Badge variant={BUCKET_COLOR[f.bucket] ?? "gray"}>{BUCKET_LABELS[f.bucket] ?? f.bucket}</Badge>
                          </td>
                          <td className="px-4 py-3 text-right font-medium">{cop(f.saldo)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Tab: Estado de cuenta */}
      {tab === "estado_cuenta" && (
        <div className="space-y-4">
          <div className="flex gap-3 items-end">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1">Cliente</label>
              <select
                value={clienteId}
                onChange={(e) => setClienteId(e.target.value)}
                className="w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-action"
              >
                <option value="">Selecciona un cliente</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </div>
            <button
              onClick={() => void cargarEstadoCuenta()}
              disabled={!clienteId || loadingEC}
              className="px-4 py-2 rounded-md bg-green-600 text-white text-sm font-medium hover:bg-action-hover disabled:opacity-50"
            >
              {loadingEC ? "Cargando…" : "Ver estado"}
            </button>
          </div>

          {estadoCuenta && (
            <div className="space-y-4">
              {/* Resumen */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { label: "Total facturado", value: cop(estadoCuenta.resumen.total_facturado), color: "text-gray-900 dark:text-gray-100" },
                  { label: "Total pagado", value: cop(estadoCuenta.resumen.total_pagado), color: "text-green-700" },
                  { label: "Saldo pendiente", value: cop(estadoCuenta.resumen.saldo_pendiente), color: Number(estadoCuenta.resumen.saldo_pendiente) > 0 ? "text-red-600 dark:text-red-400" : "text-gray-900 dark:text-gray-100" },
                  { label: "Fact. pendientes", value: String(estadoCuenta.resumen.facturas_pendientes), color: "text-amber-600" },
                ].map((k) => (
                  <div key={k.label} className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-3">
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">{k.label}</p>
                    <p className={`font-semibold text-base ${k.color}`}>{k.value}</p>
                  </div>
                ))}
              </div>

              {/* Tabla facturas */}
              <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                    <tr>
                      <th className="px-4 py-3 text-left font-medium text-gray-600 dark:text-gray-300">Factura</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-600 dark:text-gray-300">Emisión</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-600 dark:text-gray-300">Vencimiento</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-600 dark:text-gray-300">Estado</th>
                      <th className="px-4 py-3 text-right font-medium text-gray-600 dark:text-gray-300">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                    {estadoCuenta.facturas.map((f) => (
                      <tr key={f.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                        <td className="px-4 py-3">
                          <Link to={`/facturas/${f.id}`} className="font-medium text-green-700 hover:underline">{f.numero}</Link>
                        </td>
                        <td className="px-4 py-3 text-gray-500 dark:text-gray-400 whitespace-nowrap">{fecha(f.fecha_emision)}</td>
                        <td className="px-4 py-3 text-gray-500 dark:text-gray-400 whitespace-nowrap">{f.fecha_vencimiento ? fecha(f.fecha_vencimiento) : "—"}</td>
                        <td className="px-4 py-3">
                          {f.pagada_at ? (
                            <Badge variant="green">Pagada</Badge>
                          ) : f.estado === "aceptada" ? (
                            <Badge variant="yellow">Pendiente</Badge>
                          ) : (
                            <Badge variant="gray">{f.estado}</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-medium">{cop(f.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
