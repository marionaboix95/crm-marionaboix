"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

async function llamar(cuerpo: Record<string, string>) {
  const r = await fetch("/api/seguridad/dispositivo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
  });
  return { ok: r.ok, datos: (await r.json().catch(() => ({}))) as Record<string, unknown> };
}

function destino() {
  const d = new URLSearchParams(window.location.search).get("redirect") || "/";
  return d.startsWith("/") && !d.startsWith("//") ? d : "/";
}

/** Codigo por correo al entrar desde un dispositivo nuevo (sin app de verificacion). */
export function FormNuevoDispositivo() {
  const [email, setEmail] = useState<string | null>(null);
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);
  const empezado = useRef(false);

  useEffect(() => {
    if (empezado.current) return;
    empezado.current = true;
    void llamar({ accion: "empezar" }).then(({ ok, datos }) => {
      if (ok && datos.dentro) return window.location.assign(destino());
      if (!ok) return setError(String(datos.error ?? "No se pudo enviar el código."));
      setEmail(String(datos.email ?? ""));
    });
  }, []);

  async function verificar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError("");
    const { ok, datos } = await llamar({ accion: "verificar", codigo });
    if (!ok) {
      setEnviando(false);
      return setError(String(datos.error ?? "El código no es correcto."));
    }
    window.location.assign(destino());
  }

  async function reenviar() {
    setAviso("");
    const { datos } = await llamar({ accion: "reenviar" });
    setAviso(datos.espera ? "Espera un minuto antes de pedir otro." : "Te hemos mandado un código nuevo.");
  }

  async function salir() {
    await llamar({ accion: "salir" }).catch(() => {});
    window.location.assign("/login");
  }

  if (email === null && !error) {
    return (
      <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Preparando…
      </p>
    );
  }

  return (
    <form onSubmit={verificar} className="space-y-4">
      {email && (
        <p className="text-center text-sm text-muted-foreground">
          Lo hemos enviado a <span className="font-medium text-foreground">{email}</span>. Caduca en 10 minutos.
        </p>
      )}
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
        aria-label="Código del correo"
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      {aviso && <p className="text-sm text-muted-foreground">{aviso}</p>}
      <Button type="submit" className="w-full h-10 cursor-pointer" disabled={enviando || codigo.length !== 6}>
        {enviando && <Loader2 className="h-4 w-4 animate-spin" />} Entrar
      </Button>
      <div className="flex justify-between text-sm text-muted-foreground">
        <button type="button" onClick={reenviar} className="hover:underline cursor-pointer">
          Enviar otro código
        </button>
        <button type="button" onClick={salir} className="hover:underline cursor-pointer">
          Entrar con otra cuenta
        </button>
      </div>
    </form>
  );
}
