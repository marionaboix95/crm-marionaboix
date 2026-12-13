"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowDownCircle, Moon, Percent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { ofertaParaBaja } from "@/lib/retencion";
import type { DatosFacturacion } from "@/components/settings/Facturacion";

const euros = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n);

/** Que oferta toca segun el motivo (logica en src/lib/retencion.ts). */
export type Oferta = "pausa" | "bajar" | "descuento";

export function ofertaPara(motivo: string, d: DatosFacturacion): Oferta | null {
  const r = d.retencion;
  return ofertaParaBaja({
    motivo,
    estado: d.estado,
    periodo: d.periodo,
    pagosActivos: d.pagosActivos,
    usada: r.usada,
    enMarcha: Boolean(r.pausaDesde || r.descuento || r.enPausa),
    puedeBajar: Boolean(d.planInferior),
  });
}

/**
 * Ultimo paso de la baja: UNA oferta para quedarse segun el motivo (como Zendesk, HighLevel
 * o Google Workspace): pausa si no lo usa, bajar de plan si le resulta caro y, si no, el
 * descuento. Si no la quiere, un boton discreto termina la baja igual.
 */
export function OfertaRetencion({
  oferta,
  motivo,
  datos,
  cancelando,
  onCancelarIgual,
  onAceptada,
  onCerrar,
}: {
  oferta: Oferta;
  motivo: string;
  datos: DatosFacturacion;
  cancelando: boolean;
  onCancelarIgual: () => void;
  onAceptada: (mensaje: string) => void;
  onCerrar: () => void;
}) {
  const [meses, setMeses] = useState(datos.ofertas.pausa.meses);
  const [aplicando, setAplicando] = useState(false);
  const { descuento, pausa } = datos.ofertas;
  const base = datos.proximoImporte;
  const inferior = datos.planInferior;

  async function aceptar() {
    setAplicando(true);
    const r = await fetch("/api/billing/retencion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(oferta === "pausa" ? { oferta, meses } : { oferta }),
    });
    const body = await r.json().catch(() => ({}));
    setAplicando(false);
    if (!r.ok) return toast.error(body.error ?? "No se pudo aplicar");
    onAceptada(
      oferta === "pausa"
        ? `Hecho: tu setter descansará ${meses === 1 ? "1 mes" : `${meses} meses`} al acabar este periodo y luego vuelve solo.`
        : oferta === "bajar"
          ? `Hecho: ya estás en el plan ${inferior?.nombre ?? "más pequeño"}. Desde tu próxima renovación pagas ${inferior ? euros(inferior.precio) : "menos"} al mes.`
          : `Hecho: tienes un ${descuento.porcentaje} % de descuento en los próximos ${descuento.meses} cobros.`
    );
  }

  return (
    <>
      <DialogHeader>
        <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          {oferta === "pausa" ? <Moon className="h-5 w-5" /> : oferta === "bajar" ? <ArrowDownCircle className="h-5 w-5" /> : <Percent className="h-5 w-5" />}
        </div>
        <DialogTitle>
          {oferta === "pausa"
            ? "¿Y si lo pausas en vez de cancelar?"
            : oferta === "bajar"
              ? `¿Y si te pasas al plan ${inferior?.nombre ?? "más pequeño"}?`
              : `Quédate con un ${descuento.porcentaje} % de descuento`}
        </DialogTitle>
        <DialogDescription>
          {oferta === "pausa"
            ? `Por ${euros(pausa.precio)} al mes tu setter deja de contestar, pero no pierdes nada: contactos, conversaciones, cerebro y conexiones se quedan tal cual.`
            : oferta === "bajar" && inferior
              ? `Sigues con tu setter por ${euros(inferior.precio)} al mes, con ${inferior.mensajesMes.toLocaleString("es-ES")} respuestas de la IA. No pierdes nada de lo que tienes guardado.`
              : `Te hacemos un ${descuento.porcentaje} % en tus próximos ${descuento.meses} cobros, sin cambiar nada más.`}
        </DialogDescription>
      </DialogHeader>

      {oferta === "pausa" ? (
        <div className="space-y-3 text-sm">
          <p className="font-medium">¿Cuánto tiempo?</p>
          <div role="radiogroup" aria-label="Meses de pausa" className="grid grid-cols-3 gap-2">
            {Array.from({ length: pausa.meses }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={meses === n}
                onClick={() => setMeses(n)}
                className={cn(
                  "rounded-lg border px-3 py-2 text-center cursor-pointer",
                  meses === n ? "border-primary ring-1 ring-primary" : "hover:bg-muted/50"
                )}
              >
                {n === 1 ? "1 mes" : `${n} meses`}
              </button>
            ))}
          </div>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>Empieza cuando acabe el periodo que ya has pagado.</li>
            <li>Al terminar vuelve solo a tu plan {datos.plan.nombre}, con tu precio de ahora.</li>
            <li>Puedes volver antes cuando quieras desde esta misma página.</li>
            <li>Si cancelas, en cambio, tus datos se borran a los {datos.diasConservar} días de terminar tu plan.</li>
          </ul>
        </div>
      ) : oferta === "bajar" ? (
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>El precio nuevo se aplica desde tu próxima renovación: hoy no se cobra nada.</li>
          <li>Los límites del plan {inferior?.nombre} se aplican ya. No se borra nada: solo no podrás crear más de lo que permite.</li>
          <li>Cuando quieras, vuelves a subir desde «Mi plan».</li>
        </ul>
      ) : (
        <div className="space-y-2 text-sm">
          {base !== null && (
            <p className="rounded-lg bg-muted/60 p-3">
              Pagarías <span className="font-semibold">{euros(base * (1 - descuento.porcentaje / 100))}</span> en vez de{" "}
              <span className="line-through">{euros(base)}</span> durante {descuento.meses} meses. Después, tu precio normal.
            </p>
          )}
          {motivo === "configurar" && (
            <p className="text-muted-foreground">
              Y si te atascas,{" "}
              <Link href="/plan" className="font-medium text-primary underline underline-offset-2" onClick={onCerrar}>
                pide que te ayudemos a montarlo desde «Mi plan»
              </Link>
              .
            </p>
          )}
        </div>
      )}

      <DialogFooter className="gap-2 sm:gap-2">
        <Button variant="ghost" className="text-muted-foreground" onClick={onCancelarIgual} disabled={cancelando || aplicando}>
          {cancelando ? "Cancelando..." : "No, cancelar igualmente"}
        </Button>
        <Button onClick={aceptar} disabled={aplicando || cancelando}>
          {aplicando
            ? "Aplicando..."
            : oferta === "pausa"
              ? "Pausar mi setter"
              : oferta === "bajar"
                ? `Pasarme al plan ${inferior?.nombre ?? "más pequeño"}`
                : "Quiero el descuento"}
        </Button>
      </DialogFooter>
    </>
  );
}
