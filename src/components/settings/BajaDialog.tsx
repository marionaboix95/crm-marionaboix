"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { DatosFacturacion } from "@/components/settings/Facturacion";
import { OfertaRetencion, ofertaPara } from "@/components/settings/OfertaRetencion";

const fechaLarga = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long" }).format(new Date(iso)) : "el final del periodo";

/**
 * Baja en tres pasos, como en la mayoria de aplicaciones: primero se explica que pasa
 * (y se ofrece bajar de plan), despues se pide el motivo y, segun el motivo, una sola oferta
 * para quedarse (pausa o descuento, ver OfertaRetencion). Nunca se corta en el momento:
 * sigue hasta el final de la prueba o del periodo pagado y no se vuelve a cobrar.
 */
export function BajaDialog({
  abierto,
  onCerrar,
  onHecho,
  datos,
}: {
  abierto: boolean;
  onCerrar: () => void;
  onHecho: () => void;
  datos: DatosFacturacion;
}) {
  const [paso, setPaso] = useState<1 | 2 | 3>(1);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [comentario, setComentario] = useState("");
  const [enviando, setEnviando] = useState(false);
  const enPrueba = datos.estado === "prueba";
  const hasta = fechaLarga(datos.hasta);
  const oferta = motivo ? ofertaPara(motivo, datos) : null;

  function cerrar() {
    setPaso(1);
    setMotivo(null);
    setComentario("");
    onCerrar();
  }

  async function confirmar() {
    if (!motivo) return toast.error("Elige un motivo");
    setEnviando(true);
    const r = await fetch("/api/billing/baja", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ motivo, comentario }),
    });
    const body = await r.json().catch(() => ({}));
    setEnviando(false);
    if (!r.ok) return toast.error(body.error ?? "No se pudo cancelar");
    toast.success(enPrueba ? "Cancelado: no se te cobrará nada." : `Cancelado: sigues teniendo tu plan hasta el ${fechaLarga(body.hasta ?? datos.hasta)}.`);
    setPaso(1);
    setMotivo(null);
    setComentario("");
    onHecho();
  }

  function aceptada(mensaje: string) {
    toast.success(mensaje);
    setPaso(1);
    setMotivo(null);
    setComentario("");
    onHecho();
  }

  return (
    <Dialog open={abierto} onOpenChange={(v) => !v && cerrar()}>
      <DialogContent className="sm:max-w-md">
        {paso === 1 ? (
          <>
            <DialogHeader>
              <DialogTitle>¿Seguro que quieres cancelar?</DialogTitle>
              <DialogDescription>
                {enPrueba
                  ? `Tu prueba sigue hasta el ${hasta} y no se hará ningún cobro.`
                  : `Tu plan ${datos.plan.nombre} sigue activo hasta el ${hasta} y no se te volverá a cobrar.`}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 text-sm">
              <p>Cuando termine:</p>
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                <li>Tu setter deja de contestar los mensajes de Instagram y Facebook.</li>
                <li>
                  Tus contactos, conversaciones y el cerebro se guardan {datos.diasConservar} días por si vuelves. Si vuelves
                  antes, lo encuentras todo tal cual; después se borran.
                </li>
              </ul>
              <p className="rounded-lg bg-muted/60 p-3">
                ¿Es por el precio o porque te sobran respuestas? Puedes{" "}
                <Link href="/plan" className="font-medium text-primary underline underline-offset-2" onClick={cerrar}>
                  cambiar a un plan más pequeño
                </Link>{" "}
                en vez de cancelar.
              </p>
            </div>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button variant="ghost" className="text-muted-foreground" onClick={() => setPaso(2)}>
                Continuar con la baja
              </Button>
              <Button onClick={cerrar}>Mantener mi plan</Button>
            </DialogFooter>
          </>
        ) : paso === 2 ? (
          <>
            <DialogHeader>
              <DialogTitle>¿Por qué te vas?</DialogTitle>
              <DialogDescription>Nos ayuda a mejorar. Solo tienes que elegir una opción.</DialogDescription>
            </DialogHeader>
            <div role="radiogroup" aria-label="Motivo" className="grid gap-1.5">
              {datos.motivosBaja.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={motivo === m.id}
                  onClick={() => setMotivo(m.id)}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-left text-sm cursor-pointer",
                    motivo === m.id ? "border-primary ring-1 ring-primary" : "hover:bg-muted/50"
                  )}
                >
                  {m.texto}
                </button>
              ))}
            </div>
            <Textarea
              placeholder="¿Algo más que quieras contarnos? (opcional)"
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              maxLength={500}
              rows={3}
            />
            <DialogFooter className="gap-2 sm:gap-2">
              {oferta ? (
                <Button variant="outline" onClick={() => setPaso(3)} disabled={!motivo}>
                  Continuar
                </Button>
              ) : (
                <Button variant="outline" className="text-destructive" onClick={confirmar} disabled={enviando || !motivo}>
                  {enviando ? "Cancelando..." : "Cancelar suscripción"}
                </Button>
              )}
              <Button onClick={cerrar}>Mantener mi plan</Button>
            </DialogFooter>
          </>
        ) : null}
        {paso === 3 && oferta && motivo && (
          <OfertaRetencion
            oferta={oferta}
            motivo={motivo}
            datos={datos}
            cancelando={enviando}
            onCancelarIgual={confirmar}
            onAceptada={aceptada}
            onCerrar={cerrar}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
