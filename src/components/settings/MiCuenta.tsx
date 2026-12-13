"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { KeyRound, Monitor, Moon, Sun, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import { leerConfigPublica } from "@/lib/config-publica";
import { validarClave } from "@/lib/clave";
import { guardarTema, leerTema, type Tema } from "@/lib/tema";
import { cn } from "@/lib/utils";
import { pedirEnlaceDeAcceso } from "@/app/auth/recuperar/actions";

const TEMAS: Array<{ id: Tema; label: string; icon: typeof Sun }> = [
  { id: "claro", label: "Claro", icon: Sun },
  { id: "oscuro", label: "Oscuro", icon: Moon },
  { id: "sistema", label: "Como el móvil u ordenador", icon: Monitor },
];

function Tarjeta({ titulo, icono: Icono, children }: { titulo: string; icono: typeof Sun; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-sm space-y-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <Icono className="h-4 w-4 text-muted-foreground" />
        {titulo}
      </h2>
      {children}
    </section>
  );
}

/** Configuracion > Mi cuenta: nombre, contrasena y apariencia de cada persona. */
export function MiCuenta() {
  const [email, setEmail] = useState("");
  const [nombre, setNombre] = useState("");
  const [nombreGuardado, setNombreGuardado] = useState("");
  const [cuenta, setCuenta] = useState<string | null>(null);
  const [soloLectura, setSoloLectura] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [tema, setTema] = useState<Tema>("claro");

  useEffect(() => {
    setTema(leerTema());
    fetch("/api/team/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.member) return;
        setEmail(d.member.email ?? "");
        setNombre(d.member.name ?? "");
        setNombreGuardado(d.member.name ?? "");
        setCuenta(d.nombreCuenta ?? null);
        setSoloLectura(Boolean(d.member.vistaAdministradora));
      })
      .catch(() => {});
  }, []);

  async function guardarNombre(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    const r = await fetch("/api/team/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: nombre }),
    });
    const body = await r.json().catch(() => ({}));
    setGuardando(false);
    if (!r.ok) return toast.error(body.error ?? "No se pudo guardar");
    setNombreGuardado(body.name);
    toast.success("Nombre guardado");
  }

  return (
    <div className="grid max-w-3xl gap-6">
      <Tarjeta titulo="Tus datos" icono={UserRound}>
        <form onSubmit={guardarNombre} className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="nombre">Nombre</Label>
            <Input id="nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} disabled={soloLectura} maxLength={80} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="email">Correo</Label>
            <Input id="email" value={email} disabled readOnly />
          </div>
          {cuenta && (
            <p className="text-sm text-muted-foreground sm:col-span-2">
              Cuenta: <strong className="text-foreground">{cuenta}</strong>
            </p>
          )}
          <div className="sm:col-span-2">
            <Button type="submit" disabled={soloLectura || guardando || nombre.trim() === nombreGuardado || nombre.trim().length < 2}>
              {guardando ? "Guardando..." : "Guardar"}
            </Button>
          </div>
        </form>
        <p className="text-xs text-muted-foreground">
          El correo es con el que entras. Si necesitas cambiarlo, pídeselo a nuestro equipo.
        </p>
      </Tarjeta>

      <CambiarClave email={email} desactivado={soloLectura} />

      <Tarjeta titulo="Apariencia" icono={Sun}>
        <div className="grid gap-2 sm:grid-cols-3">
          {TEMAS.map((t) => {
            const Icono = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  guardarTema(t.id);
                  setTema(t.id);
                }}
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm cursor-pointer",
                  tema === t.id ? "border-primary ring-1 ring-primary font-medium" : "hover:bg-muted/50"
                )}
                aria-pressed={tema === t.id}
              >
                <Icono className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">Se guarda en este navegador: cada persona del equipo elige el suyo.</p>
      </Tarjeta>
    </div>
  );
}

function CambiarClave({ email, desactivado }: { email: string; desactivado: boolean }) {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetir, setRepetir] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [pidiendo, setPidiendo] = useState(false);
  const [correoEnviado, setCorreoEnviado] = useState(false);
  const { modoLocal: local, authEnviaCorreos } = leerConfigPublica();

  // Si no recuerda la actual: el mismo correo de "olvide mi contrasena" de la pantalla de
  // acceso, con un enlace para crear una nueva.
  async function pedirCorreo() {
    setPidiendo(true);
    const datos = new FormData();
    datos.set("email", email);
    const r = await pedirEnlaceDeAcceso(datos);
    setPidiendo(false);
    if (r.error) return toast.error(r.error);
    setCorreoEnviado(true);
    toast.success(`Te hemos enviado un correo a ${email}`);
  }

  async function cambiar(e: React.FormEvent) {
    e.preventDefault();
    const problema = validarClave(nueva, email);
    if (problema) return toast.error(problema);
    if (nueva !== repetir) return toast.error("Las dos contraseñas nuevas no coinciden.");
    if (nueva === actual) return toast.error("La nueva tiene que ser distinta de la actual.");
    setEnviando(true);
    const supabase = createClient();
    // Se comprueba la contrasena actual antes de cambiarla: con la sesion abierta en un
    // ordenador ajeno nadie puede cambiarla sin saberla.
    const { error: errorActual } = await supabase.auth.signInWithPassword({ email, password: actual });
    if (errorActual) {
      setEnviando(false);
      return toast.error("La contraseña actual no es correcta.");
    }
    const { error } = await supabase.auth.updateUser({ password: nueva });
    setEnviando(false);
    if (error) return toast.error("No se pudo cambiar. Prueba con otra contraseña.");
    setActual("");
    setNueva("");
    setRepetir("");
    toast.success("Contraseña cambiada");
  }

  return (
    <Tarjeta titulo="Contraseña" icono={KeyRound}>
      {local ? (
        <p className="text-sm text-muted-foreground">En el modo de prueba local no hay contraseñas.</p>
      ) : (
        <form onSubmit={cambiar} className="grid gap-4 sm:grid-cols-3">
          <div className="grid gap-1.5">
            <Label htmlFor="clave-actual">Contraseña actual</Label>
            <Input id="clave-actual" type="password" autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} disabled={desactivado} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="clave-nueva">Nueva contraseña</Label>
            <Input id="clave-nueva" type="password" autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} disabled={desactivado} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="clave-repetir">Repite la nueva</Label>
            <Input id="clave-repetir" type="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} disabled={desactivado} />
          </div>
          <div className="sm:col-span-3 flex flex-wrap items-center gap-3">
            <Button type="submit" variant="outline" disabled={desactivado || enviando || !actual || !nueva || !repetir}>
              {enviando ? "Cambiando..." : "Cambiar contraseña"}
            </Button>
            <span className="text-xs text-muted-foreground">Mínimo 12 caracteres.</span>
          </div>
        </form>
      )}
      {!local && (
        <div className="border-t pt-3 text-sm">
          {correoEnviado ? (
            <p className="text-muted-foreground">
              Te hemos enviado un correo a <strong className="text-foreground">{email}</strong> con un enlace para crear una
              contraseña nueva. Si no lo ves en unos minutos, mira en la carpeta de spam.
            </p>
          ) : authEnviaCorreos ? (
            <p className="text-muted-foreground">
              ¿No recuerdas tu contraseña actual?{" "}
              <button
                type="button"
                onClick={pedirCorreo}
                disabled={pidiendo || !email || desactivado}
                className="font-medium text-primary underline underline-offset-2 cursor-pointer disabled:opacity-50"
              >
                {pidiendo ? "Enviando..." : "Envíame un correo para crear una nueva"}
              </button>
            </p>
          ) : (
            <p className="text-muted-foreground">
              ¿No recuerdas tu contraseña actual? Pídele a la propietaria de la cuenta que te dé una nueva desde
              Configuración › Equipo.
            </p>
          )}
        </div>
      )}
    </Tarjeta>
  );
}
