"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Info, Sparkles, X } from "lucide-react";
import type { Diagnostico } from "@/lib/metricas-reglas";

const ICONO = { bien: CheckCircle2, mejorable: Info, urgente: AlertTriangle, pocos_datos: Info } as const;
const COLOR = {
  bien: "text-emerald-600",
  mejorable: "text-amber-600",
  urgente: "text-rose-600",
  pocos_datos: "text-muted-foreground",
} as const;

/** Botón «Explicar»: dónde se pierden los leads y qué cambiar, en palabras. */
export function Explicar({ diagnostico }: { diagnostico: Diagnostico[] }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div>
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted"
      >
        {abierto ? <X className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5 text-primary" />}
        {abierto ? "Cerrar" : "Explicar"}
      </button>
      {abierto && (
        <div className="mt-3 space-y-3 rounded-xl border bg-muted/30 p-3">
          {diagnostico.map((d) => {
            const Icono = ICONO[d.nivel];
            return (
              <div key={d.titulo}>
                <p className={`flex items-center gap-1.5 text-sm font-semibold ${COLOR[d.nivel]}`}>
                  <Icono className="h-4 w-4" /> {d.titulo}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">{d.explicacion}</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
                  {d.acciones.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            );
          })}
          <p className="text-xs text-muted-foreground">
            Para probar un cambio sin arriesgar, crea una variante en{" "}
            <Link href="/cerebro#test-ab" className="underline">Cerebro → Test A/B</Link>.
          </p>
        </div>
      )}
    </div>
  );
}
