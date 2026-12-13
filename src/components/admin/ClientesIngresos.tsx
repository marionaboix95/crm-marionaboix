"use client";

import { cn } from "@/lib/utils";

export interface ClienteFila {
  tenantId: string;
  nombre: string;
  email: string | null;
  nombrePlan: string;
  plan: string;
  periodo: string;
  estadoPago: string;
  cortesia: boolean;
  acompanamiento: boolean;
  cuentas: { usadas: number; total: number; extra: number; nombres: string[] };
  respuestas: { usadas: number; limite: number | null };
  cuotaMensual: number;
  cobradoPeriodo: number;
  recomprasPeriodo: { veces: number; importe: number };
  totalPagado: number;
  ultimaRecompra: string | null;
}

const eur = (n: number) =>
  new Intl.NumberFormat("es", { style: "currency", currency: "EUR", maximumFractionDigits: n % 1 ? 2 : 0, useGrouping: "always" }).format(n);
const num = (n: number) => new Intl.NumberFormat("es", { useGrouping: "always" }).format(n);

const ESTADO: Record<string, [string, string]> = {
  activa: ["Al día", "text-emerald-700 bg-emerald-50"],
  prueba: ["En prueba", "text-sky-700 bg-sky-50"],
  impago: ["Pago fallido", "text-red-700 bg-red-50"],
  pausada: ["Pausada", "text-red-700 bg-red-50"],
  cancelada: ["Cancelada", "text-slate-600 bg-slate-100"],
  sin_suscripcion: ["Sin pago", "text-slate-600 bg-slate-100"],
};

/** Tabla «Clientes»: plan, cuentas, uso de respuestas, lo que paga y lo que ha recomprado. */
export function ClientesIngresos({ clientes }: { clientes: ClienteFila[] }) {
  if (clientes.length === 0) return null;
  return (
    <div className="rounded-2xl border bg-card shadow-sm">
      <div className="p-4 pb-2">
        <p className="text-sm font-medium">Clientes</p>
        <p className="text-xs text-muted-foreground">
          Una fila por cliente (sus cuentas extra van dentro). «Recompras»: todo lo que compra además del plan.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-y bg-muted/40 text-left text-xs text-muted-foreground">
              <th className="px-4 py-2 font-medium">Cliente</th>
              <th className="px-3 py-2 font-medium">Plan</th>
              <th className="px-3 py-2 font-medium">Cuentas</th>
              <th className="px-3 py-2 font-medium">Respuestas este mes</th>
              <th className="px-3 py-2 font-medium text-right">Cuota/mes</th>
              <th className="px-3 py-2 font-medium text-right">Comprado en el periodo</th>
              <th className="px-3 py-2 font-medium text-right">Recompras en el periodo</th>
              <th className="px-4 py-2 font-medium text-right">Total pagado</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {clientes.map((c) => {
              const [estado, clase] = c.cortesia ? ["Regalado", "text-violet-700 bg-violet-50"] : ESTADO[c.estadoPago] ?? [c.estadoPago, ""];
              const pct = c.respuestas.limite ? Math.min(100, Math.round((c.respuestas.usadas / c.respuestas.limite) * 100)) : 0;
              return (
                <tr key={c.tenantId} className="align-top">
                  <td className="px-4 py-2.5">
                    <p className="font-medium">{c.nombre}</p>
                    <p className="text-xs text-muted-foreground">{c.email ?? "—"}</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <p>
                      {c.nombrePlan}
                      {c.periodo === "anual" && <span className="text-xs text-muted-foreground"> · anual</span>}
                      {c.acompanamiento && <span className="text-xs text-muted-foreground"> · acompañ.</span>}
                    </p>
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px]", clase)}>{estado}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    <p className="tabular-nums">
                      {c.cuentas.usadas} de {c.cuentas.total}
                      {c.cuentas.extra > 0 && <span className="text-xs text-sky-700"> · {c.cuentas.extra} extra</span>}
                    </p>
                    {c.cuentas.nombres.length > 0 && <p className="text-xs text-muted-foreground">{c.cuentas.nombres.join(", ")}</p>}
                  </td>
                  <td className="px-3 py-2.5 min-w-40">
                    <p className="tabular-nums">
                      {num(c.respuestas.usadas)}
                      <span className="text-muted-foreground">{c.respuestas.limite === null ? " (sin límite)" : ` de ${num(c.respuestas.limite)}`}</span>
                    </p>
                    {c.respuestas.limite ? (
                      <div className="mt-1 h-1.5 rounded-full bg-muted overflow-hidden">
                        <div className={cn("h-full rounded-full", pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-500" : "bg-primary")} style={{ width: `${pct}%` }} />
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{c.cuotaMensual ? eur(c.cuotaMensual) : "—"}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{c.cobradoPeriodo ? eur(c.cobradoPeriodo) : "—"}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {c.recomprasPeriodo.veces ? (
                      <>
                        {eur(c.recomprasPeriodo.importe)}
                        <span className="block text-xs text-muted-foreground">{c.recomprasPeriodo.veces} {c.recomprasPeriodo.veces === 1 ? "vez" : "veces"}</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {c.totalPagado ? eur(c.totalPagado) : "—"}
                    {c.ultimaRecompra && (
                      <span className="block text-xs text-muted-foreground">
                        última recompra {new Date(c.ultimaRecompra).toLocaleDateString("es", { day: "numeric", month: "short" })}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
