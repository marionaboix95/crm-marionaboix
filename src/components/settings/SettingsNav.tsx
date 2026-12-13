"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, ShieldCheck, SlidersHorizontal, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

/** Pestanas de Configuracion: como en casi todas las aplicaciones (cuenta, plan, seguridad). */
const PESTANAS = [
  { href: "/settings", label: "General", icon: SlidersHorizontal },
  { href: "/settings/cuenta", label: "Mi cuenta", icon: UserRound },
  { href: "/settings/facturacion", label: "Plan y facturación", icon: CreditCard },
  { href: "/settings/seguridad", label: "Seguridad", icon: ShieldCheck },
];

export function SettingsNav() {
  const ruta = usePathname();
  return (
    <nav aria-label="Configuración" className="-mx-1 mb-6 overflow-x-auto">
      <div className="flex min-w-max gap-1 border-b px-1">
        {PESTANAS.map((p) => {
          const activa = p.href === "/settings" ? ruta === "/settings" : ruta.startsWith(p.href);
          const Icono = p.icon;
          return (
            <Link
              key={p.href}
              href={p.href}
              aria-current={activa ? "page" : undefined}
              className={cn(
                "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm whitespace-nowrap transition-colors",
                activa
                  ? "border-primary font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <Icono className="h-4 w-4" />
              {p.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
