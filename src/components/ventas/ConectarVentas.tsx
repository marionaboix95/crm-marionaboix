"use client";

import { useState } from "react";
import { Check, Copy, Link2 } from "lucide-react";
import { toast } from "sonner";

const PASOS: Array<{ id: "hotmart" | "stripe" | "ghl" | "webhook"; nombre: string; pasos: string }> = [
  { id: "hotmart", nombre: "Hotmart", pasos: "Hotmart → Herramientas → Webhook (API y notificaciones) → Registrar webhook. Pega la URL, versión 2.0, y marca Compra aprobada, Compra completa, Reembolso y Chargeback." },
  { id: "stripe", nombre: "Stripe", pasos: "Stripe → Desarrolladores → Webhooks → Añadir destino. Pega la URL y elige los eventos checkout.session.completed, invoice.paid y charge.refunded." },
  { id: "ghl", nombre: "GoHighLevel", pasos: "Automatizaciones → Nuevo workflow con el disparador «Pago recibido» (o «Oportunidad ganada») → acción «Webhook» (POST) con esta URL. Si el importe no viene solo, añade en Custom Data «importe»." },
  { id: "webhook", nombre: "Otra herramienta", pasos: "Zapier, Make o tu pasarela: manda un POST con email, telefono, importe (en euros), producto y un id de la venta." },
];

/** URLs de avisos de ventas de la cuenta, con los pasos de cada herramienta. */
export function ConectarVentas({ conectada }: { conectada: boolean }) {
  const [urls, setUrls] = useState<Record<string, string> | null>(null);
  const [copiada, setCopiada] = useState("");
  const [cargando, setCargando] = useState(false);

  async function generar(rotar = false) {
    if (rotar && !confirm("Las URL que ya tengas pegadas dejarán de funcionar. ¿Cambiarlas?")) return;
    setCargando(true);
    const r = await fetch("/api/ventas/url", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rotar }) });
    setCargando(false);
    if (!r.ok) return toast.error("No se pudo generar la URL");
    setUrls((await r.json()).urls);
  }

  async function copiar(id: string, url: string) {
    await navigator.clipboard.writeText(url);
    setCopiada(id);
    setTimeout(() => setCopiada(""), 1500);
  }

  return (
    <section className="rounded-2xl border bg-card p-4 shadow-sm">
      <h2 className="flex items-center gap-2 font-semibold"><Link2 className="h-4 w-4" /> Conecta dónde cobras</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Cada venta se une sola a su contacto por el correo o el teléfono que dejó al agendar (o por el código del enlace de agenda). Las que no
        encajen salen arriba para unirlas con un toque.
      </p>
      {!urls ? (
        <button type="button" disabled={cargando} onClick={() => generar(false)} className="mt-3 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-60">
          {conectada ? "Ver mis URL" : "Generar mis URL"}
        </button>
      ) : (
        <div className="mt-3 space-y-3">
          {PASOS.map((p) => (
            <div key={p.id} className="rounded-xl border p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">{p.nombre}</p>
                <button type="button" onClick={() => copiar(p.id, urls[p.id])} className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-muted">
                  {copiada === p.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copiada === p.id ? "Copiada" : "Copiar URL"}
                </button>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{p.pasos}</p>
            </div>
          ))}
          <button type="button" onClick={() => generar(true)} className="text-xs text-muted-foreground underline">Cambiar las URL (si alguien las ha visto)</button>
        </div>
      )}
    </section>
  );
}
