"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, CreditCard, Repeat, TrendingUp, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClientesIngresos, type ClienteFila } from "./ClientesIngresos";

interface Informe {
  mes: string;
  resumen: {
    cobradoMes: number;
    recomprasMes: number;
    vecesRecompra: number;
    mrr: number;
    clientesPago: number;
    enPrueba: number;
    cuentasExtra: number;
    porTipo: Array<{ tipo: string; nombre: string; importe: number }>;
  };
  serie: Array<{ mes: string; total: number }>;
  clientes: ClienteFila[];
  ultimosCobros: Array<{ fecha: string; cuenta: string; tipo: string; nombreTipo: string; concepto: string; importe: number }>;
}

export const eur = (n: number) =>
  new Intl.NumberFormat("es", { style: "currency", currency: "EUR", maximumFractionDigits: n % 1 ? 2 : 0, useGrouping: "always" }).format(n);

const COLOR: Record<string, string> = {
  plan: "bg-primary",
  cuenta_extra: "bg-sky-500",
  recarga_respuestas: "bg-amber-500",
  analisis_extra: "bg-violet-500",
  acompanamiento: "bg-emerald-500",
  montaje: "bg-slate-400",
  otro: "bg-slate-300",
};

function nombreMes(mes: string, corto = false) {
  const [a, m] = mes.split("-").map(Number);
  const t = new Intl.DateTimeFormat("es", { month: corto ? "short" : "long", year: corto ? undefined : "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(a, m - 1, 1)));
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function moverMes(mes: string, d: number) {
  const [a, m] = mes.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1 + d, 1));
  return `${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** «Ventas»: de donde sale cada euro, recompras y como usa cada cliente su plan. */
export function IngresosAdmin() {
  const [mes, setMes] = useState<string | null>(null);
  const [datos, setDatos] = useState<Informe | null>(null);

  const cargar = useCallback(async (m: string | null) => {
    const r = await fetch(`/api/admin/ingresos${m ? `?mes=${m}` : ""}`, { cache: "no-store" });
    if (r.ok) {
      const d: Informe = await r.json();
      setDatos(d);
      setMes(d.mes);
    }
  }, []);

  useEffect(() => {
    void cargar(null);
  }, [cargar]);

  if (!datos) return <p className="text-sm text-muted-foreground">Cargando ingresos...</p>;
  const r = datos.resumen;
  const maxSerie = Math.max(1, ...datos.serie.map((s) => s.total));
  const sinCobros = datos.ultimosCobros.length === 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-lg">Ventas</h2>
          <p className="text-sm text-muted-foreground">Lo que has vendido, de dónde sale cada euro y cómo usa cada cliente lo que paga.</p>
        </div>
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" className="cursor-pointer" aria-label="Mes anterior" onClick={() => mes && cargar(moverMes(mes, -1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-36 text-center text-sm font-medium">{nombreMes(datos.mes)}</span>
          <Button size="icon" variant="ghost" className="cursor-pointer" aria-label="Mes siguiente" onClick={() => mes && cargar(moverMes(mes, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tarjeta icono={CreditCard} titulo="Ventas del mes" valor={eur(r.cobradoMes)} nota="Lo que ha entrado de verdad en Stripe" />
        <Tarjeta icono={TrendingUp} titulo="Cuota mensual (MRR)" valor={eur(r.mrr)} nota="Suma de lo que pagan cada mes los clientes al día" />
        <Tarjeta icono={Repeat} titulo="Recompras del mes" valor={eur(r.recomprasMes)} nota={`${r.vecesRecompra} ${r.vecesRecompra === 1 ? "compra" : "compras"} además del plan`} />
        <Tarjeta icono={Users} titulo="Clientes de pago" valor={String(r.clientesPago)} nota={`${r.enPrueba} en prueba · ${r.cuentasExtra} cuentas extra`} />
      </div>

      {sinCobros && (
        <p className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
          Todavía no hay ventas. Cuando Stripe esté activo, cada pago aparece aquí solo: el plan, las cuentas extra, las
          respuestas extra y los análisis, cada uno en su sitio.
        </p>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border bg-card p-4 shadow-sm space-y-3">
          <p className="text-sm font-medium">Ventas por producto · {nombreMes(datos.mes).toLowerCase()}</p>
          {r.porTipo.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin ventas este mes.</p>
          ) : (
            r.porTipo.map((t) => {
              const pct = r.cobradoMes > 0 ? Math.round((t.importe / r.cobradoMes) * 100) : 0;
              return (
                <div key={t.tipo} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span>{t.nombre}</span>
                    <span className="tabular-nums">
                      {eur(t.importe)} <span className="text-muted-foreground">· {pct} %</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div className={`h-full rounded-full ${COLOR[t.tipo] ?? "bg-primary"}`} style={{ width: `${Math.max(pct, 2)}%` }} />
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="rounded-2xl border bg-card p-4 shadow-sm space-y-3">
          <p className="text-sm font-medium">Ventas de los últimos 6 meses</p>
          <div className="flex h-32 items-end gap-2">
            {datos.serie.map((s) => (
              <div key={s.mes} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[11px] tabular-nums text-muted-foreground">{s.total ? eur(s.total) : ""}</span>
                <div className="w-full rounded-t-md bg-primary/80" style={{ height: `${Math.max((s.total / maxSerie) * 88, s.total ? 4 : 1)}px` }} />
                <span className="text-[11px] text-muted-foreground">{nombreMes(s.mes, true)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <ClientesIngresos clientes={datos.clientes} />

      {!sinCobros && (
        <div className="rounded-2xl border bg-card p-4 shadow-sm">
          <p className="text-sm font-medium mb-2">Últimas ventas</p>
          <ul className="divide-y text-sm">
            {datos.ultimosCobros.map((c, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2">
                <span className="w-20 text-xs text-muted-foreground tabular-nums">
                  {new Date(c.fecha).toLocaleDateString("es", { day: "2-digit", month: "short" })}
                </span>
                <span className="font-medium">{c.cuenta}</span>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className={`h-2 w-2 rounded-full ${COLOR[c.tipo] ?? "bg-primary"}`} />
                  {c.nombreTipo}
                </span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{c.concepto}</span>
                <span className={`tabular-nums ${c.importe < 0 ? "text-red-600" : ""}`}>{eur(c.importe)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Tarjeta({ icono: Icono, titulo, valor, nota }: { icono: typeof CreditCard; titulo: string; valor: string; nota: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-sm">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icono className="h-3.5 w-3.5" /> {titulo}
      </p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{valor}</p>
      <p className="text-[11px] text-muted-foreground">{nota}</p>
    </div>
  );
}
