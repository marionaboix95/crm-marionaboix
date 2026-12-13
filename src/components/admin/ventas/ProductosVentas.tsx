"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { eur, type InformeVentas } from "./comun";

const GRUPOS: Array<[string, string]> = [
  ["plan", "Planes"],
  ["extra", "Extras y recompras"],
  ["servicio", "Servicios"],
];

/** Productos: cada cosa que se vende, su precio, cuántos la tienen ahora y lo vendido en el periodo. */
export function ProductosVentas({ datos }: { datos: InformeVentas }) {
  const [abierto, setAbierto] = useState<string | null>(null);
  return (
    <div className="space-y-5">
      {GRUPOS.map(([grupo, titulo]) => (
        <div key={grupo} className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">{titulo}</p>
          {datos.productos
            .filter((p) => p.grupo === grupo)
            .map((p) => {
              const ver = abierto === p.id;
              return (
                <div key={p.id} className="rounded-2xl border bg-card shadow-sm">
                  <button
                    type="button"
                    onClick={() => setAbierto(ver ? null : p.id)}
                    className="flex w-full items-center justify-between gap-3 p-4 text-left cursor-pointer"
                    aria-expanded={ver}
                  >
                    <span>
                      <span className="block font-medium">{p.nombre}</span>
                      <span className="text-xs text-muted-foreground">
                        {p.precio}
                        {p.unidades > 0 && ` · ${p.unidades} ${p.unidades === 1 ? "venta" : "ventas"} en el periodo`}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="tabular-nums font-semibold">{p.vendido ? eur(p.vendido) : ""}</span>
                      <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", ver && "rotate-180")} />
                    </span>
                  </button>
                  {ver && (
                    <div className="grid grid-cols-3 gap-2 border-t px-4 py-3 text-sm">
                      <Dato titulo="Lo tienen ahora" valor={p.activos === null ? "—" : String(p.activos)} />
                      <Dato titulo="Ventas en el periodo" valor={String(p.unidades)} />
                      <Dato titulo="Vendido en el periodo" valor={eur(p.vendido)} />
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      ))}
      <p className="text-xs text-muted-foreground">
        Los precios salen de la configuración de los planes: si cambias uno, aquí se ve solo. «Lo tienen ahora» no cuenta las
        cuentas regaladas.
      </p>
    </div>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div>
      <p className="text-[11px] text-muted-foreground">{titulo}</p>
      <p className="font-semibold tabular-nums">{valor}</p>
    </div>
  );
}
