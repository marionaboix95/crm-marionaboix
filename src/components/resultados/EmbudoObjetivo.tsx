import { pct, variacion } from "@/lib/metricas-reglas";
import type { Llamadas, Resultados } from "@/lib/metricas-setting";
import { cambio, num, porc } from "./formato";
import { Cambio } from "./Cambio";

interface Paso {
  t: string;
  v: number;
  antes: number;
  color: string;
  ayuda: string;
}

const asistencia = (l: Llamadas) => pct(l.realizadas, l.realizadas + l.noAsistio);

/**
 * Embudo de llamadas segun el objetivo:
 *   call setting: entraron -> respondieron -> setting agendado -> setting hecho -> paso al closer -> cierre hecho -> pagaron
 *   closing:      entraron -> respondieron -> cualificados -> cierre agendado -> cierre hecho -> pagaron
 */
export function EmbudoObjetivo({ r }: { r: Resultados }) {
  const { llamadas: l, actual: a, anterior: b } = r;
  const x = l.actual;
  const y = l.anterior;
  const pasos: Paso[] =
    l.vista === "setting"
      ? [
          { t: "Entraron", v: a.entraron, antes: b.entraron, color: "bg-slate-500", ayuda: "Conversaciones nuevas del periodo" },
          { t: "Respondieron", v: a.respondieron, antes: b.respondieron, color: "bg-emerald-600", ayuda: "Hubo conversación" },
          { t: "Setting agendado", v: x.settingAgendado, antes: y.settingAgendado, color: "bg-sky-600", ayuda: "Reservaron la llamada de call setting" },
          { t: "Setting hecho", v: x.settingHecho, antes: y.settingHecho, color: "bg-sky-700", ayuda: "La llamada de call setting se hizo" },
          { t: "Pasó al closer", v: x.pasoCloser, antes: y.pasoCloser, color: "bg-violet-600", ayuda: "Después del setting reservó en un calendario de closing (o se marcó «pasa al closer»)" },
          { t: "Cierre hecho", v: x.cierreHecho, antes: y.cierreHecho, color: "bg-primary", ayuda: "La llamada con el closer se hizo" },
          { t: "Pagaron", v: x.pagaron, antes: y.pagaron, color: "bg-amber-500", ayuda: "Compraron (Stripe, Hotmart, GHL o a mano)" },
        ]
      : [
          { t: "Entraron", v: a.entraron, antes: b.entraron, color: "bg-slate-500", ayuda: "Conversaciones nuevas del periodo" },
          { t: "Respondieron", v: a.respondieron, antes: b.respondieron, color: "bg-emerald-600", ayuda: "Hubo conversación" },
          { t: "Cualificados", v: x.cualificados, antes: y.cualificados, color: "bg-sky-600", ayuda: "La IA les hizo todas las preguntas y dijeron que sí a invertir" },
          { t: "Cierre agendado", v: x.cierreAgendado, antes: y.cierreAgendado, color: "bg-violet-600", ayuda: "Reservaron la llamada de closing" },
          { t: "Cierre hecho", v: x.cierreHecho, antes: y.cierreHecho, color: "bg-primary", ayuda: "La llamada con el closer se hizo" },
          { t: "Pagaron", v: x.pagaron, antes: y.pagaron, color: "bg-amber-500", ayuda: "Compraron (Stripe, Hotmart, GHL o a mano)" },
        ];
  const max = Math.max(1, a.entraron);
  const asist = l.vista === "setting" ? l.asistencia.setting : l.asistencia.closing;
  const extras =
    l.vista === "setting"
      ? [
          { t: "Asistencia al setting", v: porc(asistencia(l.asistencia.setting)), pie: `${num(l.asistencia.setting.realizadas)} hechos · ${num(l.asistencia.setting.noAsistio)} no vinieron` },
          { t: "Pasan al closer", v: porc(pct(x.pasoCloser, x.settingHecho)), pie: "De los settings hechos. Mide la calidad de los leads de tu IA" },
          { t: "Asistencia al cierre", v: porc(asistencia(l.asistencia.closing)), pie: `${num(l.asistencia.closing.realizadas)} hechos · ${num(l.asistencia.closing.noAsistio)} no vinieron` },
        ]
      : [
          { t: "Descartados por la IA", v: num(x.descartados), pie: "No querían invertir: no ocuparon agenda del closer" },
          { t: "Asistencia al cierre", v: porc(asistencia(asist)), pie: `${num(asist.realizadas)} hechos · ${num(asist.noAsistio)} no vinieron` },
          { t: "Cierre en llamada", v: porc(pct(x.pagaron, x.cierreHecho)), pie: "Ventas ÷ cierres hechos" },
        ];

  return (
    <div className="space-y-3">
      <div className={`grid grid-cols-2 gap-2 sm:grid-cols-3 ${pasos.length === 7 ? "lg:grid-cols-7" : "lg:grid-cols-6"}`}>
        {pasos.map((p, i) => (
          <div key={p.t} className="rounded-xl border p-3" title={p.ayuda}>
            <p className="truncate text-xs text-muted-foreground">{p.t}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{num(p.v)}</p>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className={`h-full rounded-full ${p.color}`} style={{ width: `${Math.max(p.v > 0 ? 3 : 0, (p.v / max) * 100)}%` }} />
            </div>
            <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">{i > 0 ? `${porc(pct(p.v, pasos[i - 1].v))} del anterior` : "100 %"}</p>
            <Cambio c={cambio(variacion(p.v, p.antes))} />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {extras.map((e) => (
          <div key={e.t} className="rounded-lg bg-muted/50 px-3 py-2">
            <p className="text-[11px] text-muted-foreground">{e.t}</p>
            <p className="font-semibold tabular-nums">{e.v}</p>
            <p className="text-[11px] text-muted-foreground">{e.pie}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
