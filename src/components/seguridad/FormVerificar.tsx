"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Pide el codigo de la app de autenticacion despues de la contrasena. */
export function FormVerificar() {
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [recordar, setRecordar] = useState(true);

  async function verificar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError("");
    const r = await fetch("/api/seguridad/dos-pasos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion: "verificar", codigo: codigo.trim(), recordar }),
    });
    if (!r.ok) {
      const datos = await r.json().catch(() => ({}));
      setEnviando(false);
      return setError(datos.error ?? "El código no es correcto o ha caducado. Prueba con el siguiente.");
    }
    const destino = new URLSearchParams(window.location.search).get("redirect") || "/";
    window.location.assign(destino.startsWith("/") && !destino.startsWith("//") ? destino : "/");
  }

  async function salir() {
    await fetch("/api/seguridad/dos-pasos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion: "salir" }),
    }).catch(() => {});
    window.location.assign("/login");
  }

  return (
    <form onSubmit={verificar} className="space-y-4">
      <Input
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        autoFocus
        value={codigo}
        onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
        placeholder="123456"
        className="h-12 text-center text-2xl tracking-[0.4em] tabular-nums"
        aria-label="Código de verificación"
      />
      <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
        <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
        No volver a pedirlo en este dispositivo durante 30 días
      </label>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full h-10 cursor-pointer" disabled={enviando || codigo.length !== 6}>
        {enviando && <Loader2 className="h-4 w-4 animate-spin" />} Entrar
      </Button>
      <button type="button" onClick={salir} className="w-full text-sm text-muted-foreground hover:underline cursor-pointer">
        Entrar con otra cuenta
      </button>
    </form>
  );
}
