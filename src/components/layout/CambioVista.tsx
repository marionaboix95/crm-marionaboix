"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSesion } from "@/lib/use-sesion";
import { esVistaAdmin } from "@/lib/vista";

/**
 * Interruptor de la cabecera, solo para las administradoras de Settervia: un clic para
 * pasar de la vista de usuaria (su cuenta) a la de administradora (panel) y al reves.
 */
export function CambioVista() {
  const sesion = useSesion();
  const admin = esVistaAdmin(usePathname());
  if (!sesion?.esSuperadmin) return null;
  const opcion = (activa: boolean) =>
    cn(
      "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors",
      activa ? "bg-foreground text-background shadow-sm" : "text-muted-foreground hover:text-foreground"
    );
  return (
    <div role="group" aria-label="Cambiar de vista" className="flex shrink-0 items-center rounded-full border bg-muted/40 p-0.5">
      <Link href="/" aria-current={!admin ? "page" : undefined} className={opcion(!admin)}>
        <User className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Usuaria</span>
      </Link>
      <Link
        href="/admin"
        aria-current={admin ? "page" : undefined}
        className={cn(opcion(admin), admin && "bg-primary text-primary-foreground")}
      >
        <ShieldCheck className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Administradora</span>
      </Link>
    </div>
  );
}
