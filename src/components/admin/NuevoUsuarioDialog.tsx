"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Copy, Wand2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CampoClave } from "@/components/auth/CampoClave";
import { generarClave } from "./generarClave";

interface Props {
  abierto: boolean;
  correoActivo: boolean;
  onCerrar: () => void;
  onCreado: () => void;
  /** Alta de otra administradora de la plataforma (sin cuenta propia, con el panel de administradora). */
  administradora?: boolean;
}

/**
 * Alta de un usuario con su propia cuenta. La contrasena temporal la escribe (o genera)
 * la administradora y se la pasa al usuario; caduca a los 7 dias y el usuario la cambia
 * al entrar. Si la instancia manda correos, se puede invitar por correo en su lugar.
 */
export function NuevoUsuarioDialog({ abierto, correoActivo, onCerrar, onCreado, administradora = false }: Props) {
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [nombreCuenta, setNombreCuenta] = useState("");
  const [clave, setClave] = useState("");
  const [invitar, setInvitar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [creado, setCreado] = useState<{ email: string; clave: string | null } | null>(null);

  function limpiar() {
    setNombre("");
    setEmail("");
    setNombreCuenta("");
    setClave("");
    setInvitar(false);
    setCreado(null);
  }

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    const r = await fetch(administradora ? "/api/admin/administradoras" : "/api/admin/usuarios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre, email, nombreCuenta, clave: invitar ? "" : clave, invitar }),
    });
    const body = await r.json().catch(() => ({}));
    setGuardando(false);
    if (!r.ok) {
      toast.error(body.error ?? "No se pudo crear el usuario");
      return;
    }
    if (body.usuarioExistente) {
      toast.success(administradora ? "Ese correo ya tenía usuario: ahora es administradora con su contraseña de siempre." : "Ese correo ya tenía usuario: se le ha creado una cuenta nueva.");
      limpiar();
      onCreado();
      return;
    }
    if (body.correoEnviado) {
      toast.success(`Invitacion enviada a ${email}`);
      limpiar();
      onCreado();
      return;
    }
    setCreado({ email, clave });
  }

  const textoParaEnviar = creado
    ? `Hola! Ya tienes acceso a Settervia${administradora ? " como administradora" : ""}.\n\nEntra en ${typeof window !== "undefined" ? window.location.origin : ""}/login\nCorreo: ${creado.email}\nContrasena temporal: ${creado.clave}\n\nAl entrar te pedira crear tu propia contrasena. La temporal caduca en 7 dias.${administradora ? `\n\nEl panel de administradora esta en ${typeof window !== "undefined" ? window.location.origin : ""}/admin` : ""}`
    : "";

  return (
    <Dialog
      open={abierto}
      onOpenChange={(v) => {
        if (!v) {
          if (creado) onCreado();
          limpiar();
          onCerrar();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        {creado ? (
          <>
            <DialogHeader>
              <DialogTitle>{administradora ? "Administradora creada" : "Usuario creado"}</DialogTitle>
              <DialogDescription>
                Copia este mensaje y envíalo tú al usuario (WhatsApp o correo). La contraseña no se
                vuelve a mostrar.
              </DialogDescription>
            </DialogHeader>
            <pre className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs">{textoParaEnviar}</pre>
            <DialogFooter>
              <Button
                variant="outline"
                className="cursor-pointer"
                onClick={() => {
                  void navigator.clipboard.writeText(textoParaEnviar);
                  toast.success("Copiado");
                }}
              >
                <Copy className="h-4 w-4 mr-1.5" />
                Copiar mensaje
              </Button>
              <Button
                className="cursor-pointer"
                onClick={() => {
                  limpiar();
                  onCreado();
                }}
              >
                Hecho
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={crear} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{administradora ? "Nueva administradora" : "Nuevo usuario"}</DialogTitle>
              <DialogDescription>
                {administradora
                  ? "Tendrá acceso a todo: tu panel como Administrador, este panel de administradora y ver por dentro cualquier cuenta de cliente en solo lectura. Al entrar por primera vez tendrá que cambiar la contraseña."
                  : "Se crea su usuario y su propio panel (vacío, con la IA apagada). Al entrar por primera vez tendrá que cambiar la contraseña."}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <Label htmlFor="nu-nombre">Nombre</Label>
              <Input id="nu-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nu-email">Correo</Label>
              <Input
                id="nu-email"
                type="email"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            {!administradora && (<div className="space-y-1.5">
              <Label htmlFor="nu-cuenta">Nombre de su cuenta (opcional)</Label>
              <Input
                id="nu-cuenta"
                placeholder="Por ejemplo, su marca"
                value={nombreCuenta}
                onChange={(e) => setNombreCuenta(e.target.value)}
              />
            </div>)}

            {correoActivo && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={invitar} onChange={(e) => setInvitar(e.target.checked)} />
                Enviarle una invitación por correo (elige su contraseña)
              </label>
            )}

            {!invitar && (
              <div className="space-y-1.5">
                <Label htmlFor="nu-clave">Contraseña temporal (mínimo 12)</Label>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <CampoClave
                      id="nu-clave"
                      autoComplete="new-password"
                      value={clave}
                      onChange={(e) => setClave(e.target.value)}
                      minLength={12}
                      required
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="cursor-pointer"
                    onClick={() => setClave(generarClave())}
                    title="Generar una al azar"
                  >
                    <Wand2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            <DialogFooter>
              <Button type="submit" disabled={guardando} className="cursor-pointer">
                {guardando ? "Creando..." : administradora ? "Crear administradora" : "Crear usuario"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
