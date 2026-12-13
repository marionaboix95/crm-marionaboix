"use client";

import Link from "next/link";
import { Building2, Check, ChevronsUpDown, Plus } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSesion } from "@/lib/use-sesion";

/**
 * Cuenta activa arriba de la barra lateral (como el selector de espacios de las demas
 * apps). Con un clic se cambia de cuenta y todo el CRM pasa a esa cuenta: pipeline,
 * conversaciones, cerebro, plan... Desde aqui tambien se llega a anadir otra cuenta.
 */
export function SelectorCuenta() {
  const sesion = useSesion();
  if (!sesion || sesion.vistaAdministradora) return null;
  const activa = sesion.cuentas.find((c) => c.tenantId === sesion.tenantId);
  const nombre = activa?.nombre ?? sesion.nombreCuenta ?? "Tu cuenta";

  async function cambiar(tenantId: string) {
    if (tenantId === sesion?.tenantId) return;
    const r = await fetch("/api/cuenta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenantId }),
    });
    // Recarga completa: todo lo que se ve depende de la cuenta activa.
    if (r.ok) window.location.assign("/");
  }

  return (
    <div className="px-3 pt-3">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <button className="w-full flex items-center gap-2 rounded-lg border border-sidebar-border bg-sidebar-accent/40 px-2.5 py-2 text-left hover:bg-sidebar-accent/70 transition-colors cursor-pointer" />
          }
        >
          <Building2 className="h-4 w-4 shrink-0 text-sidebar-foreground/60" />
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] uppercase tracking-wide text-sidebar-foreground/50">Cuenta</span>
            <span className="block truncate text-[13px] font-medium text-sidebar-foreground">{nombre}</span>
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-sidebar-foreground/50" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">Tus cuentas</DropdownMenuLabel>
            {sesion.cuentas.map((c) => (
              <DropdownMenuItem key={c.tenantId} onClick={() => cambiar(c.tenantId)}>
                {c.tenantId === sesion.tenantId ? <Check className="h-4 w-4" /> : <span className="w-4" />}
                <span className="truncate">{c.nombre}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem render={<Link href="/plan#cuentas" />}>
            <Plus className="h-4 w-4" />
            Añadir otra cuenta
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
