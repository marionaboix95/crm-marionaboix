import { Bot, MessagesSquare, Hourglass } from "lucide-react";
import { pct, tasaIa, tasaTotal, variacion, variacionPuntos } from "@/lib/metricas-reglas";
import type { Resultados } from "@/lib/metricas-setting";
import { cambio, num, porc, type CambioVista } from "./formato";
import { Cambio } from "./Cambio";

interface Pequena {
  t: string;
  v: string;
  ayuda: string;
  c?: CambioVista | null;
  pie?: string;
}

/**
 * «Tu periodo»: las dos tasas grandes arriba y cuatro cifras debajo, cada una con su
 * flecha frente al periodo anterior de la misma duracion.
 */
export function Tarjetas({ r }: { r: Resultados }) {
  const { actual: a, anterior: b } = r;
  const grandes = [
    {
      t: "Tasa de tu IA",
      icono: Bot,
      v: porc(tasaIa(a)),
      ayuda: "De las personas que responden, cuántas acaban agendando. Mide cómo trabaja tu IA.",
      c: cambio(variacionPuntos(tasaIa(a), tasaIa(b)), "pts"),
      clase: "bg-primary/5 border-primary/20",
      color: "text-primary",
    },
    {
      t: "Tasa de conversaciones totales",
      icono: MessagesSquare,
      v: porc(tasaTotal(a)),
      ayuda: "De todas las conversaciones que entran, cuántas agendan. Incluye a quien nunca contesta.",
      c: cambio(variacionPuntos(tasaTotal(a), tasaTotal(b)), "pts"),
      clase: "bg-muted/40",
      color: "",
    },
  ];
  const pequenas: Pequena[] = [
    { t: "Conversaciones nuevas", v: num(a.entraron), ayuda: "Empezaron en el periodo", c: cambio(variacion(a.entraron, b.entraron)) },
    { t: "Contestó tu IA", v: num(a.contestoIa), ayuda: "Conversaciones con alguna respuesta de la IA", pie: `${porc(pct(a.contestoIa, a.entraron))} de las conversaciones` },
    { t: "Enlaces enviados", v: num(a.propuesta), ayuda: "Recibieron el enlace de agenda", c: cambio(variacion(a.propuesta, b.propuesta)) },
    {
      t: "Agendados",
      v: num(r.agendasPeriodo.actual),
      ayuda: "Llamadas reservadas en el periodo",
      c: cambio(variacion(r.agendasPeriodo.actual, r.agendasPeriodo.anterior)),
      pie: a.pagaron ? `${num(a.pagaron)} ya pagaron` : undefined,
    },
  ];
  return (
    <div className="rounded-xl border p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-medium">Tu periodo</p>
        <span className="flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
          <Hourglass className="h-3 w-3" /> Hasta hoy · {r.dias} días
        </span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {grandes.map((g) => (
          <div key={g.t} title={g.ayuda} className={`rounded-lg border px-3 py-2.5 ${g.clase}`}>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <g.icono className="h-3.5 w-3.5" /> {g.t}
            </p>
            <p className={`text-3xl font-semibold tabular-nums ${g.color}`}>{g.v}</p>
            <Cambio c={g.c} />
          </div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {pequenas.map((x) => (
          <div key={x.t} title={x.ayuda} className="px-1 py-1.5">
            <p className="text-xs text-muted-foreground">{x.t}</p>
            <p className="text-lg font-semibold tabular-nums">{x.v}</p>
            <Cambio c={x.c} />
            {x.pie && <p className="text-[11px] text-muted-foreground">{x.pie}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
