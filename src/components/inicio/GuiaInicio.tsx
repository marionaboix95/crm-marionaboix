"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Check, Clock, Loader2, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useConectarCanal } from "@/components/settings/useConectarCanal";
import { Pendientes } from "./Pendientes";

interface Paso {
  id: string;
  titulo: string;
  texto: string;
  enlace: string;
  boton: string;
  hecho: boolean;
  omitido: boolean;
  omitible: boolean;
  minutos: number;
  progreso?: string;
}
interface Estado {
  pasos: Paso[];
  hechos: number;
  total: number;
  porcentaje: number;
  completada: boolean;
  puedeActivar: boolean;
  faltaParaActivar: string[];
}

function Rueda({ pct }: { pct: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 120 120" className="h-32 w-32 -rotate-90" aria-label={`${pct}% completado`}>
      <circle cx="60" cy="60" r={r} className="fill-none stroke-muted" strokeWidth="10" />
      <circle
        cx="60" cy="60" r={r}
        className="fill-none stroke-primary transition-all duration-700"
        strokeWidth="10" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c - (c * pct) / 100}
      />
      <text x="60" y="60" textAnchor="middle" dominantBaseline="central" className="rotate-90 origin-center fill-foreground text-[26px] font-semibold">
        {pct}%
      </text>
    </svg>
  );
}

const ACCION_OMITIR: Record<string, string> = { equipo: "omitir_equipo", facebook: "omitir_facebook" };

export function GuiaInicio({ esAdmin }: { esAdmin: boolean }) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/onboarding", { cache: "no-store" });
    if (r.ok) setEstado(await r.json());
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);
  // Instagram y Facebook se conectan aqui mismo, en una ventana, sin ir a Configuracion.
  const { conectar, conectando } = useConectarCanal(cargar);

  async function accion(a: string) {
    setOcupado(a);
    const r = await fetch("/api/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: a }) });
    const b = await r.json().catch(() => ({}));
    setOcupado(null);
    if (!r.ok) return toast.error(b.error ?? "No se pudo guardar");
    setEstado(b);
    if (a === "activar") toast.success("¡Tu setter de IA ya está contestando!");
    if (a === "pausar") toast.success("Setter pausado: ya no contesta. Lo puedes volver a activar aquí cuando quieras.");
  }

  if (!estado) return <p className="text-sm text-muted-foreground">Cargando...</p>;
  const minutosQuedan = estado.pasos.filter((p) => !p.hecho && !p.omitido).reduce((t, p) => t + p.minutos, 0);
  const siguiente = estado.pasos.find((p) => !p.hecho && !p.omitido);

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="rounded-2xl border bg-card p-6 shadow-sm flex flex-col sm:flex-row items-center gap-6">
        <Rueda pct={estado.porcentaje} />
        <div className="flex-1 text-center sm:text-left space-y-2">
          <h1 className="text-2xl font-semibold">
            {estado.porcentaje === 100 ? "¡Tu setter de IA está listo!" : "Monta tu setter de IA en menos de una hora"}
          </h1>
          <p className="text-muted-foreground">
            {estado.porcentaje === 100
              ? "Ya contesta solo en tus mensajes. Revisa sus conversaciones los primeros días y ajusta el cerebro si hace falta."
              : `Sigue estos pasos en orden. Llevas ${estado.hechos} de ${estado.total}.`}
          </p>
          {minutosQuedan > 0 && (
            <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
              <Clock className="h-4 w-4" /> Te quedan unos {minutosQuedan} minutos
            </p>
          )}
        </div>
      </div>

      {esAdmin && estado.pasos.some((p) => (p.id === "instagram" || p.id === "facebook") && p.hecho) && (
        <Pendientes
          activo={Boolean(estado.pasos.find((p) => p.id === "activar")?.hecho)}
          puedeActivar={estado.puedeActivar}
          alActivar={cargar}
        />
      )}

      <ol className="space-y-3">
        {estado.pasos.map((p, i) => {
          const listo = p.hecho || p.omitido;
          const esSiguiente = siguiente?.id === p.id;
          return (
            <li
              key={p.id}
              className={cn(
                "rounded-2xl border bg-card p-4 flex gap-4 items-start transition",
                esSiguiente && "border-primary ring-1 ring-primary",
                listo && "opacity-90"
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold",
                  p.hecho ? "bg-primary border-primary text-primary-foreground" : p.omitido ? "bg-muted" : "border-border"
                )}
              >
                {p.hecho ? <Check className="h-4 w-4" /> : i + 1}
              </span>
              <div className="flex-1 min-w-0 space-y-1">
                <p className="font-medium">
                  {p.titulo}
                  {p.omitido && <span className="ml-2 text-xs text-muted-foreground">(omitido)</span>}
                  {p.progreso && !p.hecho && <span className="ml-2 text-xs text-primary">{p.progreso}</span>}
                </p>
                <p className="text-sm text-muted-foreground">{p.texto}</p>
                {p.id === "activar" && !p.hecho && !estado.puedeActivar && (
                  <p className="text-xs text-amber-600">Antes te falta: {estado.faltaParaActivar.join(", ")}.</p>
                )}
                {p.id === "activar" && p.hecho && esAdmin && (
                  <div className="pt-2">
                    <Button size="sm" variant="outline" disabled={ocupado !== null} onClick={() => accion("pausar")} className="cursor-pointer">
                      {ocupado === "pausar" ? "Pausando..." : "Pausar mi setter"}
                    </Button>
                  </div>
                )}
                {listo && esAdmin && p.id !== "activar" && p.id !== "instagram" && p.id !== "facebook" && (
                  <div className="pt-2">
                    <Button size="sm" variant="outline" nativeButton={false} render={<Link href={p.enlace} />}>
                      {p.id === "pruebas" ? "Hacer más pruebas" : "Revisar"}
                    </Button>
                  </div>
                )}
                {!listo && esAdmin && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {p.id === "activar" ? (
                      <Button size="sm" disabled={!estado.puedeActivar || ocupado !== null} onClick={() => accion("activar")} className="cursor-pointer">
                        <Rocket className="h-4 w-4" /> {ocupado === "activar" ? "Activando..." : "Activar mi setter"}
                      </Button>
                    ) : p.id === "etapas" ? (
                      <>
                        <Button size="sm" disabled={ocupado !== null} onClick={() => accion("etapas_ok")} className="cursor-pointer">
                          Dejar las predeterminadas
                        </Button>
                        <Button size="sm" variant="outline" nativeButton={false} render={<Link href={p.enlace} />} onClick={() => void accion("etapas_ok")}>
                          {p.boton}
                        </Button>
                      </>
                    ) : p.id === "instagram" || p.id === "facebook" ? (
                      <Button
                        size="sm"
                        variant={esSiguiente ? "default" : "outline"}
                        disabled={conectando !== null}
                        onClick={() => void conectar(p.id as "instagram" | "facebook")}
                        className="cursor-pointer"
                      >
                        {conectando === p.id && <Loader2 className="h-4 w-4 animate-spin" />}
                        {conectando === p.id ? "Conectando..." : p.boton}
                      </Button>
                    ) : (
                      <Button size="sm" variant={esSiguiente ? "default" : "outline"} nativeButton={false} render={<Link href={p.enlace} />}>
                        {p.boton}
                      </Button>
                    )}
                    {p.omitible && (
                      <Button size="sm" variant="ghost" disabled={ocupado !== null} onClick={() => accion(ACCION_OMITIR[p.id])} className="cursor-pointer">
                        Omitir
                      </Button>
                    )}
                  </div>
                )}
              </div>
              <span className="hidden sm:block text-xs text-muted-foreground shrink-0">{p.minutos} min</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
