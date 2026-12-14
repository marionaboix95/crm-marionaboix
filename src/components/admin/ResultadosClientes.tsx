"use client";

import { useEffect, useState } from "react";
import type { ResultadoCuenta } from "@/lib/resultados-admin";
import { dinero, num, porc } from "@/components/resultados/formato";
import { pct } from "@/lib/metricas-reglas";

/** Resultados de cada cuenta: para ver quién va bien, a quién ayudar y qué casos de éxito pedir. */
export function ResultadosClientes() {
  const [dias, setDias] = useState(30);
  const [cuentas, setCuentas] = useState<ResultadoCuenta[] | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/admin/resultados?dias=${dias}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { cuentas: [] }))
      .then((d) => vivo && setCuentas(d.cuentas ?? []));
    return () => {
      vivo = false;
    };
  }, [dias]);

  const lista = cuentas ?? [];
  const tot = lista.reduce(
    (s, c) => ({ conv: s.conv + c.conversaciones, ag: s.ag + c.agendas, imp: s.imp + (c.moneda === "EUR" ? c.importe : 0), v: s.v + c.ventas }),
    { conv: 0, ag: 0, imp: 0, v: 0 }
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground max-w-2xl">
          Solo cifras: nada de conversaciones ni contactos. Las cuentas con buenas tasas son candidatas a caso de éxito (pídeles permiso);
          las que tienen muchas conversaciones y pocas agendas, a una revisión del cerebro.
        </p>
        <div className="flex gap-1.5">
          {[7, 30, 90].map((d) => (
            <button key={d} type="button" onClick={() => setDias(d)} className={`rounded-full px-3 py-1 text-xs font-medium ${dias === d ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
              {d} días
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { t: "Conversaciones", v: num(tot.conv) },
          { t: "Agendas", v: num(tot.ag) },
          { t: "Ventas atribuidas", v: num(tot.v) },
          { t: "Generado para clientes (EUR)", v: dinero(tot.imp) },
        ].map((x) => (
          <div key={x.t} className="rounded-xl border bg-card p-4 shadow-sm">
            <p className="text-xs text-muted-foreground">{x.t}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{x.v}</p>
          </div>
        ))}
      </div>
      {cuentas === null ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b">
                <th className="p-2 text-left font-normal">Cuenta</th>
                <th className="p-2 text-right font-normal">Conversaciones</th>
                <th className="p-2 text-right font-normal">Respondieron</th>
                <th className="p-2 text-right font-normal">Agendas</th>
                <th className="p-2 text-right font-normal">Tasa</th>
                <th className="p-2 text-right font-normal">Ventas</th>
                <th className="p-2 text-left font-normal">Avisos</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((c) => (
                <tr key={c.tenantId} className="border-b last:border-0">
                  <td className="p-2"><span className="font-medium">{c.nombre}</span> <span className="text-xs text-muted-foreground">{c.plan}</span></td>
                  <td className="p-2 text-right tabular-nums">{num(c.conversaciones)}</td>
                  <td className="p-2 text-right tabular-nums">{num(c.respondieron)}</td>
                  <td className="p-2 text-right tabular-nums">{num(c.agendas)}</td>
                  <td className="p-2 text-right tabular-nums">{porc(pct(c.agendas, c.respondieron))}</td>
                  <td className="p-2 text-right tabular-nums">{c.importe ? `${dinero(c.importe, c.moneda)} · ${num(c.ventas)}` : "—"}</td>
                  <td className="p-2 text-xs text-muted-foreground">
                    {[
                      !c.ventasConectadas && "Sin ventas conectadas",
                      c.sinAsignar > 0 && `${c.sinAsignar} sin asignar`,
                      c.testsActivos > 0 && `${c.testsActivos} test A/B`,
                      c.conversaciones >= 50 && c.agendas === 0 && "Revisar cerebro",
                    ].filter(Boolean).join(" · ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
