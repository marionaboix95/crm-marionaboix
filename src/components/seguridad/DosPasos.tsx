"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, ShieldCheck, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";

interface Alta {
  factorId: string;
  qr: string;
  secreto: string;
}

/**
 * Activar o quitar la verificacion en dos pasos (app de autenticacion). Para las
 * administradoras de la plataforma es obligatoria y no se puede quitar desde aqui.
 */
export function DosPasos({ administradora, obligatorio }: { administradora: boolean; obligatorio: boolean }) {
  const [activada, setActivada] = useState<boolean | null>(null);
  const [alta, setAlta] = useState<Alta | null>(null);
  const [codigo, setCodigo] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const [modoLocal, setModoLocal] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const { data } = await createClient().auth.mfa.listFactors();
      setActivada((data?.totp ?? []).some((f) => f.status === "verified"));
    } catch {
      setModoLocal(true);
      setActivada(false);
    }
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function empezar() {
    setTrabajando(true);
    const supabase = createClient();
    // Restos de un alta a medias: se quitan para empezar limpio.
    const { data } = await supabase.auth.mfa.listFactors();
    for (const f of data?.all ?? []) {
      if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data: nuevo, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `Settervia ${new Date().toISOString().slice(0, 16)}`,
      issuer: "Settervia",
    });
    setTrabajando(false);
    if (error || !nuevo) return toast.error(error?.message ?? "No se pudo empezar");
    setAlta({ factorId: nuevo.id, qr: nuevo.totp.qr_code, secreto: nuevo.totp.secret });
  }

  async function confirmar(e: React.FormEvent) {
    e.preventDefault();
    if (!alta) return;
    setTrabajando(true);
    const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId: alta.factorId, code: codigo.trim() });
    setTrabajando(false);
    if (error) return toast.error("El código no es correcto. Prueba con el que sale ahora en la app.");
    setAlta(null);
    setCodigo("");
    setActivada(true);
    toast.success("Verificación en dos pasos activada");
    if (obligatorio) window.location.assign("/admin");
  }

  async function quitar() {
    if (!window.confirm("¿Quitar la verificación en dos pasos? Tu cuenta quedará protegida solo con la contraseña.")) return;
    setTrabajando(true);
    const supabase = createClient();
    const { data } = await supabase.auth.mfa.listFactors();
    for (const f of data?.totp ?? []) await supabase.auth.mfa.unenroll({ factorId: f.id });
    setTrabajando(false);
    setActivada(false);
    toast.success("Verificación en dos pasos quitada");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          {activada ? <ShieldCheck className="h-4 w-4 text-emerald-600" /> : <ShieldAlert className="h-4 w-4 text-amber-600" />}
          Verificación en dos pasos
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {obligatorio && !activada && (
          <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
            Para abrir el panel de administradora tienes que activar la verificación en dos pasos. Es un minuto.
          </p>
        )}
        <p className="text-muted-foreground">
          Además de tu contraseña, al entrar te pediremos un código de 6 cifras que cambia cada 30 segundos en una app
          de tu móvil (Google Authenticator, Microsoft Authenticator, 1Password…). Si alguien consigue tu contraseña,
          sin tu móvil no puede entrar.
        </p>

        {modoLocal ? (
          <p className="text-muted-foreground">En modo local no hay inicio de sesión, así que no se puede activar aquí.</p>
        ) : activada === null ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : activada ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-emerald-500/15 px-3 py-1 font-medium text-emerald-700 dark:text-emerald-400">Activada</span>
            {administradora ? (
              <span className="text-xs text-muted-foreground">Obligatoria para administradoras: no se puede quitar.</span>
            ) : (
              <Button variant="outline" size="sm" onClick={quitar} disabled={trabajando} className="cursor-pointer">
                Quitar
              </Button>
            )}
          </div>
        ) : alta ? (
          <form onSubmit={confirmar} className="space-y-3">
            <ol className="list-decimal space-y-1 pl-5">
              <li>Abre tu app de autenticación y añade una cuenta nueva.</li>
              <li>Escanea este código QR. Si estás en el mismo móvil, copia la clave de debajo en la app.</li>
              <li>Escribe el código de 6 cifras que te sale.</li>
            </ol>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={alta.qr} alt="Código QR para tu app de autenticación" width={180} height={180} className="rounded-lg border bg-white p-2" />
            <p className="break-all font-mono text-xs">
              Clave: <span className="select-all">{alta.secreto}</span>
            </p>
            <div className="flex gap-2">
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                className="max-w-[160px] text-center tracking-[0.3em] tabular-nums"
                aria-label="Código de verificación"
              />
              <Button type="submit" disabled={trabajando || codigo.length !== 6} className="cursor-pointer">
                {trabajando && <Loader2 className="h-4 w-4 animate-spin" />} Activar
              </Button>
            </div>
          </form>
        ) : (
          <Button onClick={empezar} disabled={trabajando} className="cursor-pointer">
            {trabajando && <Loader2 className="h-4 w-4 animate-spin" />} Activar verificación en dos pasos
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
