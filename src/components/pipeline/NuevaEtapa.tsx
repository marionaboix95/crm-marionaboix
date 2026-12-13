"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { LLAMADAS_ETAPA, type LlamadaEtapa } from "@/lib/llamada-etapa";

const COLORES = ["#6366f1", "#0ea5e9", "#8b5cf6", "#f59e0b", "#f97316", "#10b981", "#14b8a6", "#64748b", "#ef4444"];

/** Boton «Añadir etapa» del pipeline: nombre, color, tipo y cuando pasa un contacto ahi (para la IA). */
export function NuevaEtapa({ pipelineId }: { pipelineId: string | null }) {
  const router = useRouter();
  const [abierta, setAbierta] = useState(false);
  const [nombre, setNombre] = useState("");
  const [instruccion, setInstruccion] = useState("");
  const [color, setColor] = useState(COLORES[0]);
  const [tipo, setTipo] = useState<"normal" | "ganada" | "perdida">("normal");
  const [llamada, setLlamada] = useState<LlamadaEtapa>("ambas");
  const [guardando, setGuardando] = useState(false);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    if (!pipelineId || !nombre.trim()) return toast.error("Ponle un nombre a la etapa");
    setGuardando(true);
    const r = await fetch("/api/stages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pipelineId, name: nombre, color, instruccion, tipo, llamada }),
    });
    const b = await r.json().catch(() => ({}));
    setGuardando(false);
    if (!r.ok) return toast.error(b.error ?? "No se pudo crear la etapa");
    toast.success("Etapa creada");
    setNombre("");
    setInstruccion("");
    setTipo("normal");
    setLlamada("ambas");
    setAbierta(false);
    router.refresh();
  }

  return (
    <>
      <Button size="sm" onClick={() => setAbierta(true)} disabled={!pipelineId} className="cursor-pointer">
        <Plus className="h-4 w-4" /> Añadir etapa
      </Button>
      <Dialog open={abierta} onOpenChange={(o) => !o && setAbierta(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Añadir etapa</DialogTitle>
          </DialogHeader>
          <form onSubmit={crear} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="etapa-nombre">Nombre</Label>
              <Input id="etapa-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Le ha mandado audio" maxLength={60} autoFocus />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="etapa-instruccion">¿Cuándo pasa un contacto a esta etapa?</Label>
              <Textarea
                id="etapa-instruccion"
                value={instruccion}
                onChange={(e) => setInstruccion(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="Ej: cuando ya nos ha dicho a qué se dedica y cuánto quiere facturar"
              />
              <p className="text-xs text-muted-foreground">Tu setter de IA lo lee para mover a cada persona a esta etapa en el momento justo.</p>
            </div>
            <div className="space-y-1.5">
              <Label>Tipo</Label>
              <div className="flex gap-2">
                {([["normal", "Normal"], ["ganada", "Objetivo conseguido"], ["perdida", "Descartado"]] as const).map(([v, t]) => (
                  <button
                    type="button"
                    key={v}
                    onClick={() => setTipo(v)}
                    className={cn("rounded-lg border px-2.5 py-1 text-xs cursor-pointer", tipo === v ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground")}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>¿Para qué llamada es?</Label>
              <div className="flex flex-wrap gap-2">
                {LLAMADAS_ETAPA.map((l) => (
                  <button
                    type="button"
                    key={l.id}
                    title={l.ayuda}
                    onClick={() => setLlamada(l.id)}
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-xs cursor-pointer",
                      llamada === l.id
                        ? l.id === "closing"
                          ? "border-violet-500 bg-violet-500/10 text-violet-700 dark:text-violet-300"
                          : "border-primary bg-primary/10 text-primary"
                        : "text-muted-foreground"
                    )}
                  >
                    {l.nombre}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Si tu setter lleva a las dos llamadas, las etapas de solo closing salen en violeta en el pipeline.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label>Color</Label>
              <div className="flex gap-1.5">
                {COLORES.map((c) => (
                  <button
                    type="button"
                    key={c}
                    aria-label={`Color ${c}`}
                    onClick={() => setColor(c)}
                    className={cn("h-6 w-6 rounded-full cursor-pointer ring-offset-2 ring-offset-background", color === c && "ring-2 ring-foreground")}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAbierta(false)}>Cancelar</Button>
              <Button type="submit" disabled={guardando}>{guardando ? "Creando..." : "Crear etapa"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
