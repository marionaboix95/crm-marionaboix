import { CalendarCheck, MessageSquare, MessageCircleReply, RefreshCw, Sparkles, UserPlus } from "lucide-react";
import type { InformeSemanal as Informe } from "@/lib/informe";

const num = (n: number) => new Intl.NumberFormat("es", { useGrouping: "always" }).format(n);

/** Lo que hizo el setter en los ultimos 7 dias (panel principal). */
export function InformeSemanal({ informe }: { informe: Informe }) {
  const datos = [
    { icono: MessageSquare, t: "Conversaciones atendidas", v: informe.conversaciones },
    { icono: Sparkles, t: "Respuestas de la IA", v: informe.respuestas },
    { icono: RefreshCw, t: "Seguimientos", v: informe.seguimientos },
    { icono: UserPlus, t: "Contactos nuevos", v: informe.contactosNuevos },
    { icono: CalendarCheck, t: "Llamadas agendadas", v: informe.agendas },
    { icono: MessageCircleReply, t: "Comentarios a privado", v: informe.comentarios },
  ];
  return (
    <section id="informe" className="rounded-2xl border bg-card p-4 md:p-5 shadow-sm scroll-mt-20">
      <h2 className="font-semibold">Tu setter esta semana</h2>
      <p className="text-sm text-muted-foreground">Últimos 7 días. Cada lunes te llega este resumen.</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {datos.map(({ icono: Icono, t, v }) => (
          <div key={t} className="rounded-xl border px-3 py-2">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Icono className="h-3.5 w-3.5" /> {t}
            </p>
            <p className="text-xl font-semibold tabular-nums">{num(v)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
