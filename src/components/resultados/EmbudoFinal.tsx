import type { Embudo } from "@/lib/metricas-reglas";
import { pct } from "@/lib/metricas-reglas";
import { num, porc } from "./formato";

/** Embudo de conversaciones del periodo: entraron -> respondieron -> propuesta -> agendaron -> pagaron. */
export function EmbudoFinal({ e }: { e: Embudo }) {
  const pasos = [
    { t: "Entraron", v: e.entraron, color: "bg-slate-500", ayuda: "Conversaciones nuevas del periodo" },
    { t: "Respondieron", v: e.respondieron, color: "bg-emerald-600", ayuda: "Escribieron después de nuestro primer mensaje (o agendaron)" },
    { t: "Propuesta", v: e.propuesta, color: "bg-sky-600", ayuda: "Recibieron el enlace de agenda" },
    { t: "Agendaron", v: e.agendados, color: "bg-primary", ayuda: "Reservaron la llamada" },
    { t: "Pagaron", v: e.pagaron, color: "bg-amber-500", ayuda: "Compraron (Hotmart, Stripe, GHL o a mano)" },
  ];
  const max = Math.max(1, e.entraron);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
      {pasos.map((p, i) => {
        const delAnterior = i > 0 ? pct(p.v, pasos[i - 1].v) : null;
        return (
          <div key={p.t} className="relative rounded-xl border p-3" title={p.ayuda}>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-xs text-muted-foreground">{p.t}</p>
              {i > 0 && <span className="text-[11px] font-medium tabular-nums text-muted-foreground">{porc(delAnterior)}</span>}
            </div>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{num(p.v)}</p>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className={`h-full rounded-full ${p.color}`} style={{ width: `${Math.max(p.v > 0 ? 3 : 0, (p.v / max) * 100)}%` }} />
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">{porc(pct(p.v, e.entraron))} del total</p>
          </div>
        );
      })}
    </div>
  );
}
