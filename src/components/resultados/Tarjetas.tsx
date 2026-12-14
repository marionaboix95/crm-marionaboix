import { pct, tasaIa, tasaTotal, variacion, variacionPuntos, COSTE_SETTER_MES } from "@/lib/metricas-reglas";
import type { Resultados } from "@/lib/metricas-setting";
import { cambio, dinero, num, porc } from "./formato";

interface Tarjeta {
  t: string;
  v: string;
  ayuda: string;
  c?: { texto: string; clase: string } | null;
  pie?: string;
  destacada?: boolean;
}

/** KPIs del periodo con la comparacion frente al anterior. */
export function Tarjetas({ r }: { r: Resultados }) {
  const { actual: a, anterior: b, ventas } = r;
  const tarjetas: Tarjeta[] = [
    { t: "Tasa de tu IA", v: porc(tasaIa(a)), ayuda: "De los que responden, cuántos agendan", c: cambio(variacionPuntos(tasaIa(a), tasaIa(b)), "pts"), destacada: true },
    { t: "Tasa total", v: porc(tasaTotal(a)), ayuda: "De todo lo que entra, cuánto agenda", c: cambio(variacionPuntos(tasaTotal(a), tasaTotal(b)), "pts") },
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
    {
      t: "Ventas generadas",
      v: dinero(ventas.importe, ventas.moneda),
      ayuda: "Pagos unidos a contactos de tu setter",
      c: cambio(variacion(ventas.importe, ventas.anterior)),
      pie: ventas.importe > 0
        ? `${(ventas.importe / ((COSTE_SETTER_MES * r.dias) / 30)).toFixed(1).replace(".", ",")}x lo que costaría un setter (1.500 €/mes)`
        : `${num(ventas.cantidad)} ventas`,
      destacada: true,
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
      {tarjetas.map((x) => (
        <div key={x.t} title={x.ayuda} className={`rounded-xl border px-3 py-2.5 ${x.destacada ? "bg-primary/5 border-primary/20" : ""}`}>
          <p className="text-xs text-muted-foreground">{x.t}</p>
          <p className="text-xl font-semibold tabular-nums">{x.v}</p>
          {x.c && <p className={`text-[11px] ${x.c.clase}`}>{x.c.texto}</p>}
          {x.pie && <p className="text-[11px] text-muted-foreground">{x.pie}</p>}
        </div>
      ))}
    </div>
  );
}
