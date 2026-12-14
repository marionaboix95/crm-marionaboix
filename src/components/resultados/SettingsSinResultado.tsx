"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { SettingSinResultado } from "@/lib/metricas-setting";

const BOTONES = [
  { id: "pasa_closer", t: "Pasa al closer" },
  { id: "no_cualifica", t: "No cualifica" },
  { id: "no_vino", t: "No vino" },
  { id: "volver_llamar", t: "Volver a llamar" },
] as const;

/**
 * Settings que ya pasaron y nadie marco como acabaron (y no tienen cita de closing despues).
 * Un toque y cuentan bien en el embudo.
 */
export function SettingsSinResultado({ lista }: { lista: SettingSinResultado[] }) {
  const router = useRouter();
  const [pendientes, setPendientes] = useState(lista);
  const [trabajando, setTrabajando] = useState<string | null>(null);
  if (pendientes.length === 0) return null;

  async function marcar(citaId: string, resultado: string) {
    let nota = "";
    if (resultado === "no_cualifica") nota = window.prompt("¿Por qué no cualifica? (opcional)") ?? "";
    setTrabajando(citaId);
    const r = await fetch(`/api/citas/${citaId}/resultado`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resultado, nota }),
    });
    setTrabajando(null);
    if (!r.ok) return toast.error("No se ha podido guardar");
    setPendientes((p) => p.filter((x) => x.citaId !== citaId));
    router.refresh();
  }

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50/60 p-3 dark:border-amber-800 dark:bg-amber-950/30">
      <p className="text-sm font-medium">¿Cómo han ido estos settings?</p>
      <p className="mb-2 text-xs text-muted-foreground">
        Ya pasaron y no sabemos cómo acabaron (no hay cita de closing después). Márcalos para que el embudo sea exacto.
      </p>
      <ul className="divide-y">
        {pendientes.map((s) => (
          <li key={s.citaId} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div>
              <Link href={`/contacts/${s.contactId}`} className="text-sm font-medium hover:underline">{s.nombre || "Contacto"}</Link>
              <p className="text-xs text-muted-foreground">
                {new Date(s.inicio).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" })}
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {BOTONES.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  disabled={trabajando === s.citaId}
                  onClick={() => void marcar(s.citaId, b.id)}
                  className="rounded-full border bg-background px-2.5 py-1 text-xs font-medium hover:bg-muted disabled:opacity-50"
                >
                  {b.t}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
