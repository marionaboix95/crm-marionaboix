"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { MODALIDADES, PLANES_CATALOGO, type Modalidad } from "../../../config/planes";
import type { CuentaAdmin } from "./PanelAdministradora";

const euros = (n: number) => `${new Intl.NumberFormat("es", { useGrouping: "always" }).format(n)} €`;

/**
 * La administradora decide el plan de una cuenta: cual, en que modalidad y si es
 * gratis (cortesia). Una cuenta de cortesia nunca paga ni se bloquea por pago.
 */
export function PlanCuentaDialog({
  cuenta,
  onCerrar,
  onHecho,
}: {
  cuenta: CuentaAdmin | null;
  onCerrar: () => void;
  onHecho: () => void;
}) {
  const [plan, setPlan] = useState("sin_plan");
  const [modalidad, setModalidad] = useState<Modalidad>("autonomo");
  const [cortesia, setCortesia] = useState(false);
  const [nota, setNota] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!cuenta) return;
    setPlan(cuenta.plan);
    setModalidad(cuenta.modalidad === "acompanado" ? "acompanado" : "autonomo");
    setCortesia(cuenta.cortesia);
    setNota("");
  }, [cuenta]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!cuenta) return;
    setGuardando(true);
    const r = await fetch(`/api/admin/cuentas/${cuenta.tenantId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan, modalidad, cortesia, ...(nota.trim() ? { nota: nota.trim() } : {}) }),
    });
    const body = await r.json().catch(() => ({}));
    setGuardando(false);
    if (!r.ok) return toast.error(body.error ?? "No se pudo guardar");
    toast.success("Plan guardado");
    onHecho();
    onCerrar();
  }

  return (
    <Dialog open={Boolean(cuenta)} onOpenChange={(v) => !v && onCerrar()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={guardar} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Plan de {cuenta?.nombre}</DialogTitle>
            <DialogDescription>
              Si la cuenta paga con tarjeta, lo normal es que cambie de plan ella desde Mi plan. Aqui lo
              decides tu a mano (por ejemplo, accesos gratis).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label>Plan</Label>
            <div className="grid gap-1.5">
              {[{ id: "sin_plan", nombre: "Sin plan (IA parada)", mensajesMes: 0 }, ...PLANES_CATALOGO].map((p) => (
                <label key={p.id} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer">
                  <input type="radio" name="plan" checked={plan === p.id} onChange={() => setPlan(p.id)} />
                  <span className="font-medium">{p.nombre}</span>
                  {"precio" in p && (
                    <span className="ml-auto text-xs text-muted-foreground">
                      {new Intl.NumberFormat("es", { useGrouping: "always" }).format(p.mensajesMes)} resp. · {euros(p.precio[modalidad])}/mes
                    </span>
                  )}
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Modalidad</Label>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(MODALIDADES) as Modalidad[]).map((m) => (
                <label key={m} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer">
                  <input type="radio" name="modalidad" checked={modalidad === m} onChange={() => setModalidad(m)} />
                  {MODALIDADES[m].nombre}
                </label>
              ))}
            </div>
          </div>

          <label className="flex items-start gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer">
            <input type="checkbox" checked={cortesia} onChange={(e) => setCortesia(e.target.checked)} className="mt-0.5" />
            <span>
              <span className="font-medium">Gratis (regalado)</span>
              <span className="block text-xs text-muted-foreground">No paga y la IA nunca se para por pagos.</span>
            </span>
          </label>

          {cortesia && (
            <div className="space-y-1.5">
              <Label htmlFor="pc-nota">Nota (la vera el usuario, opcional)</Label>
              <Input id="pc-nota" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={300} placeholder="p. ej. acceso de prueba hasta febrero" />
            </div>
          )}

          <DialogFooter>
            <Button type="submit" disabled={guardando} className="cursor-pointer">
              {guardando ? "Guardando..." : "Guardar plan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
