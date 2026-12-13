"use client";

import { useEffect, useState, useTransition } from "react";
import { ArrowRightLeft, Check, ChevronsUpDown, CreditCard, LogOut, Settings, ShieldCheck, User as UserIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { esVistaAdmin } from "@/lib/vista";
import { signOut } from "@/app/login/actions";
import { leerConfigPublica } from "@/lib/config-publica";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

interface SessionUser {
  email: string | null;
  fullName: string | null;
}

interface Cuenta {
  tenantId: string;
  nombre: string;
  role: string;
}

function initials(name: string | null, email: string | null) {
  const source = name?.trim() || email?.split("@")[0] || "?";
  return source
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "?";
}

export function UserMenu() {
  const vistaAdmin = esVistaAdmin(usePathname());
  const [user, setUser] = useState<SessionUser | null>(null);
  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [activa, setActiva] = useState<string | null>(null);
  const [esSuperadmin, setEsSuperadmin] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [, startTransition] = useTransition();

  // Se lee del CRM, no del cliente de Supabase del navegador: el nombre y el rol que
  // importan estan en team_members, y asi el menu no depende de que el navegador pueda
  // hablar con el servidor de autenticacion. Pase lo que pase deja de cargar: antes,
  // si esa llamada fallaba, el pie del menu lateral se quedaba en gris para siempre.
  useEffect(() => {
    let vivo = true;
    fetch("/api/team/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((datos) => {
        if (!vivo) return;
        const miembro = datos?.member;
        if (miembro) {
          setUser({ email: miembro.email ?? null, fullName: miembro.name ?? null });
          setActiva(miembro.tenantId ?? null);
        }
        setCuentas(Array.isArray(datos?.cuentas) ? datos.cuentas : []);
        setEsSuperadmin(Boolean(datos?.esSuperadmin));
      })
      .catch(() => {})
      .finally(() => {
        if (vivo) setCargando(false);
      });
    return () => {
      vivo = false;
    };
  }, []);

  if (!user && !cargando) {
    return (
      <div className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-xs text-sidebar-foreground/50">
        Sesion no disponible
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex items-center gap-2.5 rounded-lg px-2 py-2">
        <div className="h-8 w-8 rounded-full bg-sidebar-foreground/10 animate-pulse" />
        <div className="flex-1 space-y-1.5">
          <div className="h-2.5 w-20 rounded bg-sidebar-foreground/10 animate-pulse" />
          <div className="h-2 w-28 rounded bg-sidebar-foreground/5 animate-pulse" />
        </div>
      </div>
    );
  }

  const displayName = user.fullName || user.email?.split("@")[0] || "Usuario";
  const nombreCuenta = cuentas.find((c) => c.tenantId === activa)?.nombre ?? null;

  async function cambiarCuenta(tenantId: string) {
    if (tenantId === activa) return;
    const r = await fetch("/api/cuenta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenantId }),
    });
    // Recarga completa: todo lo que se ve depende de la cuenta activa.
    if (r.ok) window.location.assign("/");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button className="w-full flex items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-sidebar-accent/60 transition-colors cursor-pointer" />
        }
      >
        <div className="relative shrink-0">
          <Avatar className="h-8 w-8 rounded-full">
            <AvatarFallback className="rounded-full bg-primary/15 text-primary text-[11px] font-semibold">
              {initials(user.fullName, user.email)}
            </AvatarFallback>
          </Avatar>
          <span
            aria-hidden
            className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-sidebar"
          />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-medium truncate text-sidebar-foreground">
            {displayName}
          </p>
          <p className="text-[11px] text-sidebar-foreground/60 truncate">
            {nombreCuenta ?? user.email}
          </p>
        </div>
        <ChevronsUpDown className="h-3.5 w-3.5 text-sidebar-foreground/50 shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" className="w-56">
        {/* Base UI exige que GroupLabel vaya dentro de un Group: sin el, abrir el menu
            lanzaba "MenuGroupRootContext is missing" y la pagina caia en error. */}
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-normal">
            <p className="text-sm font-medium truncate">{displayName}</p>
            <p className="text-xs text-muted-foreground truncate">{user.email}</p>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {esSuperadmin && (
          <>
            <DropdownMenuItem render={<Link href={vistaAdmin ? "/" : "/admin"} />}>
              <ArrowRightLeft className="h-4 w-4" />
              {vistaAdmin ? "Cambiar a vista de usuaria" : "Cambiar a administradora"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {cuentas.length > 1 && (
          <>
            <DropdownMenuGroup>
              <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">
                Cambiar de cuenta
              </DropdownMenuLabel>
              {cuentas.map((c) => (
                <DropdownMenuItem key={c.tenantId} onClick={() => cambiarCuenta(c.tenantId)}>
                  {c.tenantId === activa ? <Check className="h-4 w-4" /> : <span className="w-4" />}
                  <span className="truncate">{c.nombre}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem render={<Link href="/settings/cuenta" />}>
          <UserIcon className="h-4 w-4" />
          Mi cuenta
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/settings/facturacion" />}>
          <CreditCard className="h-4 w-4" />
          Plan y facturacion
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/settings" />}>
          <Settings className="h-4 w-4" />
          Configuracion
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/settings/seguridad" />}>
          <ShieldCheck className="h-4 w-4" />
          Seguridad
        </DropdownMenuItem>
        {/* En modo local no hay sesion: el boton no tendria a donde ir y dejaria la
            pantalla en blanco. */}
        {!leerConfigPublica().modoLocal && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => startTransition(() => signOut())}
              className="text-destructive focus:text-destructive"
            >
              <LogOut className="h-4 w-4" />
              Cerrar sesion
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
