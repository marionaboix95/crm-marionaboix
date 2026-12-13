"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ClientesIngresos } from "../ClientesIngresos";
import { InicioVentas } from "./InicioVentas";
import { ListaVentas } from "./ListaVentas";
import { ProductosVentas } from "./ProductosVentas";
import { PERIODOS, fechaCorta, type InformeVentas } from "./comun";

export type VistaVentas = "inicio" | "ventas" | "productos" | "clientes" | "reembolsos";

/**
 * Panel de ventas de la administradora (inspirado en la app de Hotmart, adaptado a planes,
 * cuentas extra y recargas). Un solo periodo para las cuatro pestañas.
 */
export function PanelVentas({ vista }: { vista: VistaVentas }) {
  const [periodo, setPeriodo] = useState("mes");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [datos, setDatos] = useState<InformeVentas | null>(null);
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async (p: string, d = "", h = "") => {
    setCargando(true);
    const q = new URLSearchParams({ periodo: p, ...(p === "personalizado" ? { desde: d, hasta: h } : {}) });
    const r = await fetch(`/api/admin/ingresos?${q}`, { cache: "no-store" });
    setCargando(false);
    if (r.ok) setDatos(await r.json());
  }, []);

  useEffect(() => {
    void cargar("mes");
  }, [cargar]);

  function elegir(p: string) {
    setPeriodo(p);
    if (p !== "personalizado") void cargar(p);
    else if ((!desde || !hasta) && datos) {
      setDesde(datos.rango.desde);
      setHasta(datos.rango.hasta);
    }
  }

  if (!datos) return <p className="text-sm text-muted-foreground">Cargando ventas...</p>;
  const frase = PERIODOS.find((p) => p.id === datos.rango.periodo)?.frase ?? "Has vendido";

  return (
    <div className={cn("space-y-4", cargando && "opacity-60 transition-opacity")}>
      <div className="space-y-2">
          <div className="flex gap-1 overflow-x-auto rounded-xl border bg-card p-1 w-fit max-w-full">
            {PERIODOS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => elegir(p.id)}
                className={cn(
                  "shrink-0 rounded-lg px-3 py-1.5 text-sm cursor-pointer transition-colors",
                  periodo === p.id ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted"
                )}
              >
                {p.nombre}
              </button>
            ))}
          </div>
          {periodo === "personalizado" && (
            <div className="flex flex-wrap items-end gap-2 text-sm">
              <label className="grid gap-1">
                <span className="text-xs text-muted-foreground">Desde</span>
                <input type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} className="rounded-md border bg-background px-2 py-1.5" />
              </label>
              <label className="grid gap-1">
                <span className="text-xs text-muted-foreground">Hasta</span>
                <input type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} className="rounded-md border bg-background px-2 py-1.5" />
              </label>
              <Button size="sm" className="cursor-pointer" disabled={!desde || !hasta} onClick={() => cargar("personalizado", desde, hasta)}>
                Ver
              </Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {fechaCorta(datos.rango.desde)} – {fechaCorta(datos.rango.hasta)}
          </p>
      </div>

      {vista === "inicio" && <InicioVentas datos={datos} frase={frase} />}
      {vista === "ventas" && <ListaVentas datos={datos} />}
      {vista === "productos" && <ProductosVentas datos={datos} />}
      {vista === "clientes" && <ClientesIngresos clientes={datos.clientes} />}
      {vista === "reembolsos" && (
        <ListaVentas datos={{ ...datos, ultimosCobros: datos.ultimosCobros.filter((c) => c.tipo === "devolucion") }} />
      )}
    </div>
  );
}
