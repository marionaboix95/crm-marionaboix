"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Check, CreditCard, Gauge, Gift, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/PageHeader";
import { cn } from "@/lib/utils";
import { RecargasYMontaje } from "@/components/plan/RecargasYMontaje";
import { CuentasDelPlan } from "@/components/plan/CuentasDelPlan";


interface PlanCatalogo {
  id: string;
  nombre: string;
  mensajesMes: number;
  precio: number;
  descripcion: string;
  destacado?: boolean;
  limites: Limites;
}

interface Limites {
  equipo: number | null;
  pipelines: number | null;
  etapas: number | null;
  documentos: number | null;
}

const ETIQUETAS: Array<[keyof Limites, string]> = [
  ["equipo", "Personas en el equipo"],
  ["pipelines", "Pipelines"],
  ["etapas", "Etapas por pipeline"],
  ["documentos", "Documentos en el cerebro"],
];
const lim = (n: number | null) => (n === null ? "Sin limite" : String(n));

interface Datos {
  plan: { id: string; nombre: string };
  acompanamiento: boolean;
  usados: number;
  limite: number | null;
  facturacion: { estado: string; cortesia: boolean; diasParaPausa: number | null; bloqueadaPorPago: boolean };
  motivoBloqueo: string | null;
  catalogo: PlanCatalogo[];
  incluido: string[];
  servicio: { nombre: string; resumen: string; alta: number; mensual: number; mesesMinimos: number; incluye: string[] };
  acompanamientoSolicitado: boolean;
  diasPrueba: number;
  pagosActivos: boolean;
  tieneCliente: boolean;
  notaCortesia: string | null;
  puedeGestionar: boolean;
  limitesCuenta: { limites: Limites; uso: Limites };
  extra: number;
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
  adicional: { nombrePrincipal: string } | null;
  montaje: { activo: boolean; precio: number; nombre: string; descripcion: string; estado: string | null };
}

// "es" no agrupa los miles de 4 cifras por defecto (2000): se fuerza 2.000.
const num = (n: number) => new Intl.NumberFormat("es", { useGrouping: "always" }).format(n);
const euros = (n: number) =>
  new Intl.NumberFormat("es", { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: "always" }).format(n);

const eurosDec = (n: number) =>
  new Intl.NumberFormat("es", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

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
  const [cargando, setCargando] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<"mensual" | "anual">("mensual");

  const cargar = useCallback(async () => {
    const r = await fetch("/api/plan", { cache: "no-store" });
    if (!r.ok) return;
    const d: Datos = await r.json();
    setDatos(d);
  }, []);

  useEffect(() => {
    void cargar();
    const q = new URLSearchParams(window.location.search).get("pago");
    if (q === "ok") toast.success("Listo! Tu plan se activa en unos segundos.");
    if (q === "cancelado") toast.message("Pago cancelado: no se te ha cobrado nada.");
    if (new URLSearchParams(window.location.search).get("acompanamiento") === "ok")
      toast.success("Acompanamiento contratado. Te escribimos para la llamada de arranque.");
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
  // En una cuenta adicional solo se ve el uso compartido: el plan y los pagos van en la principal.
  const adicional = datos.adicional;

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
            {datos.acompanamiento && " · con acompanamiento"}
          </span>
          {!interno && <span className="text-muted-foreground">Pago: {f.cortesia ? "regalado" : ESTADOS[f.estado] ?? f.estado}</span>}
        </div>
        {f.cortesia && (
          <p className="flex items-center gap-1.5 text-sm text-emerald-700">
            <Gift className="h-4 w-4" />
            Este plan te lo regala Settervia{datos.notaCortesia ? `: ${datos.notaCortesia}` : "."}
          </p>
        )}
        {datos.motivoBloqueo && <p className="text-sm text-red-600">{datos.motivoBloqueo}.</p>}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1">
          {ETIQUETAS.map(([k, t]) => {
            const max = datos.limitesCuenta.limites[k];
            const usado = datos.limitesCuenta.uso[k] ?? 0;
            const lleno = max !== null && usado >= max;
            return (
              <div key={k} className={cn("rounded-xl border px-3 py-2", lleno && "border-amber-500")}>
                <p className="text-xs text-muted-foreground">{t}</p>
                <p className="text-sm font-semibold tabular-nums">
                  {usado} <span className="font-normal text-muted-foreground">de {lim(max)}</span>
                </p>
              </div>
            );
          })}
        </div>
        {adicional && (
          <p className="text-sm text-muted-foreground">
            Esta cuenta va con el plan de <strong className="text-foreground">{adicional.nombrePrincipal}</strong> y comparte sus
            respuestas. El plan y los pagos se gestionan desde esa cuenta.
          </p>
        )}
        {!interno && !f.cortesia && !adicional && (
          <Button variant="outline" render={<Link href="/settings/facturacion" />}>
            <CreditCard className="h-4 w-4 mr-1.5" />
            Tarjeta, facturas y suscripción
          </Button>
        )}
      </div>

      <CuentasDelPlan />

      {!interno && !adicional && (
        <RecargasYMontaje
          recarga={datos.recarga}
          montaje={datos.montaje}
          extra={datos.extra}
          pagosActivos={datos.pagosActivos}
          puedeGestionar={datos.puedeGestionar}
          tieneSuscripcion={suscrita && datos.tieneCliente && !f.cortesia}
        />
      )}

      {!interno && !f.cortesia && !adicional && (
        <>
          <div>
            <h2 className="font-semibold">Planes</h2>
            <p className="text-sm text-muted-foreground">Lo configuras y lo usas por tu cuenta. Todos incluyen:</p>
          </div>
          <ul className="grid gap-1 text-sm text-muted-foreground">
            {datos.incluido.map((x) => (
              <li key={x} className="flex items-start gap-1.5">
                <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                {x}
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border bg-muted/50 p-1 text-sm">
              {(["mensual", "anual"] as const).map((x) => (
                <button
                  key={x}
                  type="button"
                  onClick={() => setPeriodo(x)}
                  className={cn("rounded-full px-3 py-1 cursor-pointer", periodo === x && "bg-background shadow-sm font-medium")}
                >
                  {x === "mensual" ? "Mensual" : "Anual"}
                </button>
              ))}
            </div>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Anual: 2 meses gratis
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {datos.catalogo.map((p) => {
              const actual = p.id === datos.plan.id && suscrita;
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
                      {periodo === "anual" ? eurosDec((p.precio * 10) / 12) : euros(p.precio)}
                      <span className="text-sm font-normal text-muted-foreground"> /mes</span>
                    </p>
                    {periodo === "anual" && (
                      <p className="text-xs text-muted-foreground">
                        {euros(p.precio * 10)} al año · ahorras {euros(p.precio * 2)}
                      </p>
                    )}
                  </div>
                  <p className="text-sm">
                    <strong>{num(p.mensajesMes)}</strong> respuestas de la IA al mes
                  </p>
                  <ul className="space-y-1 text-sm">
                    {ETIQUETAS.map(([k, t]) => (
                      <li key={k} className="flex justify-between gap-2">
                        <span className="text-muted-foreground">{t}</span>
                        <strong className="tabular-nums">{lim(p.limites[k])}</strong>
                      </li>
                    ))}
                  </ul>
                  <p className="text-sm text-muted-foreground flex-1">{p.descripcion}</p>
                  {actual ? (
                    <p className="flex items-center gap-1.5 text-sm font-medium text-primary">
                      <Check className="h-4 w-4" /> Tu plan
                    </p>
                  ) : !datos.puedeGestionar ? null : suscrita ? (
                    <p className="text-xs text-muted-foreground">Para cambiar de plan usa «Gestionar pago» en Plan y facturación.</p>
                  ) : datos.pagosActivos ? (
                    <Button
                      onClick={() => ir("/api/billing/checkout", { plan: p.id, periodo }, p.id)}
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
            {datos.diasPrueba > 0 && `Pones la tarjeta hoy y no se cobra nada hasta que acaban los ${datos.diasPrueba} días gratis; después se renueva sola. `}
            Precios para profesionales y empresas, sin IVA: al pagar se pide tu NIF o numero de IVA. Tu tarjeta, tus facturas y la
            baja están en{" "}
            <Link href="/settings/facturacion" className="underline underline-offset-2">
              Configuración › Plan y facturación
            </Link>
            .
          </p>
        </>
      )}

      {!interno && !adicional && <ServicioAcompanamiento datos={datos} onPedido={cargar} />}
    </div>
  );
}

function ServicioAcompanamiento({ datos, onPedido }: { datos: Datos; onPedido: () => void }) {
  const sv = datos.servicio;
  const [enviando, setEnviando] = useState(false);

  async function pedirLlamada() {
    setEnviando(true);
    const r = await fetch("/api/plan/acompanamiento", { method: "POST" });
    setEnviando(false);
    if (!r.ok) return toast.error("No se pudo enviar");
    toast.success("Hecho. Te contactamos para la llamada.");
    onPedido();
  }

  return (
    <div className="rounded-2xl border-2 border-primary/40 bg-card p-5 shadow-sm space-y-3">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-primary">
        <Sparkles className="h-4 w-4" /> Servicio aparte
      </div>
      <div>
        <p className="text-lg font-semibold">{sv.nombre}</p>
        <p className="text-sm text-muted-foreground">{sv.resumen} Se suma a cualquier plan.</p>
      </div>
      <ul className="grid gap-1 text-sm">
        {sv.incluye.map((x) => (
          <li key={x} className="flex items-start gap-1.5">
            <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
            {x}
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        Precio a medida: depende de tu negocio y de lo que necesites. Lo vemos juntos en una llamada.
      </p>
      {datos.acompanamiento ? (
        <p className="flex items-center gap-1.5 text-sm font-medium text-primary">
          <Check className="h-4 w-4" /> Ya lo tienes contratado
        </p>
      ) : !datos.puedeGestionar ? null : (
        <div className="flex flex-wrap gap-2">
          {datos.acompanamientoSolicitado ? (
            <p className="text-sm text-muted-foreground">Nos has pedido una llamada: te contactamos muy pronto.</p>
          ) : (
            <Button className="cursor-pointer" disabled={enviando} onClick={pedirLlamada}>
              {enviando ? "Enviando..." : "Quiero una llamada para verlo"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
