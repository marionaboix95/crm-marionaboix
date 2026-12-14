"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BellRing, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { OPCIONES_PRIMERO, OPCIONES_SEGUNDO } from "@/lib/seguimientos-reglas";

/**
 * Seguimientos automaticos: si el lead deja de contestar, la IA le escribe hasta 2 veces
 * dentro de las 24 h que permite Meta. Apagados por defecto.
 */
export function Seguimientos({ editable }: { editable: boolean }) {
  const [activos, setActivos] = useState(false);
  const [horas, setHoras] = useState<number[]>([4, 22]);
  const [cargado, setCargado] = useState(false);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    fetch("/api/cerebro/seguimientos", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setActivos(d.activos);
          setHoras(d.horas.length === 2 ? d.horas : [d.horas[0] ?? 4, 22]);
        }
        setCargado(true);
      })
      .catch(() => setCargado(true));
  }, []);

  async function guardar(nuevoActivos: boolean, nuevasHoras: number[]) {
    setGuardando(true);
    const r = await fetch("/api/cerebro/seguimientos", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ activos: nuevoActivos, horas: nuevasHoras }),
    });
    setGuardando(false);
    const b = await r.json().catch(() => ({}));
    if (!r.ok) return toast.error(b.error ?? "No se pudo guardar");
    setActivos(b.activos);
    setHoras(b.horas);
    toast.success(b.activos ? "Seguimientos activados" : "Seguimientos desactivados");
  }

  // El 1.º puede ir a las 23 h: entonces no cabe un 2.º dentro de la ventana de 24 h de Meta.
  const elegir = (i: 0 | 1, v: number) => {
    const primero = i === 0 ? v : horas[0];
    const segundo = i === 1 ? v : horas[1];
    const nuevas = segundo && segundo > primero ? [primero, segundo] : [primero];
    void guardar(activos, nuevas);
  };

  const selector = (i: 0 | 1, opciones: number[]) => (
    <select
      value={i === 0 ? horas[0] : horas[1] ?? 0}
      disabled={!editable || guardando || (i === 1 && horas[0] >= 23)}
      onChange={(e) => elegir(i, Number(e.target.value))}
      className="rounded-md border bg-background px-2 py-1 text-sm"
    >
      {i === 1 && <option value={0}>Sin 2.º</option>}
      {opciones.map((h) => (
        <option key={h} value={h} disabled={i === 1 && h <= horas[0]}>
          {h} h
        </option>
      ))}
    </select>
  );

  return (
    <section id="seguimientos" className="rounded-2xl border bg-card p-4 md:p-5 shadow-sm space-y-3 scroll-mt-20">
      <div className="flex items-start gap-3">
        <BellRing className="h-5 w-5 text-primary mt-0.5" />
        <div className="flex-1">
          <h2 className="font-semibold">Seguimientos automáticos</h2>
          <p className="text-sm text-muted-foreground">
            Si la persona deja de contestar, tu IA le escribe un mensaje corto para retomar la conversación, en tu tono y sin
            presionar. Como mucho 2, y siempre dentro de las 24 horas que permite Meta desde su último mensaje. Si contesta o
            agenda, se paran.
          </p>
        </div>
        {!cargado ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <button
            type="button"
            role="switch"
            aria-checked={activos}
            aria-label="Activar seguimientos automáticos"
            disabled={!editable || guardando}
            onClick={() => void guardar(!activos, horas)}
            className={cn(
              "shrink-0 inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
              activos ? "bg-primary" : "bg-muted"
            )}
          >
            <span className={cn("inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform", activos ? "translate-x-5" : "translate-x-0.5")} />
          </button>
        )}
      </div>
      <div className={cn("grid gap-2 text-sm sm:grid-cols-2", !activos && "opacity-60")}>
        <label className="flex items-center justify-between gap-2 rounded-lg border p-3">
          <span>1.º seguimiento si no contesta en</span>
          {selector(0, OPCIONES_PRIMERO)}
        </label>
        <label className="flex items-center justify-between gap-2 rounded-lg border p-3">
          <span>2.º seguimiento si sigue sin contestar a las</span>
          {selector(1, OPCIONES_SEGUNDO)}
        </label>
      </div>
      <p className="text-xs text-muted-foreground">
        Las horas se cuentan desde el último mensaje de la persona. Cada seguimiento cuenta como una respuesta de tu plan.
      </p>
    </section>
  );
}
