"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Gauge } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/PageHeader";
import { cn } from "@/lib/utils";

interface Plan {
  id: string;
  nombre: string;
  precio: number;
  mensajesMes: number | null;
  descripcion: string;
}

interface Datos {
  plan: Plan;
  usados: number;
  limite: number | null;
  restantes: number | null;
  agotado: boolean;
  planes: Plan[];
  puedeCambiar: boolean;
}

// "es" no agrupa los miles de 4 cifras por defecto (2000): se fuerza 2.000.
const num = (n: number) => new Intl.NumberFormat("es", { useGrouping: "always" }).format(n);
const euros = (n: number) =>
  new Intl.NumberFormat("es", { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: "always" }).format(n);

export function MiPlan() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [eligiendo, setEligiendo] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/plan", { cache: "no-store" });
    if (r.ok) setDatos(await r.json());
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function elegir(id: string) {
    setEligiendo(id);
    const r = await fetch("/api/plan", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan: id }),
    });
    setEligiendo(null);
    const body = await r.json().catch(() => ({}));
    if (!r.ok) return toast.error(body.error ?? "No se pudo cambiar el plan");
    toast.success("Plan actualizado");
    void cargar();
  }

  if (!datos) return <p className="text-sm text-muted-foreground">Cargando...</p>;

  const pct = datos.limite ? Math.min(100, Math.round((datos.usados / datos.limite) * 100)) : 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Mi plan" subtitle="Cuantas respuestas puede dar tu IA cada mes" />

      <div className="rounded-2xl border bg-card p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Gauge className="h-4 w-4" />
          Este mes
        </div>
        <p className="text-2xl font-semibold tabular-nums">
          {num(datos.usados)}
          <span className="text-base font-normal text-muted-foreground">
            {datos.limite === null ? " respuestas (sin limite)" : ` de ${num(datos.limite)} respuestas`}
          </span>
        </p>
        {datos.limite !== null && datos.limite > 0 && (
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div
              className={cn("h-full rounded-full", pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-500" : "bg-primary")}
              style={{ width: `${pct}%` }}
            />
          </div>
        )}
        <p className="text-sm">
          Plan actual: <strong>{datos.plan.nombre}</strong>
          {datos.agotado && (
            <span className="ml-2 text-red-600">
              {datos.limite === 0
                ? "· Elige un plan para que la IA empiece a responder."
                : "· Has llegado al limite: la IA no responde hasta el mes que viene o hasta subir de plan."}
            </span>
          )}
        </p>
      </div>

      {datos.plan.id !== "interno" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {datos.planes.map((p) => {
            const actual = p.id === datos.plan.id;
            return (
              <div
                key={p.id}
                className={cn("rounded-2xl border bg-card p-5 shadow-sm flex flex-col gap-3", actual && "border-primary ring-1 ring-primary")}
              >
                <div>
                  <p className="font-semibold">{p.nombre}</p>
                  <p className="text-2xl font-semibold mt-1">
                    {euros(p.precio)}
                    <span className="text-sm font-normal text-muted-foreground"> /mes</span>
                  </p>
                  <p className="text-xs text-emerald-700 font-medium">Gratis durante el lanzamiento</p>
                </div>
                <p className="text-sm">
                  <strong>{num(p.mensajesMes ?? 0)}</strong> respuestas de la IA al mes
                </p>
                <p className="text-sm text-muted-foreground flex-1">{p.descripcion}</p>
                {actual ? (
                  <p className="flex items-center gap-1.5 text-sm font-medium text-primary">
                    <Check className="h-4 w-4" /> Tu plan
                  </p>
                ) : (
                  datos.puedeCambiar && (
                    <Button onClick={() => elegir(p.id)} disabled={eligiendo !== null} className="cursor-pointer">
                      {eligiendo === p.id ? "Cambiando..." : "Elegir este plan"}
                    </Button>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
