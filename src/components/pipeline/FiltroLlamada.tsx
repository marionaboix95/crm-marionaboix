"use client";

import { cn } from "@/lib/utils";
import type { FiltroLlamada } from "@/lib/llamada-etapa";

const OPCIONES: Array<[FiltroLlamada, string]> = [
  ["todas", "Todas"],
  ["setting", "Call setting"],
  ["closing", "Closing"],
];

/** Interruptor «Todas | Call setting | Closing» (planes con las dos llamadas). */
export function FiltroLlamadaSelector({
  valor,
  onChange,
}: {
  valor: FiltroLlamada;
  onChange: (v: FiltroLlamada) => void;
}) {
  return (
    <div role="group" aria-label="Filtrar por llamada" className="inline-flex rounded-full border border-border/60 bg-card p-0.5 text-xs">
      {OPCIONES.map(([id, nombre]) => (
        <button
          key={id}
          type="button"
          aria-pressed={valor === id}
          onClick={() => onChange(id)}
          className={cn(
            "rounded-full px-2.5 py-1 font-medium cursor-pointer transition-colors",
            valor === id
              ? id === "closing"
                ? "bg-violet-600 text-white"
                : id === "setting"
                  ? "bg-sky-600 text-white"
                  : "bg-foreground text-background"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {nombre}
        </button>
      ))}
    </div>
  );
}
