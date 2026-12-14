"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ComponentType } from "react";
import {
  DollarSign,
  Flame,
  Package,
  ChevronDown,
  ShieldCheck,
  Wallet,
  Wrench,
  Rocket,
  LayoutDashboard,
  Users,
  Kanban,
  CalendarDays,
  Activity,
  Settings,
  MessageSquare,
  BarChart3,
  FileText,
  Workflow,
  FlaskConical,
  Brain,
  BadgeEuro,
  Gauge,
  Magnet,
  Send,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { marca, moduloActivo } from "@/lib/config";
import { navModulos } from "@/lib/modules/cliente";
import { etiquetaVersion } from "@/lib/version";
import { useSesion } from "@/lib/use-sesion";
import { MENU_ADMIN, esVistaAdmin, grupoDeVista, vistaAdminDe } from "@/lib/vista";
import { leerConfigPublica } from "@/lib/config-publica";
import { UserMenu } from "./UserMenu";
import { SelectorCuenta } from "./SelectorCuenta";

interface NavItem {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

interface NavSection {
  title?: string;
  items: NavItem[];
}

/**
 * El menu se arma desde la configuracion: las funciones del nucleo apagadas en
 * `modulos.nucleo` no aparecen, y los modulos activos agregan sus entradas en la
 * seccion que declaran en su manifiesto.
 */
function construirSecciones(esAdmin: boolean): NavSection[] {
  const deModulos = navModulos();
  const seccion = (nombre: "Operaciones" | "Productividad" | "Inteligencia"): NavItem[] =>
    deModulos
      .filter((n) => (n.seccion ?? "Operaciones") === nombre)
      .map((n) => ({ href: n.href, label: n.etiqueta, icon: n.icono }));
  const si = (activo: boolean, item: NavItem): NavItem[] => (activo ? [item] : []);

  return [
    { items: [{ href: "/", label: "Dashboard", icon: LayoutDashboard }] },
    {
      title: "Operaciones",
      items: [
        { href: "/pipeline", label: "Pipeline", icon: Kanban },
        { href: "/contacts", label: "Contactos", icon: Users },
        { href: "/conversations", label: "Conversaciones", icon: MessageSquare },
        { href: "/calendario", label: "Calendario", icon: CalendarDays },
        { href: "/ventas", label: "Ventas", icon: BadgeEuro },
        ...si(moduloActivo("plantillas"), { href: "/plantillas", label: "Plantillas", icon: FileText }),
        ...seccion("Operaciones"),
      ],
    },
    {
      title: "Productividad",
      items: [
        ...si(moduloActivo("actividades"), { href: "/activities", label: "Actividades", icon: Activity }),
        ...seccion("Productividad"),
      ],
    },
    {
      title: "Inteligencia",
      items: [
        { href: "/cerebro", label: "Cerebro", icon: Brain },
        { href: "/campanas", label: "Palabras clave", icon: Magnet },
        ...si(moduloActivo("reportes"), { href: "/reportes", label: "Reportes", icon: BarChart3 }),
        ...si(moduloActivo("automatizaciones"), { href: "/automatizaciones", label: "Automatizaciones", icon: Workflow }),
        ...si(esAdmin && moduloActivo("simulador"), { href: "/simulador", label: "Simulador", icon: FlaskConical }),
        { href: "/plan", label: "Mi plan", icon: Gauge },
        ...seccion("Inteligencia"),
      ],
    },
  ].filter((s) => s.items.length > 0);
}

const footerItems: NavItem[] = [
  { href: "/settings", label: "Configuración", icon: Settings },
];

/** Iconos del menu de administradora (la estructura esta en src/lib/vista.ts). */
const ICONO_ADMIN: Record<string, ComponentType<{ className?: string }>> = {
  inicio: Flame,
  ventas: DollarSign,
  productos: Package,
  clientes: Wallet,
  uso: Gauge,
  herramientas: Wrench,
};

export function Sidebar() {
  const admin = esVistaAdmin(usePathname());
  return (
    <aside
      className={cn(
        "hidden md:flex md:w-64 md:flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border min-h-screen sticky top-0 max-h-screen",
        admin && "vista-admin"
      )}
    >
      <SidebarBrand />
      <SidebarNav className="flex-1" />
      <SidebarFooter />
    </aside>
  );
}

export function SidebarBrand() {
  const m = marca();
  const admin = esVistaAdmin(usePathname());
  return (
    <div className="flex h-16 items-center gap-2.5 px-5 border-b border-sidebar-border">
      <Image
        src={m.logo}
        alt={m.nombre}
        width={32}
        height={32}
        unoptimized
        className="h-8 w-8 rounded-full object-cover shrink-0"
      />
      <span className="text-[15px] font-semibold tracking-tight font-heading truncate">
        {m.nombre}
      </span>
      {admin && (
        <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-foreground">
          <ShieldCheck className="h-3 w-3" /> Admin
        </span>
      )}
    </div>
  );
}

/** % de la guia de inicio; -1 = ya completada (se muestra «Mi setter» para pausarlo o revisarlo). */
function useGuiaInicio(pathname: string): number | null {
  const [pct, setPct] = useState<number | null>(null);
  useEffect(() => {
    if (esVistaAdmin(pathname)) return;
    let vivo = true;
    fetch("/api/onboarding", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((e) => vivo && setPct(e ? (e.completada ? -1 : e.porcentaje) : null))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [pathname]);
  return pct;
}

export function SidebarNav({ className }: { className?: string }) {
  const pathname = usePathname();
  if (esVistaAdmin(pathname)) {
    return (
      <Suspense fallback={<nav className={cn("px-3 py-4", className)} />}>
        <NavAdmin className={className} />
      </Suspense>
    );
  }
  return <NavUsuaria className={className} pathname={pathname} />;
}

function NavAdmin({ className }: { className?: string }) {
  const vista = vistaAdminDe(useSearchParams().get("vista"));
  const [abiertos, setAbiertos] = useState<string[]>(() => {
    const g = grupoDeVista(vista);
    return g ? [g] : [];
  });
  // Al llegar a una seccion por un enlace, su desplegable se abre solo.
  const grupoActual = grupoDeVista(vista);
  if (grupoActual && !abiertos.includes(grupoActual)) setAbiertos([...abiertos, grupoActual]);
  const alternar = (g: string) =>
    setAbiertos((a) => (a.includes(g) ? a.filter((x) => x !== g) : [...a, g]));

  return (
    <nav className={cn("px-3 py-4 space-y-1 overflow-y-auto", className)}>
      <p className="px-2.5 mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-sidebar-foreground/55">
        Panel de administradora
      </p>
      {MENU_ADMIN.map((e) => {
        if (!("hijos" in e)) {
          return (
            <NavLink
              key={e.id}
              item={{ href: `/admin?vista=${e.id}`, label: e.nombre, icon: ICONO_ADMIN[e.id] ?? Flame }}
              activo={vista === e.id}
            />
          );
        }
        const abierto = abiertos.includes(e.grupo);
        const Icono = ICONO_ADMIN[e.grupo] ?? Flame;
        const dentro = e.hijos.some((h) => h.id === vista);
        return (
          <div key={e.grupo}>
            <button
              type="button"
              onClick={() => alternar(e.grupo)}
              aria-expanded={abierto}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer",
                dentro ? "text-sidebar-foreground" : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
              )}
            >
              <Icono className={cn("h-4 w-4 shrink-0", dentro ? "text-primary" : "text-sidebar-foreground/55")} />
              <span className="flex-1 truncate text-left">{e.nombre}</span>
              <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 transition-transform", abierto && "rotate-180")} />
            </button>
            {abierto && (
              <div className="mt-0.5 mb-1 space-y-0.5 pl-6">
                {e.hijos.map((h) => (
                  <Link
                    key={h.id}
                    href={`/admin?vista=${h.id}`}
                    className={cn(
                      "block rounded-md px-2.5 py-1.5 text-[13px] transition-colors",
                      vista === h.id
                        ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                        : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                    )}
                  >
                    {h.nombre}
                  </Link>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

function NavUsuaria({ className, pathname }: { className?: string; pathname: string }) {
  return (
    <div className={cn("flex flex-col overflow-y-auto", className)}>
      <SelectorCuenta />
      <NavUsuariaLista pathname={pathname} />
    </div>
  );
}

function NavUsuariaLista({ className, pathname }: { className?: string; pathname: string }) {
  const sesion = useSesion();
  const esAdmin = sesion?.esAdmin === true;
  const guia = useGuiaInicio(pathname);
  const sections = construirSecciones(esAdmin);
  // Solo la cuenta original (Mariona): lo que envia la tarea desde su Chrome.
  if (sesion?.cuentaOriginal) {
    sections[1]?.items.push({ href: "/instagram-chrome", label: "Instagram (Chrome)", icon: Send });
  }
  if (guia !== null) {
    sections.unshift({ items: [{ href: "/inicio", label: guia === -1 ? "Mi setter" : `Empieza aquí · ${guia}%`, icon: Rocket }] });
  }

  return (
    <nav className={cn("px-3 py-4 space-y-5 overflow-y-auto", className)}>
      {sections.map((section, idx) => (
        <div key={idx} className="space-y-1">
          {section.title && (
            <p className="px-2.5 mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-sidebar-foreground/55">
              {section.title}
            </p>
          )}
          {section.items.map((item) => (
            <NavLink key={item.href} item={item} pathname={pathname} />
          ))}
        </div>
      ))}
    </nav>
  );
}

function NavLink({ item, pathname, activo }: { item: NavItem; pathname?: string; activo?: boolean }) {
  const isActive =
    activo ??
    (pathname === item.href || (item.href !== "/" && Boolean(pathname?.startsWith(item.href))));

  return (
    <Link
      href={item.href}
      className={cn(
        "group relative flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer",
        isActive
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
      )}
    >
      {isActive && (
        <span
          aria-hidden
          className="absolute left-0 top-1.5 bottom-1.5 w-0.75 rounded-r-full bg-primary"
        />
      )}
      <item.icon
        className={cn(
          "h-4 w-4 shrink-0",
          isActive ? "text-primary" : "text-sidebar-foreground/55",
        )}
      />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

export function SidebarFooter() {
  const pathname = usePathname();
  const admin = esVistaAdmin(pathname);
  return (
    <div className="border-t border-sidebar-border px-3 py-3 space-y-1">
      {!admin &&
        footerItems.map((item) => (
          <NavLink key={item.href} item={item} pathname={pathname} />
        ))}
      <div className="pt-2">
        <UserMenu />
      </div>
      {leerConfigPublica().modoLocal && (
        <p
          className="mx-2.5 mt-2 rounded-md bg-amber-500/15 px-2 py-1.5 text-[10px] leading-tight text-amber-200"
          title="Esto corre en tu máquina con una base embebida y sin sesión: no es una instancia para un cliente"
        >
          <span className="font-semibold">Modo local</span> · sin login, datos de prueba
        </p>
      )}
      <p className="px-2.5 pt-1 text-[10px] text-sidebar-foreground/40" title="Versión desplegada">
        {etiquetaVersion()}
      </p>
    </div>
  );
}
