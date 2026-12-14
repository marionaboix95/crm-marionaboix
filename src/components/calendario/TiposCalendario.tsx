"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Route } from "lucide-react";

type Llamada = "setting" | "closing" | "ignorar";
interface Visto {
  clave: string;
  nombre: string;
  citas: number;
  llamada: Llamada | null;
  efectiva: Llamada | null;
}

const OPCIONES: Array<{ id: Llamada; nombre: string }> = [
  { id: "setting", nombre: "Call setting" },
  { id: "closing", nombre: "Closing" },
  { id: "ignorar", nombre: "No contar" },
];

/**
 * «¿Qué es cada calendario?»: la cuenta marca una vez cuál es de call setting y cuál de
 * closing. Con eso el panel sabe solo quién pasa del setting al closer.
 */
export function TiposCalendario({ esAdmin }: { esAdmin: boolean }) {
  const [lista, setLista] = useState<Visto[] | null>(null);
  const [objetivo, setObjetivo] = useState<string>("call_setting");

  useEffect(() => {
    fetch("/api/tipos-calendario")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setLista(d.calendarios);
        setObjetivo(d.objetivo);
      })
      .catch(() => setLista([]));
  }, []);

  async function marcar(c: Visto, llamada: Llamada) {
    const antes = lista;
    setLista((l) => l?.map((x) => (x.clave === c.clave ? { ...x, llamada, efectiva: llamada } : x)) ?? null);
    const r = await fetch("/api/tipos-calendario", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clave: c.clave, nombre: c.nombre, llamada }),
    });
    if (!r.ok) {
      setLista(antes);
      toast.error("No se ha podido guardar");
    }
  }

  if (!lista || lista.length === 0) return null;
  const faltan = objetivo === "ambos" && lista.some((c) => !c.llamada);

  return (
    <section className="rounded-2xl border bg-card p-4 shadow-sm">
      <h2 className="flex items-center gap-2 font-semibold">
        <Route className="h-4 w-4" /> ¿Qué es cada calendario?
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Marca cuál usáis para el call setting y cuál para el closing. Así, cuando alguien que hizo el setting reserva en el calendario de
        closing, el panel cuenta solo que pasó al closer.
        {objetivo !== "ambos" && " Si no marcas nada, todas las citas cuentan como el objetivo de tu IA."}
      </p>
      {faltan && <p className="mt-2 text-sm font-medium text-amber-700 dark:text-amber-400">Tienes calendarios sin marcar: sus citas no cuentan en el embudo.</p>}
      <ul className="mt-3 divide-y">
        {lista.map((c) => (
          <li key={c.clave} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div>
              <p className="text-sm font-medium">{c.nombre || c.clave}</p>
              <p className="text-xs text-muted-foreground">{c.citas} {c.citas === 1 ? "cita" : "citas"}</p>
            </div>
            <div className="flex gap-1">
              {OPCIONES.map((o) => {
                const activa = (c.llamada ?? null) === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    disabled={!esAdmin}
                    onClick={() => void marcar(c, o.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition ${activa ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"} disabled:opacity-60`}
                  >
                    {o.nombre}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
