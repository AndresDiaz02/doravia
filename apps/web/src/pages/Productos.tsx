import { useEffect, useState, useRef, type FormEvent } from "react";
import { Plus, Upload, Download, FileDown, Search } from "lucide-react";
import { apiFetch, ApiError, cop, descargarExcel } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Dialog } from "../components/ui/dialog";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";

interface Producto {
  id: string;
  codigo: string;
  codigo_barras: string | null;
  nombre: string;
  descripcion: string | null;
  categoria: string | null;
  imagen_url: string | null;
  tipo: "producto" | "servicio";
  precio_base: string;
  iva_pct: string;
  impoconsumo_pct: string;
  activo: boolean;
}

const emptyForm = {
  codigo: "",
  codigo_barras: "",
  nombre: "",
  descripcion: "",
  categoria: "",
  imagen_url: "",
  tipo: "producto" as "producto" | "servicio",
  precio_base: "",
  iva_pct: "19",
  impoconsumo_pct: "0",
};

export function Productos() {
  const { isContador } = useAuth();
  const [productos, setProductos] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Producto | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [importando, setImportando] = useState(false);
  const [importResult, setImportResult] = useState<{ creados: number; actualizados: number; errores: { fila: number; mensaje: string }[] } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function set(field: string, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  useEffect(() => {
    let current = true;
    setLoading(true);
    setLoadError(null);
    const timer = window.setTimeout(() => {
      void apiFetch<{ data: Producto[] }>("/api/productos?limit=200&q=" + encodeURIComponent(busqueda.trim()))
        .then((r) => { if (current) setProductos(r.data); })
        .catch(() => { if (current) { setProductos([]); setLoadError("No se pudieron cargar los productos. Reintenta la búsqueda o recarga la página."); } })
        .finally(() => { if (current) setLoading(false); });
    }, 250);
    return () => { current = false; window.clearTimeout(timer); };
  }, [busqueda]);

  function openNew() {
    setEditing(null);
    setForm(emptyForm);
    setError(null);
    setOpen(true);
  }

  function openEdit(p: Producto) {
    setEditing(p);
    setForm({
      codigo: p.codigo,
      codigo_barras: p.codigo_barras ?? "",
      nombre: p.nombre,
      descripcion: p.descripcion ?? "",
      categoria: p.categoria ?? "",
      imagen_url: p.imagen_url ?? "",
      tipo: p.tipo,
      precio_base: p.precio_base,
      iva_pct: p.iva_pct,
      impoconsumo_pct: p.impoconsumo_pct ?? "0",
    });
    setError(null);
    setOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        const actualizado = await apiFetch<Producto>(`/api/productos/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            nombre: form.nombre,
            descripcion: form.descripcion || null,
            categoria: form.categoria || null,
            imagen_url: form.imagen_url || null,
            precio_base: form.precio_base,
            iva_pct: form.iva_pct,
            impoconsumo_pct: form.impoconsumo_pct,
            codigo_barras: form.codigo_barras || null,
          }),
        });
        setProductos((prev) => prev.map((p) => (p.id === editing.id ? actualizado : p)));
      } else {
        const nuevo = await apiFetch<Producto>("/api/productos", {
          method: "POST",
          body: JSON.stringify({ ...form, descripcion: form.descripcion || null }),
        });
        setProductos((prev) => [...prev, nuevo]);
      }
      setOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Error inesperado.");
    } finally {
      setSaving(false);
    }
  }

  function descargarPlantilla() {
    const token = localStorage.getItem("access_token");
    fetch("/api/productos/plantilla", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).then(async (r) => {
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "plantilla_productos.csv";
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  async function handleImportar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setImportando(true);
    setImportResult(null);
    try {
      const token = localStorage.getItem("access_token");
      const fd = new FormData();
      fd.append("archivo", file);
      const resp = await fetch("/api/productos/importar", {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const data = await resp.json() as { creados: number; actualizados: number; errores: { fila: number; mensaje: string }[]; error?: string };
      if (!resp.ok) throw new Error(data.error ?? "Error al importar.");
      setImportResult(data);
      const { data: nuevos } = await apiFetch<{ data: Producto[] }>("/api/productos?limit=200");
      setProductos(nuevos);
    } catch (err) {
      setImportResult({ creados: 0, actualizados: 0, errores: [{ fila: 0, mensaje: err instanceof Error ? err.message : "Error desconocido" }] });
    } finally {
      setImportando(false);
    }
  }

  async function toggleActivo(p: Producto) {
    const actualizado = await apiFetch<Producto>(`/api/productos/${p.id}`, {
      method: "PATCH",
      body: JSON.stringify({ activo: !p.activo }),
    });
    setProductos((prev) => prev.map((x) => (x.id === p.id ? actualizado : x)));
  }

  return (
    <div className="flex-1 space-y-6 p-4 sm:p-6">
      {loadError && <p role="alert" className="rounded border border-red-300 p-3 text-sm text-red-700">{loadError}</p>}
      <p className="text-xs text-gray-500">Se muestran hasta 200 coincidencias. Refina la búsqueda para encontrar otros productos.</p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-action">Catalogo</p>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Productos y servicios</h1>
        </div>
        <div className="flex gap-2 flex-wrap items-center">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
            <input
              type="text"
              aria-label="Buscar productos"
              maxLength={100}
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar…"
              className="dv-input w-44 pl-8 pr-3 py-1.5 text-sm"
            />
          </div>
          <Button variant="secondary" onClick={() => void descargarExcel("/api/exportar/productos", "productos.xlsx")}>
            <FileDown className="h-4 w-4" />
            Excel
          </Button>
          <Button variant="secondary" onClick={descargarPlantilla}>
            <Download className="h-4 w-4" />
            Plantilla
          </Button>
          <Button variant="secondary" onClick={() => fileInputRef.current?.click()} disabled={importando}>
            <Upload className="h-4 w-4" />
            {importando ? "Importando..." : "Importar Excel"}
          </Button>
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => void handleImportar(e)} />
          {!isContador && (
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" />
              Nuevo
            </Button>
          )}
        </div>
      </div>

      {importResult && (
        <div className={`rounded-lg border px-4 py-3 text-sm ${importResult.errores.length > 0 && importResult.creados + importResult.actualizados === 0 ? "border-red-200 bg-red-50 text-red-700" : "border-green-200 bg-green-50 text-green-800"}`}>
          <p className="font-medium">
            Importacion completada: {importResult.creados} creados, {importResult.actualizados} actualizados
            {importResult.errores.length > 0 && `, ${importResult.errores.length} errores`}
          </p>
          {importResult.errores.length > 0 && (
            <ul className="mt-1 space-y-0.5 text-xs">
              {importResult.errores.slice(0, 5).map((e) => (
                <li key={e.fila}>Fila {e.fila}: {e.mensaje}</li>
              ))}
              {importResult.errores.length > 5 && <li>... y {importResult.errores.length - 5} mas</li>}
            </ul>
          )}
        </div>
      )}

      <Card>
        {loading ? (
          <p className="px-6 py-8 text-center text-sm text-gray-400">Cargando...</p>
        ) : productos.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm text-gray-400">
            {isContador ? "Aún no hay productos registrados en el sistema." : "Sin productos registrados."}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-gray-100 bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left font-medium text-gray-500">Código</th>
                <th className="px-6 py-3 text-left font-medium text-gray-500">Nombre</th>
                <th className="px-6 py-3 text-left font-medium text-gray-500">Tipo</th>
                <th className="px-6 py-3 text-right font-medium text-gray-500">Precio base</th>
                <th className="px-6 py-3 text-right font-medium text-gray-500">IVA</th>
                <th className="px-6 py-3 text-center font-medium text-gray-500">Estado</th>
                <th className="px-6 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {productos.filter((p) => {
                const q = busqueda.trim().toLowerCase();
                return !q || p.nombre.toLowerCase().includes(q) || p.codigo.toLowerCase().includes(q);
              }).map((p) => (
                <tr key={p.id} className={`hover:bg-gray-50 ${!p.activo ? "opacity-50" : ""}`}>
                  <td className="px-6 py-3 font-mono text-xs text-gray-600">{p.codigo}</td>
                  <td className="px-6 py-3">
                    <p className="font-medium text-gray-900">{p.nombre}</p>
                    {p.descripcion && <p className="text-xs text-gray-400">{p.descripcion}</p>}
                    {p.categoria && <p className="mt-1 text-xs font-medium text-violet-600 dark:text-violet-400">{p.categoria}</p>}
                  </td>
                  <td className="px-6 py-3">
                    <Badge variant={p.tipo === "producto" ? "blue" : "gray"}>
                      {p.tipo === "producto" ? "Producto" : "Servicio"}
                    </Badge>
                  </td>
                  <td className="px-6 py-3 text-right font-medium">{cop(p.precio_base)}</td>
                  <td className="px-6 py-3 text-right text-gray-600">{p.iva_pct}%</td>
                  <td className="px-6 py-3 text-center">
                    <Badge variant={p.activo ? "green" : "gray"}>
                      {p.activo ? "Activo" : "Inactivo"}
                    </Badge>
                  </td>
                  <td className="px-6 py-3 text-right">
                    <button
                      onClick={() => openEdit(p)}
                      className="mr-2 text-xs text-green-600 hover:underline"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => void toggleActivo(p)}
                      className="text-xs text-gray-400 hover:text-gray-600"
                    >
                      {p.activo ? "Desactivar" : "Activar"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Editar producto" : "Nuevo producto"}
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="cod_p">Código *</Label>
              <Input
                id="cod_p"
                maxLength={50}
                required
                disabled={!!editing}
                value={form.codigo}
                onChange={(e) => set("codigo", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Tipo *</Label>
              <select
                value={form.tipo}
                onChange={(e) => set("tipo", e.target.value)}
                disabled={!!editing}
                className="dv-input block w-full px-3 py-2 text-sm disabled:bg-gray-50"
              >
                <option value="producto">Producto</option>
                <option value="servicio">Servicio</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nom_p">Nombre *</Label>
            <Input
              id="nom_p"
                maxLength={300}
              required
              value={form.nombre}
              onChange={(e) => set("nombre", e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="desc_p">Descripción</Label>
            <Input
              id="desc_p"
                maxLength={500}
                value={form.descripcion}
              onChange={(e) => set("descripcion", e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="cat_p">Categoría</Label>
              <Input
                id="cat_p"
                maxLength={100}
                placeholder="Ej. Bebidas, Aseo, Servicios"
                value={form.categoria}
                onChange={(e) => set("categoria", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="img_p">URL de imagen</Label>
              <Input
                id="img_p"
                maxLength={500}
                type="url"
                placeholder="https://..."
                value={form.imagen_url}
                onChange={(e) => set("imagen_url", e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="precio_p">Precio base *</Label>
              <Input
                id="precio_p"
                type="number"
                min="0"
                step="any"
                required
                value={form.precio_base}
                onChange={(e) => set("precio_base", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>IVA %</Label>
              <select
                value={form.iva_pct}
                onChange={(e) => set("iva_pct", e.target.value)}
                className="dv-input block w-full px-3 py-2 text-sm"
              >
                <option value="0">0%</option>
                <option value="5">5%</option>
                <option value="19">19%</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="ean_p">Código de barras (EAN)</Label>
              <Input
                id="ean_p"
                placeholder="ej. 7702001234567"
                value={form.codigo_barras}
                onChange={(e) => set("codigo_barras", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Impoconsumo %</Label>
              <select
                value={form.impoconsumo_pct}
                onChange={(e) => set("impoconsumo_pct", e.target.value)}
                className="dv-input block w-full px-3 py-2 text-sm"
              >
                <option value="0">0% (no aplica)</option>
                <option value="8">8% (restaurantes, bares)</option>
                <option value="4">4% (juegos de azar)</option>
                <option value="16">16% (cigarrillos)</option>
              </select>
            </div>
          </div>

          {Number(form.iva_pct) > 0 && Number(form.impoconsumo_pct) > 0 && (
            <p className="rounded-md bg-yellow-50 px-3 py-2 text-sm text-yellow-800">
              Verifica con tu contador: la mayoría de productos lleva IVA o impoconsumo, no ambos.
            </p>
          )}

          {error && (
            <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
