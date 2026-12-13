"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { CuentaAdmin } from "./PanelAdministradora";
import { AltasPendientes } from "./AltasPendientes";

export type VistaCuentasId = "suscripciones" | "cobros_fallidos" | "uso_ia" | "costes" | "canales" | "acompanamiento";

const PLAN: Record<string, string> = {
  sin_plan: "Sin plan",
  inicio: "Inicio",
  basico: "Básico",
  pro: "Pro",
  premium: "Premium",
  interno: "Interno",
};

const PAGO: Record<string, { texto: string; clase: string }> = {
  sin_suscripcion: { texto: "Sin pago", clase: "bg-muted text-muted-foreground" },
  prueba: { texto: "En prueba", clase: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  activa: { texto: "Pagando", clase: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  impago: { texto: "Pago fallido", clase: "bg-red-500/15 text-red-700 dark:text-red-300" },
  pausada: { texto: "Pausada por impago", clase: "bg-red-500/15 text-red-700 dark:text-red-300" },
  cancelada: { texto: "Cancelada", clase: "bg-muted text-muted-foreground" },
};

const eur = (n: number, dec = 0) =>
  new Intl.NumberFormat("es", { style: "currency", currency: "EUR", maximumFractionDigits: dec, minimumFractionDigits: dec, useGrouping: "always" }).format(n);
const num = (n: number) => new Intl.NumberFormat("es", { useGrouping: "always" }).format(n);

function Estado({ c }: { c: CuentaAdmin }) {
  const p = c.cortesia ? { texto: "Regalada", clase: "bg-violet-500/15 text-violet-700 dark:text-violet-300" } : PAGO[c.estadoPago] ?? PAGO.sin_suscripcion;
  return <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap", p.clase)}>{p.texto}</span>;
}

function Tarjeta({ titulo, valor, nota }: { titulo: string; valor: string; nota?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs text-muted-foreground">{titulo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{valor}</p>
      {nota && <p className="mt-0.5 text-xs text-muted-foreground">{nota}</p>}
    </div>
  );
}

function Tabla({ cabecera, filas, vacio }: { cabecera: string[]; filas: React.ReactNode[][]; vacio: string }) {
  if (filas.length === 0) return <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">{vacio}</p>;
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            {cabecera.map((c, i) => (
              <th key={c} className={cn("px-3 py-2 font-medium whitespace-nowrap", i > 0 && "text-right")}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={i} className="border-b last:border-0">
              {f.map((celda, j) => (
                <td key={j} className={cn("px-3 py-2 align-middle", j > 0 && "text-right tabular-nums whitespace-nowrap")}>
                  {celda}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Barra({ usado, limite }: { usado: number; limite: number | null }) {
  if (!limite) return <span className="text-xs text-muted-foreground">{num(usado)} · sin límite</span>;
  const pct = Math.min(100, Math.round((usado / limite) * 100));
  return (
    <div className="ml-auto flex w-44 items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-amber-500" : "bg-primary")} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-10 text-right text-xs">{pct}%</span>
    </div>
  );
}

/**
 * Secciones del panel de administradora que salen de las cuentas: suscripciones, cobros
 * fallidos, uso de la IA, costes, canales y acompanamiento. Solo datos de gestión.
 */
export function VistaCuentas({ vista, cuentas }: { vista: VistaCuentasId; cuentas: CuentaAdmin[] }) {
  const [filtro, setFiltro] = useState("todas");
  const deClientes = cuentas.filter((c) => c.plan !== "interno");

  if (vista === "suscripciones") {
    const estados = ["todas", "activa", "prueba", "impago", "cancelada", "sin_suscripcion"];
    const lista = deClientes.filter((c) => filtro === "todas" || c.estadoPago === filtro);
    const mrr = deClientes.filter((c) => c.estadoPago === "activa" && !c.cortesia).reduce((s, c) => s + c.precioMes, 0);
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tarjeta titulo="Pagando" valor={num(deClientes.filter((c) => c.estadoPago === "activa" && !c.cortesia).length)} />
          <Tarjeta titulo="En prueba" valor={num(deClientes.filter((c) => c.estadoPago === "prueba").length)} />
          <Tarjeta titulo="Ingreso mensual (MRR)" valor={eur(mrr)} nota="Suma de lo que pagan al mes las cuentas activas" />
          <Tarjeta titulo="Canceladas" valor={num(deClientes.filter((c) => c.estadoPago === "cancelada").length)} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {estados.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setFiltro(e)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs cursor-pointer",
                filtro === e ? "border-foreground bg-foreground text-background" : "bg-card hover:bg-muted"
              )}
            >
              {e === "todas" ? "Todas" : PAGO[e]?.texto}
            </button>
          ))}
        </div>
        <Tabla
          cabecera={["Cuenta", "Plan", "Estado", "€/mes", "Cuentas extra"]}
          vacio="No hay suscripciones con este estado."
          filas={lista.map((c) => [
            <span key="n" className="font-medium">{c.nombre}{c.principal && <span className="block text-xs font-normal text-muted-foreground">de {c.principal}</span>}</span>,
            PLAN[c.plan] ?? c.plan,
            <Estado key="e" c={c} />,
            c.cortesia ? "—" : eur(c.precioMes),
            num(c.cuentasExtra),
          ])}
        />
      </div>
    );
  }

  if (vista === "cobros_fallidos") {
    const lista = deClientes.filter((c) => !c.cortesia && (c.estadoPago === "impago" || c.estadoPago === "pausada"));
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Stripe reintenta el cobro durante 2 semanas y el CRM avisa al cliente los días 0, 3, 7 y 12. El día 3 se pausa
          la IA y el 14 se cancela.
        </p>
        <Tabla
          cabecera={["Cuenta", "Plan", "Estado", "€/mes"]}
          vacio="Ningún cobro fallido ahora mismo."
          filas={lista.map((c) => [<span key="n" className="font-medium">{c.nombre}</span>, PLAN[c.plan] ?? c.plan, <Estado key="e" c={c} />, eur(c.precioMes)])}
        />
      </div>
    );
  }

  if (vista === "uso_ia") {
    const lista = [...cuentas].sort((a, b) => b.mensajesIaMes - a.mensajesIaMes);
    const total = cuentas.reduce((s, c) => s + c.mensajesIaMes, 0);
    const cerca = cuentas.filter((c) => c.limiteMes && c.mensajesIaMes / c.limiteMes >= 0.8).length;
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <Tarjeta titulo="Respuestas de la IA este mes" valor={num(total)} />
          <Tarjeta titulo="Cuentas con IA activa" valor={num(cuentas.filter((c) => c.iaActiva).length)} />
          <Tarjeta titulo="Cerca del límite (80 % o más)" valor={num(cerca)} nota="Candidatas a subir de plan" />
        </div>
        <Tabla
          cabecera={["Cuenta", "Plan", "Respuestas", "Del límite"]}
          vacio="Todavía no hay cuentas."
          filas={lista.map((c) => [
            <span key="n" className="font-medium">{c.nombre}</span>,
            PLAN[c.plan] ?? c.plan,
            c.limiteMes ? `${num(c.mensajesIaMes)} / ${num(c.limiteMes)}` : num(c.mensajesIaMes),
            <Barra key="b" usado={c.mensajesIaMes} limite={c.limiteMes} />,
          ])}
        />
      </div>
    );
  }

  if (vista === "costes") {
    const ingresos = deClientes.filter((c) => c.estadoPago === "activa" && !c.cortesia).reduce((s, c) => s + c.precioMes, 0);
    const coste = cuentas.reduce((s, c) => s + c.costeEstimadoMes, 0);
    const lista = [...cuentas].sort((a, b) => b.costeEstimadoMes - a.costeEstimadoMes);
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <Tarjeta titulo="Ingreso mensual (MRR)" valor={eur(ingresos)} />
          <Tarjeta titulo="Coste estimado de IA este mes" valor={eur(coste, 2)} nota="Estimación alta: 0,01 € por respuesta" />
          <Tarjeta titulo="Margen sobre la IA" valor={ingresos > 0 ? `${Math.round(((ingresos - coste) / ingresos) * 100)} %` : "—"} />
        </div>
        <p className="text-xs text-muted-foreground">
          No incluye Zernio (2 cuentas gratis; luego 6 $, 3 $ o 1 $ por cuenta y mes según volumen), Vercel, Supabase ni
          la comisión de Stripe.
        </p>
        <Tabla
          cabecera={["Cuenta", "Paga al mes", "Coste IA (est.)", "Margen"]}
          vacio="Todavía no hay cuentas."
          filas={lista.map((c) => {
            const paga = c.cortesia || c.estadoPago !== "activa" ? 0 : c.precioMes;
            return [
              <span key="n" className="font-medium">{c.nombre}</span>,
              eur(paga),
              eur(c.costeEstimadoMes, 2),
              paga > 0 ? eur(paga - c.costeEstimadoMes, 2) : "—",
            ];
          })}
        />
      </div>
    );
  }

  if (vista === "canales") {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tarjeta titulo="Con Instagram" valor={num(cuentas.filter((c) => c.instagram).length)} />
          <Tarjeta titulo="Con Facebook" valor={num(cuentas.filter((c) => c.facebook).length)} />
          <Tarjeta titulo="Campañas de palabra clave" valor={num(cuentas.reduce((s, c) => s + c.campanas, 0))} />
          <Tarjeta titulo="Entregas (30 días)" valor={num(cuentas.reduce((s, c) => s + c.entregas30, 0))} />
        </div>
        <Tabla
          cabecera={["Cuenta", "Instagram", "Facebook", "IA", "Campañas", "Entregas 30 d"]}
          vacio="Todavía no hay cuentas."
          filas={cuentas.map((c) => [
            <span key="n" className="font-medium">{c.nombre}</span>,
            c.instagram ? "Sí" : "—",
            c.facebook ? "Sí" : "—",
            c.iaActiva ? "Activa" : "Apagada",
            num(c.campanas),
            num(c.entregas30),
          ])}
        />
      </div>
    );
  }

  // acompanamiento
  const piden = deClientes.filter((c) => !c.acompanamiento && c.acompanamientoSolicitado);
  const con = deClientes.filter((c) => c.acompanamiento);
  return (
    <div className="space-y-4">
      <AltasPendientes />
      <h3 className="text-sm font-semibold">Piden llamada de acompañamiento</h3>
      <Tabla
        cabecera={["Cuenta", "Plan", "Desde"]}
        vacio="Nadie ha pedido llamada."
        filas={piden.map((c) => [
          <span key="n" className="font-medium">{c.nombre}</span>,
          PLAN[c.plan] ?? c.plan,
          c.acompanamientoSolicitado ? new Date(c.acompanamientoSolicitado).toLocaleDateString("es-ES") : "—",
        ])}
      />
      <h3 className="text-sm font-semibold">Con acompañamiento</h3>
      <Tabla
        cabecera={["Cuenta", "Plan", "Estado"]}
        vacio="Ninguna cuenta con acompañamiento todavía."
        filas={con.map((c) => [<span key="n" className="font-medium">{c.nombre}</span>, PLAN[c.plan] ?? c.plan, <Estado key="e" c={c} />])}
      />
    </div>
  );
}
