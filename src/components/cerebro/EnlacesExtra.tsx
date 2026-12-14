"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

interface Enlace {
  nombre: string;
  enlace: string;
  cuando: string;
}

/**
 * Otros calendarios con condicion: ademas del enlace principal, la IA usa estos solo en
 * el caso que se describe (p. ej. «si quiere crear su propio negocio y ganar 4.000 € o mas»).
 */
export function EnlacesExtra({ editable }: { editable: boolean }) {
  const [lista, setLista] = useState<Enlace[]>([]);
  const [original, setOriginal] = useState("[]");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    fetch("/api/cerebro/enlaces")
      .then((r) => (r.ok ? r.json() : { enlaces: [] }))
      .then((d) => {
        setLista(d.enlaces);
        setOriginal(JSON.stringify(d.enlaces));
      })
      .catch(() => {});
  }, []);

  const cambiar = (i: number, campo: keyof Enlace, v: string) => setLista((l) => l.map((x, j) => (j === i ? { ...x, [campo]: v } : x)));

  async function guardar() {
    setGuardando(true);
    const r = await fetch("/api/cerebro/enlaces", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enlaces: lista }) });
    const d = await r.json().catch(() => ({}));
    setGuardando(false);
    if (!r.ok) return toast.error(d.error ?? "No se ha podido guardar");
    setLista(d.enlaces);
    setOriginal(JSON.stringify(d.enlaces));
    toast.success("Guardado");
  }

  const cambiado = JSON.stringify(lista) !== original;

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-dashed p-3">
      <div>
        <p className="text-sm font-medium">Otros calendarios para casos concretos (opcional)</p>
        <p className="text-xs text-muted-foreground">
          Por ejemplo, una llamada contigo solo para quien quiere crear su propio negocio. La IA usa el enlace principal con todos y este
          solo cuando se cumple lo que escribas.
        </p>
      </div>
      {lista.map((e, i) => (
        <div key={i} className="space-y-2 rounded-lg bg-muted/40 p-3">
          <div className="flex gap-2">
            <Input value={e.nombre} onChange={(ev) => cambiar(i, "nombre", ev.target.value)} placeholder="Nombre (p. ej. Llamada con Mariona)" readOnly={!editable} />
            {editable && (
              <Button type="button" variant="ghost" size="icon" onClick={() => setLista((l) => l.filter((_, j) => j !== i))} aria-label="Quitar">
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
          <Input value={e.enlace} onChange={(ev) => cambiar(i, "enlace", ev.target.value)} placeholder="https://..." readOnly={!editable} />
          <Textarea
            value={e.cuando}
            onChange={(ev) => cambiar(i, "cuando", ev.target.value)}
            placeholder="Cuándo usarlo y cómo llevar la conversación hasta aquí"
            rows={3}
            readOnly={!editable}
          />
        </div>
      ))}
      {editable && (
        <div className="flex flex-wrap gap-2">
          {lista.length < 5 && (
            <Button type="button" variant="outline" size="sm" onClick={() => setLista((l) => [...l, { nombre: "", enlace: "", cuando: "" }])}>
              <Plus className="mr-1 h-4 w-4" /> Añadir calendario
            </Button>
          )}
          {cambiado && (
            <Button type="button" size="sm" onClick={() => void guardar()} disabled={guardando}>
              {guardando ? "Guardando…" : "Guardar calendarios"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
