"use client";

import { useEffect, useState } from "react";

/**
 * Quien soy (de /api/team/me), compartido por la barra lateral, la cabecera y el menu
 * del nombre: una sola llamada por carga de pagina en vez de una por componente.
 * Es solo para pintar: el servidor vuelve a comprobar todo en cada ruta.
 */
export interface Sesion {
  esSuperadmin: boolean;
  esAdmin: boolean;
}

let pendiente: Promise<Sesion> | null = null;

function cargarSesion(): Promise<Sesion> {
  pendiente ??= fetch("/api/team/me", { cache: "no-store" })
    .then((r) => r.json().catch(() => null))
    .then((d: { esSuperadmin?: boolean; member?: { role?: string } | null } | null) => ({
      esSuperadmin: Boolean(d?.esSuperadmin),
      esAdmin: d?.member?.role === "admin",
    }))
    .catch(() => ({ esSuperadmin: false, esAdmin: false }));
  return pendiente;
}

export function useSesion(): Sesion | null {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  useEffect(() => {
    let vivo = true;
    void cargarSesion().then((s) => vivo && setSesion(s));
    return () => {
      vivo = false;
    };
  }, []);
  return sesion;
}
