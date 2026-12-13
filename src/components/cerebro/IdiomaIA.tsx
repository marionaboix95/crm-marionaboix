"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Circle, Languages, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { IDIOMAS, type Idioma } from "@/lib/idiomas";

/**
 * Idioma de la IA de esta cuenta. El panel sigue en espanol: esto es el idioma en el que
 * escribe la IA a los leads, y si puede cambiar al idioma en el que le escriban.
 */
export function IdiomaIA({ editable, onGuardado }: { editable: boolean; onGuardado?: () => void }) {
  const [idioma, setIdioma] = useState<Idioma | null>(null);
  const [adaptar, setAdaptar] = useState(true);
  const [cargado, setCargado] = useState(false);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    fetch("/api/cerebro/idioma", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setIdioma(d.idioma);
          setAdaptar(d.adaptar);
        }
        setCargado(true);
      })
      .catch(() => setCargado(true));
  }, []);

  async function guardar(nuevo: Idioma, nuevoAdaptar: boolean) {
    setGuardando(true);
    const r = await fetch("/api/cerebro/idioma", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idioma: nuevo, adaptar: nuevoAdaptar }),
    });
    setGuardando(false);
    const b = await r.json().catch(() => ({}));
    if (!r.ok) return toast.error(b.error ?? "No se pudo guardar");
    setIdioma(b.idioma);
    setAdaptar(b.adaptar);
    toast.success("Idioma guardado");
    onGuardado?.();
  }

  return (
    <section id="idioma" className="rounded-2xl border bg-card p-4 md:p-5 shadow-sm space-y-3 scroll-mt-20">
      <div className="flex items-start gap-3">
        <Languages className="h-5 w-5 text-primary mt-0.5" />
        <div className="flex-1">
          <h2 className="font-semibold">Idioma de tu IA</h2>
          <p className="text-sm text-muted-foreground">
            El idioma en el que tu IA escribe a tus clientes. El panel seguirá en español.
          </p>
        </div>
        {(!cargado || guardando) && <Loader2 className="h-4 w-4 animate-spin" />}
      </div>
      {cargado && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {IDIOMAS.map((i) => {
              const elegido = idioma === i.clave;
              return (
                <button
                  key={i.clave}
                  type="button"
                  disabled={!editable || guardando}
                  onClick={() => guardar(i.clave, adaptar)}
                  className={cn(
                    "flex items-center gap-2 rounded-xl border px-3 py-2 text-sm text-left transition-colors cursor-pointer disabled:cursor-default",
                    elegido ? "border-primary bg-primary/10 ring-1 ring-primary font-medium" : "hover:bg-muted/60"
                  )}
                >
                  {elegido ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Circle className="h-4 w-4 text-muted-foreground" />}
                  {i.nombre}
                </button>
              );
            })}
          </div>
          {!idioma && <p className="text-xs text-amber-700 dark:text-amber-400">Elige el idioma principal de esta cuenta.</p>}
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={adaptar}
              disabled={!editable || guardando || !idioma}
              onChange={(e) => idioma && guardar(idioma, e.target.checked)}
            />
            <span>
              <span className="font-medium">Si la persona me escribe en otro idioma, la IA sigue en el suyo</span>
              <span className="block text-muted-foreground">
                Por ejemplo, si alguien te contesta en catalán, tu IA sigue la conversación en catalán. Funciona con español,
                catalán, inglés, francés y alemán.
              </span>
            </span>
          </label>
        </>
      )}
    </section>
  );
}
