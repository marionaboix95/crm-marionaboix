"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, CreditCard, Gauge, Gift, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/PageHeader";
import { cn } from "@/lib/utils";

type Modalidad = "autonomo" | "acompanado";

interface PlanCatalogo {
  id: string;
  nombre: string;
  mensajesMes: number;
  precio: Record<Modalidad, number>;
  descripcion: string;
  destacado?: boolean;
}

interface Datos {
  plan: { id: string; nombre: string };
  modalidad: Modalidad;
  usados: number;
  limite: number | null;
  facturacion: { estado: string; cortesia: boolean; diasParaPausa: number | null; bloqueadaPorPago: boolean };
  motivoBloqueo: string | null;
  catalogo: PlanCatalogo[];
  modalidades: Record<Modalidad, { nombre: string; incluye: string[] }>;
  diasPrueba: number;
  pagosActivos: boolean;
  tieneCliente: boolean;
  notaCortesia: string | null;
  puedeGestionar: boolean;
}

// "es" no agrupa los miles de 4 cifras por defecto (2000): se fuerza 2.000.
const num = (n: number) => new Intl.NumberFormat("es", { useGrouping: "always" }).format(n);
const euros = (n: number) =>
  new Intl.NumberFormat("es", { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: "always" }).format(n);

const ESTADOS: Record<string, string> = {
  sin_suscripcion: "Sin suscripcion",
  prueba: "En prueba gratis",
  activa: "Al dia",
  impago: "Pago pendiente",
  pausada: "Pausada por falta de pago",
  cancelada: "Cancelada",
};

export function MiPlan() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [modalidad, setModalidad] = useState<Modalidad>("autonomo");
  const [cargando, setCargando] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/plan", { cache: "no-store" });
    if (!r.ok) return;
    const d: Datos = await r.json();
    setDatos(d);
    setModalidad(d.modalidad);
  }, []);

  useEffect(() => {
    void cargar();
    const q = new URLSearchParams(window.location.search).get("pago");
    if (q === "ok") toast.success("Listo! Tu plan se activa en unos segundos.");
    if (q === "cancelado") toast.message("Pago cancelado: no se te ha cobrado nada.");
  }, [cargar]);

  async function ir(ruta: string, cuerpo?: object, clave = ruta) {
    setCargando(clave);
    const r = await fetch(ruta, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo ?? {}),
    });
    const body = await r.json().catch(() => ({}));
    setCargando(null);
    if (!r.ok || !body.url) return toast.error(body.error ?? "No se pudo abrir el pago");
    window.location.assign(body.url);
  }

  if (!datos) return <p className="text-sm text-muted-foreground">Cargando...</p>;

  const f = datos.facturacion;
  const interno = datos.plan.id === "interno";
  const suscrita = ["prueba", "activa", "impago", "pausada"].includes(f.estado);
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
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span>
            Plan: <strong>{datos.plan.nombre}</strong>
            {!interno && datos.plan.id !== "sin_plan" && ` · ${datos.modalidades[datos.modalidad].nombre}`}
          </span>
          {!interno && <span className="text-muted-foreground">Pago: {f.cortesia ? "regalado" : ESTADOS[f.estado] ?? f.estado}</span>}
        </div>
        {f.cortesia && (
          <p className="flex items-center gap-1.5 text-sm text-emerald-700">
            <Gift className="h-4 w-4" />
            Este plan te lo regala GoodWood{datos.notaCortesia ? `: ${datos.notaCortesia}` : "."}
          </p>
        )}
        {datos.motivoBloqueo && <p className="text-sm text-red-600">{datos.motivoBloqueo}.</p>}
        {datos.pagosActivos && datos.tieneCliente && datos.puedeGestionar && !f.cortesia && (
          <Button
            variant="outline"
            className="cursor-pointer"
            disabled={cargando !== null}
            onClick={() => ir("/api/billing/portal")}
          >
            <CreditCard className="h-4 w-4 mr-1.5" />
            {cargando === "/api/billing/portal" ? "Abriendo..." : "Gestionar pago y facturas"}
          </Button>
        )}
      </div>

      {!interno && !f.cortesia && (
        <>
          <div className="inline-flex rounded-xl border bg-card p-1">
            {(Object.keys(datos.modalidades) as Modalidad[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModalidad(m)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm cursor-pointer",
                  modalidad === m ? "bg-primary text-primary-foreground font-medium" : "text-muted-foreground"
                )}
              >
                {datos.modalidades[m].nombre}
              </button>
            ))}
          </div>

          <ul className="grid gap-1 text-sm text-muted-foreground">
            {datos.modalidades[modalidad].incluye.map((x) => (
              <li key={x} className="flex items-start gap-1.5">
                <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                {x}
              </li>
            ))}
          </ul>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {datos.catalogo.map((p) => {
              const actual = p.id === datos.plan.id && modalidad === datos.modalidad && suscrita;
              return (
                <div
                  key={p.id}
                  className={cn(
                    "rounded-2xl border bg-card p-5 shadow-sm flex flex-col gap-3",
                    (actual || p.destacado) && "border-primary",
                    actual && "ring-1 ring-primary"
                  )}
                >
                  <div>
                    <p className="font-semibold flex items-center gap-1.5">
                      {p.nombre}
                      {p.destacado && <Sparkles className="h-3.5 w-3.5 text-primary" />}
                    </p>
                    <p className="text-2xl font-semibold mt-1">
                      {euros(p.precio[modalidad])}
                      <span className="text-sm font-normal text-muted-foreground"> /mes</span>
                    </p>
                  </div>
                  <p className="text-sm">
                    <strong>{num(p.mensajesMes)}</strong> respuestas de la IA al mes
                  </p>
                  <p className="text-sm text-muted-foreground flex-1">{p.descripcion}</p>
                  {actual ? (
                    <p className="flex items-center gap-1.5 text-sm font-medium text-primary">
                      <Check className="h-4 w-4" /> Tu plan
                    </p>
                  ) : !datos.puedeGestionar ? null : suscrita ? (
                    <p className="text-xs text-muted-foreground">Para cambiar de plan usa Gestionar pago.</p>
                  ) : datos.pagosActivos ? (
                    <Button
                      onClick={() => ir("/api/billing/checkout", { plan: p.id, modalidad }, p.id)}
                      disabled={cargando !== null}
                      className="cursor-pointer"
                    >
                      {cargando === p.id
                        ? "Abriendo pago..."
                        : datos.diasPrueba > 0
                          ? `Probar ${datos.diasPrueba} dias gratis`
                          : "Contratar"}
                    </Button>
                  ) : (
                    <p className="text-xs text-muted-foreground">Muy pronto podras contratarlo desde aqui.</p>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            Precios sin impuestos. Puedes cancelar cuando quieras desde Gestionar pago.
          </p>
        </>
      )}
    </div>
  );
}
