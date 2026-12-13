"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { CampoClave } from "@/components/auth/CampoClave";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { signOut } from "@/app/login/actions";

const MINIMO = 12;

export function FormCambiarClave({ email, caducada }: { email: string; caducada: boolean }) {
  const [clave, setClave] = useState("");
  const [repetida, setRepetida] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  if (caducada) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold tracking-tight">Tu contraseña temporal ha caducado</h1>
        <p className="text-sm text-muted-foreground">
          Pide a la administradora que te ponga una nueva desde su panel.
        </p>
        <form action={signOut}>
          <Button type="submit" variant="outline" className="w-full cursor-pointer">
            Cerrar sesión
          </Button>
        </form>
      </div>
    );
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (clave.length < MINIMO) return setError(`Necesita al menos ${MINIMO} caracteres.`);
    if (clave !== repetida) return setError("Las dos contraseñas no coinciden.");
    setGuardando(true);
    const r = await fetch("/api/auth/nueva-clave", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clave }),
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) {
      setError(body.error ?? "No se pudo guardar");
      setGuardando(false);
      return;
    }
    window.location.assign("/");
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <div className="space-y-1.5">
        <h1 className="text-xl font-semibold tracking-tight">Crea tu contraseña</h1>
        <p className="text-sm text-muted-foreground">
          Es tu primer acceso. Elige una contrasena tuya (minimo {MINIMO} caracteres) para {email}.
          Tu gestor de contraseñas o Face ID te la puede guardar.
        </p>
      </div>
      {/* El correo oculto ayuda al gestor de contrasenas a guardarla con el usuario correcto. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <div className="space-y-1.5">
        <Label htmlFor="cc-1">Contraseña nueva</Label>
        <CampoClave
          id="cc-1"
          autoComplete="new-password"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="cc-2">Repitela</Label>
        <CampoClave
          id="cc-2"
          autoComplete="new-password"
          value={repetida}
          onChange={(e) => setRepetida(e.target.value)}
          required
        />
      </div>
      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={guardando} className="w-full h-10 cursor-pointer">
        {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Guardar y entrar"}
      </Button>
    </form>
  );
}
