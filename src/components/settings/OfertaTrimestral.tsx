"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/button";

const euros = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n);

/**
 * Oferta de pago trimestral (spec: specs/goodwood/plan-precios.md): solo aparece con el plan
 * mensual ya cobrado al menos una vez. Un boton y listo: se cobra hoy el trimestre y se
 * descuenta lo que quedaba del mes pagado.
 */
export function OfertaTrimestral({
  oferta,
  puedeGestionar,
  onHecho,
}: {
  oferta: { mensual3: number; trimestral: number; ahorro: number };
  puedeGestionar: boolean;
  onHecho: () => void;
}) {
  const [cambiando, setCambiando] = useState(false);

  async function cambiar() {
    setCambiando(true);
    const r = await fetch("/api/billing/trimestral", { method: "POST" });
    const body = await r.json().catch(() => ({}));
    setCambiando(false);
    if (!r.ok) return toast.error(body.error ?? "No se pudo cambiar");
    toast.success("Hecho: ahora pagas cada 3 meses y te ahorras un 10 %.");
    onHecho();
  }

  return (
    <div className="rounded-xl border border-primary/40 bg-primary/5 p-4 text-sm space-y-2">
      <p className="flex items-center gap-2 font-semibold">
        <CalendarRange className="h-4 w-4 text-primary" /> Paga cada 3 meses y ahórrate un 10 %
      </p>
      <p className="text-muted-foreground">
        {euros(oferta.trimestral)} cada 3 meses en vez de {euros(oferta.mensual3)}: te ahorras{" "}
        <strong className="text-foreground">{euros(oferta.ahorro)}</strong> cada trimestre. Mismo plan y sin permanencia. Hoy
        se cobra el trimestre y te descontamos lo que te queda del mes ya pagado.
      </p>
      {puedeGestionar && (
        <Button size="sm" onClick={cambiar} disabled={cambiando} className="cursor-pointer">
          {cambiando ? "Cambiando..." : "Pasarme a trimestral"}
        </Button>
      )}
    </div>
  );
}
