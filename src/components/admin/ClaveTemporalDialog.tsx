"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Wand2 } from "lucide-react";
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
import { CampoClave } from "@/components/auth/CampoClave";
import { generarClave } from "./generarClave";
import type { UsuarioAdmin } from "./PanelAdministradora";

/** Nueva contrasena temporal para un usuario que perdio la suya o dejo caducar la primera. */
export function ClaveTemporalDialog({
  usuario,
  onCerrar,
  onHecho,
}: {
  usuario: UsuarioAdmin | null;
  onCerrar: () => void;
  onHecho: () => void;
}) {
  const [clave, setClave] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!usuario) return;
    setGuardando(true);
    const r = await fetch(`/api/admin/usuarios/${usuario.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ claveTemporal: clave }),
    });
    const body = await r.json().catch(() => ({}));
    setGuardando(false);
    if (!r.ok) return toast.error(body.error ?? "No se pudo cambiar");
    toast.success("Contrasena temporal puesta. Pasasela al usuario: caduca en 7 dias.");
    setClave("");
    onHecho();
    onCerrar();
  }

  return (
    <Dialog open={Boolean(usuario)} onOpenChange={(v) => !v && onCerrar()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={guardar} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Nueva contrasena temporal</DialogTitle>
            <DialogDescription>
              Para {usuario?.email}. Al entrar tendra que cambiarla.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="ct-clave">Contrasena temporal (minimo 12)</Label>
            <div className="flex gap-2">
              <div className="flex-1">
                <CampoClave
                  id="ct-clave"
                  autoComplete="new-password"
                  value={clave}
                  onChange={(e) => setClave(e.target.value)}
                  minLength={12}
                  required
                />
              </div>
              <Button type="button" variant="outline" className="cursor-pointer" onClick={() => setClave(generarClave())}>
                <Wand2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={guardando} className="cursor-pointer">
              {guardando ? "Guardando..." : "Poner contrasena"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
