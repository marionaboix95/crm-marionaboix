import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { CambioVista } from "./formato";

/** Flecha verde o roja con «+57 % vs anterior». */
export function Cambio({ c, className = "" }: { c: CambioVista | null | undefined; className?: string }) {
  if (!c) return null;
  const Icono = c.direccion === "sube" ? ArrowUpRight : c.direccion === "baja" ? ArrowDownRight : Minus;
  return (
    <p className={`flex items-center gap-0.5 text-[11px] font-medium ${c.clase} ${className}`}>
      <Icono className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>{c.texto}</span>
    </p>
  );
}
