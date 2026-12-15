import { Fragment, useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { Download, Scale } from "lucide-react";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";

interface Cuenta {
  codigo: string;
  nombre: string;
  tipo: string;
  naturaleza: string;
  debitos: string;
  creditos: string;
  saldo_debito: string;
  saldo_credito: string;
}

interface BPResponse {
  desde: string;
  hasta: string;
  cuentas: Cuenta[];
  totales: { debitos: string; creditos: string; saldo_debito: string; saldo_credito: string };
}

const TIPO_LABEL: Record<string, string> = {
  activo: "Activo",
  pasivo: "Pasivo",
  patrimonio: "Patrimonio",
  ingreso: "Ingreso",
  egreso: "Egreso",
  gasto: "Gasto",
  costo: "Costo",
};

// The reporting API returns exact decimal strings, including totals.
function minor(value:string) {
  const [whole,fraction=""]=value.split(".");
  return BigInt(whole+fraction.padEnd(2,"0"));
}
function cop(value:string|bigint) {
  const cents=typeof value==="bigint"?value:minor(value);
  if(cents===0n)return "—";
  const n=cents<0n?-cents:cents;
  return "$"+(n/100n).toLocaleString("es-CO")+","+String(n%100n).padStart(2,"0");
}

export default function BalancePrueba() {
  const hoy = new Date().toISOString().slice(0, 10);
  const inicioMes = hoy.slice(0, 7) + "-01";

  const [desde, setDesde] = useState(inicioMes);
  const [hasta, setHasta] = useState(hoy);
  const [data, setData] = useState<BPResponse | null>(null);
  const [loading, setLoading] = useState(false);

  async function cargar() {
    setLoading(true);
    try {
      const res = await apiFetch<BPResponse>(`/api/contabilidad/balance-prueba?desde=${desde}&hasta=${hasta}`);
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void cargar(); }, []);

  const difference=data?minor(data.totales.debitos)-minor(data.totales.creditos):0n;
  // Agrupar por tipo
  const grupos = data
    ? Array.from(new Set([...Object.keys(TIPO_LABEL),...data.cuentas.map(c=>c.tipo)])).map((tipo) => ({
        tipo,
        cuentas: data.cuentas.filter((c) => c.tipo === tipo),
      })).filter((g) => g.cuentas.length > 0)
    : [];

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-action">Contabilidad</p>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-100"><Scale className="h-5 w-5 text-action" />Balance de Prueba</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Verifica la cuadratura y los saldos por periodo.</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Desde</label>
          <input
            type="date"
            className="dv-input px-3 py-2 text-sm"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Hasta</label>
          <input
            type="date"
            className="dv-input px-3 py-2 text-sm"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
          />
        </div>
        <Button onClick={() => void cargar()}>
          Generar
        </Button>
        {data && (
          <a
            href={`/api/contabilidad/exportar/balance-prueba?desde=${desde}&hasta=${hasta}`}
            className="dv-button-secondary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium"
          >
            <Download className="h-4 w-4" />
            Excel
          </a>
        )}
      </div>

      {loading && <p className="text-sm text-gray-400">Generando balance...</p>}

      {data && !loading && (
        <>
          {/* Cuadratura */}
          <div className={`rounded-xl px-5 py-3 flex items-center gap-3 text-sm font-medium ${
            difference===0n
              ? "bg-green-50 border border-green-200 text-green-800"
              : "bg-red-50 border border-red-200 text-red-700"
          }`}>
            {difference===0n
              ? "✓ Contabilidad cuadrada — débitos = créditos"
              : `⚠ Descuadre: diferencia de ${cop(difference)}`}
          </div>

          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-xs text-gray-500 uppercase tracking-wide">
                  <th className="px-4 py-3 text-left w-20">Código</th>
                  <th className="px-4 py-3 text-left">Cuenta</th>
                  <th className="px-4 py-3 text-right">Débitos</th>
                  <th className="px-4 py-3 text-right">Créditos</th>
                  <th className="px-4 py-3 text-right">Saldo Débito</th>
                  <th className="px-4 py-3 text-right">Saldo Crédito</th>
                </tr>
              </thead>
              <tbody>
                {grupos.map((grupo) => (
                  <Fragment key={grupo.tipo}>
                    <tr key={`hdr-${grupo.tipo}`} className="bg-gray-100">
                      <td colSpan={6} className="px-4 py-1.5 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        {TIPO_LABEL[grupo.tipo]??grupo.tipo}
                      </td>
                    </tr>
                    {grupo.cuentas.map((c) => (
                      <tr key={c.codigo} className="border-t border-gray-50 hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-2 font-mono text-xs text-gray-500">{c.codigo}</td>
                        <td className="px-4 py-2 text-gray-800">{c.nombre}</td>
                        <td className="px-4 py-2 text-right text-gray-600">{cop(c.debitos)}</td>
                        <td className="px-4 py-2 text-right text-gray-600">{cop(c.creditos)}</td>
                        <td className="px-4 py-2 text-right font-medium text-gray-900">{cop(c.saldo_debito)}</td>
                        <td className="px-4 py-2 text-right font-medium text-gray-900">{cop(c.saldo_credito)}</td>
                      </tr>
                    ))}
                    <tr key={`sub-${grupo.tipo}`} className="border-t border-gray-200 bg-gray-50">
                      <td colSpan={2} className="px-4 py-2 text-xs font-semibold text-gray-600 text-right">
                        Subtotal {TIPO_LABEL[grupo.tipo]??grupo.tipo}
                      </td>
                      <td className="px-4 py-2 text-right text-xs font-semibold text-gray-700">
                        {cop(grupo.cuentas.reduce((s, c) => s + minor(c.debitos), 0n))}
                      </td>
                      <td className="px-4 py-2 text-right text-xs font-semibold text-gray-700">
                        {cop(grupo.cuentas.reduce((s, c) => s + minor(c.creditos), 0n))}
                      </td>
                      <td className="px-4 py-2 text-right text-xs font-semibold text-gray-700">
                        {cop(grupo.cuentas.reduce((s, c) => s + minor(c.saldo_debito), 0n))}
                      </td>
                      <td className="px-4 py-2 text-right text-xs font-semibold text-gray-700">
                        {cop(grupo.cuentas.reduce((s, c) => s + minor(c.saldo_credito), 0n))}
                      </td>
                    </tr>
                  </Fragment>
                ))}

                {/* Totales */}
                <tr className="border-t-2 border-gray-300 bg-gray-100">
                  <td colSpan={2} className="px-4 py-3 text-sm font-bold text-gray-800">TOTAL</td>
                  <td className="px-4 py-3 text-right font-bold text-gray-900">{cop(data.totales.debitos)}</td>
                  <td className="px-4 py-3 text-right font-bold text-gray-900">{cop(data.totales.creditos)}</td>
                  <td className="px-4 py-3 text-right font-bold text-gray-900">{cop(data.totales.saldo_debito)}</td>
                  <td className="px-4 py-3 text-right font-bold text-gray-900">{cop(data.totales.saldo_credito)}</td>
                </tr>
              </tbody>
            </table>
          </Card>

          {data.cuentas.length === 0 && (
            <p className="text-sm text-gray-400 text-center py-6">
              No hay movimientos contables en el período seleccionado.
            </p>
          )}
        </>
      )}
    </div>
  );
}
