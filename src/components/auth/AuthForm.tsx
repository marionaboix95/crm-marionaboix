"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { signIn, signUp } from "@/app/login/actions";
import { BotonProveedor } from "@/components/auth/BotonProveedor";
import { CampoClave } from "@/components/auth/CampoClave";
import { leerConfigPublica } from "@/lib/config-publica";

type Mode = "login" | "signup";

interface AuthFormProps {
  mode: Mode;
  /** Proveedores externos encendidos en el servidor de autenticacion. */
  proveedores?: { id: string; nombre: string }[];
  /** Error que llega de vuelta del proveedor, por la query de la URL. */
  errorInicial?: string | null;
}

export function AuthForm({ mode, proveedores = [], errorInicial = null }: AuthFormProps) {
  const [error, setError] = useState<string | null>(errorInicial);
  const [isPending, startTransition] = useTransition();
  // Sin correo configurado no se ofrece recuperar la contrasena: el enlace llevaria a
  // una pagina que solo puede decir "pedisela a un administrador".
  const { authEnviaCorreos } = leerConfigPublica();

  function onSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const action = mode === "login" ? signIn : signUp;
      const result = await action(formData);
      if (result && "error" in result && result.error) return setError(result.error);
      if (result && "ok" in result) {
        const destino = new URLSearchParams(window.location.search).get("redirect") || "/";
        window.location.assign(destino.startsWith("/") && !destino.startsWith("//") ? destino : "/");
      }
    });
  }

  const isSignup = mode === "signup";

  return (
    <div className="space-y-4">
      {proveedores.length > 0 && (
        <>
          <div className="space-y-2">
            {proveedores.map((p) => (
              <BotonProveedor key={p.id} proveedor={p.id} nombre={p.nombre} deshabilitado={isPending} />
            ))}
          </div>
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">o con tu email</span>
            </div>
          </div>
        </>
      )}

      <form action={onSubmit} className="space-y-4">
        {isSignup && (
          <div className="space-y-1.5">
            <Label htmlFor="fullName">Nombre completo</Label>
            <Input
              id="fullName"
              name="fullName"
              type="text"
              placeholder="Nombre y apellido"
              autoComplete="name"
              disabled={isPending}
            />
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="tu@empresa.com"
            autoComplete="email"
            required
            disabled={isPending}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="password">Contraseña</Label>
            {!isSignup && authEnviaCorreos && (
              <Link
                href="/auth/recuperar"
                className="text-xs text-muted-foreground hover:text-primary"
              >
                ¿La has olvidado?
              </Link>
            )}
          </div>
          <CampoClave
            id="password"
            name="password"
            placeholder={isSignup ? "Mínimo 6 caracteres" : "Tu contraseña"}
            autoComplete={isSignup ? "new-password" : "current-password"}
            required
            minLength={6}
            disabled={isPending}
          />
        </div>

        {error && (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}

        <Button
          type="submit"
          className="w-full h-10 cursor-pointer"
          disabled={isPending}
        >
          {isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
          {isSignup ? "Crear cuenta" : "Iniciar sesión"}
        </Button>

        <p className="text-center text-sm text-muted-foreground">
          {isSignup ? (
            <>
              ¿Ya tienes cuenta?{" "}
              <Link
                href="/login"
                className="font-medium text-foreground hover:text-primary"
              >
                Inicia sesión
              </Link>
            </>
          ) : (
            // Registro cerrado: las cuentas las crea la administradora.
            <>
              ¿Has olvidado la contraseña?{" "}
              <Link
                href="/auth/recuperar"
                className="font-medium text-foreground hover:text-primary"
              >
                Recupérala
              </Link>
            </>
          )}
        </p>
      </form>
    </div>
  );
}
