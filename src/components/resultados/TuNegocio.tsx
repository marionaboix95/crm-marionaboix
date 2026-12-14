import Link from "next/link";
import { Euro, Receipt, UserCheck, Handshake, Gem, TrendingUp, Zap, CalendarClock } from "lucide-react";
import { pct, variacion, variacionPuntos } from "@/lib/metricas-reglas";
import type { Llamadas, Resultados } from "@/lib/metricas-setting";
import { cambio, dinero, num, porc, type CambioVista } from "./formato";
import { Cambio } from "./Cambio";

/** Asistencia: de las llamadas que ya pasaron y estan marcadas, cuantas se hicieron. */
const asistencia = (l: Llamadas) => pct(l.realizadas, l.realizadas + l.noAsistio);
const div = (a: number, b: number) => (b > 0 ? a / b : null);

function minutos(m: number | null): string {
  if (m === null) return "—";
  if (m < 1) return `${Math.max(1, Math.round(m * 60))} s`;
  if (m < 60) return `${String(Math.round(m * 10) / 10).replace(".", ",")} min`;
  return `${String(Math.round((m / 60) * 10) / 10).replace(".", ",")} h`;
}
function diasTexto(d: number | null): string {
  if (d === null) return "—";
  if (d < 1) return `${Math.max(1, Math.round(d * 24))} h`;
  return `${String(Math.round(d * 10) / 10).replace(".", ",")} días`;
}
/** Diferencia redondeada a un decimal (para minutos y dias). */
const resta = (a: number | null, b: number | null) => (a === null || b === null ? null : Math.round((a - b) * 10) / 10);

interface Cifra {
  t: string;
  icono: typeof Euro;
  v: string;
  ayuda: string;
  c?: CambioVista | null;
  pie?: string;
  destacada?: boolean;
}

/**
 * «Tu negocio»: lo que el setter convierte en dinero. Solo datos reales del CRM
 * (ventas unidas a contactos, citas del calendario y el precio de su plan).
 */
export function TuNegocio({ r }: { r: Resultados }) {
  const { ventas: v, negocio: ng, agendasPeriodo: ag } = r;
  const la = ng.llamadas.actual;
  const lb = ng.llamadas.anterior;
  const ticket = div(v.importe, v.cantidad);
  const ticketPrev = div(v.anterior, v.cantidadAnterior);
  const porAgenda = div(v.importe, ag.actual);
  const porAgendaPrev = div(v.anterior, ag.anterior);
  const cierre = pct(v.cantidad, la.realizadas);
  const cierrePrev = pct(v.cantidadAnterior, lb.realizadas);
  // Retorno: ingresos del periodo frente a lo que cuesta el plan en esos mismos dias.
  const costePeriodo = ng.planMes !== null ? Math.round(ng.planMes * 100 * (r.dias / 30)) : null;
  const retorno = costePeriodo ? v.importe / costePeriodo : null;

  const cifras: Cifra[] = [
    {
      t: "Ingresos generados",
      icono: Euro,
      v: dinero(v.importe, v.moneda),
      ayuda: "Pagos (Stripe, Hotmart, GHL o marcados a mano) de contactos que pasaron por tu setter",
      c: cambio(variacion(v.importe, v.anterior)),
      pie: `${num(v.cantidad)} ${v.cantidad === 1 ? "venta" : "ventas"}`,
      destacada: true,
    },
    {
      t: "Retorno de Settervia",
      icono: TrendingUp,
      v: retorno === null ? "—" : `${String(Math.round(retorno * 10) / 10).replace(".", ",")}x`,
      ayuda: "Cuántas veces recuperas lo que pagas de plan en este periodo",
      pie:
        ng.planMes === null
          ? "Sale cuando tengas un plan de pago"
          : `Tu plan: ${dinero(Math.round(ng.planMes * 100))}/mes`,
      destacada: true,
    },
    {
      t: "Ticket medio",
      icono: Receipt,
      v: ticket === null ? "—" : dinero(Math.round(ticket), v.moneda),
      ayuda: "Ingresos ÷ número de ventas",
      c: ticket !== null && ticketPrev !== null ? cambio(variacion(ticket, ticketPrev)) : null,
    },
    {
      t: "Valor de cada agenda",
      icono: Gem,
      v: porAgenda === null ? "—" : dinero(Math.round(porAgenda), v.moneda),
      ayuda: "Ingresos ÷ llamadas agendadas: lo que vale de media cada llamada que agenda tu IA",
      c: porAgenda !== null && porAgendaPrev !== null ? cambio(variacion(porAgenda, porAgendaPrev)) : null,
    },
    {
      t: "Asistencia a las llamadas",
      icono: UserCheck,
      v: porc(asistencia(la)),
      ayuda: "De las llamadas que ya han pasado, cuántas se hicieron (frente a las que no se presentaron)",
      c: cambio(variacionPuntos(asistencia(la), asistencia(lb)), "pts"),
      pie: `${num(la.realizadas)} hechas · ${num(la.noAsistio)} no vinieron · ${num(la.canceladas)} canceladas`,
    },
    {
      t: "Cierre en llamada",
      icono: Handshake,
      v: porc(cierre),
      ayuda: "Ventas ÷ llamadas hechas en el periodo",
      c: cambio(variacionPuntos(cierre, cierrePrev), "pts"),
    },
    {
      t: "Primera respuesta de la IA",
      icono: Zap,
      v: minutos(ng.primeraRespuestaMin.actual),
      ayuda: "Tiempo típico (mediana) entre el primer mensaje del lead y la primera respuesta de tu IA",
      c: cambio(resta(ng.primeraRespuestaMin.actual, ng.primeraRespuestaMin.anterior), "min", true),
    },
    {
      t: "Hasta agendar",
      icono: CalendarClock,
      v: diasTexto(ng.diasHastaAgendar.actual),
      ayuda: "Tiempo típico (mediana) desde que empieza la conversación hasta que reserva la llamada",
      c: cambio(resta(ng.diasHastaAgendar.actual, ng.diasHastaAgendar.anterior), "días", true),
    },
  ];

  return (
    <div className="rounded-xl border p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">Tu negocio</p>
          <p className="text-xs text-muted-foreground">Lo que tus conversaciones se convierten en llamadas y en dinero.</p>
        </div>
        {la.sinMarcar > 0 && (
          <Link href="/calendario" className="text-xs text-primary underline">
            {num(la.sinMarcar)} {la.sinMarcar === 1 ? "llamada pasada sin marcar" : "llamadas pasadas sin marcar"}: márcalas para que la asistencia sea exacta
          </Link>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cifras.map((x) => (
          <div key={x.t} title={x.ayuda} className={`rounded-lg border px-3 py-2.5 ${x.destacada ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30" : ""}`}>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <x.icono className="h-3.5 w-3.5" /> {x.t}
            </p>
            <p className="text-xl font-semibold tabular-nums">{x.v}</p>
            <Cambio c={x.c} />
            {x.pie && <p className="text-[11px] text-muted-foreground">{x.pie}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
