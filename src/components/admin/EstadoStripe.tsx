"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CreditCard, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Estado {
  clave: boolean;
  webhook: boolean;
  impuestos: boolean;
  modoPrueba: boolean;
  precios: number;
  urlWebhook: string;
}

/** Tarjeta del panel de administradora: que falta para cobrar con Stripe. */
export function EstadoStripe() {
  const [e, setE] = useState<Estado | null>(null);
  const [cargando, setCargando] = useState<string | null>(null);
  const [secreto, setSecreto] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/admin/stripe", { cache: "no-store" });
    if (r.ok) setE(await r.json());
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function accion(accion: "precios" | "webhook") {
    setCargando(accion);
    const r = await fetch("/api/admin/stripe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion }),
    });
    const body = await r.json().catch(() => ({}));
    setCargando(null);
    if (!r.ok) return toast.error(body.error ?? "No se pudo");
    if (accion === "precios") toast.success(`Precios listos (${body.creados} nuevos)`);
    if (accion === "webhook") {
      if (body.secreto) setSecreto(body.secreto);
      else toast.success("El aviso de Stripe ya estaba creado");
    }
    void cargar();
  }

  if (!e) return null;
  const listo = e.clave && e.webhook && e.precios > 0;
  const paso = (ok: boolean, texto: string) => (
    <li className={ok ? "text-emerald-700" : "text-muted-foreground"}>
      {ok ? "✓" : "○"} {texto}
    </li>
  );

  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm space-y-3">
      <p className="font-medium flex items-center gap-2">
        <CreditCard className="h-4 w-4" />
        Cobros con Stripe {listo ? (e.modoPrueba ? "· activos (modo prueba)" : "· activos") : "· sin conectar"}
      </p>
      <ul className="text-sm space-y-0.5">
        {paso(e.clave, "Clave de Stripe pegada en Vercel (STRIPE_SECRET_KEY)")}
        {paso(e.precios > 0, "Planes y precios creados en Stripe")}
        {paso(e.webhook, "Aviso de pagos conectado (STRIPE_WEBHOOK_SECRET)")}
        {paso(e.impuestos, "Impuestos automáticos (opcional, STRIPE_TAX=true)")}
      </ul>
      {e.clave && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="cursor-pointer" disabled={cargando !== null} onClick={() => accion("precios")}>
            {cargando === "precios" ? "Creando..." : "Sincronizar precios"}
          </Button>
          {!e.webhook && (
            <Button size="sm" variant="outline" className="cursor-pointer" disabled={cargando !== null} onClick={() => accion("webhook")}>
              {cargando === "webhook" ? "Creando..." : "Crear aviso de pagos"}
            </Button>
          )}
        </div>
      )}
      {secreto && (
        <div className="rounded-lg bg-amber-500/10 p-3 text-xs space-y-2">
          <p>
            Copia este codigo y pegalo en Vercel como <strong>STRIPE_WEBHOOK_SECRET</strong>. Solo se
            muestra ahora.
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 truncate rounded bg-background px-2 py-1">{secreto}</code>
            <Button
              size="sm"
              variant="outline"
              className="cursor-pointer"
              onClick={() => navigator.clipboard.writeText(secreto).then(() => toast.success("Copiado"))}
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
