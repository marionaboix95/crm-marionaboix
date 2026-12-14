"use client";

import { useCallback, useEffect, useState } from "react";
import { FlaskConical, Pause, Play, Trash2 } from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";
import { MENSAJE_SIN_TEST, porcentajeBase } from "@/lib/variantes-reglas";

interface Variante { id: string; nombre: string; instrucciones: string; porcentaje: number; activa: boolean }

const IDEAS = [
  { nombre: "Bienvenida más corta", instrucciones: "El primer mensaje tiene como mucho 12 palabras y termina en una pregunta sencilla." },
  { nombre: "Enlace antes", instrucciones: "Propón la llamada en cuanto sepas su situación y su objetivo, sin esperar a más preguntas." },
  { nombre: "Más cercana", instrucciones: "Usa un tono más cercano, con alguna palabra alargada («oyee») y algún emoji suelto." },
];

/** Test A/B: versiones de la IA que se reparten las conversaciones nuevas. */
export function TestAB({ esAdmin }: { esAdmin: boolean }) {
  const [variantes, setVariantes] = useState<Variante[]>([]);
  const [nombre, setNombre] = useState("");
  const [instrucciones, setInstrucciones] = useState("");
  const [porcentaje, setPorcentaje] = useState(50);
  const [permitidas, setPermitidas] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/variantes");
    if (!r.ok) return;
    const d = await r.json();
    setVariantes(d.variantes);
    setPermitidas(d.permitidas ?? 0);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/variantes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nombre, instrucciones, porcentaje }) });
    if (!r.ok) return toast.error((await r.json().catch(() => null))?.error ?? "No se pudo crear");
    toast.success("Test en marcha: las conversaciones nuevas se reparten solas");
    setNombre(""); setInstrucciones("");
    cargar();
  }
  async function cambiar(id: string, datos: Partial<Variante>) {
    const r = await fetch(`/api/variantes/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos) });
    if (!r.ok) return toast.error((await r.json().catch(() => null))?.error ?? "No se pudo cambiar");
    cargar();
  }
  async function borrar(id: string) {
    if (!confirm("¿Borrar esta variante? Sus conversaciones vuelven a la versión base.")) return;
    await fetch(`/api/variantes/${id}`, { method: "DELETE" });
    cargar();
  }

  const activas = variantes.filter((v) => v.activa);
  return (
    <section id="test-ab" className="mt-6 rounded-2xl border bg-card p-4 shadow-sm scroll-mt-20 md:p-5">
      <h2 className="flex items-center gap-2 font-semibold"><FlaskConical className="h-4 w-4 text-primary" /> Test A/B</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Prueba un cambio con una parte de las conversaciones nuevas y compara en el Dashboard cuál agenda más. Tu cerebro actual es la versión
        base y se queda con el {porcentajeBase(variantes)} %. Cada conversación mantiene su versión hasta el final.
      </p>

      {permitidas === 0 && (
        <div className="mt-3 rounded-xl border border-dashed p-3 text-sm">
          <p className="text-muted-foreground">{MENSAJE_SIN_TEST}</p>
          <Link href="/plan" className="mt-2 inline-block rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground">Ver planes</Link>
        </div>
      )}

      {variantes.length > 0 && (
        <div className="mt-3 space-y-2">
          {variantes.map((v) => (
            <div key={v.id} className="rounded-xl border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">{v.nombre} <span className="text-muted-foreground">· {v.porcentaje} %{v.activa ? "" : " · en pausa"}</span></p>
                {esAdmin && (
                  <div className="flex gap-1">
                    <button type="button" title={v.activa ? "Pausar (no entra en conversaciones nuevas)" : "Reanudar"} onClick={() => cambiar(v.id, { activa: !v.activa })} className="rounded-md border p-1 hover:bg-muted">
                      {v.activa ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    </button>
                    <button type="button" title="Borrar" onClick={() => borrar(v.id)} className="rounded-md border p-1 hover:bg-muted"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                )}
              </div>
              <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{v.instrucciones}</p>
            </div>
          ))}
        </div>
      )}

      {esAdmin && permitidas !== null && permitidas > 0 && activas.length >= permitidas && (
        <p className="mt-3 text-xs text-muted-foreground">
          Tu plan permite {permitidas} {permitidas === 1 ? "variante activa" : "variantes activas"} a la vez. Pausa o borra una para probar otra.
        </p>
      )}
      {esAdmin && permitidas !== null && activas.length < permitidas && (
        <form onSubmit={crear} className="mt-4 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {IDEAS.map((i) => (
              <button key={i.nombre} type="button" onClick={() => { setNombre(i.nombre); setInstrucciones(i.instrucciones); }} className="rounded-full bg-muted px-2.5 py-1 text-xs hover:text-foreground">
                Idea: {i.nombre}
              </button>
            ))}
          </div>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre de la variante" className="w-full rounded-md border bg-background px-3 py-1.5 text-sm" />
          <textarea value={instrucciones} onChange={(e) => setInstrucciones(e.target.value)} rows={3} placeholder="Qué hace distinto esta versión (se añade encima de tu cerebro)" className="w-full rounded-md border bg-background px-3 py-1.5 text-sm" />
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm">
              Se lleva el
              <input type="number" min={5} max={90} step={5} value={porcentaje} onChange={(e) => setPorcentaje(Number(e.target.value))} className="w-16 rounded-md border bg-background px-2 py-1 text-sm" />
              % de las conversaciones nuevas
            </label>
            <button className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground">Empezar test</button>
          </div>
        </form>
      )}
    </section>
  );
}
