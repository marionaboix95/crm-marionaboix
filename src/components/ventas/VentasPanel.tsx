"use client";

import Link from "next/link";
import { NOMBRE_FUENTE } from "@/lib/ventas-reglas";
import { dinero, num } from "@/components/resultados/formato";
import { AsignarVenta } from "./AsignarVenta";
import { ConectarVentas } from "./ConectarVentas";

interface Venta {
  id: string;
  contactId?: string | null;
  contacto?: string | null;
  fuente: string;
  importe: number;
  moneda: string;
  producto: string | null;
  email: string | null;
  telefono: string | null;
  nombre: string | null;
  estado?: string;
  comoSeAsigno?: string | null;
  pagadoAt: string;
}

const COMO: Record<string, string> = { ref: "Enlace de agenda", email: "Correo", telefono: "Teléfono", manual: "A mano" };
const fecha = (s: string) => new Date(s).toLocaleDateString("es-ES", { day: "numeric", month: "short" });

export function VentasPanel({ ventas, sinAsignar, esAdmin, conectada }: { ventas: Venta[]; sinAsignar: Venta[]; esAdmin: boolean; conectada: boolean }) {
  const pagadas = ventas.filter((v) => v.estado === "pagada");
  const unidas = pagadas.filter((v) => v.contactId);
  const moneda = pagadas[0]?.moneda ?? "EUR";
  const total = unidas.reduce((s, v) => s + v.importe, 0);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { t: "Ventas de tu setter", v: dinero(total, moneda) },
          { t: "Número de ventas", v: num(unidas.length) },
          { t: "Ticket medio", v: unidas.length ? dinero(Math.round(total / unidas.length), moneda) : "—" },
          { t: "Sin asignar", v: num(sinAsignar.length) },
        ].map((x) => (
          <div key={x.t} className="rounded-xl border bg-card px-3 py-2.5">
            <p className="text-xs text-muted-foreground">{x.t}</p>
            <p className="text-xl font-semibold tabular-nums">{x.v}</p>
          </div>
        ))}
      </div>

      {esAdmin && sinAsignar.length > 0 && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50/60 p-4 dark:border-amber-800 dark:bg-amber-950/30">
          <h2 className="font-semibold">Ventas sin asignar</h2>
          <p className="text-sm text-muted-foreground">No encontramos a quién pertenecen (pagó con otro correo o teléfono). Únelas a su contacto.</p>
          <div className="mt-3 space-y-2">
            {sinAsignar.map((v) => (
              <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3">
                <div className="text-sm">
                  <p className="font-medium">{dinero(v.importe, v.moneda)} · {NOMBRE_FUENTE[v.fuente] ?? v.fuente} · {fecha(v.pagadoAt)}</p>
                  <p className="text-xs text-muted-foreground">{[v.nombre, v.email, v.telefono, v.producto].filter(Boolean).join(" · ")}</p>
                </div>
                <AsignarVenta ventaId={v.id} sugerencia={v.nombre || v.email || ""} />
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border bg-card p-4 shadow-sm">
        <h2 className="font-semibold">Todas las ventas</h2>
        {ventas.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Todavía no hay ventas. Conecta Hotmart, Stripe o GoHighLevel abajo, o marca una venta desde la ficha del contacto («Marcar como pagado»).
          </p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="py-1 text-left font-normal">Fecha</th>
                  <th className="text-left font-normal">Contacto</th>
                  <th className="text-left font-normal">Producto</th>
                  <th className="text-left font-normal">Desde</th>
                  <th className="text-left font-normal">Cómo se unió</th>
                  <th className="text-right font-normal">Importe</th>
                </tr>
              </thead>
              <tbody>
                {ventas.map((v) => (
                  <tr key={v.id} className={`border-t ${v.estado === "reembolsada" ? "text-muted-foreground line-through" : ""}`}>
                    <td className="py-1.5">{fecha(v.pagadoAt)}</td>
                    <td>{v.contactId ? <Link href={`/contacts/${v.contactId}`} className="underline">{v.contacto}</Link> : <span className="text-amber-700">Sin asignar</span>}</td>
                    <td className="max-w-40 truncate">{v.producto ?? "—"}</td>
                    <td>{NOMBRE_FUENTE[v.fuente] ?? v.fuente}</td>
                    <td>{v.comoSeAsigno ? COMO[v.comoSeAsigno] ?? v.comoSeAsigno : "—"}</td>
                    <td className="text-right tabular-nums">{dinero(v.importe, v.moneda)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {esAdmin && <ConectarVentas conectada={conectada} />}
    </div>
  );
}
