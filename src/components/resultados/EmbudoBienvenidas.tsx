import { Bot } from "lucide-react";
import type { Embudo } from "@/lib/metricas-reglas";
import { pct } from "@/lib/metricas-reglas";
import { num, porc } from "./formato";

/** Outbound: a quien escribimos primero y hasta donde llego. */
export function EmbudoBienvenidas({ e }: { e: Embudo }) {
  if (e.entraron === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Aún no hay conversaciones que empezaras tú. Cuentan las bienvenidas a seguidores nuevos y los mensajes privados de las palabras clave.
      </p>
    );
  }
  const filas = [
    { t: "Primer mensaje enviado", v: e.entraron, nota: "" },
    { t: "Respondieron", v: e.respondieron, nota: `${num(e.entraron - e.respondieron)} no contestan` },
    { t: "Siguieron hablando", v: e.continuadas, nota: `${num(e.seQuedan)} se quedan en 1 o 2 mensajes`, ia: true },
    { t: "Enlace enviado", v: e.propuesta, nota: "" },
    { t: "Agendaron", v: e.agendados, nota: "" },
  ];
  return (
    <div className="space-y-2">
      {filas.map((f) => (
        <div key={f.t}>
          {f.ia && (
            <p className="mb-1 flex items-center gap-1 text-[11px] font-medium text-primary">
              <Bot className="h-3 w-3" /> Aquí entra tu IA
            </p>
          )}
          <div className="flex items-center gap-3">
            <p className="w-40 shrink-0 text-xs text-muted-foreground">{f.t}</p>
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-violet-500" style={{ width: `${Math.max(f.v > 0 ? 2 : 0, (f.v / e.entraron) * 100)}%` }} />
            </div>
            <p className="w-12 text-right text-sm font-semibold tabular-nums">{num(f.v)}</p>
            <p className="w-14 text-right text-[11px] tabular-nums text-muted-foreground">{porc(pct(f.v, e.entraron))}</p>
          </div>
          {f.nota && <p className="ml-40 pl-3 text-[11px] text-muted-foreground">↳ {f.nota}</p>}
        </div>
      ))}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-primary/5 px-3 py-2">
          <p className="text-[11px] text-muted-foreground">Tasa de la IA (agendan ÷ responden)</p>
          <p className="font-semibold tabular-nums">{porc(pct(e.agendados, e.respondieron))}</p>
        </div>
        <div className="rounded-lg bg-muted px-3 py-2">
          <p className="text-[11px] text-muted-foreground">Tasa del embudo (agendan ÷ enviados)</p>
          <p className="font-semibold tabular-nums">{porc(pct(e.agendados, e.entraron))}</p>
        </div>
      </div>
    </div>
  );
}
