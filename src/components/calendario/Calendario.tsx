"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { addDays, addWeeks, format, isSameDay, startOfWeek } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarCheck, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/PageHeader";
import { NuevaCita } from "./NuevaCita";
import { ConectarCalendarios } from "./ConectarCalendarios";
import { TiposCalendario } from "./TiposCalendario";
import { cn } from "@/lib/utils";

export interface Cita {
  id: string;
  titulo: string;
  inicio: string;
  fin: string | null;
  estado: string;
  origen: string;
  calendario: string | null;
  notas: string | null;
  contactId: string | null;
  contacto: string | null;
}

const HORA_INICIO = 9;
const HORA_FIN = 22;
const ALTO_HORA = 48;

const COLOR_ESTADO: Record<string, string> = {
  confirmada: "bg-primary/15 border-primary text-foreground",
  realizada: "bg-emerald-500/15 border-emerald-500 text-foreground",
  no_asistio: "bg-amber-500/15 border-amber-500 text-foreground",
  cancelada: "bg-muted border-muted-foreground/40 text-muted-foreground line-through",
};

export function Calendario({ esAdmin }: { esAdmin: boolean }) {
  const [semana, setSemana] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  const [citas, setCitas] = useState<Cita[]>([]);
  const [nueva, setNueva] = useState(false);
  const [elegida, setElegida] = useState<Cita | null>(null);
  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(semana, i)), [semana]);

  const cargar = useCallback(async () => {
    const q = new URLSearchParams({ desde: semana.toISOString(), hasta: addDays(semana, 7).toISOString() });
    const r = await fetch(`/api/citas?${q}`, { cache: "no-store" });
    if (r.ok) setCitas((await r.json()).citas);
  }, [semana]);

  useEffect(() => {
    void cargar();
    const t = setInterval(() => void cargar(), 20_000);
    return () => clearInterval(t);
  }, [cargar]);

  const activas = citas.filter((c) => c.estado !== "cancelada");
  const hoy = new Date();

  async function cambiarEstado(c: Cita, estado: string) {
    const r = await fetch(`/api/citas/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ estado }),
    });
    if (r.ok) {
      setElegida(null);
      void cargar();
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Calendario"
        subtitle="Las llamadas que agenda tu setter y las que apuntas tú"
        stats={[{ label: "Llamadas esta semana", value: activas.length }]}
        actions={
          <Button onClick={() => setNueva(true)} size="sm">
            <Plus className="size-4" /> Nueva cita
          </Button>
        }
      />

      <div id="cal-nav" className="flex items-center gap-2 px-1">
        <Button variant="outline" size="icon" aria-label="Semana anterior" onClick={() => setSemana((s) => addWeeks(s, -1))}>
          <ChevronLeft className="size-4" />
        </Button>
        <Button variant="outline" size="sm" onClick={() => setSemana(startOfWeek(new Date(), { weekStartsOn: 1 }))}>
          Hoy
        </Button>
        <Button variant="outline" size="icon" aria-label="Semana siguiente" onClick={() => setSemana((s) => addWeeks(s, 1))}>
          <ChevronRight className="size-4" />
        </Button>
        <span className="ml-2 text-sm font-medium">
          {format(semana, "d MMM", { locale: es })} – {format(addDays(semana, 6), "d MMM yyyy", { locale: es })}
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <div className="grid min-w-[760px]" style={{ gridTemplateColumns: "52px repeat(7, 1fr)" }}>
          <div />
          {dias.map((d) => (
            <div key={d.toISOString()} className={cn("border-b border-l px-2 py-2 text-center text-xs", isSameDay(d, hoy) && "bg-primary/10")}>
              <div className="uppercase text-muted-foreground">{format(d, "EEE", { locale: es })}</div>
              <div className={cn("text-lg font-semibold", isSameDay(d, hoy) && "text-primary")}>{format(d, "d")}</div>
            </div>
          ))}

          <div className="relative" style={{ height: (HORA_FIN - HORA_INICIO) * ALTO_HORA }}>
            {Array.from({ length: HORA_FIN - HORA_INICIO }, (_, i) => (
              <div key={i} className="absolute right-1 -translate-y-2 text-[10px] text-muted-foreground" style={{ top: i * ALTO_HORA }}>
                {i === 0 ? "" : `${HORA_INICIO + i}:00`}
              </div>
            ))}
          </div>
          {dias.map((d) => (
            <div key={d.toISOString()} className="relative border-l" style={{ height: (HORA_FIN - HORA_INICIO) * ALTO_HORA }}>
              {Array.from({ length: HORA_FIN - HORA_INICIO }, (_, i) => (
                <div key={i} className="absolute inset-x-0 border-t border-dashed border-border/60" style={{ top: i * ALTO_HORA }} />
              ))}
              {citas
                .filter((c) => isSameDay(new Date(c.inicio), d))
                .map((c) => {
                  const ini = new Date(c.inicio);
                  const fin = c.fin ? new Date(c.fin) : new Date(ini.getTime() + 30 * 60_000);
                  const desde = Math.max(ini.getHours() + ini.getMinutes() / 60, HORA_INICIO);
                  const horas = Math.max((fin.getTime() - ini.getTime()) / 3_600_000, 0.5);
                  return (
                    <button
                      key={c.id}
                      onClick={() => setElegida(c)}
                      className={cn(
                        "absolute inset-x-1 overflow-hidden rounded-md border-l-4 px-1.5 py-1 text-left text-[11px] leading-tight shadow-sm transition hover:brightness-110",
                        COLOR_ESTADO[c.estado] ?? COLOR_ESTADO.confirmada
                      )}
                      style={{ top: (desde - HORA_INICIO) * ALTO_HORA + 1, height: Math.max(horas * ALTO_HORA - 2, 42) }}
                    >
                      <div className="font-semibold">{format(ini, "HH:mm")} · {c.contacto ?? c.titulo}</div>
                      <div className="truncate opacity-80">{c.calendario ?? c.titulo}</div>
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
      </div>

      {elegida && (
        <div className="rounded-xl border bg-card p-4">
          <div className="flex items-start gap-3">
            <CalendarCheck className="mt-0.5 size-5 text-primary" />
            <div className="flex-1">
              <div className="font-semibold">{elegida.titulo}</div>
              <div className="text-sm text-muted-foreground first-letter:uppercase">
                {format(new Date(elegida.inicio), "EEEE d 'de' MMMM, HH:mm", { locale: es })}
                {elegida.origen === "ghl" ? " · desde GoHighLevel" : ""}
              </div>
              {elegida.contactId && (
                <Link href={`/contacts/${elegida.contactId}`} className="text-sm text-primary underline">
                  Ver ficha de {elegida.contacto}
                </Link>
              )}
              {elegida.notas && <p className="mt-2 text-sm">{elegida.notas}</p>}
            </div>
            <Button variant="ghost" size="sm" onClick={() => setElegida(null)}>Cerrar</Button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => cambiarEstado(elegida, "realizada")}>Se hizo</Button>
            <Button size="sm" variant="outline" onClick={() => cambiarEstado(elegida, "no_asistio")}>No se presentó</Button>
            <Button size="sm" variant="outline" onClick={() => cambiarEstado(elegida, "cancelada")}>Cancelada</Button>
            {elegida.estado !== "confirmada" && (
              <Button size="sm" variant="outline" onClick={() => cambiarEstado(elegida, "confirmada")}>Volver a confirmada</Button>
            )}
          </div>
        </div>
      )}

      <ConectarCalendarios esAdmin={esAdmin} onCitasNuevas={() => void cargar()} />
      <TiposCalendario esAdmin={esAdmin} />
      <NuevaCita abierta={nueva} onCerrar={() => setNueva(false)} onCreada={() => void cargar()} />
    </div>
  );
}
