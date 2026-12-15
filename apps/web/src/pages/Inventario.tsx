import {GoodsReceipt} from "../components/Merchandise";
import {RemoteRecordSelect} from '../components/RemoteRecordSelect';
import {startFinancialIntent} from "../lib/api";
import { useEffect, useState } from "react";
import { apiFetch, descargarExcel } from "../lib/api";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Badge } from "../components/ui/badge";
import { Dialog } from "../components/ui/dialog";
import { ArrowDown, ArrowUp, SlidersHorizontal, PackageSearch, BookOpen, Search, FileDown, AlertTriangle } from "lucide-react";
import { useAuth } from "../lib/auth";
import { RecibirMercanciaIA } from "./RecibirMercanciaIA";
import { TutorialOverlay } from "../components/TutorialOverlay";
import { useTutorial } from "../hooks/useTutorial";

interface StockItem {
  producto_id: string;
  bodega_id: string;
  producto_nombre: string;
  producto_codigo: string;
  bodega_nombre: string;
  stock: number;
}

interface Movimiento {
  id: string;
  tipo: "entrada" | "salida" | "ajuste";
  cantidad: string;
  costo_unitario: string | null;
  referencia_tipo: string | null;
  observaciones: string | null;
  created_at: string;
  producto: { id: string; nombre: string; codigo: string };
  bodega: { id: string; nombre: string };
}

interface Bodega { id: string; nombre: string }
interface Producto { id: string; nombre: string; codigo: string }
interface ConsistenciaInventario {
  total_productos: number;
  con_desfase: number;
  truncado: boolean;
  items: Array<{
    producto_id: string;
    codigo: string;
    nombre: string;
    stock_operativo: number;
    stock_kardex: number;
    diferencia: number;
  }>;
}

type TabActiva = "stock" | "movimientos";
type TipoMovimiento = "entrada" | "salida" | "ajuste";

const TUTORIAL_INVENTARIO = [
  {
    titulo: "Tu inventario en un solo lugar",
    descripcion: "Aquí ves el stock disponible de cada producto por bodega y el historial de movimientos.",
  },
  {
    titulo: "Registra una entrada de mercancía",
    descripcion: 'Haz clic en "Registrar movimiento" para agregar stock. Si tienes el plan con IA, puedes subir la foto de la factura del proveedor.',
  },
  {
    titulo: "Cargue con IA desde foto",
    descripcion: 'Con el botón "IA — Cargar desde foto", sube la foto de la factura del proveedor y la IA extrae todos los ítems automáticamente.',
  },
];

export default function Inventario() {
  const { plan, isContador, user } = useAuth();
  const puedeIA = (plan?.features as Record<string, boolean> | undefined)?.ia_asistente === true;
  const { mostrar: mostrarTutorial, cerrar: cerrarTutorial, relanzar: relanzarTutorial } = useTutorial("inventario");
  const [tab, setTab] = useState<TabActiva>("stock");
  const [stock, setStock] = useState<StockItem[]>([]);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [bodegas, setBodegas] = useState<Bodega[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [consistencia, setConsistencia] = useState<ConsistenciaInventario | null>(null);
  const [mostrarDiferencias, setMostrarDiferencias] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [tipoMovimiento, setTipoMovimiento] = useState<TipoMovimiento>("entrada");
  const [form, setForm] = useState({
    bodega_id: "",
    producto_id: "",
    cantidad: "",
    costo_unitario: "",
    observaciones: "",
  });
  const [guardando, setGuardando] = useState(false);
  const [busquedaStock, setBusquedaStock] = useState("");

  const [valued,setValued]=useState<boolean>();
  useEffect(()=>{
    if(user?.role==="admin") {
      void apiFetch<unknown[]>("/api/inventario/valoracion").then(rows=>setValued(rows.length>0))
        .catch(()=>setError("No se pudo comprobar la política de valoración."));
    }
  },[user?.role]);

  async function cargarDatos() {
    try {
      const [stockData, movsData, bodData, prodData, consistenciaData] = await Promise.all([
        apiFetch<StockItem[]>("/api/inventario"),
        apiFetch<Movimiento[]>("/api/inventario/movimientos"),
        apiFetch<Bodega[]>("/api/bodegas"),
        apiFetch<{ data: { id: string; nombre: string; codigo: string }[] }>("/api/productos?limit=200").then((r) => r.data),
        apiFetch<ConsistenciaInventario>("/api/inventario/consistencia"),
      ]);
      setStock(stockData);
      setMovimientos(movsData);
      setBodegas(bodData);
      setProductos(prodData);
      setConsistencia(consistenciaData);
    } catch {
      setError("No se pudo cargar el inventario.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { cargarDatos(); }, []);

  function abrirDialog(tipo: TipoMovimiento) {
    setTipoMovimiento(tipo);
    setForm({ bodega_id: bodegas[0]?.id ?? "", producto_id: "", cantidad: "", costo_unitario: "", observaciones: "" });
    startFinancialIntent(`/api/inventario/${tipo}`);
    setDialogOpen(true);
  }

  async function registrarMovimiento() {
    if (!form.bodega_id || !form.producto_id || !form.cantidad) return;
    setGuardando(true);
    try {
      await apiFetch(`/api/inventario/${tipoMovimiento}`, {
        method: "POST",
        body: JSON.stringify({
          bodega_id: form.bodega_id,
          producto_id: form.producto_id,
          cantidad: Number(form.cantidad),
          costo_unitario: form.costo_unitario ? Number(form.costo_unitario) : undefined,
          observaciones: form.observaciones || undefined,
        }),
      });
      setDialogOpen(false);
      cargarDatos();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error al registrar el movimiento.");
    } finally {
      setGuardando(false);
    }
  }

  const TIPO_BADGE: Record<TipoMovimiento, { label: string; variant: "green" | "red" | "blue" }> = {
    entrada: { label: "Entrada", variant: "green" },
    salida:  { label: "Salida",  variant: "red" },
    ajuste:  { label: "Ajuste",  variant: "blue" },
  };

  if (loading) return <p className="p-8 text-gray-500 dark:text-slate-400">Cargando inventario…</p>;

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto dark:[&_.bg-white]:bg-slate-900 dark:[&_.bg-gray-50]:bg-slate-800/70 dark:[&_.border-gray-100]:border-slate-800 dark:[&_.border-gray-200]:border-slate-700 dark:[&_.border-gray-300]:border-slate-600 dark:[&_.text-gray-900]:text-white dark:[&_.text-gray-700]:text-slate-200 dark:[&_.text-gray-600]:text-slate-300 dark:[&_.text-gray-500]:text-slate-400 dark:[&_.text-gray-400]:text-slate-500 dark:[&_.hover\:bg-gray-50:hover]:bg-slate-800">
      {mostrarTutorial && (
        <TutorialOverlay
          slug="inventario"
          titulo="Tu primer cargue de inventario"
          pasos={TUTORIAL_INVENTARIO}
          onFin={cerrarTutorial}
        />
      )}

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-action">Operacion</p>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">Inventario</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">Existencias, movimientos y control por bodega.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={relanzarTutorial} title="Ver tutorial">
            <BookOpen className="h-4 w-4" />
          </Button>
          <Button variant="secondary" onClick={() => void descargarExcel("/api/exportar/inventario", "inventario_movimientos.xlsx")} title="Exportar movimientos a Excel">
            <FileDown className="h-4 w-4" />
          </Button>
          {puedeIA && !isContador && (user?.role!=="admin"||valued===false) && (
            <RecibirMercanciaIA bodegas={bodegas} productos={productos} onSuccess={cargarDatos} />
          )}
          {!isContador && (
            <>
              <Button variant="secondary" onClick={() => abrirDialog("salida")}>
                <ArrowUp className="w-4 h-4 mr-1" /> Salida
              </Button>
              <Button variant="secondary" onClick={() => abrirDialog("ajuste")}>
                <SlidersHorizontal className="w-4 h-4 mr-1" /> Ajuste
              </Button>
              {(user?.role!=="admin"||valued===false) && <Button onClick={() => abrirDialog("entrada")}>
                <ArrowDown className="w-4 h-4 mr-1" /> Entrada
              </Button>}
            </>
          )}
        </div>
      </div>

      {user?.role==="admin" && valued && <GoodsReceipt warehouses={bodegas} refresh={cargarDatos}/>}
      {error && (
        <div className="mb-4 rounded-md bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      )}

      {consistencia && consistencia.con_desfase > 0 && (
        <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <div className="flex gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-medium">
                {consistencia.con_desfase} producto{consistencia.con_desfase === 1 ? "" : "s"} con diferencia entre stock operativo y kardex.
              </p>
              <p className="mt-0.5 text-amber-800">
                No se modificó ningún saldo. Revisa los movimientos históricos antes de realizar un ajuste.
              </p>
              <button
                type="button"
                onClick={() => setMostrarDiferencias((visible) => !visible)}
                className="mt-2 font-medium text-amber-900 underline underline-offset-2 hover:text-amber-950"
              >
                {mostrarDiferencias ? "Ocultar diferencias" : "Revisar diferencias"}
              </button>
            </div>
          </div>
        </div>
      )}

      {consistencia && mostrarDiferencias && consistencia.con_desfase > 0 && (
        <Card className="mb-5 border-amber-200">
          <CardContent className="p-0">
            <div className="border-b border-amber-100 bg-amber-50 px-4 py-3">
              <p className="font-medium text-amber-950">Diferencias por revisar</p>
              <p className="mt-1 text-xs text-amber-800">
                Para cada caso, revisa el kardex y registra un ajuste con una observación que explique el conteo físico. No borres movimientos históricos.
                {consistencia.truncado ? " Se muestran las primeras 100 diferencias." : ""}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-gray-600">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Código</th>
                    <th className="px-4 py-2.5 font-medium">Producto</th>
                    <th className="px-4 py-2.5 text-right font-medium">Operativo</th>
                    <th className="px-4 py-2.5 text-right font-medium">Kardex</th>
                    <th className="px-4 py-2.5 text-right font-medium">Diferencia</th>
                  </tr>
                </thead>
                <tbody>
                  {consistencia.items.map((item) => (
                    <tr key={item.producto_id} className="border-t border-gray-100">
                      <td className="px-4 py-2.5 font-mono text-xs text-gray-600">{item.codigo}</td>
                      <td className="px-4 py-2.5 text-gray-900">{item.nombre}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{item.stock_operativo}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{item.stock_kardex}</td>
                      <td className={`px-4 py-2.5 text-right font-medium tabular-nums ${item.diferencia > 0 ? "text-amber-700" : "text-red-700"}`}>
                        {item.diferencia > 0 ? "+" : ""}{item.diferencia}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tabs */}
      <div className="mb-6 flex w-full gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white p-1.5 dark:border-slate-700 dark:bg-slate-900">
        {(["stock", "movimientos"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === t
                ? "bg-action text-white shadow-sm shadow-action/20"
                : "text-gray-500 hover:bg-action/5 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-100"
            }`}
          >
            {t === "stock" ? "Stock actual" : "Historial de movimientos"}
          </button>
        ))}
      </div>

      {tab === "stock" && (
        <>
          {stock.length === 0 ? (
            <Card>
              <CardContent className="py-16 flex flex-col items-center gap-3">
                <PackageSearch className="w-12 h-12 text-gray-300" />
                <p className="text-gray-500">Sin movimientos registrados. Crea una entrada para empezar.</p>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="relative mb-4 max-w-sm">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
                <input
                  type="text"
                  value={busquedaStock}
                  onChange={(e) => setBusquedaStock(e.target.value)}
                  placeholder="Buscar por código o nombre…"
                  className="dv-input w-full pl-8 pr-3 py-1.5 text-sm"
                />
              </div>
              <Card className="overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left font-medium text-gray-600">Código</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-600">Producto</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-600">Bodega</th>
                      <th className="px-4 py-3 text-right font-medium text-gray-600">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {stock
                      .filter((s) => {
                        const q = busquedaStock.toLowerCase();
                        return !q || s.producto_nombre.toLowerCase().includes(q) || s.producto_codigo.toLowerCase().includes(q);
                      })
                      .map((s) => (
                        <tr key={`${s.producto_id}-${s.bodega_id}`} className="hover:bg-gray-50">
                          <td className="px-4 py-3 font-mono text-xs text-gray-500">{s.producto_codigo}</td>
                          <td className="px-4 py-3 font-medium text-gray-900">{s.producto_nombre}</td>
                          <td className="px-4 py-3 text-gray-600">{s.bodega_nombre}</td>
                          <td className={`px-4 py-3 text-right font-semibold ${s.stock < 0 ? "text-red-600" : "text-gray-900"}`}>
                            {s.stock.toLocaleString("es-CO", { maximumFractionDigits: 4 })}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </Card>
            </>
          )}
        </>
      )}

      {tab === "movimientos" && (
        <Card className="overflow-hidden">
          {movimientos.length === 0 ? (
            <div className="py-16 flex flex-col items-center text-gray-500 gap-2">
              <p>Sin movimientos registrados.</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Fecha</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Tipo</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Producto</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Bodega</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-600">Cantidad</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Observaciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {movimientos.map((m) => {
                  const info = TIPO_BADGE[m.tipo];
                  return (
                    <tr key={m.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                        {new Date(m.created_at).toLocaleDateString("es-CO")}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={info.variant}>{info.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-gray-900">{m.producto.nombre}</td>
                      <td className="px-4 py-3 text-gray-600">{m.bodega.nombre}</td>
                      <td className="px-4 py-3 text-right font-mono">
                        {m.tipo === "salida" ? "-" : ""}
                        {Number(m.cantidad).toLocaleString("es-CO", { maximumFractionDigits: 4 })}
                      </td>
                      <td className="px-4 py-3 text-gray-500 text-xs">{m.observaciones ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {/* Dialog nuevo movimiento */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)}>
        <h2 className="text-lg font-semibold mb-1 capitalize">
          {tipoMovimiento === "entrada" ? "Registrar entrada" :
           tipoMovimiento === "salida" ? "Registrar salida" : "Ajuste de inventario"}
        </h2>
        <p className="text-sm text-gray-500 mb-4">
          {tipoMovimiento === "ajuste"
            ? "Usa cantidades negativas para reducir el stock."
            : "La cantidad debe ser mayor a cero."}
        </p>
        <div className="space-y-4">
          <div>
            <Label htmlFor="bodega">Bodega *</Label>
            <select
              id="bodega"
              value={form.bodega_id}
              onChange={(e) => setForm({ ...form, bodega_id: e.target.value })}
              className="w-full mt-1 rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-action"
            >
              <option value="">Selecciona bodega</option>
              {bodegas.map((b) => (
                <option key={b.id} value={b.id}>{b.nombre}</option>
              ))}
            </select>
          </div>
          <div>
            <RemoteRecordSelect id="producto" label="Producto del movimiento" endpoint="/api/productos" value={form.producto_id} initialOptions={productos} required onChange={id=>setForm({...form,producto_id:id})}/>
          </div>
          <div>
            <Label htmlFor="cantidad">Cantidad *</Label>
            <Input
              id="cantidad"
              type="number"
              value={form.cantidad}
              onChange={(e) => setForm({ ...form, cantidad: e.target.value })}
              placeholder={tipoMovimiento === "ajuste" ? "Ej: -5 para reducir, 10 para aumentar" : "Ej: 100"}
            />
          </div>
          {tipoMovimiento === "entrada" && (
            <div>
              <Label htmlFor="costo">Costo unitario (COP)</Label>
              <Input
                id="costo"
                type="number"
                value={form.costo_unitario}
                onChange={(e) => setForm({ ...form, costo_unitario: e.target.value })}
                placeholder="Opcional"
              />
            </div>
          )}
          <div>
            <Label htmlFor="obs">Observaciones</Label>
            <Input
              id="obs"
              value={form.observaciones}
              onChange={(e) => setForm({ ...form, observaciones: e.target.value })}
              placeholder="Opcional"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button
              onClick={registrarMovimiento}
              disabled={guardando || !form.bodega_id || !form.producto_id || !form.cantidad}
            >
              {guardando ? "Registrando…" : "Registrar"}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
