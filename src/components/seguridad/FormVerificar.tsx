"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

/** Pide el codigo de la app de autenticacion despues de la contrasena. */
export function FormVerificar() {
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function verificar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError("");
    const supabase = createClient();
    const { data: factores } = await supabase.auth.mfa.listFactors();
    const factor = (factores?.totp ?? []).find((f) => f.status === "verified");
    if (!factor) {
      setEnviando(false);
      return setError("No encontramos tu verificación. Vuelve a iniciar sesión.");
    }
    const { error: fallo } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: codigo.trim() });
    if (fallo) {
      setEnviando(false);
      return setError("El código no es correcto o ha caducado. Prueba con el siguiente.");
    }
    const destino = new URLSearchParams(window.location.search).get("redirect") || "/";
    window.location.assign(destino.startsWith("/") && !destino.startsWith("//") ? destino : "/");
  }

  async function salir() {
    await createClient().auth.signOut();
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
