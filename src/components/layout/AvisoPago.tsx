"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Clock } from "lucide-react";

interface Facturacion {
  estado: string;
  cortesia: boolean;
  diasParaPausa: number | null;
  bloqueadaPorPago: boolean;
  borradoEl?: string | null;
}

/**
 * Franja roja arriba del panel cuando no se ha podido cobrar: cuantos dias quedan
 * antes de que la IA se pause, o que ya esta pausada. Lleva a Mi plan para pagar.
 */
export function AvisoPago() {
  const [f, setF] = useState<Facturacion | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch("/api/plan", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => vivo && d?.facturacion && setF(d.facturacion))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  if (f && !f.cortesia && f.estado === "cancelada" && f.borradoEl) {
    const dia = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long" }).format(new Date(f.borradoEl));
    return (
      <div className="flex flex-wrap items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm text-amber-900 dark:text-amber-200">
        <Clock className="h-4 w-4 shrink-0" />
        <span className="flex-1">
          Tu plan terminó. Guardamos todos tus datos hasta el {dia}: si vuelves antes, lo encuentras todo tal cual.
        </span>
        <Link href="/plan" className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
          Volver a activar
        </Link>
      </div>
    );
  }
  if (!f || f.cortesia || !(f.estado === "impago" || f.estado === "pausada")) return null;
  const pausada = f.bloqueadaPorPago || f.estado === "pausada";
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-800">
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <span className="flex-1">
        {pausada
          ? "Tu IA esta pausada porque no hemos podido cobrar tu plan."
          : `No hemos podido cobrar tu plan. Si no se completa el pago, tu IA se pausara en ${f.diasParaPausa} dia${f.diasParaPausa === 1 ? "" : "s"}.`}
      </span>
      <Link href="/plan" className="rounded-md bg-red-600 px-3 py-1 text-xs font-medium text-white">
        Actualizar pago
      </Link>
    </div>
  );
}
