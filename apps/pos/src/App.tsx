import {AIAssistantDock} from '../../web/src/components/AIAssistantDock';
import { useState, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import { ShoppingCart, BookOpen, Clock, LogOut, Calendar, Sun, Moon, Wallet, BarChart2, Bell, X } from "lucide-react";
import { AuthProvider, useAuth } from "./lib/auth";
import { apiFetch } from "./lib/api";
import Login from "./pages/Login";
import Register from "./pages/Register";
import SeleccionCaja, { type CajaConfig } from "./pages/SeleccionCaja";
import Venta from "./pages/Venta";
const Fiados = lazy(() => import("./pages/Fiados"));
const HistorialVentas = lazy(() => import("./pages/HistorialVentas"));
const CierreTurno = lazy(() => import("./pages/CierreTurno"));
const Citas = lazy(() => import("./pages/Citas"));
const GastosCaja = lazy(() => import("./pages/GastosCaja"));
const Fiscal=lazy(()=>import("./pages/Fiscal"));
const Reportes = lazy(() => import("./pages/Reportes"));

interface TurnoActivo {
  turnoId: string;
  cajaId: string;
  cajaNombre: string;
  cajaConfig: CajaConfig | null;
}

const AI = lazy(()=>import("./pages/AI"));
type Vista = "venta" | "cartera" | "historial" | "citas" | "gastos" | "reportes" | "fiscal" | "ai";

function useTheme() {
  const [dark, setDark] = useState(() => localStorage.getItem("pos_theme") !== "light");

  useEffect(() => {
    if (dark) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    localStorage.setItem("pos_theme", dark ? "dark" : "light");
  }, [dark]);

  return { dark, toggleTheme: () => setDark((d) => !d) };
}

interface InAppNotif {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

function AppInner() {
  const { user, loading, logout } = useAuth();
  const [subscription,setSubscription]=useState<{status:string;ends_at:string}|null>(null);
  useEffect(()=>{let live=true;setSubscription(null);if(!user)return;const load=()=>{void apiFetch<{productos:Array<{product:string;status:string;ends_at:string}>}>("/api/mi-plan").then(r=>{if(live)setSubscription(r.productos.find(p=>p.product==="pos")??{status:"suspended",ends_at:""});}).catch(()=>{});};load();const timer=setInterval(load,60000);return()=>{live=false;clearInterval(timer);};},[user?.tenantId]);
  const [turno, setTurno] = useState<TurnoActivo | null>(null);
  const [vista, setVista] = useState<Vista>("venta");
  const [showCierre, setShowCierre] = useState(false);
  const { dark, toggleTheme } = useTheme();

  // ── Campana in-app ─────────────────────────────────────────────────────────
  const [inAppNotifs, setInAppNotifs] = useState<InAppNotif[]>([]);
  const [showNotif, setShowNotif] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const cargarNotifs = useCallback(() => {
    if (!user) return;
    void apiFetch<InAppNotif[]>("/api/notificaciones/in-app").then(setInAppNotifs).catch(() => {});
  }, [user]);

  useEffect(() => {
    cargarNotifs();
    const t = setInterval(cargarNotifs, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [cargarNotifs]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setShowNotif(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const unread = inAppNotifs.filter((n) => !n.is_read).length;

  async function handleMarkRead(id: string) {
    try {
      await apiFetch(`/api/notificaciones/${id}/read`, { method: "PATCH" });
      setInAppNotifs((prev) => prev.map((n) => n.id === id ? { ...n, is_read: true } : n));
    } catch { /* silencioso */ }
  }

  if (window.location.pathname === "/register") {
    return <Register onRegistered={() => { window.location.href = "/"; }} />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-[#0B0E1A] flex items-center justify-center">
        <div className="text-gray-500 dark:text-slate-400 text-sm">Cargando...</div>
      </div>
    );
  }

  if (!user) return <Login dark={dark} onToggleTheme={toggleTheme} />;

  if(subscription&&!["trial","active","grace"].includes(subscription.status))return <main className="p-8 space-y-4"><h1>Suscripción POS: {subscription.status==="archived"?"archivada":"suspendida"}</h1><p>Tus datos y turnos se conservan. Solicita al administrador la renovación o contacta a soporte desde ERP → Mi plan. No se realizarán cobros desde esta pantalla.</p><button onClick={logout}>Cerrar sesión</button></main>;

  if (!turno) {
    return (
      <SeleccionCaja
        dark={dark}
        onToggleTheme={toggleTheme}
        onTurnoAbierto={(turnoId, cajaId, cajaNombre, cajaConfig) => {
          setTurno({ turnoId, cajaId, cajaNombre, cajaConfig });
          setVista("venta");
        }}
      />
    );
  }

  const cfg = user.posConfig;
  const carteraVisible = cfg.cartera_visible !== false;
  const citasVisible   = cfg.citas_visible === true;

  const navItems: { id: Vista; label: string; icon: React.ReactNode }[] = [
    { id: "venta",    label: "Venta",     icon: <ShoppingCart className="h-4 w-4" /> },
    ...(carteraVisible ? [{ id: "cartera" as Vista, label: "Cartera",  icon: <BookOpen className="h-4 w-4" /> }] : []),
    ...(citasVisible   ? [{ id: "citas"   as Vista, label: "Agenda",   icon: <Calendar className="h-4 w-4" /> }] : []),
    { id: "historial", label: "Historial", icon: <Clock className="h-4 w-4" /> },
    { id: "gastos",    label: "Caja",      icon: <Wallet className="h-4 w-4" /> },
    {id:"ai",label:"AI",icon:<BookOpen className="h-4 w-4"/>},
    {id:"fiscal",label:"Fiscal",icon:<BookOpen className="h-4 w-4"/>},
    { id: "reportes",  label: "Reportes",  icon: <BarChart2 className="h-4 w-4" /> },
  ];

  return (
    <div className="pos-app h-screen flex flex-col overflow-hidden bg-slate-100 dark:bg-[#080b16]">
      <div role="status" className="text-sm px-4">POS: {subscription?.status??"verificando cobertura"}{subscription?.ends_at?` · Vence: ${new Date(subscription.ends_at).toLocaleDateString("es-CO")}`:""}</div>
      <nav className="relative z-30 flex h-16 flex-shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-200/80 bg-white/95 px-3 shadow-[0_4px_20px_rgba(15,23,42,0.06)] backdrop-blur-xl sm:px-5 dark:border-slate-800 dark:bg-[#0b1020]/95 dark:shadow-black/20">
        <div className="flex items-center gap-2 mr-2 sm:mr-4 flex-shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-violet-500 to-blue-500 shadow-lg shadow-violet-500/25 ring-2 ring-violet-100 dark:ring-violet-950/70">
            <span className="text-white text-xs font-black">D</span>
          </div>
          <div className="min-w-0">
            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500"><i className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Caja activa</span>
            <span className="block max-w-[120px] truncate text-xs font-semibold text-slate-700 dark:text-slate-200">{turno.cajaNombre}</span>
          </div>
        </div>

        {navItems.map(({ id, label, icon }) => (
          <button
            key={id}
            onClick={() => setVista(id)}
            className={`flex h-9 flex-shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition-all sm:px-3 ${
              vista === id
                ? "bg-violet-600 text-white shadow-md shadow-violet-500/20"
                : "text-gray-400 dark:text-slate-500 hover:bg-violet-50/80 hover:text-violet-700 dark:hover:bg-slate-800/70 dark:hover:text-slate-300"
            }`}
          >
            {icon}
            {label}
          </button>
        ))}

        <div className="hidden sm:block flex-1" />

        {/* Campana in-app */}
        <div className="relative mr-1" ref={notifRef}>
          <button
            onClick={() => setShowNotif((v) => !v)}
            className="relative p-1.5 rounded-lg text-gray-400 dark:text-slate-500 hover:text-gray-700 dark:hover:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
            title="Notificaciones"
          >
            <Bell className="h-3.5 w-3.5" />
            {unread > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </button>
          {showNotif && (
            <div className="absolute top-full right-0 mt-1 z-50">
              <PosNotifDropdown notifs={inAppNotifs} onMarkRead={handleMarkRead} onClose={() => setShowNotif(false)} />
            </div>
          )}
        </div>

        <button
          onClick={toggleTheme}
          title={dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
          aria-label={dark ? "Activar modo claro" : "Activar modo oscuro"}
          className="flex flex-shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-white hover:text-violet-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-violet-300 mr-1"
        >
          {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          <span className="hidden md:inline">{dark ? "Claro" : "Oscuro"}</span>
        </button>

        <button
          onClick={() => setShowCierre(true)}
          className="flex flex-shrink-0 items-center gap-1.5 text-xs text-gray-400 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 transition-colors px-2 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Cerrar turno</span>
        </button>
        {vista!=='ai'&&<AIAssistantDock placement="inline" fetcher={apiFetch} product="pos" scope={[user.tenantId,user.id,user.role,user.planSlug].join(':')} path={'/'+vista}/>}
      </nav>

      <div className="flex-1 overflow-hidden">
        <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-gray-400 dark:text-slate-500">Cargando módulo…</div>}>
        {vista === "venta"    && <Venta turnoId={turno.turnoId} cajaId={turno.cajaId} cajaNombre={turno.cajaNombre} cajaConfig={turno.cajaConfig} />}
        {vista === "cartera"  && <Fiados cajaId={turno.cajaId} />}
        {vista === "citas"    && <Citas cajaId={turno.cajaId} onIrAVenta={() => setVista("venta")} />}
        {vista === "historial" && <HistorialVentas turnoId={turno.turnoId} />}
        {vista === "gastos"    && <GastosCaja turnoId={turno.turnoId} cajaId={turno.cajaId} />}
        {vista === "ai" && <div className="h-full overflow-auto"><AI/></div>}
        {vista === "fiscal" && <Fiscal/>}
        {vista === "reportes"  && <Reportes turnoId={turno.turnoId} esAdministrador={user.role === "admin"} />}
        </Suspense>
      </div>


      {showCierre && (
        <Suspense fallback={null}><CierreTurno
          turnoId={turno.turnoId}
          cajaNombre={turno.cajaNombre}
          onCerrado={() => { setShowCierre(false); setTurno(null); }}
          onCancelar={() => setShowCierre(false)}
        /></Suspense>
      )}
    </div>
  );
}

function PosNotifDropdown({
  notifs,
  onMarkRead,
  onClose,
}: {
  notifs: InAppNotif[];
  onMarkRead: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="w-72 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-[#0B0E1A] shadow-xl">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-100 dark:border-slate-800">
        <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
          Notificaciones
          {notifs.filter((n) => !n.is_read).length > 0 && (
            <span className="ml-2 inline-flex items-center justify-center rounded-full bg-red-100 dark:bg-red-900 px-1.5 py-0.5 text-[10px] font-medium text-red-700 dark:text-red-300">
              {notifs.filter((n) => !n.is_read).length}
            </span>
          )}
        </p>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-300 p-0.5 rounded">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {notifs.length === 0 ? (
        <div className="px-3 py-5 text-center">
          <Bell className="h-6 w-6 text-gray-300 dark:text-slate-600 mx-auto mb-1.5" />
          <p className="text-xs text-gray-400 dark:text-slate-500">Sin notificaciones</p>
        </div>
      ) : (
        <ul className="max-h-72 overflow-y-auto divide-y divide-gray-100 dark:divide-slate-800">
          {notifs.map((n) => (
            <li key={n.id} className={n.is_read ? "opacity-55" : ""}>
              <button
                className="w-full text-left px-3 py-2.5 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
                onClick={() => { if (!n.is_read) onMarkRead(n.id); onClose(); }}
              >
                <div className="flex items-start gap-2">
                  <span className={`mt-1 h-1.5 w-1.5 flex-shrink-0 rounded-full ${n.is_read ? "bg-gray-300 dark:bg-slate-600" : "bg-violet-500"}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-gray-900 dark:text-slate-100 truncate">{n.title}</p>
                    <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5 line-clamp-2">{n.body}</p>
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppInner />
    </AuthProvider>
  );
}
