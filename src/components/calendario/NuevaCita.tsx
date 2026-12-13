"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function NuevaCita({ abierta, onCerrar, onCreada }: { abierta: boolean; onCerrar: () => void; onCreada: () => void }) {
  const [titulo, setTitulo] = useState("");
  const [cuando, setCuando] = useState("");
  const [minutos, setMinutos] = useState(30);
  const [notas, setNotas] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!titulo.trim() || !cuando) return toast.error("Pon un título y la fecha");
    setGuardando(true);
    const r = await fetch("/api/citas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titulo, inicio: new Date(cuando).toISOString(), minutos, notas: notas || undefined }),
    });
    setGuardando(false);
    if (!r.ok) return toast.error((await r.json().catch(() => ({}))).error ?? "No se pudo guardar");
    toast.success("Cita guardada");
    setTitulo("");
    setCuando("");
    setNotas("");
    onCreada();
    onCerrar();
  }

  return (
    <Dialog open={abierta} onOpenChange={(o) => !o && onCerrar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nueva cita</DialogTitle>
        </DialogHeader>
        <form onSubmit={guardar} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cita-titulo">Título</Label>
            <Input id="cita-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Llamada con Laura" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cita-cuando">Día y hora</Label>
              <Input id="cita-cuando" type="datetime-local" value={cuando} onChange={(e) => setCuando(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cita-min">Duración</Label>
              <select
                id="cita-min"
                value={minutos}
                onChange={(e) => setMinutos(Number(e.target.value))}
                className="h-9 rounded-md border bg-background px-2 text-sm"
              >
                {[15, 30, 45, 60, 90].map((m) => (
                  <option key={m} value={m}>{m} min</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cita-notas">Notas</Label>
            <Textarea id="cita-notas" value={notas} onChange={(e) => setNotas(e.target.value)} rows={3} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCerrar}>Cancelar</Button>
            <Button type="submit" disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
