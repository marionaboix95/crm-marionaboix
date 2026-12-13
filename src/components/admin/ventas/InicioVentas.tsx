"use client";

import { cn } from "@/lib/utils";
import { COLOR, eur, fechaCorta, type InformeVentas } from "./comun";

function etiqueta(punto: string, paso: "dia" | "mes", ultimo: boolean) {
  if (paso === "mes") {
    const t = new Date(`${punto}-01T00:00:00Z`).toLocaleDateString("es", { month: "short", timeZone: "UTC" });
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  if (ultimo && punto === new Date().toISOString().slice(0, 10)) return "Hoy";
  return `${punto.slice(8)}/${punto.slice(5, 7)}`;
}

/** Inicio: cuanto has vendido en el periodo, el grafico y los numeros clave. */
export function InicioVentas({ datos, frase }: { datos: InformeVentas; frase: string }) {
  const r = datos.resumen;
  const { paso } = datos.rango;
  const max = Math.max(1, ...datos.serie.map((s) => s.total));
  const cada = Math.max(1, Math.ceil(datos.serie.length / 6));
  const hueco = datos.serie.length > 31 ? "gap-px" : datos.serie.length > 14 ? "gap-0.5" : "gap-1.5";

  return (
    <div className="space-y-4">
      <div>
        <p className="text-lg font-semibold">{frase}</p>
        <p className="text-4xl font-bold tabular-nums text-emerald-600">{eur(r.vendido)}</p>
      </div>

      <div className="rounded-2xl border bg-card p-4 shadow-sm">
        <div className={cn("flex h-44 items-end", hueco)}>
          {datos.serie.map((s, i) => (
            <div key={s.punto} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
              <span className="pointer-events-none absolute -top-1 z-10 hidden -translate-y-full whitespace-nowrap rounded bg-foreground px-1.5 py-0.5 text-[11px] text-background group-hover:block">
                {paso === "dia" ? fechaCorta(s.punto) : etiqueta(s.punto, "mes", false)}: {eur(s.total)}
              </span>
              <div
                className={cn("w-full rounded-t-md", s.total > 0 ? "bg-emerald-300" : s.total < 0 ? "bg-red-300" : "bg-emerald-100")}
                style={{ height: `${Math.max((Math.abs(s.total) / max) * 150, s.total ? 6 : 3)}px` }}
              />
              <span className={cn("mt-1.5 h-3 whitespace-nowrap text-[10px] leading-3 text-muted-foreground", i === datos.serie.length - 1 && "self-end font-semibold text-foreground")}>
                {i % cada === 0 || i === datos.serie.length - 1 ? etiqueta(s.punto, paso, i === datos.serie.length - 1) : ""}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">Ventas sin IVA, menos devoluciones{paso === "dia" ? " · hoy en curso" : ""}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Numero titulo="Cantidad de ventas" valor={String(r.ventas)} nota={r.ventas ? `Ticket medio ${eur(r.ticketMedio)}` : "En este periodo"} />
        <Numero titulo="Recompras" valor={eur(r.recompras)} nota={`${r.vecesRecompra} ${r.vecesRecompra === 1 ? "compra" : "compras"} además del plan`} />
        <Numero titulo="Cuota mensual hoy (MRR)" valor={eur(r.mrr)} nota="Lo que pagan cada mes los clientes al día" />
        <Numero titulo="Clientes de pago" valor={String(r.clientesPago)} nota={`${r.enPrueba} en prueba · ${r.cuentasExtra} cuentas extra`} />
      </div>

      <div className="rounded-2xl border bg-card p-4 shadow-sm space-y-3">
        <p className="text-sm font-medium">De dónde viene lo vendido</p>
        {r.porTipo.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Todavía no hay ventas en este periodo. Cuando Stripe esté activo, cada cobro aparece aquí solo.
          </p>
        ) : (
          r.porTipo.map((t) => {
            const pct = r.vendido > 0 ? Math.round((Math.max(t.importe, 0) / r.vendido) * 100) : 0;
            return (
              <div key={t.tipo} className="space-y-1">
                <div className="flex justify-between gap-2 text-sm">
                  <span>
                    {t.nombre}{" "}
                    {t.tipo !== "devolucion" && <span className="text-xs text-muted-foreground">· {t.unidades} {t.unidades === 1 ? "venta" : "ventas"}</span>}
                  </span>
                  <span className={cn("tabular-nums", t.importe < 0 && "text-red-600")}>
                    {eur(t.importe)} {t.importe > 0 && <span className="text-muted-foreground">· {pct} %</span>}
                  </span>
                </div>
                {t.importe > 0 && (
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div className={`h-full rounded-full ${COLOR[t.tipo] ?? "bg-primary"}`} style={{ width: `${Math.max(pct, 2)}%` }} />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function Numero({ titulo, valor, nota }: { titulo: string; valor: string; nota: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-sm">
      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{titulo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{valor}</p>
      <p className="text-[11px] text-muted-foreground">{nota}</p>
    </div>
  );
}
