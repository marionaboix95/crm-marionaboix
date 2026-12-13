"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CampoClave } from "./CampoClave";

type Estado =
  | { estado: "cargando" }
  | { estado: "pendiente"; email: string; nombre: string | null; nombrePlan: string }
  | { estado: "usada"; email: string }
  | { estado: "no_encontrada" };

/** Despues de pagar en la web: la persona crea su contrasena y se crea su cuenta. */
export function FormBienvenida() {
  const params = useSearchParams();
  const sesion = params.get("session_id") ?? "";
  const [datos, setDatos] = useState<Estado>({ estado: "cargando" });
  const [nombre, setNombre] = useState("");
  const [negocio, setNegocio] = useState("");
  const [clave, setClave] = useState("");
  const [clave2, setClave2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let intentos = 0;
    let vivo = true;
    // El pago tarda unos segundos en confirmarse: se reintenta un poco.
    const pedir = async () => {
      const r = await fetch(`/api/publico/alta?session_id=${encodeURIComponent(sesion)}`, { cache: "no-store" });
      const d = (await r.json().catch(() => ({ estado: "no_encontrada" }))) as Estado;
      if (!vivo) return;
      if (d.estado === "no_encontrada" && intentos++ < 4) return void setTimeout(pedir, 2500);
      setDatos(d);
      if (d.estado === "pendiente" && d.nombre) setNombre(d.nombre);
    };
    void pedir();
    return () => {
      vivo = false;
    };
  }, [sesion]);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (clave !== clave2) return setError("Las dos contrasenas no coinciden");
    setEnviando(true);
    const r = await fetch("/api/publico/alta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sesion, nombre, negocio, clave }),
    });
    const body = await r.json().catch(() => ({}));
    setEnviando(false);
    if (!r.ok) return setError(body.error ?? "No se pudo crear la cuenta");
    window.location.assign("/login?creada=1");
  }

  if (datos.estado === "cargando") {
    return <p className="text-sm text-muted-foreground text-center">Confirmando tu pago...</p>;
  }
  if (datos.estado === "no_encontrada") {
    return (
      <div className="space-y-3 text-center">
        <h1 className="text-2xl font-semibold font-heading">No encontramos tu pago</h1>
        <p className="text-sm text-muted-foreground">
          Si acabas de pagar, espera un minuto y recarga esta pagina. Si ya tienes cuenta, inicia sesion.
        </p>
        <Button nativeButton={false} render={<Link href="/login" />} className="w-full">
          Ir a iniciar sesion
        </Button>
      </div>
    );
  }
  if (datos.estado === "usada") {
    return (
      <div className="space-y-3 text-center">
        <h1 className="text-2xl font-semibold font-heading">Tu cuenta ya esta creada</h1>
        <p className="text-sm text-muted-foreground">Entra con {datos.email} y tu contrasena.</p>
        <Button nativeButton={false} render={<Link href="/login" />} className="w-full">
          Iniciar sesion
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={crear} className="space-y-4">
      <div className="space-y-1 text-center">
        <CheckCircle2 className="mx-auto h-8 w-8 text-primary" />
        <h1 className="text-2xl font-semibold tracking-tight font-heading">Pago confirmado</h1>
        <p className="text-sm text-muted-foreground">
          Plan {datos.nombrePlan}. Ahora crea tu acceso para entrar a tu panel.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label>Correo</Label>
        <Input value={datos.email} readOnly disabled />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="b-nombre">Tu nombre</Label>
        <Input id="b-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required maxLength={120} autoComplete="name" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="b-negocio">Nombre de tu negocio o marca</Label>
        <Input id="b-negocio" value={negocio} onChange={(e) => setNegocio(e.target.value)} required maxLength={120} autoComplete="organization" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="b-clave">Contrasena (minimo 12 caracteres)</Label>
        <CampoClave id="b-clave" value={clave} onChange={(e) => setClave(e.target.value)} minLength={12} required autoComplete="new-password" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="b-clave2">Repite la contrasena</Label>
        <CampoClave id="b-clave2" value={clave2} onChange={(e) => setClave2(e.target.value)} minLength={12} required autoComplete="new-password" />
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit" disabled={enviando} className="w-full cursor-pointer">
        {enviando ? "Creando tu cuenta..." : "Crear mi cuenta y entrar"}
      </Button>
    </form>
  );
}
