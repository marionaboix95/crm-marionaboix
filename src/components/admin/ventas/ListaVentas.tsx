"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { COLOR, eur, fechaHora, type InformeVentas } from "./comun";

/** Ventas: facturacion neta del periodo y cada venta (cliente, producto, referencia, fecha e importe). */
export function ListaVentas({ datos }: { datos: InformeVentas }) {
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState("");
  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return datos.ultimosCobros.filter(
      (v) =>
        (!tipo || v.tipo === tipo) &&
        (!q || [v.cuenta, v.email ?? "", v.producto, v.ref].some((x) => x.toLowerCase().includes(q)))
    );
  }, [datos.ultimosCobros, busca, tipo]);
  const tipos = [...new Map(datos.ultimosCobros.map((v) => [v.tipo, v.nombreTipo])).entries()];
  const r = datos.resumen;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Facturación neta</p>
        <p className="text-3xl font-bold tabular-nums">{eur(r.vendido)}</p>
      </div>
      <div className="rounded-2xl bg-muted/60 p-4">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Cantidad de ventas</p>
        <p className="text-2xl font-semibold tabular-nums">{r.ventas}</p>
      </div>

      {datos.ultimosCobros.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-56 flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por cliente, email, producto o referencia" className="pl-8" />
          </div>
          <select value={tipo} onChange={(e) => setTipo(e.target.value)} className="rounded-md border bg-background px-2 py-1.5 text-sm">
            <option value="">Todos los productos</option>
            {tipos.map(([id, nombre]) => (
              <option key={id} value={id}>
                {nombre}
              </option>
            ))}
          </select>
        </div>
      )}

      {datos.ultimosCobros.length === 0 ? (
        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          No hay ventas en este periodo. Cuando Stripe esté activo, cada cobro aparece aquí con el cliente, lo que ha comprado y
          la fecha.
        </p>
      ) : lista.length === 0 ? (
        <p className="text-sm text-muted-foreground">Ninguna venta coincide con la búsqueda.</p>
      ) : (
        <ul className="space-y-2">
          {lista.map((v) => (
            <li key={v.id} className="rounded-2xl border bg-card p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5 text-sm">
                  <p className="font-medium text-base">{v.cuenta}</p>
                  <p className="flex items-center gap-1.5 text-muted-foreground">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${COLOR[v.tipo] ?? "bg-primary"}`} />
                    {v.producto}
                  </p>
                  {v.ref && <p className="text-xs text-muted-foreground">Ref. {v.ref}</p>}
                  {v.email && <p className="truncate text-muted-foreground">{v.email}</p>}
                  <p className="text-xs text-muted-foreground">{fechaHora(v.fecha)}</p>
                </div>
                <p className={cn("shrink-0 text-lg font-semibold tabular-nums", v.importe < 0 && "text-red-600")}>{eur(v.importe)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {datos.ultimosCobros.length === 300 && <p className="text-xs text-muted-foreground">Se muestran las 300 ventas más recientes del periodo.</p>}
    </div>
  );
}
