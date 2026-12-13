"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Hammer, Loader2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Props {
  recarga: {
    cantidad: number;
    precio: number;
    topeMaximo: number;
    /** false si el plan no permite recargas (sin plan de pago). */
    disponible: boolean;
    /** Plan siguiente, para decir cuando sale mejor subir que recargar. */
    siguiente: { nombre: string; precio: number; mensajesMes: number } | null;
    auto: boolean;
    tope: number;
  };
  montaje: { activo: boolean; precio: number; nombre: string; descripcion: string; estado: string | null };
  extra: number;
  pagosActivos: boolean;
  puedeGestionar: boolean;
  tieneSuscripcion: boolean;
}

const num = (n: number) => new Intl.NumberFormat("es", { useGrouping: "always" }).format(n);

/** Respuestas extra (a mano o automaticas con tope) y montaje express, en «Mi plan». */
export function RecargasYMontaje({ recarga, montaje, extra, pagosActivos, puedeGestionar, tieneSuscripcion }: Props) {
  const [auto, setAuto] = useState(recarga.auto);
  const [tope, setTope] = useState(recarga.tope);
  const [ocupado, setOcupado] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("recarga") === "ok") toast.success("¡Listo! Tienes 1.000 respuestas más este mes.");
    if (q.get("montaje") === "ok") toast.success("¡Pagado! Te escribimos en menos de 24 h para montarlo.");
  }, []);

  async function pagar(ruta: string, cuerpo?: object) {
    setOcupado(ruta);
    const r = await fetch(ruta, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo ?? {}) });
    const b = await r.json().catch(() => ({}));
    setOcupado(null);
    if (!r.ok || !b.url) return toast.error(b.error ?? "No se pudo abrir el pago");
    window.location.assign(b.url);
  }

  async function guardarAuto(nuevoAuto: boolean, nuevoTope: number) {
    setOcupado("auto");
    const r = await fetch("/api/plan/recarga", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ auto: nuevoAuto, tope: nuevoTope }),
    });
    setOcupado(null);
    if (!r.ok) return toast.error("No se pudo guardar");
    setAuto(nuevoAuto);
    setTope(nuevoTope);
    toast.success(nuevoAuto ? `Recarga automática activada (máximo ${nuevoTope} al mes)` : "Recarga automática desactivada");
  }

  return (
    <div className={cn("grid gap-3", (montaje.activo || montaje.estado) && "md:grid-cols-2")}>
      <div className="rounded-2xl border bg-card p-5 shadow-sm space-y-3">
        <p className="font-semibold flex items-center gap-2">
          <Zap className="h-4 w-4 text-primary" /> Que tu setter nunca se quede parado
        </p>
        <p className="text-sm text-muted-foreground">
          Te avisamos al llegar al 80 % y al 100 % de las respuestas del mes.{" "}
          {recarga.disponible ? (
            <>
              Si un mes necesitas más, añade {num(recarga.cantidad)} respuestas por {recarga.precio} € (sin IVA), solo para ese mes.
            </>
          ) : recarga.siguiente ? (
            <>
              Tu plan tiene un tope fijo, sin recargas. Para tener más, pásate al plan {recarga.siguiente.nombre} (
              {recarga.siguiente.precio} €/mes, {num(recarga.siguiente.mensajesMes)} respuestas).
            </>
          ) : (
            <>Las recargas están disponibles con un plan de pago.</>
          )}
          {extra > 0 && <strong className="text-foreground"> Este mes llevas {num(extra)} extra.</strong>}
        </p>
        {recarga.disponible && recarga.siguiente && (
          <p className="text-xs text-muted-foreground">
            Las recargas son para un mes puntual. Si te pasa cada mes, el plan {recarga.siguiente.nombre} ({recarga.siguiente.precio} €/mes,{" "}
            {num(recarga.siguiente.mensajesMes)} respuestas) te sale mejor.
          </p>
        )}
        {puedeGestionar && recarga.disponible && (
          <>
            <Button onClick={() => pagar("/api/billing/respuestas")} disabled={!pagosActivos || ocupado !== null} className="cursor-pointer">
              {ocupado === "/api/billing/respuestas" && <Loader2 className="h-4 w-4 animate-spin" />}
              Añadir {num(recarga.cantidad)} respuestas · {recarga.precio} €
            </Button>
            <div className={cn("rounded-xl border p-3 text-sm space-y-2", !tieneSuscripcion && "opacity-60")}>
              <div className="flex items-center justify-between gap-3">
                <span>
                  <strong>Recarga automática</strong>
                  <span className="block text-xs text-muted-foreground">
                    Si se acaban, se añaden {num(recarga.cantidad)} solas y te avisamos. Nunca más de las que elijas.
                  </span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={auto}
                  aria-label="Recarga automática"
                  disabled={!tieneSuscripcion || ocupado !== null}
                  onClick={() => guardarAuto(!auto, tope)}
                  className={cn(
                    "shrink-0 inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer disabled:cursor-not-allowed",
                    auto ? "bg-primary" : "bg-muted"
                  )}
                >
                  <span className={cn("inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform", auto ? "translate-x-5" : "translate-x-0.5")} />
                </button>
              </div>
              <label className="flex items-center justify-between gap-3">
                <span>Como mucho al mes</span>
                <select
                  value={tope}
                  disabled={!tieneSuscripcion || ocupado !== null}
                  onChange={(e) => guardarAuto(auto, Number(e.target.value))}
                  className="rounded-md border bg-background px-2 py-1"
                >
                  {Array.from({ length: recarga.topeMaximo }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? "recarga" : "recargas"} ({n * recarga.precio} €)
                    </option>
                  ))}
                </select>
              </label>
              {!tieneSuscripcion && <p className="text-xs text-muted-foreground">Disponible cuando tengas un plan de pago activo.</p>}
            </div>
          </>
        )}
        {!pagosActivos && <p className="text-xs text-muted-foreground">Los pagos se activan muy pronto.</p>}
      </div>

      {(montaje.activo || montaje.estado) && (
      <div className="rounded-2xl border bg-card p-5 shadow-sm space-y-3">
        <p className="font-semibold flex items-center gap-2">
          <Hammer className="h-4 w-4 text-primary" /> {montaje.nombre} · {montaje.precio} €
        </p>
        <p className="text-sm text-muted-foreground">
          {montaje.descripcion} Pago único, sin IVA. Nuestro equipo de ventas lo deja listo por ti.
        </p>
        {montaje.estado === "pagado" ? (
          <p className="text-sm font-medium text-primary">Pagado: te escribimos en menos de 24 h para empezar.</p>
        ) : montaje.estado === "hecho" ? (
          <p className="text-sm font-medium text-emerald-600">Hecho: tu setter quedó montado.</p>
        ) : puedeGestionar && montaje.activo ? (
          <Button
            variant="outline"
            onClick={() => pagar("/api/billing/checkout", { plan: "montaje" })}
            disabled={!pagosActivos || ocupado !== null}
            className="cursor-pointer"
          >
            {ocupado === "/api/billing/checkout" && <Loader2 className="h-4 w-4 animate-spin" />}
            Que me lo montéis · {montaje.precio} €
          </Button>
        ) : null}
      </div>
      )}
    </div>
  );
}
