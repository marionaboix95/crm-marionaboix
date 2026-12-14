"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useSesion } from "@/lib/use-sesion";
import { esVistaAdmin } from "@/lib/vista";

type Estado = { activo: boolean; puedeActivar: boolean; completada: boolean };

/**
 * Interruptor siempre visible arriba: «IA contestando» / «IA en pausa».
 * Solo para administradoras y una vez que la cuenta ya puede tener el setter activo.
 */
export function InterruptorSetter() {
  const pathname = usePathname();
  const esAdmin = useSesion()?.esAdmin === true;
  const [estado, setEstado] = useState<Estado | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (!esAdmin || esVistaAdmin(pathname)) return;
    let vivo = true;
    fetch("/api/onboarding", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((e) => {
        if (!vivo || !e) return;
        const paso = (e.pasos as { id: string; hecho: boolean }[]).find((p) => p.id === "activar");
        setEstado({ activo: Boolean(paso?.hecho), puedeActivar: Boolean(e.puedeActivar), completada: Boolean(e.completada) });
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [pathname, esAdmin]);

  if (!estado || (!estado.activo && !estado.completada)) return null;

  async function cambiar() {
    if (!estado) return;
    const pausar = estado.activo;
    if (pausar && !confirm("¿Pausar tu setter? Dejará de contestar en Instagram y Facebook hasta que lo vuelvas a activar.")) return;
    setOcupado(true);
    const r = await fetch("/api/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion: pausar ? "pausar" : "activar" }),
    });
    const b = await r.json().catch(() => ({}));
    setOcupado(false);
    if (!r.ok) return toast.error(b.error ?? "No se pudo cambiar");
    setEstado({ ...estado, activo: !pausar });
    toast.success(pausar ? "Setter en pausa: ya no contesta." : "Setter activo: ya está contestando.");
  }

  return (
    <button
      type="button"
      onClick={() => void cambiar()}
      disabled={ocupado}
      title={estado.activo ? "Pulsa para pausar tu setter" : "Pulsa para activar tu setter"}
      className={cn(
        "flex items-center gap-2 rounded-full border px-3 h-8 text-[13px] font-medium cursor-pointer transition-colors shrink-0",
        estado.activo
          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
          : "border-border bg-muted text-muted-foreground hover:bg-muted/70"
      )}
    >
      <span className={cn("h-2 w-2 rounded-full", estado.activo ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground/60")} />
      {ocupado ? "..." : estado.activo ? "IA contestando" : "IA en pausa"}
      <span className="hidden sm:inline text-xs opacity-70">· {estado.activo ? "Pausar" : "Activar"}</span>
    </button>
  );
}
