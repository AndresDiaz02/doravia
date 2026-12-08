import {AIAssistantDock} from './AIAssistantDock';
import {SubscriptionStatus} from "./SubscriptionStatus";
import { type ElementType, useState, type FormEvent, useRef, useEffect, useCallback } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  ChevronRight,
  CreditCard,
  ExternalLink,
  FileText,
  FileX,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  Monitor,
  Moon,
  Package,
  PackagePlus,
  Receipt,
  Send,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sun,
  TrendingUp,
  Truck,
  UserCog,
  Users,
  Warehouse,
  Calendar,
  CalendarCheck,
  X,
  Zap,
  Landmark,
  Wallet,
} from "lucide-react";
import { cn } from "../lib/cn";
import { useAuth } from "../lib/auth";
import { useDarkMode } from "../lib/useDarkMode";
import { apiFetch, ApiError } from "../lib/api";
import { Dialog } from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Button } from "./ui/button";
import { GlobalSearch, SearchTrigger } from "./GlobalSearch";

const NAV_BASE: Array<{ to: string; label: string; icon: ElementType; feature?: string }> = [
  { to: "/dashboard",    label: "Dashboard",    icon: LayoutDashboard },
  { to: "/clientes",     label: "Clientes",     icon: Users },
  {to:"/ai",label:"Doravia AI",icon:FileText},
  { to:"/fiscal",label:"Seguimiento fiscal",icon:FileText },
  { to: "/facturas",      label: "Facturas",      icon: FileText },
  { to: "/notas-credito", label: "Notas crédito", icon: FileX },
  { to: "/notas-debito",  label: "Notas débito",  icon: Receipt },
  { to: "/productos",    label: "Productos",    icon: Package },
];

const NAV_CONTABILIDAD = [
  { to: "/contabilidad", label: "Contabilidad", icon: BookOpen },
  { to: "/contabilidad/balance-prueba", label: "Balance de Prueba", icon: TrendingUp },
  { to: "/contabilidad/auxiliares",     label: "Auxiliares",        icon: BookOpen },
  { to: "/contabilidad/iva",            label: "Reporte de IVA",    icon: Receipt },
  { to: "/contabilidad/plan-cuentas",   label: "Plan de cuentas",   icon: BookOpen },
  { to: "/conciliacion-bancaria",       label: "Conciliación bancaria", icon: Landmark, feature: "conciliacion_bancaria" as const },
];

const NAV_VENTAS = [
  { to: "/cotizaciones", label: "Cotizaciones", icon: ShoppingCart },
  { to: "/remisiones",   label: "Remisiones",   icon: FileText },
];

const NAV_GASTOS = [
  { to: "/gastos", label: "Gastos", icon: Receipt },
  { to: "/proveedores", label: "Proveedores", icon: Truck },
  { to: "/activos-fijos", label: "Activos fijos", icon: Package },
];

const NAV_INVENTARIO = [
  { to: "/bodegas",                      label: "Bodegas",         icon: Warehouse },
  { to: "/inventario",                   label: "Inventario",      icon: Package },
  { to: "/inventario/kardex",            label: "Kardex",          icon: TrendingUp },
  { to: "/inventario/asesor-pedidos",    label: "Asesor de pedidos", icon: ShoppingCart },
];

const NAV_COBRO = [
  { to: "/alertas/cobro", label: "Alertas de cobro", icon: AlertCircle },
];

const NAV_BROTE = [
  { to: "/recurrentes", label: "Recurrentes", icon: CalendarClock },
];

// Nómina es una línea de producto independiente del plan ERP/POS (gateada por el pool de
// nómina del tenant, no por plan.features) — se muestra siempre a admin/contador, la propia
// página resuelve el estado "sin nómina activa" si el tenant no tiene un plan de nómina.
const NAV_NOMINA = [
  { to: "/nomina/empleados", label: "Empleados", icon: Users },
  { to: "/nomina/periodos", label: "Períodos", icon: CalendarClock },
  { to: "/nomina/mi-plan", label: "Plan de nómina", icon: Wallet },
];

const NAV_COSECHA = [
  { to: "/centros-costos", label: "Centros de costos", icon: Building2, feature: "centros_costos" },
  { to: "/ensamble",       label: "Ensamble",          icon: PackagePlus, feature: "ensamble" },
  { to: "/cartera",        label: "Cartera",            icon: TrendingUp,  feature: "cartera_avanzada" },
];

const CONFIG_BASE = [
  { to: "/configuracion/empresa",  label: "Mi empresa",          icon: Building2 },
  { to: "/configuracion/modulos",  label: "Módulos adicionales",  icon: CreditCard },
  { to: "/retenciones",            label: "Retenciones",         icon: Receipt },
  { to: "/periodos-contables",     label: "Períodos contables",   icon: Calendar },
];
// Ítem DIAN solo visible si la empresa tiene facturación electrónica habilitada
const CONFIG_DIAN = { to: "/configuracion/dian", label: "Resolución DIAN", icon: Settings };

interface Notificacion {
  id: string;
  tipo: string;
  titulo: string;
  descripcion: string;
  urgencia: "alta" | "media" | "baja";
  link: string;
  count?: number;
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

export function AppLayout() {
  const { user, tenant, plan, empresas, logout, isContador, isVendedor, isFundador } = useAuth();
  const { isDark, toggleDark } = useDarkMode(user?.dark_mode);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showEmpresaMenu, setShowEmpresaMenu] = useState(false);
  const [cambiando, setCambiando] = useState(false);
  const empresaMenuRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  // ── Notificaciones inteligentes (computadas en tiempo real) ──────────────────
  const [notificaciones, setNotificaciones] = useState<Notificacion[]>([]);
  // ── Notificaciones in-app persistentes (campana FASE 6) ─────────────────────
  const [inAppNotifs, setInAppNotifs] = useState<InAppNotif[]>([]);
  const [showNotif, setShowNotif] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const desktopNotifRef = useRef<HTMLDivElement>(null);

  const cargarNotificaciones = useCallback(() => {
    void apiFetch<Notificacion[]>("/api/notificaciones").then(setNotificaciones).catch(() => {});
    void apiFetch<InAppNotif[]>("/api/notificaciones/in-app").then(setInAppNotifs).catch(() => {});
  }, []);

  useEffect(() => {
    cargarNotificaciones();
    // Polling cada 5 minutos
    const t = setInterval(cargarNotificaciones, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [cargarNotificaciones]);

  // Cerrar dropdown al hacer clic afuera
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      const target = e.target as Node;
      const clickDentroDeNotificaciones =
        notifRef.current?.contains(target) || desktopNotifRef.current?.contains(target);
      if (!clickDentroDeNotificaciones) {
        setShowNotif(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const handleMarkRead = useCallback(async (id: string) => {
    try {
      await apiFetch(`/api/notificaciones/${id}/read`, { method: "PATCH" });
      setInAppNotifs((prev) => prev.map((n) => n.id === id ? { ...n, is_read: true } : n));
    } catch {
      // silencioso
    }
  }, []);

  const notifUrgentes = notificaciones.filter((n) => n.urgencia === "alta").length;
  const inAppUnread = inAppNotifs.filter((n) => !n.is_read).length;
  const totalBadge = notifUrgentes + inAppUnread;

  // Cierra el sidebar en mobile al cambiar de ruta
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (empresaMenuRef.current && !empresaMenuRef.current.contains(e.target as Node)) {
        setShowEmpresaMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const [showPassword, setShowPassword] = useState(false);
  const [passForm, setPassForm] = useState({ current: "", next: "", confirm: "" });
  const [passError, setPassError] = useState<string | null>(null);
  const [passOk, setPassOk] = useState(false);
  const [passSaving, setPassSaving] = useState(false);

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    if (passForm.next !== passForm.confirm) {
      setPassError("Las contraseñas nuevas no coinciden.");
      return;
    }
    setPassSaving(true);
    setPassError(null);
    try {
      await apiFetch("/api/auth/password", {
        method: "PATCH",
        body: JSON.stringify({ current_password: passForm.current, new_password: passForm.next }),
      });
      setPassOk(true);
      setTimeout(() => { setShowPassword(false); setPassOk(false); setPassForm({ current: "", next: "", confirm: "" }); }, 1500);
    } catch (err) {
      setPassError(err instanceof ApiError ? err.message : "Error inesperado.");
    } finally {
      setPassSaving(false);
    }
  }

  const active = (to: string) =>
    to === "/dashboard"
      ? location.pathname === "/dashboard"
      : location.pathname.startsWith(to);

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="dv-app-shell flex h-screen overflow-hidden">

      {/* Overlay móvil (toca para cerrar sidebar) */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-shrink-0 flex-col border-r transition-transform duration-200",
          "bg-doravia-surface border-doravia-border",
          "dark:bg-gray-900 dark:border-gray-800",
          "md:relative md:z-auto md:translate-x-0 md:w-56",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        {/* Cabecera empresa */}
        <div
          className="relative border-b border-doravia-border dark:border-gray-800 px-4 py-4"
          ref={empresaMenuRef}
        >
          <div className="flex items-center gap-2.5">
            {/* Cerrar sidebar en mobile */}
            <button
              className="md:hidden flex-shrink-0 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 mr-1"
              onClick={() => setSidebarOpen(false)}
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-gradient-cold text-white">
              <Building2 className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{tenant?.nombre}</p>
              <div className="flex items-center gap-1">
                <Link to="/mi-plan" className="text-xs text-action hover:text-action-hover flex items-center gap-0.5 w-fit">
                  {plan?.nombre}
                  <ChevronRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
            {empresas.length > 1 && (
              <button
                onClick={() => setShowEmpresaMenu((v) => !v)}
                className="flex-shrink-0 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600"
                title="Cambiar empresa"
              >
                <ChevronRight className={`h-4 w-4 transition-transform ${showEmpresaMenu ? "rotate-90" : ""}`} />
              </button>
            )}
          </div>

          {showEmpresaMenu && empresas.length > 1 && (
            <div className="absolute left-2 right-2 top-full z-50 mt-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-lg overflow-hidden">
              <p className="px-3 py-2 text-xs font-medium text-gray-400 border-b border-gray-100 dark:border-gray-700">Cambiar empresa</p>
              {empresas.map((emp) => (
                <button
                  key={emp.tenant_id}
                  disabled={emp.es_activa || cambiando}
                  onClick={async () => {
                    if (emp.es_activa) return;
                    setCambiando(true);
                    setShowEmpresaMenu(false);
                    try {
                      const data = await apiFetch<{ accessToken: string; refreshToken: string }>(
                        "/api/auth/cambiar-empresa",
                        { method: "POST", body: JSON.stringify({ tenantId: emp.tenant_id }) },
                      );
                      localStorage.setItem("access_token", data.accessToken);
                      localStorage.setItem("refresh_token", data.refreshToken);
                      // El guardia de /dashboard resuelve si el usuario es un
                      // contador registrado; no inferirlo solo por NIT o rol.
                      window.location.href = "/dashboard";
                    } catch {
                      setCambiando(false);
                    }
                  }}
                  className={cn(
                    "w-full px-3 py-2.5 text-left text-sm transition-colors",
                    emp.es_activa
                      ? "bg-action/5 text-action font-medium cursor-default"
                      : "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer",
                  )}
                >
                  <p className="font-medium truncate">{emp.tenant_nombre}</p>
                  <p className="text-xs text-gray-400">{emp.role === "contador" ? "Contador" : emp.role === "admin" ? "Admin" : emp.role}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Navegación */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
          <div className="mb-1.5">
            <SearchTrigger />
          </div>
          <NavSection label="Operacion" />
          {NAV_BASE.map(({ to, label, icon: Icon, feature }) => {
            if (feature) {
              const hasFeature = (plan?.features as Record<string, boolean> | undefined)?.[feature] === true;
              if (!hasFeature && isContador) return null;
              return <NavItem key={to} to={to} label={label} icon={Icon} isActive={active(to)} locked={!hasFeature} />;
            }
            return <NavItem key={to} to={to} label={label} icon={Icon} isActive={active(to)} />;
          })}

          {!isVendedor && (
            <>
              <NavSection label="Contabilidad" />
              {NAV_CONTABILIDAD.map(({ to, label, icon: Icon, feature }) => {
                if (feature) {
                  const hasFeature = (plan?.features as Record<string, boolean> | undefined)?.[feature] === true;
                  if (!hasFeature && isContador) return null;
                  return <NavItem key={to} to={to} label={label} icon={Icon} isActive={active(to)} locked={!hasFeature} />;
                }
                return <NavItem key={to} to={to} label={label} icon={Icon} isActive={active(to)} />;
              })}
            </>
          )}

          {!isVendedor && <NavSection label="Ventas y compras" />}
          {NAV_VENTAS.map(({ to, label, icon: Icon }) => {
            const hasFeature = (plan?.features as Record<string, boolean> | undefined)?.cotizaciones === true;
            if (!hasFeature && isContador) return null;
            return <NavItem key={to} to={to} label={label} icon={Icon} isActive={active(to)} locked={!hasFeature} />;
          })}
          {NAV_GASTOS.map(({ to, label, icon: Icon }) => {
            const hasFeature = (plan?.features as Record<string, boolean> | undefined)?.gastos === true;
            if (isVendedor) return null;
            if (!hasFeature && isContador) return null;
            return <NavItem key={to} to={to} label={label} icon={Icon} isActive={active(to)} locked={!hasFeature} />;
          })}

          <NavSection label="Inventario y recaudo" />
          {NAV_INVENTARIO.map(({ to, label, icon: Icon }) => {
            const hasFeature = (plan?.features as Record<string, boolean> | undefined)?.inventario === true;
            if (!hasFeature && isContador) return null;
            return (
              <NavItem key={to} to={to} label={label} icon={Icon} isActive={active(to)} locked={!hasFeature} />
            );
          })}

          {NAV_COBRO.map(({ to, label, icon: Icon }) => {
            const hasFeature = (plan?.features as Record<string, boolean> | undefined)?.facturacion_ilimitada === true;
            if (!hasFeature && isContador) return null;
            return (
              <NavItem key={to} to={to} label={label} icon={Icon} isActive={active(to)} locked={!hasFeature} />
            );
          })}

          {!isVendedor && NAV_BROTE.map(({ to, label, icon: Icon }) => {
            const hasFeature = (plan?.features as Record<string, boolean> | undefined)?.facturacion_recurrente === true;
            if (!hasFeature && isContador) return null;
            return (
              <NavItem key={to} to={to} label={label} icon={Icon} isActive={active(to)} locked={!hasFeature} />
            );
          })}

          {NAV_COSECHA.map(({ to, label, icon: Icon, feature }) => {
            if (isVendedor) return null;
            const hasFeature = (plan?.features as Record<string, boolean> | undefined)?.[feature] === true;
            if (!hasFeature && isContador) return null;
            return (
              <NavItem key={to} to={to} label={label} icon={Icon} isActive={active(to)} locked={!hasFeature} />
            );
          })}

          {!isVendedor && (
            <>
              <NavSection label="Nómina electrónica" />
              {NAV_NOMINA.map(({ to, label, icon: Icon }) => (
                <NavItem key={to} to={to} label={label} icon={Icon} isActive={active(to)} />
              ))}
            </>
          )}

          <div className="my-2 border-t border-gray-100 dark:border-gray-800" />

          {((plan?.features as Record<string, boolean> | undefined)?.pos === true || tenant?.addons?.pos === true) && (
            <>
              <NavSection label="Punto de venta" />
              {!isContador && <NavItem to="/pos/cajas" label="Cajas POS" icon={Monitor} isActive={active("/pos/cajas")} />}
              {!isContador && <NavItem to="/pos/cajeros" label="Cajeros" icon={Users} isActive={active("/pos/cajeros")} />}
              {tenant?.facturacion_electronica && (
                <NavItem to="/pos/cierre-dian" label="Cierre DIAN" icon={Send} isActive={active("/pos/cierre-dian")} />
              )}
            </>
          )}

          {(() => {
            const hasPos = (plan?.features as Record<string, boolean> | undefined)?.pos === true || tenant?.addons?.pos === true;
            const posUrl = import.meta.env.VITE_POS_URL ?? "https://pos.doraviasoft.com";
            const accessToken = localStorage.getItem("access_token") ?? "";
            const refreshToken = localStorage.getItem("refresh_token") ?? "";
            return hasPos ? (
              <a
                href={`${posUrl}#token=${encodeURIComponent(accessToken)}&refresh=${encodeURIComponent(refreshToken)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-accent-blue hover:bg-accent-blue/10 hover:text-accent-blue transition-colors"
              >
                <Monitor className="h-4 w-4 flex-shrink-0" />
                <span className="flex-1">Punto de venta</span>
                <ExternalLink className="h-3 w-3 flex-shrink-0 opacity-60" />
              </a>
            ) : (isContador || isVendedor) ? null : (
              <span
                className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-gray-300 cursor-not-allowed"
                title="Requiere plan con módulo POS"
              >
                <Monitor className="h-4 w-4 flex-shrink-0" />
                <span className="flex-1">Punto de venta</span>
                <Lock className="h-3 w-3 flex-shrink-0" />
              </span>
            );
          })()}

          {/* Agenda de servicios — solo si tiene feature agenda_servicios */}
          {(plan?.features as Record<string, boolean> | undefined)?.agenda_servicios === true && (
            <NavItem
              to="/agenda-servicios"
              label="Agenda de servicios"
              icon={CalendarCheck}
              isActive={active("/agenda-servicios")}
            />
          )}

          {!isContador && !isVendedor && <NavSection label="Configuracion" />}

          {!isContador && !isVendedor && CONFIG_BASE.map(({ to, label, icon: Icon }) => (
            <NavItem key={to} to={to} label={label} icon={Icon} isActive={active(to)} />
          ))}
          {/* Resolución DIAN solo si la empresa tiene facturación electrónica */}
          {!isContador && !isVendedor && tenant?.facturacion_electronica && (
            <NavItem to={CONFIG_DIAN.to} label={CONFIG_DIAN.label} icon={CONFIG_DIAN.icon} isActive={active(CONFIG_DIAN.to)} />
          )}

          {user?.role === "admin" && (
            <NavItem to="/usuarios" label="Usuarios" icon={UserCog} isActive={active("/usuarios")} />
          )}
          {user?.role === "admin" && (
            <NavItem to="/auditoria" label="Auditoría" icon={ShieldCheck} isActive={active("/auditoria")} />
          )}

          {isFundador && (
            <>
              <div className="my-2 border-t border-gray-100 dark:border-gray-800" />
              <Link
                to="/fundador"
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  active("/fundador")
                    ? "bg-slate-800 text-amber-400"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-800 hover:text-amber-400",
                )}
              >
                <Zap className="h-4 w-4 flex-shrink-0" />
                Panel Fundadores
              </Link>
            </>
          )}
        </nav>

        {/* Footer usuario */}
        <div className="border-t border-doravia-border dark:border-gray-800 p-3">
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">{user?.nombre}</p>
              <p className="truncate text-xs text-gray-400">{user?.email}</p>
            </div>
            {/* Campana de notificaciones (desktop) */}
            <div className="relative hidden md:block" ref={desktopNotifRef}>
              <button
                onClick={() => setShowNotif((v) => !v)}
                className="relative flex-shrink-0 rounded p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                title="Notificaciones"
              >
                <Bell className="h-4 w-4" />
                {totalBadge > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                    {totalBadge > 9 ? "9+" : totalBadge}
                  </span>
                )}
              </button>
              {showNotif && (
                <NotifDropdown notificaciones={notificaciones} inAppNotifs={inAppNotifs} onMarkRead={handleMarkRead} onClose={() => setShowNotif(false)} />
              )}
            </div>
            <button
              onClick={toggleDark}
              aria-label={isDark ? "Activar modo claro" : "Activar modo oscuro"}
              className="flex-shrink-0 rounded p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
              title={isDark ? "Modo claro" : "Modo oscuro"}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={() => { setPassError(null); setPassOk(false); setShowPassword(true); }}
              className="flex-shrink-0 rounded p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300"
              title="Cambiar contraseña"
            >
              <KeyRound className="h-4 w-4" />
            </button>
            <button
              onClick={() => void handleLogout()}
              className="flex-shrink-0 rounded p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300"
              title="Cerrar sesión"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Área principal */}
      <div className="flex flex-1 flex-col overflow-hidden min-w-0">
        {/* Top bar móvil */}
        <div className="flex md:hidden items-center gap-3 border-b border-doravia-border dark:border-gray-800 bg-doravia-surface dark:bg-gray-900 px-4 py-3 flex-shrink-0">
          <button
            onClick={() => setSidebarOpen(true)}
            className="rounded p-1.5 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <Menu className="h-5 w-5" />
          </button>
          <p className="font-semibold text-sm text-gray-900 dark:text-gray-100 truncate flex-1">{tenant?.nombre}</p>
          {/* Campana de notificaciones (móvil) */}
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => setShowNotif((v) => !v)}
              className="relative rounded p-1.5 text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
              title="Notificaciones"
            >
              <Bell className="h-4 w-4" />
              {totalBadge > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                  {totalBadge > 9 ? "9+" : totalBadge}
                </span>
              )}
            </button>
            {showNotif && (
              <NotifDropdown notificaciones={notificaciones} inAppNotifs={inAppNotifs} onMarkRead={handleMarkRead} onClose={() => setShowNotif(false)} />
            )}
          </div>
          <button
            onClick={toggleDark}
              aria-label={isDark ? "Activar modo claro" : "Activar modo oscuro"}
            className="rounded p-1.5 text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <main className="flex flex-1 flex-col overflow-auto">
          <SubscriptionStatus tenantId={tenant?.id}><Outlet /></SubscriptionStatus>
        </main>
      </div>

      {/* Chat de soporte flotante */}
      <SoporteChat currentPath={location.pathname} />
      {location.pathname!=='/ai'&&<AIAssistantDock fetcher={apiFetch} product={plan?.product==='origen'?'facturacion':plan?.product??'erp'} scope={[tenant?.id,user?.id,user?.role,user?.permisos_contables,plan?.slug].join(':')} path={location.pathname}/>}

      {/* Búsqueda global */}
      <GlobalSearch />

      {/* Dialog cambio de contraseña */}
      <Dialog open={showPassword} onClose={() => setShowPassword(false)} title="Cambiar contraseña">
        {passOk ? (
          <p className="py-2 text-center text-sm font-medium text-action">
            Contraseña actualizada correctamente.
          </p>
        ) : (
          <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="curr_pass">Contraseña actual</Label>
              <Input
                id="curr_pass"
                type="password"
                required
                value={passForm.current}
                onChange={(e) => setPassForm((f) => ({ ...f, current: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new_pass">Nueva contraseña</Label>
              <Input
                id="new_pass"
                type="password"
                required
                minLength={8}
                value={passForm.next}
                onChange={(e) => setPassForm((f) => ({ ...f, next: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm_pass">Confirmar nueva contraseña</Label>
              <Input
                id="confirm_pass"
                type="password"
                required
                value={passForm.confirm}
                onChange={(e) => setPassForm((f) => ({ ...f, confirm: e.target.value }))}
              />
            </div>
            {passError && (
              <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{passError}</p>
            )}
            <div className="flex justify-end gap-3 pt-1">
              <Button type="button" variant="secondary" onClick={() => setShowPassword(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={passSaving}>
                {passSaving ? "Guardando..." : "Cambiar contraseña"}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Dropdown de notificaciones (smart alerts + in-app persistentes)
// ─────────────────────────────────────────────────────────────

const URGENCIA_COLOR: Record<string, string> = {
  alta:  "text-red-600 bg-red-50 border-red-200",
  media: "text-amber-700 bg-amber-50 border-amber-200",
  baja:  "text-gray-600 bg-gray-50 border-gray-200",
};

const URGENCIA_PUNTO: Record<string, string> = {
  alta:  "bg-red-500",
  media: "bg-amber-400",
  baja:  "bg-gray-400",
};

function NotifDropdown({
  notificaciones,
  inAppNotifs,
  onMarkRead,
  onClose,
}: {
  notificaciones: Notificacion[];
  inAppNotifs: InAppNotif[];
  onMarkRead: (id: string) => void;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const total = notificaciones.length + inAppNotifs.length;
  return (
    <div className="fixed inset-x-4 top-16 z-[70] max-h-[calc(100vh-5rem)] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800 md:inset-auto md:bottom-4 md:left-60 md:right-auto md:top-auto md:w-96 md:max-w-[calc(100vw-16rem)]">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-700">
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
          Notificaciones
          {total > 0 && (
            <span className="ml-2 inline-flex items-center justify-center rounded-full bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-700">
              {total}
            </span>
          )}
        </p>
      </div>
      {total === 0 ? (
        <div className="px-4 py-6 text-center">
          <Bell className="h-8 w-8 text-gray-300 mx-auto mb-2" />
          <p className="text-sm text-gray-400">Sin alertas activas</p>
        </div>
      ) : (
        <ul className="max-h-[calc(100vh-10rem)] divide-y divide-gray-100 overflow-y-auto dark:divide-gray-700 md:max-h-96">
          {/* Smart alerts (tiempo real) */}
          {notificaciones.map((n) => (
            <li key={`smart-${n.id}`}>
              <button
                className="w-full text-left px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                onClick={() => { onClose(); void navigate(n.link); }}
              >
                <div className="flex items-start gap-2.5">
                  <span className={`mt-1.5 h-2 w-2 flex-shrink-0 rounded-full ${URGENCIA_PUNTO[n.urgencia] ?? "bg-gray-400"}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{n.titulo}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{n.descripcion}</p>
                  </div>
                  {n.count && n.count > 0 && (
                    <span className={`flex-shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold ${URGENCIA_COLOR[n.urgencia] ?? ""}`}>
                      {n.count}
                    </span>
                  )}
                </div>
              </button>
            </li>
          ))}
          {/* Notificaciones in-app persistentes */}
          {inAppNotifs.map((n) => (
            <li key={`inapp-${n.id}`} className={n.is_read ? "opacity-60" : ""}>
              <button
                className="w-full text-left px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                onClick={() => {
                  if (!n.is_read) onMarkRead(n.id);
                  onClose();
                  if (n.link) void navigate(n.link);
                }}
              >
                <div className="flex items-start gap-2.5">
                  <span className={`mt-1.5 h-2 w-2 flex-shrink-0 rounded-full ${n.is_read ? "bg-gray-300" : "bg-blue-500"}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{n.title}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{n.body}</p>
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

// ─────────────────────────────────────────────────────────────
// Banner de prueba gratuita
// ─────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────
// Chat de soporte IA flotante
// ─────────────────────────────────────────────────────────────
interface ChatMsg { role: "user" | "assistant"; content: string }

const AYUDA_POR_MODULO: Array<{ coincide: (path: string) => boolean; etiqueta: string; preguntas: string[] }> = [
  {
    coincide: (path) => path.startsWith("/facturas") || path.startsWith("/notas-"),
    etiqueta: "Facturación electrónica",
    preguntas: ["¿Cómo creo una factura?", "¿Cómo hago una nota crédito?", "¿Cómo reviso el estado DIAN?"],
  },
  {
    coincide: (path) => path.startsWith("/contabilidad") || path.startsWith("/conciliacion"),
    etiqueta: "Contabilidad",
    preguntas: ["¿Cómo genero el balance de prueba?", "¿Cómo concilio un extracto bancario?", "¿Dónde reviso el IVA?"],
  },
  {
    coincide: (path) => path.startsWith("/inventario") || path.startsWith("/bodegas") || path.startsWith("/productos"),
    etiqueta: "Inventario",
    preguntas: ["¿Cómo ajusto inventario?", "¿Cómo creo una bodega?", "¿Cómo consulto el kardex?"],
  },
  {
    coincide: (path) => path.startsWith("/nomina"),
    etiqueta: "Nómina",
    preguntas: ["¿Cómo creo un empleado?", "¿Cómo liquido un período?", "¿Cómo verifico mi plan de nómina?"],
  },
  {
    coincide: (path) => path.startsWith("/pos"),
    etiqueta: "Punto de venta",
    preguntas: ["¿Cómo abro un turno?", "¿Cómo cierro una caja?", "¿Cómo creo un cajero?"],
  },
];

const AYUDA_GENERAL = {
  etiqueta: "Doravia",
  preguntas: ["¿Cómo creo mi primera factura?", "¿Cómo invito a mi contador?", "¿Dónde configuro mi empresa?"],
};

function SoporteChat({ currentPath }: { currentPath: string }) {
  const [open, setOpen] = useState(false);
  const [mensajes, setMensajes] = useState<ChatMsg[]>([
    { role: "assistant", content: "¡Hola! Soy el asistente de Doravia. ¿En qué te puedo ayudar hoy?" },
  ]);
  const [input, setInput] = useState("");
  const [enviando, setEnviando] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const ayudaActual = AYUDA_POR_MODULO.find((modulo) => modulo.coincide(currentPath)) ?? AYUDA_GENERAL;

  useEffect(() => {
    if (open) {
      setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
        inputRef.current?.focus();
      }, 50);
    }
  }, [open, mensajes]);

  const enviar = useCallback(async (textoPredefinido?: string) => {
    const texto = (textoPredefinido ?? input).trim();
    if (!texto || enviando) return;

    const nuevosMensajes: ChatMsg[] = [...mensajes, { role: "user", content: texto }];
    setMensajes(nuevosMensajes);
    setInput("");
    setEnviando(true);

    try {
      const res = await apiFetch<{ respuesta: string }>("/api/soporte/chat", {
        method: "POST",
        body: JSON.stringify({ mensajes: nuevosMensajes, contexto: ayudaActual.etiqueta }),
      });
      setMensajes((prev) => [...prev, { role: "assistant", content: res.respuesta }]);
    } catch {
      setMensajes((prev) => [
        ...prev,
        { role: "assistant", content: "Hubo un error. Escríbenos a soporte@doraviasoft.com o al WhatsApp +57 312 558 7055." },
      ]);
    } finally {
      setEnviando(false);
    }
  }, [input, mensajes, enviando]);

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void enviar(); }
  };

  return (
    <>
      {/* Botón flotante */}
      <button
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-5 right-5 z-40 flex h-13 w-13 items-center justify-center rounded-full bg-action text-white shadow-lg hover:bg-action-hover transition-all"
        title="Soporte IA"
        style={{ width: 52, height: 52 }}
      >
        {open ? <X className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
      </button>

      {/* Panel de chat */}
      {open && (
        <div className="fixed inset-x-3 bottom-20 z-40 flex w-auto flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:inset-x-auto sm:right-5 sm:w-96"
          style={{ maxHeight: "70vh" }}
        >
          {/* Header */}
          <div className="bg-action px-4 py-3 flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-white/20 flex items-center justify-center">
              <MessageCircle className="h-4 w-4 text-white" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Soporte Doravia</p>
              <p className="text-xs text-white/70">Con IA · 24/7</p>
            </div>
          </div>

          {/* Mensajes */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-gray-50 p-3 dark:bg-slate-950/70">
            {mensajes.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                  m.role === "user"
                    ? "bg-action text-white rounded-br-sm"
                    : "border border-gray-200 bg-white text-gray-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 rounded-bl-sm"
                }`}>
                  {m.content}
                </div>
              </div>
            ))}
            {enviando && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm border border-gray-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
                  <span className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <span key={i} className="h-1.5 w-1.5 rounded-full bg-gray-400 animate-bounce"
                        style={{ animationDelay: `${i * 150}ms` }} />
                    ))}
                  </span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {mensajes.length === 1 && !enviando && (
            <div className="border-t border-gray-100 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
              <p className="mb-2 text-xs font-medium text-gray-500 dark:text-slate-400">Ayuda con {ayudaActual.etiqueta}</p>
              <div className="flex flex-wrap gap-1.5">
                {ayudaActual.preguntas.map((pregunta) => (
                  <button
                    key={pregunta}
                    type="button"
                    onClick={() => void enviar(pregunta)}
                    className="rounded-full border border-action/25 px-2.5 py-1 text-left text-xs font-medium text-action transition-colors hover:bg-action/10"
                  >
                    {pregunta}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input */}
          <div className="flex gap-2 border-t border-gray-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKey}
              placeholder="Escribe tu pregunta..."
              className="flex-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-action/40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              disabled={enviando}
            />
            <button
              onClick={() => void enviar()}
              disabled={!input.trim() || enviando}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-action text-white disabled:opacity-40 hover:bg-action-hover transition-colors"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function NavSection({ label }: { label: string }) {
  return (
    <div className="mt-4 mb-1 flex items-center gap-2 px-3">
      <p className="shrink-0 text-[10px] font-bold uppercase tracking-[0.14em] text-gray-400 dark:text-gray-500">{label}</p>
      <span className="h-px flex-1 bg-gray-100 dark:bg-gray-800" />
    </div>
  );
}

function NavItem({
  to,
  label,
  icon: Icon,
  isActive,
  locked = false,
}: {
  to: string;
  label: string;
  icon: ElementType;
  isActive: boolean;
  locked?: boolean;
}) {
  if (locked) {
    return (
      <span
        className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-gray-300 dark:text-gray-600 cursor-not-allowed"
        title="Requiere plan Raíz o superior"
      >
        <Icon className="h-4 w-4 flex-shrink-0" />
        <span className="flex-1">{label}</span>
        <Lock className="h-3 w-3 flex-shrink-0" />
      </span>
    );
  }

  return (
    <Link
      to={to}
      className={cn(
        "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-all duration-150",
        isActive
          ? "bg-action/10 font-semibold text-action shadow-[inset_2px_0_0_var(--dv-focus)]"
          : "text-gray-600 dark:text-gray-400 hover:bg-action/5 hover:text-gray-900 dark:hover:bg-white/[0.06] dark:hover:text-gray-100",
      )}
    >
      <Icon className="h-4 w-4 flex-shrink-0 transition-transform duration-150 group-hover:scale-105" />
      {label}
    </Link>
  );
}
